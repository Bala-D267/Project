import { useState } from "react";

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

function BankAuthentication({ officer }) {
  const [customerId, setCustomerId] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [result, setResult] = useState(null);
  const [polling, setPolling] = useState(false);

  const generateChallenge = async (e) => {
    e.preventDefault();
    const id = customerId.trim();
    if (!id) return;

    try {
      setWorking(true);
      setError("");
      setChallenge(null);
      setResult(null);

      const response = await fetch(`${API}/api/auth/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId: id, bankId: officer.bank_id })
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Failed to generate challenge");
        return;
      }

      setChallenge({ customerId: id, ...data });
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setWorking(false);
    }
  };

  // Poll the audit log for the result of this specific customer's
  // authentication, since the actual signing happens on the Customer
  // Portal (possibly a different browser/device).
  const checkResult = async () => {
    try {
      setPolling(true);
      setError("");

      const response = await fetch(
        `${API}/api/audit?customerId=${encodeURIComponent(challenge.customerId)}`
      );
      const data = await response.json();

      if (!data.success) {
        setError("Failed to check result");
        return;
      }

      const latest = (data.logs || []).find((l) => l.action === "AUTHENTICATE");

      if (!latest) {
        setResult({ pending: true });
      } else {
        setResult({
          pending: false,
          status: latest.status,
          description: latest.description,
          timestamp: latest.timestamp
        });
      }
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend.");
    } finally {
      setPolling(false);
    }
  };

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 04</span>
        <h2>Authentication</h2>
        <p>
          Generate a one-time authentication challenge for a customer. The
          customer signs it with their own MetaMask wallet on the Customer
          Portal — their private key never reaches this bank screen or the
          backend.
        </p>
      </div>

      <div className="panel">
        <form className="formRow" onSubmit={generateChallenge}>
          <div className="formGroup">
            <label>Customer ID</label>
            <input
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="CUST_0004"
            />
          </div>

          <button className="primary" type="submit" disabled={working}>
            {working ? "Generating..." : "Generate Challenge"}
          </button>
        </form>

        {error && <div className="portalLoginError">{error}</div>}
      </div>

      {challenge && (
        <div className="storageCard" style={{ marginTop: 18 }}>
          <div className="storageCardHeader">
            <div>
              <span className="tag">CHALLENGE</span>
              <h3>Waiting for Customer Signature</h3>
            </div>
          </div>

          <div className="storageGrid">
            <Field label="Customer" value={challenge.customerId} />
            <Field label="Challenge" value={challenge.challenge} mono full />
          </div>

          <div className="decisionBar">
            <p className="decisionHint" style={{ marginBottom: 16 }}>
              Ask the customer to log in to the Customer Portal and open{" "}
              <strong>Authentication</strong> — this exact challenge will
              appear there automatically for them to sign. Click below to
              check whether they have submitted it yet.
            </p>

            <button
              className="primary secondaryButton"
              onClick={checkResult}
              disabled={polling}
            >
              {polling ? "Checking..." : "Check Result"}
            </button>
          </div>

          {result && (
            <div className="decisionBar" style={{ paddingTop: 0 }}>
              {result.pending ? (
                <div className="infoNote">
                  No submission yet — the customer hasn't signed the
                  challenge.
                </div>
              ) : (
                <div
                  className={
                    result.status === "SUCCESS" ? "successNote" : "portalLoginError"
                  }
                >
                  {result.status === "SUCCESS"
                    ? `Verified — ${result.description}`
                    : `Failed — ${result.description}`}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default BankAuthentication;