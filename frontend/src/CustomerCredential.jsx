import { useEffect, useState } from "react";

const API = "http://localhost:5000";

const STATE_INFO = {
  none: ["No credential", "statusBadge statusMuted"],
  pending_anchor: ["Awaiting bank action", "statusBadge statusWarn"],
  valid: ["Valid", "statusBadge statusGood"],
  expired: ["Expired", "statusBadge statusWarn"],
  revoked: ["Revoked", "statusBadge statusBad"],
  mismatch: ["Awaiting bank action", "statusBadge statusWarn"],
  tampered: ["Needs reissue", "statusBadge statusBad"]
};

const STATE_HINT = {
  none: "Your bank has not issued a digital credential yet. This usually happens shortly after your identity is registered on the blockchain.",
  pending_anchor:
    "A credential has been prepared but is not fully on the blockchain yet. Your bank needs to complete this step.",
  valid:
    "Your credential is valid. You can use it to authenticate for banking access, and other participating institutions can verify it without re-running your KYC.",
  expired:
    "Your credential has passed its expiry date. Contact your bank to have it renewed.",
  revoked:
    "This credential has been revoked by your bank. Contact your bank if you believe this is a mistake.",
  mismatch:
    "There is a mismatch between the credential on record and the blockchain. Contact your bank.",
  tampered:
    "The credential record could not be verified against its own fingerprint. Contact your bank."
};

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

function CustomerCredential({ customer }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/credential/${encodeURIComponent(customer.customer_id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setData(d);
        else setError(d.message || "Failed to load credential");
      })
      .catch(() => setError("Unable to reach the backend. Is server.js running?"))
      .finally(() => setLoading(false));
  }, [customer.customer_id]);

  if (loading) {
    return (
      <section className="content">
        <div className="moduleHeader">
          <span className="tag">MODULE 03</span>
          <h2>Digital Credential</h2>
        </div>
        <div className="panel">Loading...</div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="content">
        <div className="moduleHeader">
          <span className="tag">MODULE 03</span>
          <h2>Digital Credential</h2>
        </div>
        <div className="panel">
          <div className="portalLoginError">{error}</div>
        </div>
      </section>
    );
  }

  const stateInfo = STATE_INFO[data.state] || STATE_INFO.none;
  const cred = data.credential;

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 03</span>
        <h2>Digital Credential</h2>
        <p>
          Your KYC Verifiable Credential. Its fingerprint is anchored on the
          blockchain, so any participating bank or application can check it is
          genuine without seeing your underlying documents.
        </p>
      </div>

      <Section
        tag="STATUS"
        title="Credential Status"
        badge={<span className={stateInfo[1]}>{stateInfo[0]}</span>}
      >
        <div className="decisionBar" style={{ padding: "8px 22px 18px" }}>
          <p className="decisionHint">{STATE_HINT[data.state]}</p>
        </div>
      </Section>

      {cred && (
        <Section tag="CREDENTIAL" title="Credential Details">
          <div className="storageGrid">
            <Field label="Credential Type" value={cred.type} />
            <Field label="Issued By" value={cred.issuer} />
            <Field label="Issued At" value={fmtDate(cred.issuedAt)} />
            <Field
              label="Expires At"
              value={cred.expiresAt ? fmtDate(cred.expiresAt) : "No expiry"}
            />
            <Field
              label="Credential Fingerprint (SHA-256)"
              value={cred.credentialHash}
              mono
              full
            />
          </div>
        </Section>
      )}

      {data.onChain && (
        <Section tag="BLOCKCHAIN" title="On-chain Record">
          <div className="storageGrid">
            <Field
              label="On-chain Status"
              value={data.onChain.active ? "✓ Active" : "✕ Revoked"}
            />
            <Field
              label="Fingerprint on Blockchain"
              value={data.onChain.credentialHash}
              mono
              full
            />
          </div>
        </Section>
      )}
    </section>
  );
}

export default CustomerCredential;