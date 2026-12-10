const express = require("express");
const cors = require("cors");
const { connectDB, getDB } = require("./db");
const { ethers } = require("ethers");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
require("dotenv").config();

const app = express();

// ===============================
// BLOCKCHAIN CONNECTION (READ-ONLY)
// ===============================
// The backend no longer signs any blockchain transactions. Every write
// (registerIdentity, storeCredential, revokeIdentity, revokeCredential)
// is signed by the Bank Officer's own MetaMask wallet on the frontend.
// The backend only READS on-chain state — to verify it during
// authentication and to display it in the off-chain storage view.
// BLOCKCHAIN_PRIVATE_KEY / registryWriter are intentionally removed.

const provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL);

const artifactPath = path.join(
    __dirname,
    "..",
    "blockchain",
    "artifacts",
    "contracts",
    "IdentityRegistry.sol",
    "IdentityRegistry.json"
);

const artifact = require(artifactPath);

const registry = new ethers.Contract(
    process.env.CONTRACT_ADDRESS,
    artifact.abi,
    provider
);

app.use(cors());
app.use(express.json());

// ===============================
// HELPERS
// ===============================

// Never send the demo wallet_private_key or Mongo _id to the frontend.
function sanitizeCustomer(customer) {
    if (!customer) return null;
    const { _id, wallet_private_key, ...safe } = customer;
    return safe;
}

async function logAudit({
    actorType,
    actorId,
    customerId = null,
    action,
    status,
    transactionHash = null,
    description = ""
}) {
    try {
        const db = getDB();
        await db.collection("audit_logs").insertOne({
            actor_type: actorType,
            actor_id: actorId,
            customer_id: customerId,
            action,
            status,
            transaction_hash: transactionHash,
            description,
            timestamp: new Date()
        });
    } catch (error) {
        // Audit logging must never break the main request flow.
        console.error("Audit log failed:", error);
    }
}

// ===============================
// TEST ROUTE
// ===============================

app.get("/", (req, res) => {
    res.json({ message: "Decentralized KYC Backend is running" });
});

// ===============================
// MODULE 00 - BANK LOGIN (lightweight, demo-only)
// ===============================

app.post("/api/bank/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const db = getDB();
        const officer = await db.collection("bank_officers").findOne({ email });

        if (!officer) {
            return res.status(404).json({
                success: false,
                message: "Officer not found"
            });
        }

        if (officer.account_status && officer.account_status !== "Active") {
            return res.status(403).json({
                success: false,
                message: "Account is not active"
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            officer.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "Incorrect password"
            });
        }

        await logAudit({
            actorType: "BANK",
            actorId: officer.officer_id,
            action: "BANK_LOGIN",
            status: "SUCCESS",
            description: `Officer ${officer.officer_id} logged in`
        });

        res.json({
            success: true,
            message: "Login successful",
            officer: {
                bank_id: officer.bank_id,
                bank_name: officer.bank_name,
                branch_id: officer.branch_id,
                branch_name: officer.branch_name,
                officer_id: officer.officer_id,
                officer_name: officer.officer_name,
                role: officer.role
            }
        });

    } catch (error) {
        console.error("Bank login error:", error);
        res.status(500).json({ success: false, message: "Login failed" });
    }
});

// ===============================
// MODULE 00 - CUSTOMER LOGIN (lightweight, demo-only)
// ===============================
// Identifies the customer by Customer ID + Date of Birth. This is NOT
// production-grade security — it exists only to demonstrate a
// separate, role-gated Customer Portal for this project.

app.post("/api/customer/login", async (req, res) => {
    try {
        const { customerId, dateOfBirth } = req.body;

        if (!customerId || !dateOfBirth) {
            return res.status(400).json({
                success: false,
                message: "Customer ID and date of birth are required"
            });
        }

        const db = getDB();
        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        if (
            !customer.date_of_birth ||
            String(customer.date_of_birth) !== String(dateOfBirth)
        ) {
            return res.status(401).json({
                success: false,
                message: "Date of birth does not match our records"
            });
        }

        await logAudit({
            actorType: "CUSTOMER",
            actorId: customer.customer_id,
            customerId: customer.customer_id,
            action: "CUSTOMER_LOGIN",
            status: "SUCCESS",
            description: `Customer ${customer.customer_id} logged in`
        });

        res.json({
            success: true,
            message: "Login successful",
            customer: sanitizeCustomer(customer)
        });

    } catch (error) {
        console.error("Customer login error:", error);
        res.status(500).json({ success: false, message: "Login failed" });
    }
});

// ===============================
// MODULE 01 - CUSTOMER REGISTRATION
// ===============================
// FIXED: previously this endpoint called registryWriter.registerIdentity()
// itself, EVEN THOUGH the frontend's MetaMask flow had already submitted
// that exact transaction. That caused every registration to be attempted
// on-chain twice. Now this endpoint only records the transaction info the
// frontend already obtained from MetaMask/Ganache — it performs no
// blockchain write of its own.

app.post("/api/register", async (req, res) => {
    try {
        const {
            customerId,
            walletAddress,
            transactionHash,
            blockNumber,
            officerId
        } = req.body;

        if (!customerId || !walletAddress || !transactionHash) {
            return res.status(400).json({
                success: false,
                message: "Customer ID, wallet address and transaction hash are required"
            });
        }

        if (!ethers.utils.isAddress(walletAddress)) {
            return res.status(400).json({
                success: false,
                message: "Invalid wallet address"
            });
        }

        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        if (customer.kyc_status !== "Verified") {
            return res.status(403).json({
                success: false,
                message: "KYC is not verified"
            });
        }

        await db.collection("kyc").updateOne(
            { customer_id: customerId },
            {
                $set: {
                    wallet_address: walletAddress,
                    blockchain_registered: true,
                    transaction_hash: transactionHash,
                    block_number: blockNumber || null,
                    identity_revoked: false
                }
            }
        );

        await logAudit({
            actorType: "BANK",
            actorId: officerId || "UNKNOWN",
            customerId,
            action: "REGISTER_CUSTOMER",
            status: "SUCCESS",
            transactionHash,
            description: `Wallet ${walletAddress} registered on-chain for ${customerId}`
        });

        res.json({
            success: true,
            message: "Customer registration recorded successfully",
            customerId,
            walletAddress,
            transactionHash
        });

    } catch (error) {
        console.error("Registration error:", error);
        res.status(500).json({
            success: false,
            message: "Registration failed",
            error: error.message
        });
    }
});

