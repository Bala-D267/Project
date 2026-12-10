import { useEffect, useState } from "react";

const API = "http://localhost:5000";

const TABS = [
  ["", "All"],
  ["pending", "Pending"],
  ["verified", "Verified"],
  ["rejected", "Rejected"]
];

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

function Section({ tag, title, children }) {
  return (
    <div className="storageCard" style={{ marginTop: 18 }}>
      <div className="storageCardHeader">
        <div>
          <span className="tag">{tag}</span>
          <h3>{title}</h3>
        </div>
      </div>
      {children}
    </div>
  );
}

function BankKyc({ officer }) {
  const [tab, setTab] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selected, setSelected] = useState(null);
  const [showAadhaar, setShowAadhaar] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadList = async (searchText, status, pageNum) => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        search: searchText,
        status,
        page: String(pageNum)
      });

      const response = await fetch(`${API}/api/customers?${params}`);
      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Failed to load customers");
        return;
      }

      setCustomers(data.customers);
      setTotal(data.total);
      setPageSize(data.pageSize);
      setPage(data.page);
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList("", "", 1);
  }, []);

  const changeTab = (status) => {
    setTab(status);
    loadList(search, status, 1);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    loadList(search, tab, 1);
  };

  const openReview = async (customerId) => {
    try {
      setError("");
      setNotice("");

      const response = await fetch(`${API}/api/register/${customerId}`);
      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Customer not found");
        return;
      }

      setSelected(data.customer);
      setShowAadhaar(false);
      setRejecting(false);
      setReason("");
    } catch (err) {
      console.error(err);
      setError("Unable to load customer.");
    }
  };

  const backToList = () => {
    setSelected(null);
    setNotice("");
    setError("");
    loadList(search, tab, page);
  };

  const submitDecision = async (decision) => {
    try {
      setSubmitting(true);
      setError("");
      setNotice("");

      const response = await fetch(`${API}/api/kyc/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selected.customer_id,
          decision,
          reason,
          officerId: officer.officer_id,
          officerName: officer.officer_name
        })
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Decision failed");
        return;
      }

      setSelected(data.customer);
      setRejecting(false);
      setReason("");
      setNotice(
        decision === "Approve"
          ? "KYC approved and recorded."
          : "KYC rejected and recorded."
      );
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend.");
    } finally {
      setSubmitting(false);
    }
  };

  const totalPages = Math.max(Math.ceil(total / pageSize), 1);

  // ------------------------------------------------------------------
  // REVIEW VIEW
  // ------------------------------------------------------------------
  if (selected) {
    const c = selected;
    const locked = !!c.blockchain_registered;
    const history = (c.kyc_history || []).slice().reverse();

    const aadhaar = c.aadhaar_number
      ? showAadhaar
        ? String(c.aadhaar_number).replace(/(\d{4})(?=\d)/g, "$1 ")
        : `XXXX XXXX ${String(c.aadhaar_number).slice(-4)}`
      : null;

    return (
      <section className="content">
        <button className="backLink" onClick={backToList}>
          ← Back to KYC list
        </button>

        <div className="moduleHeader">
          <span className="tag">KYC REVIEW</span>
          <h2>{c.full_name || c.customer_id}</h2>
          <p>
            {c.customer_id} ·{" "}
            <span className={statusClass(c.kyc_status)}>{c.kyc_status}</span>
          </p>
        </div>

        {notice && <div className="successNote">{notice}</div>}
        {error && <div className="portalLoginError">{error}</div>}

        <Section tag="APPLICANT" title="Applicant Details">
          <div className="storageGrid">
            <Field label="Customer ID" value={c.customer_id} />
            <Field label="Full Name" value={c.full_name} />
            <Field label="Date of Birth" value={c.date_of_birth} />
            <Field label="Phone" value={c.phone} />
            <Field label="Email" value={c.email} />
            <Field
              label="Annual Income"
              value={
                c.annual_income
                  ? `₹ ${Number(c.annual_income).toLocaleString("en-IN")}`
                  : null
              }
            />
            <Field label="Address" value={c.address} full />
          </div>
        </Section>

        <Section tag="IDENTITY" title="Identity Documents">
          <div className="storageGrid">
            <div>
              <label>Aadhaar Number</label>
              <strong className="mono">{aadhaar || "—"}</strong>
              {c.aadhaar_number && (
                <button
                  className="linkButton"
                  onClick={() => setShowAadhaar(!showAadhaar)}
                >
                  {showAadhaar ? "Hide" : "Show"}
                </button>
              )}
            </div>
            <Field label="PAN Number" value={c.pan_number} mono />
            <Field label="Document Hash" value={c.document_hash} mono full />
            <Field label="Wallet Address" value={c.wallet_address} mono full />
          </div>
        </Section>

        <Section tag="STATUS" title="Verification Status">
          <div className="storageGrid">
            <Field label="KYC Status" value={c.kyc_status} />
            <Field label="Verification Date" value={fmtDate(c.kyc_verified_date)} />
            <Field label="Verified By" value={c.verified_by} />
            <Field label="Last Reviewed" value={fmtDate(c.kyc_reviewed_date)} />
            <Field label="Rejection Reason" value={c.rejection_reason} full />
          </div>
        </Section>

        <Section tag="DECISION" title="KYC Decision">
          <div className="decisionBar">
            {locked ? (
              <p className="decisionHint">
                This customer is already registered on the blockchain, so the
                KYC decision is locked. Use the Revocation module to withdraw
                an identity.
              </p>
            ) : rejecting ? (
              <div className="rejectBox">
                <label>Rejection reason (required)</label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Aadhaar and PAN details do not match"
                  rows={3}
                />
                <div className="decisionButtons">
                  <button
                    className="primary dangerButton"
                    disabled={submitting || !reason.trim()}
                    onClick={() => submitDecision("Reject")}
                  >
                    {submitting ? "Saving..." : "Confirm Rejection"}
                  </button>
                  <button
                    className="primary secondaryButton"
                    disabled={submitting}
                    onClick={() => {
                      setRejecting(false);
                      setReason("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="decisionButtons">
                {c.kyc_status !== "Verified" && (
                  <button
                    className="primary approveButton"
                    disabled={submitting}
                    onClick={() => submitDecision("Approve")}
                  >
                    {submitting ? "Saving..." : "✓ Approve KYC"}
                  </button>
                )}
                {c.kyc_status !== "Rejected" && (
                  <button
                    className="primary dangerButton"
                    disabled={submitting}
                    onClick={() => setRejecting(true)}
                  >
                    ✕ Reject KYC
                  </button>
                )}
              </div>
            )}
          </div>
        </Section>

        <Section tag="HISTORY" title="Review History">
          {history.length === 0 ? (
            <div className="emptyStorage">No KYC decisions recorded yet.</div>
          ) : (
            <div className="historyList">
              {history.map((h, i) => (
                <div className="historyItem" key={i}>
                  <span className={statusClass(h.status)}>{h.status}</span>
                  <div>
                    <strong>
                      {h.officer_name || h.officer_id} · {fmtDate(h.timestamp)}
                    </strong>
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

  // ------------------------------------------------------------------
  // LIST VIEW
  // ------------------------------------------------------------------
  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 02</span>
        <h2>KYC Verification</h2>
        <p>
          Review customer KYC submissions and approve or reject them. Only
          customers with verified KYC can be registered on the blockchain.
        </p>
      </div>

      <div className="panel">
        <div className="tabs">
          {TABS.map(([value, label]) => (
            <button
              key={label}
              className={tab === value ? "tab active" : "tab"}
              onClick={() => changeTab(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <form className="formRow" onSubmit={handleSearch}>
          <div className="formGroup">
            <label>Search</label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="CUST_0001, 0x2D56..., or a name"
            />
          </div>

          <button className="primary" type="submit" disabled={loading}>
            {loading ? "Searching..." : "Search"}
          </button>
        </form>

        {error && <div className="portalLoginError">{error}</div>}

        <div className="tableWrap">
          <table className="dataTable">
            <thead>
              <tr>
                <th>Customer ID</th>
                <th>Name</th>
                <th>KYC Status</th>
                <th>Verified On</th>
                <th>On-chain</th>
              </tr>
            </thead>
            <tbody>
              {customers.length === 0 && !loading && (
                <tr>
                  <td colSpan="5" className="emptyStorage">
                    No customers found.
                  </td>
                </tr>
              )}

              {customers.map((c) => (
                <tr
                  key={c.customer_id}
                  className="clickableRow"
                  onClick={() => openReview(c.customer_id)}
                >
                  <td>{c.customer_id}</td>
                  <td>{c.full_name || "—"}</td>
                  <td>
                    <span className={statusClass(c.kyc_status)}>
                      {c.kyc_status || "—"}
                    </span>
                  </td>
                  <td>{c.kyc_verified_date ? fmtDate(c.kyc_verified_date) : "—"}</td>
                  <td>
                    <span
                      className={
                        c.blockchain_registered
                          ? "statusBadge statusGood"
                          : "statusBadge statusMuted"
                      }
                    >
                      {c.blockchain_registered ? "Registered" : "Pending"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pager">
          <span>
            {total} customer{total === 1 ? "" : "s"} · Page {page} of{" "}
            {totalPages}
          </span>

          <div>
            <button
              className="primary secondaryButton"
              disabled={page <= 1 || loading}
              onClick={() => loadList(search, tab, page - 1)}
            >
              ← Prev
            </button>{" "}
            <button
              className="primary secondaryButton"
              disabled={page >= totalPages || loading}
              onClick={() => loadList(search, tab, page + 1)}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default BankKyc;