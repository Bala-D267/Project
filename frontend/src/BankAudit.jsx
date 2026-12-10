import { useEffect, useState } from "react";

const API = "http://localhost:5000";

function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? String(value) : d.toLocaleString();
}

function short(value, head = 10) {
  if (!value) return "—";
  return value.length > head + 8
    ? `${value.substring(0, head)}...${value.substring(value.length - 6)}`
    : value;
}

function BankAudit() {
  const [customerId, setCustomerId] = useState("");
  const [action, setAction] = useState("");
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (id) => {
    try {
      setLoading(true);
      setError("");

      const params = id ? `?customerId=${encodeURIComponent(id)}` : "";
      const response = await fetch(`${API}/api/audit${params}`);
      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Failed to load audit history");
        return;
      }

      setLogs(data.logs || []);
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load("");
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    load(customerId.trim());
  };

  const actions = [...new Set(logs.map((l) => l.action))].sort();
  const shown = action ? logs.filter((l) => l.action === action) : logs;

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 08</span>
        <h2>Audit History</h2>
        <p>
          A tamper-evident trail of every KYC decision, blockchain transaction,
          credential action, authentication attempt and access decision —
          including the blockchain transaction hash where one exists.
        </p>
      </div>

      <div className="panel">
        <form className="formRow" onSubmit={handleSearch}>
          <div className="formGroup">
            <label>Customer ID (optional)</label>
            <input
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="CUST_0011 — leave empty for everything"
            />
          </div>

          <div className="formGroup">
            <label>Action</label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="selectInput"
            >
              <option value="">All actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <button className="primary" type="submit" disabled={loading}>
            {loading ? "Loading..." : "Search"}
          </button>
        </form>

        {error && <div className="portalLoginError">{error}</div>}

        <div className="tableWrap">
          <table className="dataTable">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Customer</th>
                <th>Action</th>
                <th>Status</th>
                <th>Tx Hash</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && !loading && (
                <tr>
                  <td colSpan="7" className="emptyStorage">
                    No audit entries found.
                  </td>
                </tr>
              )}

              {shown.map((l, i) => (
                <tr key={i}>
                  <td>{fmtDate(l.timestamp)}</td>
                  <td>
                    {l.actor_type} <span className="mono">{short(l.actor_id, 8)}</span>
                  </td>
                  <td>{l.customer_id || "—"}</td>
                  <td>{l.action}</td>
                  <td>
                    <span
                      className={
                        l.status === "SUCCESS"
                          ? "statusBadge statusGood"
                          : "statusBadge statusBad"
                      }
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="mono">{short(l.transaction_hash)}</td>
                  <td>{l.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pager">
          <span>
            Showing {shown.length} of {logs.length} entr{logs.length === 1 ? "y" : "ies"} (latest 200)
          </span>
        </div>
      </div>
    </section>
  );
}

export default BankAudit;