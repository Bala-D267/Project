import { useEffect, useState } from "react";

const API = "http://localhost:5000";

const LABELS = {
  CUSTOMER_LOGIN: "Signed in to the Customer Portal",
  KYC_APPROVED: "KYC approved by the bank",
  KYC_REJECTED: "KYC rejected by the bank",
  REGISTER_CUSTOMER: "Identity registered on the blockchain",
  ISSUE_CREDENTIAL: "Digital credential issued",
  REVOKE_IDENTITY: "Identity revoked",
  REVOKE_CREDENTIAL: "Credential revoked",
  GENERATE_CHALLENGE: "Authentication requested by the bank",
  AUTHENTICATE: "Authentication attempt",
  ACCESS_GRANTED: "Banking access granted",
  ACCESS_DENIED: "Banking access denied",
  SYNC_FROM_BLOCKCHAIN: "Record synchronised with the blockchain"
};

function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? String(value) : d.toLocaleString();
}

function short(value) {
  if (!value) return "—";
  return value.length > 18
    ? `${value.substring(0, 10)}...${value.substring(value.length - 6)}`
    : value;
}

function CustomerHistory({ customer }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/audit?customerId=${encodeURIComponent(customer.customer_id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setLogs(d.logs || []);
        else setError(d.message || "Failed to load your history");
      })
      .catch(() => setError("Unable to reach the backend. Is server.js running?"))
      .finally(() => setLoading(false));
  }, [customer.customer_id]);

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 07</span>
        <h2>History</h2>
        <p>
          A record of everything that has happened on your identity: KYC
          decisions, blockchain registration, credentials, authentication
          attempts and access decisions.
        </p>
      </div>

      <div className="panel">
        {loading && <div>Loading...</div>}
        {error && <div className="portalLoginError">{error}</div>}

        {!loading && !error && (
          <div className="tableWrap" style={{ marginTop: 0 }}>
            <table className="dataTable">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Event</th>
                  <th>Result</th>
                  <th>Blockchain Tx</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 && (
                  <tr>
                    <td colSpan="5" className="emptyStorage">
                      Nothing has happened on your account yet.
                    </td>
                  </tr>
                )}

                {logs.map((l, i) => (
                  <tr key={i}>
                    <td>{fmtDate(l.timestamp)}</td>
                    <td>{LABELS[l.action] || l.action}</td>
                    <td>
                      <span
                        className={
                          l.status === "SUCCESS"
                            ? "statusBadge statusGood"
                            : "statusBadge statusBad"
                        }
                      >
                        {l.status === "SUCCESS" ? "Success" : "Failed"}
                      </span>
                    </td>
                    <td className="mono">{short(l.transaction_hash)}</td>
                    <td>{l.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default CustomerHistory;