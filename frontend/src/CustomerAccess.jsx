import { useEffect, useState } from "react";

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

function CustomerAccess({ customer }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = () => {
    setLoading(true);
    setError("");

    fetch(`${API}/api/access/customer/${encodeURIComponent(customer.customer_id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setData(d);
        else setError(d.message || "Failed to load your access status");
      })
      .catch(() => setError("Unable to reach the backend. Is server.js running?"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [customer.customer_id]);

  const auth = data?.authentication;
  const decision = data?.decision;

  // Work out what to tell the customer
  let badge = ["No request", "statusBadge statusMuted"];
  let noteClass = "infoNote";
  let title = "No authentication yet";
  let text =
    "Your bank has not asked you to authenticate yet. When it does, open the Authentication page and sign the request with your wallet.";

  if (auth) {
    if (auth.status === "Pending") {
      badge = ["Action needed", "statusBadge statusWarn"];
      title = "Authentication requested";
      text =
        "Your bank has requested authentication. Open the Authentication page and sign the challenge with your wallet.";
    } else if (decision && decision.decision === "Granted") {
      badge = ["Granted", "statusBadge statusGood"];
      noteClass = "successNote";
      title = "Banking access granted";
      text =
        "You authenticated successfully and your bank has approved access to its banking application.";
    } else if (decision && decision.decision === "Denied") {
      badge = ["Denied", "statusBadge statusBad"];
      noteClass = "portalLoginError";
      title = "Banking access denied";
      text = decision.reason
        ? `Reason: ${decision.reason}`
        : "Your bank has denied access.";
    } else if (auth.status === "Verified") {
      badge = ["Awaiting bank", "statusBadge statusWarn"];
      title = "Authenticated — awaiting the bank's decision";
      text =
        "Your identity and credential were verified. Your bank still needs to confirm access.";
    } else {
      badge = ["Failed", "statusBadge statusBad"];
      noteClass = "portalLoginError";
      title = "Authentication failed";
      text = auth.failure_reason
        ? `Reason: ${auth.failure_reason}. Your bank will review this attempt.`
        : "Your bank will review this attempt.";
    }
  }

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 06</span>
        <h2>Banking Access</h2>
        <p>
          Whether your bank has granted you access after authentication. Access
          is decided by the bank once your signature, identity and credential
          have been verified.
        </p>
      </div>

      <div className="panel">
        <button className="primary secondaryButton" onClick={load} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh Status"}
        </button>
        {error && (
          <div className="portalLoginError" style={{ marginTop: 18 }}>
            {error}
          </div>
        )}
      </div>

      {data && (
        <>
          <Section
            tag="CURRENT STATUS"
            title="Banking Access"
            badge={<span className={badge[1]}>{badge[0]}</span>}
          >
            <div className="decisionBar">
              <div className={noteClass} style={{ marginTop: 0 }}>
                <strong>{title}</strong>
                <p style={{ margin: "6px 0 0" }}>{text}</p>
              </div>
            </div>
          </Section>

          {auth && (
            <Section tag="AUTHENTICATION" title="Latest Authentication">
              <div className="storageGrid">
                <Field label="Status" value={auth.status} />
                <Field
                  label="Time"
                  value={fmtDate(auth.verified_at || auth.created_at)}
                />
                {auth.status === "Failed" && (
                  <Field label="Failure Reason" value={auth.failure_reason} full />
                )}
              </div>
            </Section>
          )}

          <Section tag="HISTORY" title="Access Decisions">
            {data.history.length === 0 ? (
              <div className="emptyStorage">No access decisions yet.</div>
            ) : (
              <div className="tableWrap" style={{ margin: 0 }}>
                <table className="dataTable">
                  <thead>
                    <tr>
                      <th>Decision</th>
                      <th>Reason</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.map((h) => (
                      <tr key={h.decision_id}>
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

export default CustomerAccess;