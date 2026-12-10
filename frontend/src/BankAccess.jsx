import { useState } from "react";

const API = "http://localhost:5000";

function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? String(value) : d.toLocaleString();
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

function BankAccess({ officer }) {
  const [customerId, setCustomerId] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");

  const load = async (id) => {
    const response = await fetch(
      `${API}/api/access/latest/${encodeURIComponent(id)}`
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
      setData(null);

      const result = await load(id);

      if (!result.success) {
        setError(result.message || "Failed to load access information");
        return;
      }

      setData(result);
      setReason(
        result.authentication?.status === "Failed"
          ? result.authentication.failure_reason || ""
          : ""
      );
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setLoading(false);
    }
  };

  const decide = async (decision) => {
    try {
      setDeciding(true);
      setError("");
      setNotice("");

      const response = await fetch(`${API}/api/access/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: data.customer.customer_id,
          authenticationId: data.authentication.authentication_id,
          decision,
          reason,
          officerId: officer.officer_id,
          officerName: officer.officer_name
        })
      });

      const result = await response.json();

      if (!result.success) {
        setError(result.message || "Decision failed");
        return;
      }

      const fresh = await load(data.customer.customer_id);
      if (fresh.success) setData(fresh);

      setNotice(
        decision === "Granted"
          ? "Banking access granted."
          : "Banking access denied."
      );
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend.");
    } finally {
      setDeciding(false);
    }
  };

  const auth = data?.authentication;
  const decision = data?.decision;
  const passed = auth?.status === "Verified";

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 06</span>
        <h2>Access Decision</h2>
        <p>
          Review a customer's latest authentication result, then grant or deny
          banking access. Access can only be granted when the signature,
          blockchain identity and credential checks all passed.
        </p>
      </div>

      <div className="panel">
        <form className="formRow" onSubmit={handleLoad}>
          <div className="formGroup">
            <label>Customer ID</label>
            <input
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="CUST_0011"
            />
          </div>

          <button className="primary" type="submit" disabled={loading}>
            {loading ? "Loading..." : "Load Result"}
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
            tag="AUTHENTICATION"
            title="Latest Authentication Result"
            badge={
              auth && (
                <span
                  className={
                    passed ? "statusBadge statusGood" : "statusBadge statusBad"
                  }
                >
                  {auth.status}
                </span>
              )
            }
          >
            {auth ? (
              <div className="storageGrid">
                <Field
                  label="Customer"
                  value={`${data.customer.full_name || ""} (${data.customer.customer_id})`}
                />
                <Field
                  label="Authentication Time"
                  value={fmtDate(auth.verified_at || auth.created_at)}
                />
                <Field label="Wallet Address" value={auth.wallet_address} mono full />
                {!passed && (
                  <Field label="Failure Reason" value={auth.failure_reason} full />
                )}
              </div>
            ) : (
              <div className="emptyStorage">
                No completed authentication for this customer yet. Generate a
                challenge in the Authentication module and ask the customer to
                sign it.
              </div>
            )}

            {data.hasPending && (
              <div className="decisionBar" style={{ paddingTop: 0 }}>
                <div className="infoNote" style={{ marginTop: 0 }}>
                  A newer challenge is still waiting for the customer to sign.
                </div>
              </div>
            )}
          </Section>

          {auth && !decision && (
            <Section tag="DECISION" title="Banking Access Decision">
              <div className="decisionBar">
                <p className="decisionHint" style={{ marginBottom: 16 }}>
                  {passed
                    ? "Authentication passed. You can grant banking access, or deny it with a reason."
                    : "Authentication failed, so access cannot be granted. Record the denial with a reason."}
                </p>

                <div className="rejectBox">
                  <label>Reason (required to deny)</label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Credential has been revoked"
                  />
                </div>

                <div className="decisionButtons">
                  <button
                    className="primary approveButton"
                    disabled={deciding || !passed}
                    onClick={() => decide("Granted")}
                  >
                    {deciding ? "Saving..." : "✓ Grant Access"}
                  </button>
                  <button
                    className="primary dangerButton"
                    disabled={deciding || !reason.trim()}
                    onClick={() => decide("Denied")}
                  >
                    {deciding ? "Saving..." : "✕ Deny Access"}
                  </button>
                </div>
              </div>
            </Section>
          )}

          {decision && (
            <Section
              tag="DECISION"
              title="Decision Recorded"
              badge={
                <span
                  className={
                    decision.decision === "Granted"
                      ? "statusBadge statusGood"
                      : "statusBadge statusBad"
                  }
                >
                  {decision.decision}
                </span>
              }
            >
              <div className="storageGrid">
                <Field
                  label="Decided By"
                  value={
                    decision.officer_name
                      ? `${decision.officer_name} (${decision.officer_id})`
                      : decision.officer_id
                  }
                />
                <Field label="Decided At" value={fmtDate(decision.decided_at)} />
                <Field label="Decision ID" value={decision.decision_id} mono />
                {decision.reason && (
                  <Field label="Reason" value={decision.reason} full />
                )}
              </div>
            </Section>
          )}

          <Section tag="HISTORY" title="Decision History">
            {data.history.length === 0 ? (
              <div className="emptyStorage">No decisions recorded yet.</div>
            ) : (
              <div className="tableWrap" style={{ margin: 0 }}>
                <table className="dataTable">
                  <thead>
                    <tr>
                      <th>Decision ID</th>
                      <th>Decision</th>
                      <th>Reason</th>
                      <th>Officer</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.map((h) => (
                      <tr key={h.decision_id}>
                        <td className="mono">{h.decision_id}</td>
                        <td>
                          <span
                            className={
                              h.decision === "Granted"
                                ? "statusBadge statusGood"
                                : "statusBadge statusBad"
                            }
                          >
                            {h.decision}
                          </span>
                        </td>
                        <td>{h.reason || "—"}</td>
                        <td>{h.officer_name || h.officer_id}</td>
                        <td>{fmtDate(h.decided_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </>
      )}
    </section>
  );
}

export default BankAccess;