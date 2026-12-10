// Reassigns ONE customer to a Ganache account whose private key you
// actually hold (the dataset's own wallet_private_key values were
// blank, so those original addresses can never be used in MetaMask).
//
// Give each test customer their OWN Ganache account — this avoids the
// "one identity per wallet" collision that happens if two customers
// share an address (whichever is registered most recently silently
// overwrites the other's on-chain identity).
//
// Usage:
//   node setTestCustomerWallet.js <CUSTOMER_ID> <WALLET_ADDRESS>
//
// Example:
//   node setTestCustomerWallet.js CUST_0007 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC

const { MongoClient } = require("mongodb");
const { ethers } = require("ethers");

const MONGO_URI = "mongodb://127.0.0.1:27017";
const DB_NAME = "decentralized_kyc";

async function main() {
    const customerId = process.argv[2];
    const walletAddress = process.argv[3];

    if (!customerId || !walletAddress) {
        console.error("Usage: node setTestCustomerWallet.js <CUSTOMER_ID> <WALLET_ADDRESS>");
        process.exit(1);
    }

    if (!ethers.utils.isAddress(walletAddress)) {
        console.error(`"${walletAddress}" is not a valid Ethereum address.`);
        process.exit(1);
    }

    const client = new MongoClient(MONGO_URI);

    try {
        await client.connect();
        const db = client.db(DB_NAME);

        const existing = await db.collection("kyc").findOne({
            customer_id: customerId
        });

        if (!existing) {
            console.error(`No customer found with ID ${customerId}`);
            process.exit(1);
        }

        const clash = await db.collection("kyc").findOne({
            wallet_address: { $regex: new RegExp(`^${walletAddress}$`, "i") },
            customer_id: { $ne: customerId }
        });

        if (clash) {
            console.warn(
                `WARNING: ${clash.customer_id} already uses this wallet address. ` +
                `Registering ${customerId} on it later will overwrite ${clash.customer_id}'s on-chain identity. ` +
                `Pick a different, unused Ganache account instead if you want both to stay valid.`
            );
        }

        await db.collection("kyc").updateOne(
            { customer_id: customerId },
            {
                $set: { wallet_address: walletAddress },
                $unset: { blockchain_registered: "", transaction_hash: "", block_number: "", identity_revoked: "", identity_revoked_at: "", identity_revocation_tx: "" }
            }
        );

        const deleted = await db.collection("credentials").deleteMany({
            customerId
        });

        console.log(`${customerId} now points to: ${walletAddress}`);
        console.log(`Cleared blockchain_registered flag and removed ${deleted.deletedCount} old credential record(s).`);
        console.log("Next: in the Bank Portal, re-register this customer's identity and re-issue their credential.");

    } catch (error) {
        console.error("Failed:", error);
    } finally {
        await client.close();
    }
}

main();