import { useEffect, useState } from "react";

const API = "http://localhost:5000";

function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? String(value) : d.toLocaleString();
}

function statusClass(status) {
  if (status === "Verified") return "statusBadge statusGood";
  if (status === "Rejected") return "statusBadge statusBad";
  return "statusBadge statusWarn";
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

function CustomerKyc({ customer }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/register/${encodeURIComponent(customer.customer_id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setData(d.customer);
        else setError(d.message || "Failed to load KYC status");
      })
      .catch(() => setError("Unable to reach the backend. Is server.js running?"))
      .finally(() => setLoading(false));
  }, [customer.customer_id]);

  if (loading) {
    return (
      <section className="content">
        <div className="moduleHeader">
          <span className="tag">MODULE 02</span>
          <h2>KYC</h2>
        </div>
        <div className="panel">Loading...</div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="content">
        <div className="moduleHeader">
          <span className="tag">MODULE 02</span>
          <h2>KYC</h2>
        </div>
        <div className="panel">
          <div className="portalLoginError">{error}</div>
        </div>
      </section>
    );
  }

  const history = (data.kyc_history || []).slice().reverse();

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 02</span>
        <h2>KYC</h2>
        <p>
          The current status of your Know Your Customer verification with{" "}
          {data.bank_issuer || "your bank"}.
        </p>
      </div>

      <Section
        tag="STATUS"
        title="Verification Status"
        badge={<span className={statusClass(data.kyc_status)}>{data.kyc_status}</span>}
      >
        <div className="storageGrid">
          <Field label="KYC Status" value={data.kyc_status} />
          <Field label="Submitted" value={fmtDate(data.registration_date)} />
          <Field label="Verification Date" value={fmtDate(data.kyc_verified_date)} />
          <Field label="Verified By" value={data.verified_by} />
          {data.kyc_status === "Rejected" && (
            <Field label="Rejection Reason" value={data.rejection_reason} full />
          )}
        </div>
      </Section>

      <Section tag="HISTORY" title="Verification History">
        {history.length === 0 ? (
          <div className="emptyStorage">No KYC decisions recorded yet.</div>
        ) : (
          <div className="historyList">
            {history.map((h, i) => (
              <div className="historyItem" key={i}>
                <span className={statusClass(h.status)}>{h.status}</span>
                <div>
                  <strong>{fmtDate(h.timestamp)}</strong>
                  {h.reason && <p>Reason: {h.reason}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </section>
  );
}

export default CustomerKyc;