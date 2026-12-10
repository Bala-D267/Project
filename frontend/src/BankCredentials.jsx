import { useEffect, useState } from "react";
import { ethers } from "ethers";

const API = "http://localhost:5000";

const STATE_INFO = {
  none: ["No credential", "statusBadge statusMuted"],
  pending_anchor: ["Awaiting on-chain anchor", "statusBadge statusWarn"],
  valid: ["Valid", "statusBadge statusGood"],
  expired: ["Expired", "statusBadge statusWarn"],
  revoked: ["Revoked", "statusBadge statusBad"],
  mismatch: ["Hash mismatch", "statusBadge statusBad"],
  tampered: ["Document altered", "statusBadge statusBad"]
};

const STATE_HINT = {
  none: "No credential has been issued for this customer yet.",
  pending_anchor:
    "A credential document exists in the database but its hash is not on the blockchain yet (for example the MetaMask transaction was rejected). Anchor it to finish issuing.",
  valid:
    "This credential is valid: its hash is on the blockchain, it is active, the document is unaltered and it has not expired.",
  expired:
    "This credential has passed its expiry date. Issue a new one to replace it.",
  revoked:
    "This credential was revoked on the blockchain. You can re-issue a fresh one.",
  mismatch:
    "The blockchain holds a different credential hash than the one in the database. Issuing a new credential will replace the on-chain record.",
  tampered:
    "The stored credential document no longer matches its own hash, so it may have been altered. Issue a new credential."
};

function short(hash) {
  if (!hash) return "—";
  return `${hash.substring(0, 10)}...${hash.substring(hash.length - 8)}`;
}

function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? String(value) : d.toLocaleString();
}

function fmtChainTime(seconds) {
  if (!seconds || seconds === "0") return "—";
  const d = new Date(Number(seconds) * 1000);
  return isNaN(d) ? "—" : d.toLocaleString();
}