app.get("/api/register/:customerId", async (req, res) => {
    try {
        const customerId = req.params.customerId;
        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        res.json({
            success: true,
            message: "Customer found",
            customer: sanitizeCustomer(customer)
        });

    } catch (error) {
        console.error("Registration lookup error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// ===============================
// MODULE 03 - OFF-CHAIN STORAGE
// ===============================

app.get("/api/customer/:customerId", async (req, res) => {
    try {
        const customerId = req.params.customerId;
        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        const credential = await db.collection("credentials")
            .findOne(
                { customerId: customerId },
                { sort: { _id: -1 } }
            );

        res.json({
            success: true,
            message: "Off-chain data retrieved successfully",
            storage: {
                database: "MongoDB",
                kycCollection: "kyc",
                credentialCollection: "credentials"
            },
            customer: sanitizeCustomer(customer),
            credential: credential || null
        });

    } catch (error) {
        console.error("Off-chain storage error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve off-chain data",
            error: error.message
        });
    }
});

// ===============================
// MODULE 03 - CREDENTIAL MANAGEMENT (Bank Portal)
// ===============================
// A "KYC Verifiable Credential" is a JSON document stored off-chain in
// MongoDB. Its SHA-256 fingerprint is anchored on-chain through
// storeCredential(), signed by the bank officer's MetaMask. Anyone can
// later re-hash the document and compare it with the on-chain hash to
// prove it has not been altered, and read the on-chain "active" flag to
// see whether it has been revoked.
//
// The contract keeps ONE credential per wallet, so issuing a new one
// replaces the previous on-chain record.

const CREDENTIAL_VALIDITY_DAYS = 365;
const ZERO_HASH = "0x" + "0".repeat(64);

// The exact fields (and order) that get hashed. Status is always
// "Active" here: it describes the credential AS ISSUED, so later status
// changes (revoked, superseded) never alter the hash.
function credentialPayload(doc) {
    const payload = {
        type: doc.type,
        customerId: doc.customerId,
        walletAddress: doc.walletAddress,
        documentHash: doc.documentHash,
        status: "Active",
        issuer: doc.issuer,
        issuedAt: doc.issuedAt
    };

    if (doc.expiresAt) {
        payload.expiresAt = doc.expiresAt;
    }

    return payload;
}

function hashCredential(doc) {
    return ethers.utils.sha256(
        ethers.utils.toUtf8Bytes(JSON.stringify(credentialPayload(doc)))
    );
}

// Combine the MongoDB credential with what the blockchain says.
async function evaluateCredential(customer, doc) {
    const identity = await registry.getIdentity(customer.wallet_address);
    const onChain = await registry.getCredential(customer.wallet_address);

    const chainHash = onChain[0];
    const chainActive = onChain[2];
    const chainIssuedAt = onChain[3].toString();
    const onChainExists = chainHash !== ZERO_HASH;

    let state = "none";
    let checks = null;

    if (doc) {
        const hashMatchesChain =
            onChainExists &&
            chainHash.toLowerCase() === doc.credentialHash.toLowerCase();

        const documentIntact = hashCredential(doc) === doc.credentialHash;

        const expired =
            !!doc.expiresAt && new Date(doc.expiresAt) < new Date();

        checks = { hashMatchesChain, documentIntact, chainActive, expired };

        if (!hashMatchesChain) {
            state = onChainExists ? "mismatch" : "pending_anchor";
        } else if (!chainActive) {
            state = "revoked";
        } else if (!documentIntact) {
            state = "tampered";
        } else if (expired) {
            state = "expired";
        } else {
            state = "valid";
        }
    }

    return {
        state,
        checks,
        identity: { registered: identity[1], revoked: identity[2] },
        onChain: onChainExists
            ? { credentialHash: chainHash, active: chainActive, issuedAt: chainIssuedAt }
            : null
    };
}

// Credential status for one customer (Bank + Customer portals)
app.get("/api/credential/:customerId", async (req, res) => {
    try {
        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: req.params.customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        if (!ethers.utils.isAddress(customer.wallet_address || "")) {
            return res.status(400).json({
                success: false,
                message: "Customer has no valid wallet address"
            });
        }

        const doc = await db.collection("credentials").findOne(
            { customerId: customer.customer_id },
            { sort: { _id: -1 } }
        );

        let evaluation;

        try {
            evaluation = await evaluateCredential(customer, doc);
        } catch (chainError) {
            console.error("Credential chain read error:", chainError);
            return res.status(502).json({
                success: false,
                message: "Unable to read from the blockchain. Check that Ganache is running and CONTRACT_ADDRESS in .env is correct."
            });
        }

        let eligible = { ok: true, reason: null };

        if (customer.kyc_status !== "Verified") {
            eligible = { ok: false, reason: "KYC must be approved first (KYC Verification module)." };
        } else if (!evaluation.identity.registered) {
            eligible = { ok: false, reason: "Register the customer's identity on the blockchain first (Blockchain Identity module)." };
        } else if (evaluation.identity.revoked) {
            eligible = { ok: false, reason: "This customer's identity has been revoked." };
        }

        let credential = null;

        if (doc) {
            const { _id, ...rest } = doc;
            credential = rest;
        }

        res.json({
            success: true,
            customer: {
                customer_id: customer.customer_id,
                full_name: customer.full_name,
                wallet_address: customer.wallet_address,
                kyc_status: customer.kyc_status
            },
            eligible,
            state: evaluation.state,
            checks: evaluation.checks,
            identity: evaluation.identity,
            onChain: evaluation.onChain,
            credential
        });

    } catch (error) {
        console.error("Credential status error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load credential",
            error: error.message
        });
    }
});

// Step 1 of issuing: create the off-chain credential document and its
// hash. If an earlier credential was created but never anchored on-chain
// (e.g. the officer rejected the MetaMask popup) it is reused, so retries
// never pile up duplicate documents.
app.post("/api/credential/issue", async (req, res) => {
    try {
        const { customerId, officerId } = req.body;

        if (!customerId) {
            return res.status(400).json({
                success: false,
                message: "Customer ID is required"
            });
        }

        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        if (customer.kyc_status !== "Verified") {
            return res.status(403).json({
                success: false,
                message: "KYC is not verified"
            });
        }

        if (!ethers.utils.isAddress(customer.wallet_address || "")) {
            return res.status(400).json({
                success: false,
                message: "Customer has no valid wallet address"
            });
        }

        const existing = await db.collection("credentials").findOne(
            { customerId },
            { sort: { _id: -1 } }
        );

        let evaluation;

        try {
            evaluation = await evaluateCredential(customer, existing);
        } catch (chainError) {
            console.error("Credential chain read error:", chainError);
            return res.status(502).json({
                success: false,
                message: "Unable to read from the blockchain."
            });
        }

        if (!evaluation.identity.registered) {
            return res.status(403).json({
                success: false,
                message: "Customer is not registered on the blockchain"
            });
        }

        if (evaluation.identity.revoked) {
            return res.status(403).json({
                success: false,
                message: "Customer identity has been revoked"
            });
        }

        if (evaluation.state === "valid") {
            return res.status(409).json({
                success: false,
                message: "This customer already has a valid credential"
            });
        }

        const existingExpired =
            existing && existing.expiresAt && new Date(existing.expiresAt) < new Date();

        // Resume an un-anchored, still-usable credential
        if (
            existing &&
            evaluation.state === "pending_anchor" &&
            existing.status === "Active" &&
            !existingExpired
        ) {
            const { _id, ...rest } = existing;

            return res.json({
                success: true,
                reused: true,
                message: "Resuming the credential that is not yet anchored on-chain",
                credential: rest,
                credentialHash: existing.credentialHash
            });
        }

        const issuedAt = new Date();
        const expiresAt = new Date(
            issuedAt.getTime() + CREDENTIAL_VALIDITY_DAYS * 24 * 60 * 60 * 1000
        );

        const doc = {
            type: "KYCVerifiableCredential",
            customerId: customer.customer_id,
            walletAddress: customer.wallet_address,
            documentHash: customer.document_hash,
            status: "Active",
            issuer: customer.bank_issuer || "Bank",
            issuedAt: issuedAt.toISOString(),
            expiresAt: expiresAt.toISOString()
        };

        doc.credentialHash = hashCredential(doc);
        doc.issued_by = officerId || "UNKNOWN";

        await db.collection("credentials").insertOne(doc);

        const { _id, ...rest } = doc;

        res.json({
            success: true,
            reused: false,
            message: "Credential created",
            credential: rest,
            credentialHash: doc.credentialHash
        });

    } catch (error) {
        console.error("Credential issuance error:", error);
        res.status(500).json({
            success: false,
            message: "Credential issuance failed",
            error: error.message
        });
    }
});

// Step 2 of issuing: after the MetaMask transaction is mined, record it.
// The server re-reads the blockchain and only accepts the record if the
// contract really holds this credential hash as active.
app.post("/api/credential/anchor", async (req, res) => {
    try {
        const {
            customerId,
            credentialHash,
            transactionHash,
            blockNumber,
            officerId
        } = req.body;

        if (!customerId || !credentialHash || !transactionHash) {
            return res.status(400).json({
                success: false,
                message: "Customer ID, credential hash and transaction hash are required"
            });
        }

        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        const doc = await db.collection("credentials").findOne({
            customerId,
            credentialHash
        });

        if (!customer || !doc) {
            return res.status(404).json({
                success: false,
                message: "Matching customer or credential not found"
            });
        }

        const onChain = await registry.getCredential(customer.wallet_address);

        if (
            onChain[0].toLowerCase() !== credentialHash.toLowerCase() ||
            !onChain[2]
        ) {
            return res.status(409).json({
                success: false,
                message: "The blockchain does not hold this credential as active yet"
            });
        }

        await db.collection("credentials").updateOne(
            { _id: doc._id },
            {
                $set: {
                    status: "Active",
                    blockchain_transaction_hash: transactionHash,
                    block_number: blockNumber || null,
                    anchored_at: new Date().toISOString()
                }
            }
        );

        // Only one credential per wallet exists on-chain, so any older
        // credential documents for this customer are now superseded.
        await db.collection("credentials").updateMany(
            { customerId, _id: { $ne: doc._id }, status: "Active" },
            { $set: { status: "Superseded" } }
        );

        await logAudit({
            actorType: "BANK",
            actorId: officerId || "UNKNOWN",
            customerId,
            action: "ISSUE_CREDENTIAL",
            status: "SUCCESS",
            transactionHash,
            description: `Credential ${credentialHash} anchored on-chain`
        });

        res.json({
            success: true,
            message: "Credential anchored and recorded"
        });

    } catch (error) {
        console.error("Credential anchor error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to record credential",
            error: error.message
        });
    }
});

// ===============================
// MODULE 07 - REVOCATION (Bank Portal)
// ===============================
// The actual revocation is an on-chain transaction (registry.revokeIdentity
// / registry.revokeCredential), signed by the bank officer's MetaMask.
// These endpoints only RECORD the result — the backend re-reads the
// blockchain and only accepts the record once it confirms the revoked
// flag is really set there. Nothing is trusted from the client.

app.post("/api/blockchain/revoke-identity", async (req, res) => {
    try {
        const { customerId, transactionHash, blockNumber, officerId } = req.body;

        if (!customerId || !transactionHash) {
            return res.status(400).json({
                success: false,
                message: "Customer ID and transaction hash are required"
            });
        }

        const db = getDB();
        const customer = await db.collection("kyc").findOne({ customer_id: customerId });

        if (!customer || !ethers.utils.isAddress(customer.wallet_address || "")) {
            return res.status(404).json({
                success: false,
                message: "Customer or wallet address not found"
            });
        }

        const identity = await registry.getIdentity(customer.wallet_address);
        const revoked = identity[2];

        if (!revoked) {
            return res.status(409).json({
                success: false,
                message: "The blockchain does not show this identity as revoked yet"
            });
        }

        await db.collection("kyc").updateOne(
            { customer_id: customerId },
            {
                $set: {
                    identity_revoked: true,
                    identity_revoked_at: new Date().toISOString(),
                    identity_revocation_tx: transactionHash
                }
            }
        );

        await logAudit({
            actorType: "BANK",
            actorId: officerId || "UNKNOWN",
            customerId,
            action: "REVOKE_IDENTITY",
            status: "SUCCESS",
            transactionHash,
            description: `Identity revoked on-chain for ${customerId}`
        });

        res.json({ success: true, message: "Identity revocation recorded" });

    } catch (error) {
        console.error("Revoke identity error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to record identity revocation",
            error: error.message
        });
    }
});

