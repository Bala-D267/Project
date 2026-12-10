import { useEffect, useState } from "react";
import { ethers } from "ethers";

const API = "http://localhost:5000";

function short(hash) {
  if (!hash) return "—";
  return `${hash.substring(0, 10)}...${hash.substring(hash.length - 8)}`;
}

function fmtChainTime(seconds) {
  if (!seconds || seconds === "0") return "—";
  const d = new Date(Number(seconds) * 1000);
  return isNaN(d) ? "—" : d.toLocaleString();
}

function Field({ label, value, mono, full }) {
  return (
    <div className={full ? "fullWidth" : ""}>
      <label>{label}</label>
      <strong className={mono ? "mono" : ""}>
        {value === null || value === undefined || value === "" ? "—" : value}
      </strong>
    </div>
  );
}

function Section({ tag, title, badge, children }) {
  return (
    <div className="storageCard" style={{ marginTop: 18 }}>
      <div className="storageCardHeader">
        <div>
          <span className="tag">{tag}</span>
          <h3>{title}</h3>
        </div>
        {badge}
      </div>
      {children}
    </div>
  );
}

function BankBlockchain({ officer }) {
  const [customerId, setCustomerId] = useState("");
  const [config, setConfig] = useState(null);
  const [data, setData] = useState(null);

  const [loading, setLoading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [txResult, setTxResult] = useState(null);

  // Contract address + ABI come from the backend (single source of truth)
  useEffect(() => {
    fetch(`${API}/api/config`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setConfig(d);
        else setError("Could not load contract configuration.");
      })
      .catch(() =>
        setError("Unable to reach the backend. Is server.js running?")
      );
  }, []);

  const fetchIdentity = async (id) => {
    const response = await fetch(
      `${API}/api/blockchain/identity/${encodeURIComponent(id)}`
    );
    return response.json();
  };

  const handleLoad = async (e) => {
    e.preventDefault();
    const id = customerId.trim();
    if (!id) return;

    try {
      setLoading(true);
      setError("");
      setNotice("");
      setProgress("");
      setTxResult(null);
      setData(null);

      const result = await fetchIdentity(id);

      if (!result.success) {
        setError(result.message || "Failed to load blockchain identity");
        return;
      }

      setData(result);
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // SYNC DATABASE WITH BLOCKCHAIN
  // ------------------------------------------------------------------
  const syncDatabase = async () => {
    try {
      setSyncing(true);
      setError("");
      setNotice("");

      const response = await fetch(`${API}/api/blockchain/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: data.customer.customer_id,
          officerId: officer.officer_id
        })
      });

      const result = await response.json();

      if (!result.success) {
        setError(result.message || "Sync failed");
        return;
      }

      const fresh = await fetchIdentity(data.customer.customer_id);
      if (fresh.success) setData(fresh);

      setNotice("Database updated to match the blockchain.");
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend.");
    } finally {
      setSyncing(false);
    }
  };

  // ------------------------------------------------------------------
  // REGISTER IDENTITY — signed by the bank officer's MetaMask
  // ------------------------------------------------------------------
  const registerOnChain = async () => {
    const c = data.customer;

    try {
      setRegistering(true);
      setError("");
      setNotice("");
      setTxResult(null);

      if (!window.ethereum) {
        setError("MetaMask is not installed.");
        return;
      }

      if (!config) {
        setError("Contract configuration has not loaded from the backend.");
        return;
      }

      const provider = new ethers.providers.Web3Provider(window.ethereum);
      await provider.send("eth_requestAccounts", []);

      const network = await provider.getNetwork();

      if (network.chainId !== config.chainId) {
        setError(
          `Wrong network. Switch MetaMask to Ganache (Chain ID ${config.chainId}). Current chain: ${network.chainId}`
        );
        return;
      }

      const signer = provider.getSigner();
      const contract = new ethers.Contract(
        config.contractAddress,
        config.abi,
        signer
      );

      setProgress("Confirm the transaction in the MetaMask popup...");

      const tx = await contract.registerIdentity(
        c.wallet_address,
        c.document_hash
      );

      setProgress(
        `Transaction submitted (${short(tx.hash)}). Waiting for Ganache to mine it...`
      );

      const receipt = await tx.wait();

      setProgress("Saving transaction details to MongoDB...");

      const response = await fetch(`${API}/api/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: c.customer_id,
          walletAddress: c.wallet_address,
          transactionHash: receipt.transactionHash,
          blockNumber: receipt.blockNumber,
          officerId: officer.officer_id
        })
      });

      const saved = await response.json();

      setTxResult({
        transactionHash: receipt.transactionHash,
        blockNumber: receipt.blockNumber
      });

      const fresh = await fetchIdentity(c.customer_id);
      if (fresh.success) setData(fresh);

      if (!saved.success) {
        setError(
          `The blockchain transaction succeeded, but saving it to MongoDB failed: ${saved.message}. Use "Sync database with blockchain" to repair the record.`
        );
      } else {
        setNotice("Identity registered on the blockchain successfully.");
      }
    } catch (err) {
      console.error("Registration error:", err);

      if (err.code === 4001 || err.code === "ACTION_REJECTED") {
        setError("Transaction rejected in MetaMask.");
      } else {
        setError(
          err.reason ||
            err.error?.message ||
            err.data?.message ||
            err.message ||
            "Registration failed."
        );
      }
    } finally {
      setRegistering(false);
      setProgress("");
    }
  };

  // ------------------------------------------------------------------
  // RENDER
  // ------------------------------------------------------------------
  const c = data?.customer;
  const chain = data?.onChain;
  const db = data?.database;

  const chainBadge = chain && (
    <span
      className={
        chain.revoked
          ? "statusBadge statusBad"
          : chain.registered
            ? "statusBadge statusGood"
            : "statusBadge statusMuted"
      }
    >
      {chain.revoked
        ? "Revoked"
        : chain.registered
          ? "Registered"
          : "Not registered"}
    </span>
  );

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 05</span>
        <h2>Blockchain Identity</h2>
        <p>
          View a customer's identity as recorded on the blockchain, compare it
          with the database, and register verified customers using your
          MetaMask wallet. Only a document hash is stored on-chain — never
          personal data.
        </p>
      </div>

      <div className="panel">
        <form className="formRow" onSubmit={handleLoad}>
          <div className="formGroup">
            <label>Customer ID</label>
            <input
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="CUST_0004"
            />
          </div>

          <button className="primary" type="submit" disabled={loading}>
            {loading ? "Loading..." : "Load Identity"}
          </button>
        </form>

        {error && <div className="portalLoginError">{error}</div>}
        {notice && (
          <div className="successNote" style={{ marginTop: 18 }}>
            {notice}
          </div>
        )}
      </div>

      {data && (
        <>
          {!data.inSync && (
            <div className="warnNote">
              <div>
                <strong>Database and blockchain disagree.</strong>
                <p>
                  {db.registered
                    ? "MongoDB says this customer is registered, but the blockchain has no identity for this wallet. Ganache may have been reset or the contract redeployed since then."
                    : "The blockchain shows this identity as registered, but MongoDB does not have it marked."}
                </p>
              </div>
              <button
                className="primary secondaryButton"
                onClick={syncDatabase}
                disabled={syncing}
              >
                {syncing ? "Syncing..." : "Sync database with blockchain"}
              </button>
            </div>
          )}

          {chain.revoked && (
            <div className="warnNote" style={{ background: "#fef2f2", borderColor: "#fecaca" }}>
              <div>
                <strong style={{ color: "#b91c1c" }}>This identity is revoked.</strong>
                <p style={{ color: "#991b1b" }}>
                  Authentication for this customer will fail while revoked.
                  The wallet and document hash are still on record, but the
                  bank has flagged this identity as no longer trusted. Use
                  Re-register below only to reinstate a customer.
                </p>
              </div>
            </div>
          )}

          <Section
            tag="ON-CHAIN"
            title="Blockchain Record"
            badge={chainBadge}
          >
            <div className="storageGrid">
              <Field label="Customer" value={`${c.full_name || ""} (${c.customer_id})`} />
              <Field
                label="Registration Timestamp"
                value={fmtChainTime(chain.registeredAt)}
              />
              <Field label="Wallet Address" value={c.wallet_address} mono full />
              <Field
                label="Document Hash (on-chain)"
                value={
                  chain.registered ? chain.documentHash : null
                }
                mono
                full
              />
              <Field
                label="Revocation Status"
                value={chain.revoked ? "✕ Revoked" : "✓ Active"}
              />
              <Field
                label="Matches Database Hash"
                value={
                  chain.registered
                    ? data.documentHashMatches
                      ? "✓ Match"
                      : "✕ Mismatch"
                    : null
                }
              />
              <Field
                label="Contract"
                value={data.contractAddress}
                mono
                full
              />
            </div>
          </Section>

          <Section tag="OFF-CHAIN" title="Database Record">
            <div className="storageGrid">
              <Field label="KYC Status" value={c.kyc_status} />
              <Field
                label="Registered (database)"
                value={db.registered ? "✓ Yes" : "No"}
              />
              <Field label="Block Number" value={db.block_number} />
              <Field
                label="Transaction Hash"
                value={db.transaction_hash}
                mono
                full
              />
            </div>
          </Section>

          <Section tag="ACTION" title="Register Identity">
            <div className="decisionBar">
              {chain.registered && !chain.revoked ? (
                <p className="decisionHint">
                  This identity is already registered on the blockchain. No
                  action needed.
                </p>
              ) : c.kyc_status !== "Verified" ? (
                <p className="decisionHint">
                  KYC must be approved before this customer can be registered
                  on the blockchain. Use the KYC Verification module first.
                </p>
              ) : chain.revoked ? (
                <>
                  <p className="decisionHint" style={{ marginBottom: 16 }}>
                    This identity was revoked on the blockchain. Registering it
                    again submits a fresh registerIdentity transaction, which
                    the contract treats as a new record — this clears the
                    revoked flag and restores the identity as active. Only do
                    this if the bank has decided to reinstate the customer.
                  </p>

                  <button
                    className="primary"
                    onClick={registerOnChain}
                    disabled={registering}
                  >
                    {registering ? "Waiting..." : "Re-register Identity (Restore)"}
                  </button>
                </>
              ) : (
                <>
                  <p className="decisionHint" style={{ marginBottom: 16 }}>
                    This sends a transaction to the IdentityRegistry contract.
                    It is signed by your connected MetaMask account (the bank
                    officer's wallet), and stores the customer's wallet and
                    document hash on-chain.
                  </p>

                  <button
                    className="primary"
                    onClick={registerOnChain}
                    disabled={registering}
                  >
                    {registering
                      ? "Waiting..."
                      : "Register Identity on Blockchain"}
                  </button>
                </>
              )}

              {progress && <div className="infoNote">{progress}</div>}
            </div>

            {txResult && (
              <div className="hashBox">
                <label>Transaction Hash</label>
                <div className="mono">{txResult.transactionHash}</div>
                <label style={{ marginTop: 12 }}>Block Number</label>
                <div>{txResult.blockNumber}</div>
              </div>
            )}
          </Section>
        </>
      )}
    </section>
  );
}

export default BankBlockchain;