import { useState } from "react";
import { getSignerForAddress } from "./walletUtils.js";

const API = "http://localhost:5000";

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

function CustomerAuthentication({ customer }) {
  const [checking, setChecking] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const [checked, setChecked] = useState(false);
  const [result, setResult] = useState(null);

  const checkPending = async () => {
    try {
      setChecking(true);
      setError("");
      setResult(null);

      const response = await fetch(
        `${API}/api/auth/pending/${encodeURIComponent(customer.customer_id)}`
      );
      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Failed to check for a pending request");
        return;
      }

      setPending(data.pending);
      setChecked(true);
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setChecking(false);
    }
  };

  const signAndSubmit = async () => {
    try {
      setSigning(true);
      setError("");
      setResult(null);

      const { signer } = await getSignerForAddress(customer.wallet_address);

      // The actual proof-of-possession: MetaMask signs the exact text
      // the bank generated. The private key never leaves the extension.
      const signature = await signer.signMessage(pending.signMessage);

      const response = await fetch(`${API}/api/auth/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customer.customer_id,
          signature
        })
      });

      const data = await response.json();
      setResult(data);
      setPending(null);
    } catch (err) {
      console.error(err);
      if (err.code === 4001 || err.code === "ACTION_REJECTED") {
        setError("Signature request rejected in MetaMask.");
      } else {
        setError(err.message || "Signing failed.");
      }
    } finally {
      setSigning(false);
    }
  };

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 05</span>
        <h2>Authentication</h2>
        <p>
          When your bank requests authentication, you'll see a one-time
          challenge here. Signing it with your wallet proves you control it —
          your private key stays in MetaMask and is never sent anywhere.
        </p>
      </div>

      <div className="panel">
        <button className="primary" onClick={checkPending} disabled={checking}>
          {checking ? "Checking..." : "Check for Authentication Request"}
        </button>

        {error && (
          <div className="portalLoginError" style={{ marginTop: 18 }}>
            {error}
          </div>
        )}

        {checked && !pending && !result && (
          <div className="infoNote" style={{ marginTop: 18 }}>
            No authentication request is waiting for you right now.
          </div>
        )}
      </div>

      {pending && (
        <div className="storageCard" style={{ marginTop: 18 }}>
          <div className="storageCardHeader">
            <div>
              <span className="tag">REQUEST</span>
              <h3>Authentication Request</h3>
            </div>
          </div>

          <div className="storageGrid">
            <Field label="Challenge" value={pending.challenge} mono full />
          </div>

          <div className="decisionBar">
            <p className="decisionHint" style={{ marginBottom: 16 }}>
              Clicking below opens MetaMask and asks you to sign this exact
              message. This does not cost any gas — it is a signature, not a
              transaction.
            </p>

            <button className="primary" onClick={signAndSubmit} disabled={signing}>
              {signing ? "Waiting for MetaMask..." : "Sign & Submit"}
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="storageCard" style={{ marginTop: 18 }}>
          <div className="storageCardHeader">
            <div>
              <span className="tag">RESULT</span>
              <h3>{result.verified ? "Authentication Successful" : "Authentication Failed"}</h3>
            </div>
            <span
              className={
                result.verified ? "statusBadge statusGood" : "statusBadge statusBad"
              }
            >
              {result.verified ? "Verified" : "Failed"}
            </span>
          </div>

          <div className="decisionBar" style={{ paddingTop: 0 }}>
            <p className="decisionHint">{result.message}</p>
          </div>

          {result.checks && (
            <div className="storageGrid">
              <Field
                label="Signature Valid"
                value={result.checks.signatureValid ? "✓ Yes" : "✕ No"}
              />
              <Field
                label="Identity Registered"
                value={result.checks.blockchainRegistered ? "✓ Yes" : "✕ No"}
              />
              <Field
                label="Document Hash Valid"
                value={result.checks.documentHashValid ? "✓ Yes" : "✕ No"}
              />
              <Field
                label="Identity Revoked"
                value={result.checks.revoked ? "✕ Yes" : "✓ No"}
              />
              <Field
                label="Credential Active"
                value={result.checks.credentialActiveOnChain ? "✓ Yes" : "✕ No"}
              />
              <Field
                label="Credential Expired"
                value={result.checks.credentialExpired ? "✕ Yes" : "✓ No"}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default CustomerAuthentication;