app.post("/api/blockchain/revoke-credential", async (req, res) => {
    try {
        const { customerId, transactionHash, blockNumber, officerId } = req.body;

        if (!customerId || !transactionHash) {
            return res.status(400).json({
                success: false,
                message: "Customer ID and transaction hash are required"
            });
        }

        const db = getDB();
        const customer = await db.collection("kyc").findOne({ customer_id: customerId });

        if (!customer || !ethers.utils.isAddress(customer.wallet_address || "")) {
            return res.status(404).json({
                success: false,
                message: "Customer or wallet address not found"
            });
        }

        const onChain = await registry.getCredential(customer.wallet_address);
        const active = onChain[2];

        if (active) {
            return res.status(409).json({
                success: false,
                message: "The blockchain still shows this credential as active"
            });
        }

        const activeCred = await db.collection("credentials").findOne(
            { customerId, status: "Active" },
            { sort: { _id: -1 } }
        );

        if (activeCred) {
            await db.collection("credentials").updateOne(
                { _id: activeCred._id },
                {
                    $set: {
                        status: "Revoked",
                        revoked_at: new Date().toISOString(),
                        revocation_tx: transactionHash
                    }
                }
            );
        }

        await logAudit({
            actorType: "BANK",
            actorId: officerId || "UNKNOWN",
            customerId,
            action: "REVOKE_CREDENTIAL",
            status: "SUCCESS",
            transactionHash,
            description: `Credential revoked on-chain for ${customerId}`
        });

        res.json({ success: true, message: "Credential revocation recorded" });

    } catch (error) {
        console.error("Revoke credential error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to record credential revocation",
            error: error.message
        });
    }
});

