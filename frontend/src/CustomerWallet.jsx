import { useEffect, useState } from "react";

const API = "http://localhost:5000";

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

function CustomerWallet({ customer }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/blockchain/identity/${encodeURIComponent(customer.customer_id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setData(d);
        else setError(d.message || "Failed to load your blockchain identity");
      })
      .catch(() => setError("Unable to reach the backend. Is server.js running?"))
      .finally(() => setLoading(false));
  }, [customer.customer_id]);

  if (loading) {
    return (
      <section className="content">
        <div className="moduleHeader">
          <span className="tag">MODULE 04</span>
          <h2>Wallet &amp; Identity</h2>
        </div>
        <div className="panel">Loading...</div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="content">
        <div className="moduleHeader">
          <span className="tag">MODULE 04</span>
          <h2>Wallet &amp; Identity</h2>
        </div>
        <div className="panel">
          <div className="portalLoginError">{error}</div>
        </div>
      </section>
    );
  }

  const chain = data.onChain;

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 04</span>
        <h2>Wallet &amp; Identity</h2>
        <p>
          Your decentralized identity as recorded on the blockchain. Only a
          document fingerprint is stored on-chain — never your personal
          information. Use "Connect MetaMask" above to confirm your wallet
          matches what's on file.
        </p>
      </div>

      {chain.revoked && (
        <div className="warnNote" style={{ background: "#fef2f2", borderColor: "#fecaca" }}>
          <div>
            <strong style={{ color: "#b91c1c" }}>Your identity is revoked.</strong>
            <p style={{ color: "#991b1b" }}>
              Authentication will not succeed while your identity is revoked.
              Contact your bank if you believe this is a mistake.
            </p>
          </div>
        </div>
      )}

      <Section
        tag="BLOCKCHAIN"
        title="Blockchain Identity"
        badge={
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
        }
      >
        <div className="storageGrid">
          <Field label="Wallet Address" value={data.customer.wallet_address} mono full />
          <Field
            label="Document Hash"
            value={chain.registered ? chain.documentHash : null}
            mono
            full
          />
          <Field
            label="Registration Timestamp"
            value={fmtChainTime(chain.registeredAt)}
          />
          <Field
            label="Revocation Status"
            value={chain.revoked ? "✕ Revoked" : "✓ Active"}
          />
        </div>
      </Section>

      <Section tag="RECORD" title="Bank Registration Record">
        <div className="storageGrid">
          <Field label="KYC Status" value={data.customer.kyc_status} />
          <Field label="Block Number" value={data.database.block_number} />
          <Field
            label="Transaction Hash"
            value={data.database.transaction_hash}
            mono
            full
          />
        </div>
      </Section>
    </section>
  );
}

export default CustomerWallet;