function tick(ok) {
  return ok ? "✓ Yes" : "✕ No";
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

function BankCredentials({ officer }) {
  const [customerId, setCustomerId] = useState("");
  const [config, setConfig] = useState(null);
  const [data, setData] = useState(null);

  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);

  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [txResult, setTxResult] = useState(null);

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

  const fetchCredential = async (id) => {
    const response = await fetch(
      `${API}/api/credential/${encodeURIComponent(id)}`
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

      const result = await fetchCredential(id);

      if (!result.success) {
        setError(result.message || "Failed to load credential");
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
  // ISSUE (create document) + ANCHOR (MetaMask transaction) + RECORD
  // ------------------------------------------------------------------
  const issueAndAnchor = async () => {
    const c = data.customer;

    try {
      setWorking(true);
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

      // 1. Create (or resume) the off-chain credential
      setProgress("Creating the credential document...");

      const issueResponse = await fetch(`${API}/api/credential/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: c.customer_id,
          officerId: officer.officer_id
        })
      });

      const issued = await issueResponse.json();

      if (!issued.success) {
        setError(issued.message || "Could not create the credential");
        return;
      }

      const credentialHash = issued.credentialHash;

      // 2. MetaMask transaction: storeCredential(wallet, credentialHash)
      const provider = new ethers.providers.Web3Provider(window.ethereum);
      await provider.send("eth_requestAccounts", []);

      const network = await provider.getNetwork();

      if (network.chainId !== config.chainId) {
        setError(
          `Wrong network. Switch MetaMask to Ganache (Chain ID ${config.chainId}). Current chain: ${network.chainId}`
        );
        return;
      }

      const contract = new ethers.Contract(
        config.contractAddress,
        config.abi,
        provider.getSigner()
      );

      setProgress("Confirm the transaction in the MetaMask popup...");

      const tx = await contract.storeCredential(
        c.wallet_address,
        credentialHash
      );

      setProgress(
        `Transaction submitted (${short(tx.hash)}). Waiting for Ganache to mine it...`
      );

      const receipt = await tx.wait();

      // 3. Record the transaction (server re-verifies on-chain)
      setProgress("Recording the transaction in MongoDB...");

      const anchorResponse = await fetch(`${API}/api/credential/anchor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: c.customer_id,
          credentialHash,
          transactionHash: receipt.transactionHash,
          blockNumber: receipt.blockNumber,
          officerId: officer.officer_id
        })
      });

      const anchored = await anchorResponse.json();

      setTxResult({
        transactionHash: receipt.transactionHash,
        blockNumber: receipt.blockNumber
      });

      const fresh = await fetchCredential(c.customer_id);
      if (fresh.success) setData(fresh);

      if (!anchored.success) {
        setError(
          `The blockchain transaction succeeded, but recording it failed: ${anchored.message}`
        );
      } else {
        setNotice("Credential issued and anchored on the blockchain.");
      }
    } catch (err) {
      console.error("Credential error:", err);

      if (err.code === 4001 || err.code === "ACTION_REJECTED") {
        setError(
          "Transaction rejected in MetaMask. The credential document was created but is not on the blockchain yet — use the Anchor button to retry."
        );
      } else {
        setError(
          err.reason ||
            err.error?.message ||
            err.data?.message ||
            err.message ||
            "Credential issuance failed."
        );
      }

      // Show the pending state the failed attempt left behind
      try {
        const fresh = await fetchCredential(c.customer_id);
        if (fresh.success) setData(fresh);
      } catch {
        /* ignore */
      }
    } finally {
      setWorking(false);
      setProgress("");
    }
  };

  // ------------------------------------------------------------------
  // RENDER
  // ------------------------------------------------------------------
  const c = data?.customer;
  const cred = data?.credential;
  const chain = data?.onChain;
  const checks = data?.checks;
  const stateInfo = data ? STATE_INFO[data.state] : null;

  const canAct = data && data.eligible.ok && data.state !== "valid";

  const buttonLabel =
    data?.state === "none"
      ? "Issue Credential"
      : data?.state === "pending_anchor"
        ? "Anchor Credential on Blockchain"
        : "Re-issue Credential";

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 03</span>
        <h2>Credential Management</h2>
        <p>
          Issue a KYC Verifiable Credential for a registered customer. The
          credential document stays in MongoDB; only its SHA-256 fingerprint is
          stored on the blockchain, signed by your MetaMask wallet. Later, any
          bank application can verify the credential against that fingerprint.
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
            {loading ? "Loading..." : "Load Credential"}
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
          <Section
            tag="STATUS"
            title="Credential Status"
            badge={<span className={stateInfo[1]}>{stateInfo[0]}</span>}
          >
            <div className="storageGrid">
              <Field
                label="Customer"
                value={`${c.full_name || ""} (${c.customer_id})`}
              />
              <Field label="KYC Status" value={c.kyc_status} />
              <Field
                label="Identity on Blockchain"
                value={
                  data.identity.revoked
                    ? "✕ Revoked"
                    : data.identity.registered
                      ? "✓ Registered"
                      : "Not registered"
                }
              />
              <Field label="Wallet Address" value={c.wallet_address} mono full />
            </div>
            <div className="decisionBar" style={{ paddingTop: 0 }}>
              <p className="decisionHint">{STATE_HINT[data.state]}</p>
            </div>
          </Section>

          {cred && (
            <Section tag="OFF-CHAIN" title="Credential Document">
              <div className="storageGrid">
                <Field label="Credential Type" value={cred.type} />
                <Field label="Issuer" value={cred.issuer} />
                <Field label="Issued At" value={fmtDate(cred.issuedAt)} />
                <Field
                  label="Expires At"
                  value={cred.expiresAt ? fmtDate(cred.expiresAt) : "No expiry"}
                />
                <Field label="Record Status" value={cred.status} />
                <Field label="Issued By" value={cred.issued_by} />
                <Field
                  label="Credential Hash (SHA-256)"
                  value={cred.credentialHash}
                  mono
                  full
                />
                <Field
                  label="Document Hash"
                  value={cred.documentHash}
                  mono
                  full
                />
              </div>
            </Section>
          )}

          <Section tag="ON-CHAIN" title="Blockchain Record">
            {chain ? (
              <div className="storageGrid">
                <Field
                  label="Credential Hash (on-chain)"
                  value={chain.credentialHash}
                  mono
                  full
                />
                <Field
                  label="On-chain Status"
                  value={chain.active ? "✓ Active" : "✕ Revoked"}
                />
                <Field
                  label="Anchored Timestamp"
                  value={fmtChainTime(chain.issuedAt)}
                />
                {checks && (
                  <>
                    <Field
                      label="Matches Database Credential"
                      value={tick(checks.hashMatchesChain)}
                    />
                    <Field
                      label="Document Unaltered"
                      value={tick(checks.documentIntact)}
                    />
                  </>
                )}
                {cred?.blockchain_transaction_hash && (
                  <>
                    <Field label="Block Number" value={cred.block_number} />
                    <Field
                      label="Transaction Hash"
                      value={cred.blockchain_transaction_hash}
                      mono
                      full
                    />
                  </>
                )}
              </div>
            ) : (
              <div className="emptyStorage">
                Nothing has been anchored on the blockchain for this wallet yet.
              </div>
            )}
          </Section>

          <Section tag="ACTION" title="Issue Credential">
            <div className="decisionBar">
              {data.state === "valid" ? (
                <p className="decisionHint">
                  A valid credential is already in place. To withdraw it, use
                  the Revocation module.
                </p>
              ) : !data.eligible.ok ? (
                <p className="decisionHint">{data.eligible.reason}</p>
              ) : (
                <>
                  <p className="decisionHint" style={{ marginBottom: 16 }}>
                    This creates the credential document, then sends a
                    transaction to the IdentityRegistry contract that stores its
                    hash on-chain. It is signed by your connected MetaMask
                    account. The contract keeps one credential per wallet, so
                    this replaces any previous on-chain credential for this
                    customer.
                  </p>

                  <button
                    className="primary"
                    onClick={issueAndAnchor}
                    disabled={working || !canAct}
                  >
                    {working ? "Waiting..." : buttonLabel}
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

export default BankCredentials;