// ===============================
// MODULE 04 - AUTHENTICATION (Mongo-backed, signature-based)
// ===============================
// UPGRADED from the original SHA-256 "simulated proof": the bank no
// longer computes a proof on the customer's behalf. Instead the
// customer's own MetaMask wallet SIGNS the challenge text directly
// (personal_sign). The backend recovers the signing address from that
// signature (ethers.utils.verifyMessage) and checks it matches the
// customer's registered wallet. This is real proof-of-possession — the
// private key never leaves MetaMask and never touches this server —
// not a simulation, though it is still not a zero-knowledge proof
// (the wallet address itself is revealed, not hidden).
//
// Flow:
//   1. Bank generates a challenge for a customer (POST /api/auth/challenge).
//      The backend looks up the customer's wallet itself; the bank only
//      supplies the customer ID.
//   2. Customer checks for a pending challenge (GET /api/auth/pending/:id)
//      and signs the exact message shown, via MetaMask.
//   3. Customer submits the signature (POST /api/auth/verify). The
//      backend reconstructs the signed message itself, recovers the
//      signer, and only then checks blockchain identity + credential.

function challengeMessage(customerId, challenge) {
    return `Decentralized KYC Authentication\nCustomer: ${customerId}\nChallenge: ${challenge}`;
}

app.post("/api/auth/challenge", async (req, res) => {
    try {
        const { customerId, bankId } = req.body;

        if (!customerId) {
            return res.status(400).json({
                success: false,
                message: "Customer ID is required"
            });
        }

        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        if (!ethers.utils.isAddress(customer.wallet_address || "")) {
            return res.status(400).json({
                success: false,
                message: "Customer has no valid wallet address"
            });
        }

        // A challenge that was never signed (rejected popup, abandoned
        // session, wallet changed since) must not block a new one.
        // Mark it Expired and issue a fresh challenge bound to the
        // customer's CURRENT wallet.
        await db.collection("authentication").updateMany(
            { customer_id: customerId, status: "Pending" },
            {
                $set: {
                    status: "Expired",
                    failure_reason: "Superseded by a newer challenge"
                }
            }
        );

        const challenge = "0x" + crypto.randomBytes(32).toString("hex");
        const message = challengeMessage(customerId, challenge);

        await db.collection("authentication").insertOne({
            customer_id: customerId,
            bank_id: bankId || null,
            wallet_address: customer.wallet_address.toLowerCase(),
            challenge,
            message,
            signature: null,
            status: "Pending",
            created_at: new Date(),
            submitted_at: null,
            verified_at: null,
            failure_reason: null
        });

        await logAudit({
            actorType: "BANK",
            actorId: bankId || "UNKNOWN",
            customerId,
            action: "GENERATE_CHALLENGE",
            status: "SUCCESS",
            description: `Authentication challenge issued for ${customerId}`
        });

        res.json({
            success: true,
            message: "Authentication challenge generated successfully",
            challenge,
            signMessage: message
        });

    } catch (error) {
        console.error("Challenge generation error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to generate authentication challenge"
        });
    }
});

// Customer side: check whether a challenge is waiting for them.
app.get("/api/auth/pending/:customerId", async (req, res) => {
    try {
        const db = getDB();

        const record = await db.collection("authentication").findOne(
            { customer_id: req.params.customerId, status: "Pending" },
            { sort: { created_at: -1 } }
        );

        if (!record) {
            return res.json({ success: true, pending: null });
        }

        res.json({
            success: true,
            pending: {
                challenge: record.challenge,
                signMessage: record.message,
                created_at: record.created_at
            }
        });

    } catch (error) {
        console.error("Pending challenge error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to check for a pending challenge"
        });
    }
});

app.post("/api/auth/verify", async (req, res) => {
    try {
        const { customerId, signature } = req.body;

        if (!customerId || !signature) {
            return res.status(400).json({
                success: false,
                verified: false,
                message: "Customer ID and signature are required"
            });
        }

        const db = getDB();

        const authRecord = await db.collection("authentication").findOne(
            { customer_id: customerId, status: "Pending" },
            { sort: { created_at: -1 } }
        );

        if (!authRecord) {
            return res.status(400).json({
                success: false,
                verified: false,
                message: "No active authentication challenge found"
            });
        }

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                verified: false,
                message: "Customer not found"
            });
        }

        // ---- Recover the signer from the signature (real proof-of-possession) ----
        let recoveredAddress;

        try {
            recoveredAddress = ethers.utils.verifyMessage(authRecord.message, signature);
        } catch (sigError) {
            await db.collection("authentication").updateOne(
                { _id: authRecord._id },
                {
                    $set: {
                        signature,
                        status: "Failed",
                        failure_reason: "Invalid signature",
                        submitted_at: new Date(),
                        verified_at: new Date()
                    }
                }
            );

            return res.status(401).json({
                success: false,
                verified: false,
                message: "Invalid signature"
            });
        }

        const signatureValid =
            recoveredAddress.toLowerCase() === authRecord.wallet_address.toLowerCase();

        if (!signatureValid) {
            await db.collection("authentication").updateOne(
                { _id: authRecord._id },
                {
                    $set: {
                        signature,
                        status: "Failed",
                        failure_reason: "Signature does not match registered wallet",
                        submitted_at: new Date(),
                        verified_at: new Date()
                    }
                }
            );

            await logAudit({
                actorType: "CUSTOMER",
                actorId: recoveredAddress,
                customerId,
                action: "AUTHENTICATE",
                status: "FAILED",
                description: "Signature did not match registered wallet"
            });

            return res.status(401).json({
                success: false,
                verified: false,
                message: "Signature does not match the registered wallet"
            });
        }

        // ---- Blockchain identity check ----
        const identity = await registry.getIdentity(customer.wallet_address);

        const blockchainDocumentHash = identity[0];
        const blockchainRegistered = identity[1];
        const revoked = identity[2];

        const documentHashValid =
            !!blockchainDocumentHash &&
            !!customer.document_hash &&
            blockchainDocumentHash.toLowerCase() === customer.document_hash.toLowerCase();

        // ---- Credential check (same rule as /api/credential/:id) ----
        const credentialDoc = await db.collection("credentials").findOne(
            { customerId },
            { sort: { _id: -1 } }
        );

        const onChainCredential = await registry.getCredential(customer.wallet_address);
        const onChainCredentialHash = onChainCredential[0];
        const credentialActiveOnChain = onChainCredential[2];
        const credentialExistsOnChain = onChainCredentialHash !== ZERO_HASH;

        const credentialHashMatches =
            !!credentialDoc &&
            credentialExistsOnChain &&
            onChainCredentialHash.toLowerCase() === credentialDoc.credentialHash.toLowerCase();

        const credentialExpired =
            !!credentialDoc &&
            !!credentialDoc.expiresAt &&
            new Date(credentialDoc.expiresAt) < new Date();

        const credentialValid =
            credentialExistsOnChain &&
            credentialActiveOnChain &&
            credentialHashMatches &&
            !credentialExpired;

        const identityValid = blockchainRegistered && documentHashValid && !revoked;
        const verified = identityValid && credentialValid;

        let failureReason = null;
        if (!verified) {
            if (!blockchainRegistered) failureReason = "Not registered on blockchain";
            else if (!documentHashValid) failureReason = "Document hash mismatch";
            else if (revoked) failureReason = "Identity revoked";
            else if (!credentialExistsOnChain) failureReason = "No credential issued";
            else if (!credentialHashMatches) failureReason = "Credential hash mismatch";
            else if (!credentialActiveOnChain) failureReason = "Credential revoked";
            else if (credentialExpired) failureReason = "Credential expired";
        }

        await db.collection("authentication").updateOne(
            { _id: authRecord._id },
            {
                $set: {
                    signature,
                    status: verified ? "Verified" : "Failed",
                    submitted_at: new Date(),
                    verified_at: new Date(),
                    failure_reason: failureReason
                }
            }
        );

        await logAudit({
            actorType: "CUSTOMER",
            actorId: customer.wallet_address,
            customerId,
            action: "AUTHENTICATE",
            status: verified ? "SUCCESS" : "FAILED",
            description: verified
                ? "Signature, identity and credential all verified"
                : `Verification failed: ${failureReason}`
        });

        if (!verified) {
            return res.json({
                success: true,
                verified: false,
                message: failureReason,
                checks: {
                    signatureValid,
                    blockchainRegistered,
                    documentHashValid,
                    revoked,
                    credentialExistsOnChain,
                    credentialHashMatches,
                    credentialActiveOnChain,
                    credentialExpired
                }
            });
        }

        res.json({
            success: true,
            verified: true,
            message: "Signature, identity and credential verified successfully",
            checks: {
                signatureValid,
                blockchainRegistered,
                documentHashValid,
                revoked,
                credentialExistsOnChain,
                credentialHashMatches,
                credentialActiveOnChain,
                credentialExpired
            },
            identity: {
                walletAddress: customer.wallet_address,
                documentHash: blockchainDocumentHash
            }
        });

    } catch (error) {
        console.error("Verification error:", error);
        res.status(500).json({
            success: false,
            verified: false,
            message: "Verification failed",
            error: error.message
        });
    }
});

// ===============================
// MODULE 06 - ACCESS DECISION
// ===============================
// Final outcome of the whole flow: after a customer authenticates, the
// bank officer grants or denies banking access. Granting is only
// possible when the authentication record is Verified (signature,
// identity and credential all passed) — enforced here on the server,
// not just in the UI. One decision is allowed per authentication attempt.

const { ObjectId } = require("mongodb");

function omitId(doc) {
    if (!doc) return null;
    const { _id, ...rest } = doc;
    return rest;
}

function summariseAuth(auth) {
    if (!auth) return null;
    return {
        authentication_id: String(auth._id),
        status: auth.status,
        failure_reason: auth.failure_reason || null,
        wallet_address: auth.wallet_address,
        created_at: auth.created_at,
        verified_at: auth.verified_at || null
    };
}

// Bank side: latest finished authentication + its decision (if any)
app.get("/api/access/latest/:customerId", async (req, res) => {
    try {
        const db = getDB();
        const customerId = req.params.customerId;

        const customer = await db.collection("kyc").findOne(
            { customer_id: customerId },
            { projection: { customer_id: 1, full_name: 1 } }
        );

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        const auth = await db.collection("authentication").findOne(
            { customer_id: customerId, status: { $in: ["Verified", "Failed"] } },
            { sort: { created_at: -1 } }
        );

        const pending = await db.collection("authentication").findOne(
            { customer_id: customerId, status: "Pending" },
            { projection: { _id: 1 } }
        );

        const decision = auth
            ? await db.collection("access_decisions").findOne({
                authentication_id: String(auth._id)
            })
            : null;

        const history = await db.collection("access_decisions")
            .find({ customer_id: customerId })
            .sort({ decided_at: -1 })
            .limit(10)
            .toArray();

        res.json({
            success: true,
            customer: omitId(customer),
            hasPending: !!pending,
            authentication: summariseAuth(auth),
            decision: omitId(decision),
            history: history.map(omitId)
        });

    } catch (error) {
        console.error("Access lookup error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load access information"
        });
    }
});

// Bank side: record a grant / deny decision
app.post("/api/access/decide", async (req, res) => {
    try {
        const {
            customerId,
            authenticationId,
            decision,
            reason,
            officerId,
            officerName
        } = req.body;

        if (
            !customerId ||
            !authenticationId ||
            !["Granted", "Denied"].includes(decision)
        ) {
            return res.status(400).json({
                success: false,
                message: "Customer ID, authentication ID and a valid decision (Granted or Denied) are required"
            });
        }

        const cleanReason = (reason || "").trim();

        if (decision === "Denied" && !cleanReason) {
            return res.status(400).json({
                success: false,
                message: "A reason is required when denying access"
            });
        }

        let authObjectId;

        try {
            authObjectId = new ObjectId(authenticationId);
        } catch {
            return res.status(400).json({
                success: false,
                message: "Invalid authentication ID"
            });
        }

        const db = getDB();

        const auth = await db.collection("authentication").findOne({
            _id: authObjectId,
            customer_id: customerId
        });

        if (!auth || !["Verified", "Failed"].includes(auth.status)) {
            return res.status(404).json({
                success: false,
                message: "No completed authentication found for this customer"
            });
        }

        const already = await db.collection("access_decisions").findOne({
            authentication_id: String(auth._id)
        });

        if (already) {
            return res.status(409).json({
                success: false,
                message: "A decision has already been recorded for this authentication"
            });
        }

        if (decision === "Granted" && auth.status !== "Verified") {
            return res.status(403).json({
                success: false,
                message: "Access cannot be granted: this authentication did not pass"
            });
        }

        const record = {
            decision_id: "DEC_" + crypto.randomBytes(4).toString("hex").toUpperCase(),
            customer_id: customerId,
            bank_id: auth.bank_id || null,
            officer_id: officerId || "UNKNOWN",
            officer_name: officerName || null,
            decision,
            reason: decision === "Denied" ? cleanReason : null,
            authentication_id: String(auth._id),
            authentication_status: auth.status,
            decided_at: new Date()
        };

        await db.collection("access_decisions").insertOne(record);

        await logAudit({
            actorType: "BANK",
            actorId: officerId || "UNKNOWN",
            customerId,
            action: decision === "Granted" ? "ACCESS_GRANTED" : "ACCESS_DENIED",
            status: "SUCCESS",
            description:
                decision === "Granted"
                    ? `Banking access granted to ${customerId}`
                    : `Banking access denied to ${customerId}: ${cleanReason}`
        });

        res.json({
            success: true,
            message: `Access ${decision.toLowerCase()}`,
            decision: omitId(record)
        });

    } catch (error) {
        console.error("Access decision error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to record the decision",
            error: error.message
        });
    }
});

// Customer side: latest authentication (any state) + its decision
app.get("/api/access/customer/:customerId", async (req, res) => {
    try {
        const db = getDB();
        const customerId = req.params.customerId;

        const auth = await db.collection("authentication").findOne(
            {
                customer_id: customerId,
                status: { $in: ["Pending", "Verified", "Failed"] }
            },
            { sort: { created_at: -1 } }
        );

        const decision = auth
            ? await db.collection("access_decisions").findOne({
                authentication_id: String(auth._id)
            })
            : null;

        const history = await db.collection("access_decisions")
            .find({ customer_id: customerId })
            .sort({ decided_at: -1 })
            .limit(10)
            .toArray();

        res.json({
            success: true,
            authentication: summariseAuth(auth),
            decision: omitId(decision),
            history: history.map(omitId)
        });

    } catch (error) {
        console.error("Customer access error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load your access status"
        });
    }
});

// ===============================
// DASHBOARD STATISTICS (Bank Portal)
// ===============================

app.get("/api/stats", async (req, res) => {
    try {
        const db = getDB();
        const count = (collection, filter = {}) =>
            db.collection(collection).countDocuments(filter);

        const [
            totalCustomers,
            kycVerified,
            kycRejected,
            onChain,
            identitiesRevoked,
            credentialsActive,
            credentialsRevoked,
            authVerified,
            authFailed,
            granted,
            denied
        ] = await Promise.all([
            count("kyc"),
            count("kyc", { kyc_status: "Verified" }),
            count("kyc", { kyc_status: "Rejected" }),
            count("kyc", { blockchain_registered: true }),
            count("kyc", { identity_revoked: true }),
            count("credentials", { status: "Active" }),
            count("credentials", { status: "Revoked" }),
            count("authentication", { status: "Verified" }),
            count("authentication", { status: "Failed" }),
            count("access_decisions", { decision: "Granted" }),
            count("access_decisions", { decision: "Denied" })
        ]);

        res.json({
            success: true,
            stats: {
                totalCustomers,
                kycVerified,
                kycRejected,
                kycPending: totalCustomers - kycVerified - kycRejected,
                onChain,
                identitiesRevoked,
                credentialsActive,
                credentialsRevoked,
                authVerified,
                authFailed,
                granted,
                denied
            }
        });

    } catch (error) {
        console.error("Stats error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load statistics"
        });
    }
});

// ===============================
// MODULE 07 - AUDIT HISTORY
// ===============================

app.get("/api/audit", async (req, res) => {
    try {
        const { customerId } = req.query;
        const db = getDB();

        const filter = customerId ? { customer_id: customerId } : {};

        const logs = await db.collection("audit_logs")
            .find(filter)
            .sort({ timestamp: -1 })
            .limit(200)
            .toArray();

        res.json({ success: true, logs });

    } catch (error) {
        console.error("Audit history error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load audit history"
        });
    }
});

// ===============================
// MODULE 05 - CUSTOMER MANAGEMENT (Bank Portal)
// ===============================
// Paginated customer list with search by customer ID, wallet
// address or name. Returns only summary fields; the full profile
// comes from GET /api/register/:customerId.

app.get("/api/customers", async (req, res) => {
    try {
        const search = (req.query.search || "").trim();
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const pageSize = 20;
        const db = getDB();

        let filter = {};

        if (search) {
            const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const rx = new RegExp(escaped, "i");
            filter = {
                $or: [
                    { customer_id: rx },
                    { wallet_address: rx },
                    { full_name: rx }
                ]
            };
        }

        // Optional KYC status filter used by the KYC Verification tabs.
        // "pending" = anything that is not yet Verified or Rejected.
        const status = (req.query.status || "").toLowerCase();

        if (status === "verified") {
            filter.kyc_status = "Verified";
        } else if (status === "rejected") {
            filter.kyc_status = "Rejected";
        } else if (status === "pending") {
            filter.kyc_status = { $nin: ["Verified", "Rejected"] };
        }

        const total = await db.collection("kyc").countDocuments(filter);

        const customers = await db.collection("kyc")
            .find(filter, {
                projection: {
                    customer_id: 1,
                    full_name: 1,
                    wallet_address: 1,
                    kyc_status: 1,
                    kyc_verified_date: 1,
                    blockchain_registered: 1,
                    identity_revoked: 1
                }
            })
            .sort({ customer_id: 1 })
            .skip((page - 1) * pageSize)
            .limit(pageSize)
            .toArray();

        res.json({
            success: true,
            total,
            page,
            pageSize,
            customers: customers.map(sanitizeCustomer)
        });

    } catch (error) {
        console.error("Customer list error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load customers"
        });
    }
});

// ===============================
// MODULE 02 - KYC VERIFICATION (Bank Portal)
// ===============================
// A bank officer approves or rejects a customer's KYC. Rejection
// requires a reason. Every decision is stored on the customer record
// (status, date, officer, reason) plus an append-only kyc_history
// list, and written to audit_logs.
//
// Once a customer's identity is registered on the blockchain the KYC
// decision is locked here — undoing it would need on-chain revocation,
// which is handled by the Revocation module instead.

app.post("/api/kyc/review", async (req, res) => {
    try {
        const { customerId, decision, reason, officerId, officerName } = req.body;

        if (!customerId || !["Approve", "Reject"].includes(decision)) {
            return res.status(400).json({
                success: false,
                message: "Customer ID and a valid decision (Approve or Reject) are required"
            });
        }

        const cleanReason = (reason || "").trim();

        if (decision === "Reject" && !cleanReason) {
            return res.status(400).json({
                success: false,
                message: "A rejection reason is required"
            });
        }

        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        if (customer.blockchain_registered) {
            return res.status(409).json({
                success: false,
                message: "This customer is already registered on the blockchain. The KYC decision is locked — use Revocation instead."
            });
        }

        const newStatus = decision === "Approve" ? "Verified" : "Rejected";

        if (customer.kyc_status === newStatus) {
            return res.status(409).json({
                success: false,
                message: `KYC is already ${newStatus}`
            });
        }

        const now = new Date().toISOString();
        const reviewer = officerName
            ? `${officerName} (${officerId || "UNKNOWN"})`
            : (officerId || "UNKNOWN");

        const historyEntry = {
            action: decision === "Approve" ? "KYC_APPROVED" : "KYC_REJECTED",
            status: newStatus,
            reason: decision === "Reject" ? cleanReason : null,
            officer_id: officerId || "UNKNOWN",
            officer_name: officerName || null,
            timestamp: now
        };

        await db.collection("kyc").updateOne(
            { customer_id: customerId },
            {
                $set: {
                    kyc_status: newStatus,
                    kyc_reviewed_date: now,
                    kyc_reviewed_by: reviewer,
                    kyc_verified_date: decision === "Approve" ? now : null,
                    verified_by: decision === "Approve" ? reviewer : null,
                    rejection_reason: decision === "Reject" ? cleanReason : null
                },
                $push: { kyc_history: historyEntry }
            }
        );

        await logAudit({
            actorType: "BANK",
            actorId: officerId || "UNKNOWN",
            customerId,
            action: historyEntry.action,
            status: "SUCCESS",
            description: decision === "Approve"
                ? `KYC approved for ${customerId}`
                : `KYC rejected for ${customerId}: ${cleanReason}`
        });

        const updated = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        res.json({
            success: true,
            message: `KYC ${newStatus.toLowerCase()} successfully`,
            customer: sanitizeCustomer(updated)
        });

    } catch (error) {
        console.error("KYC review error:", error);
        res.status(500).json({
            success: false,
            message: "KYC review failed",
            error: error.message
        });
    }
});

// ===============================
// MODULE 05 - BLOCKCHAIN IDENTITY (Bank Portal)
// ===============================

// Single source of truth for the contract: the frontend loads the
// address AND the ABI from here (the ABI comes from the compiled
// Hardhat artifact), so nothing has to be hand-copied into the UI.
app.get("/api/config", (req, res) => {
    res.json({
        success: true,
        contractAddress: (process.env.CONTRACT_ADDRESS || "").trim(),
        chainId: 1337,
        abi: artifact.abi
    });
});

// Compare what MongoDB says about a customer with what the smart
// contract actually holds for that customer's wallet (read-only).
app.get("/api/blockchain/identity/:customerId", async (req, res) => {
    try {
        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: req.params.customerId
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        if (
            !customer.wallet_address ||
            !ethers.utils.isAddress(customer.wallet_address)
        ) {
            return res.status(400).json({
                success: false,
                message: "Customer has no valid wallet address"
            });
        }

        let identity;

        try {
            identity = await registry.getIdentity(customer.wallet_address);
        } catch (chainError) {
            console.error("Blockchain read error:", chainError);
            return res.status(502).json({
                success: false,
                message: "Unable to read from the blockchain. Check that Ganache is running and CONTRACT_ADDRESS in .env points to a deployed IdentityRegistry."
            });
        }

        const onChainHash = identity[0];
        const registered = identity[1];
        const revoked = identity[2];
        const registeredAt = identity[3];

        const documentHashMatches =
            !!customer.document_hash &&
            onChainHash.toLowerCase() === customer.document_hash.toLowerCase();

        const dbRegistered = !!customer.blockchain_registered;

        res.json({
            success: true,
            contractAddress: (process.env.CONTRACT_ADDRESS || "").trim(),
            customer: {
                customer_id: customer.customer_id,
                full_name: customer.full_name,
                wallet_address: customer.wallet_address,
                document_hash: customer.document_hash,
                kyc_status: customer.kyc_status
            },
            onChain: {
                registered,
                revoked,
                documentHash: onChainHash,
                registeredAt: registeredAt.toString()
            },
            database: {
                registered: dbRegistered,
                transaction_hash: customer.transaction_hash || null,
                block_number: customer.block_number || null
            },
            documentHashMatches,
            inSync: dbRegistered === registered
        });

    } catch (error) {
        console.error("Blockchain identity error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load blockchain identity",
            error: error.message
        });
    }
});

// Make MongoDB's registration flag follow the blockchain. The chain is
// re-read here on the server — nothing is trusted from the client.
app.post("/api/blockchain/sync", async (req, res) => {
    try {
        const { customerId, officerId } = req.body;

        if (!customerId) {
            return res.status(400).json({
                success: false,
                message: "Customer ID is required"
            });
        }

        const db = getDB();

        const customer = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!customer || !ethers.utils.isAddress(customer.wallet_address || "")) {
            return res.status(404).json({
                success: false,
                message: "Customer or wallet address not found"
            });
        }

        const identity = await registry.getIdentity(customer.wallet_address);
        const registered = identity[1];

        if (registered) {
            await db.collection("kyc").updateOne(
                { customer_id: customerId },
                { $set: { blockchain_registered: true } }
            );
        } else {
            await db.collection("kyc").updateOne(
                { customer_id: customerId },
                {
                    $set: { blockchain_registered: false },
                    $unset: { transaction_hash: "", block_number: "" }
                }
            );
        }

        await logAudit({
            actorType: "BANK",
            actorId: officerId || "UNKNOWN",
            customerId,
            action: "SYNC_FROM_BLOCKCHAIN",
            status: "SUCCESS",
            description: `Database registration flag set to ${registered} to match the blockchain`
        });

        res.json({ success: true, registered });

    } catch (error) {
        console.error("Blockchain sync error:", error);
        res.status(500).json({
            success: false,
            message: "Sync failed",
            error: error.message
        });
    }
});

const PORT = 5000;

connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Backend server running on http://localhost:${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Unable to start backend:", error);
    });

module.exports = app;