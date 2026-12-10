import { useEffect, useState } from "react";

const API = "http://localhost:5000";

function calcAge(dob) {
  if (!dob) return "—";
  const birth = new Date(dob);
  if (isNaN(birth)) return "—";
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return age;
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
      <div className="storageGrid">{children}</div>
    </div>
  );
}

function BankCustomers() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const loadList = async (searchText, pageNum) => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        search: searchText,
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
    loadList("", 1);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    loadList(search, 1);
  };

  const openProfile = async (customerId) => {
    try {
      setLoadingProfile(true);
      setError("");

      const response = await fetch(`${API}/api/register/${customerId}`);
      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Customer not found");
        return;
      }

      setSelected(data.customer);
    } catch (err) {
      console.error(err);
      setError("Unable to load customer profile.");
    } finally {
      setLoadingProfile(false);
    }
  };

  const totalPages = Math.max(Math.ceil(total / pageSize), 1);

  // ------------------------------------------------------------------
  // PROFILE VIEW
  // ------------------------------------------------------------------
  if (selected) {
    const c = selected;

    return (
      <section className="content">
        <button className="backLink" onClick={() => setSelected(null)}>
          ← Back to customer list
        </button>

        <div className="moduleHeader">
          <span className="tag">CUSTOMER PROFILE</span>
          <h2>{c.full_name || c.customer_id}</h2>
          <p>
            {c.customer_id} ·{" "}
            <span className={c.kyc_status === "Verified" ? "verified" : ""}>
              KYC {c.kyc_status}
            </span>
          </p>
        </div>

        <Section tag="PERSONAL" title="Personal Information">
          <Field label="Customer ID" value={c.customer_id} />
          <Field label="Full Name" value={c.full_name} />
          <Field label="Date of Birth" value={c.date_of_birth} />
          <Field label="Age" value={calcAge(c.date_of_birth)} />
          <Field label="DID" value={c.did} mono full />
        </Section>

        <Section tag="CONTACT" title="Contact Information">
          <Field label="Email" value={c.email} />
          <Field label="Phone" value={c.phone} />
          <Field label="Address" value={c.address} full />
          <Field label="City" value={c.city} />
          <Field label="State" value={c.state} />
          <Field label="Pincode" value={c.pincode} />
          <Field label="Country" value={c.country} />
        </Section>

        <Section tag="PROFESSIONAL" title="Occupation & Income">
          <Field label="Occupation" value={c.occupation} />
          <Field label="Employer" value={c.employer} />
          <Field
            label="Annual Income"
            value={
              c.annual_income
                ? `₹ ${Number(c.annual_income).toLocaleString("en-IN")}`
                : null
            }
          />
        </Section>

        <Section tag="KYC" title="KYC Details">
          <Field label="KYC Status" value={c.kyc_status} />
          <Field label="Registration Date" value={c.registration_date} />
          <Field label="Aadhaar Number" value={c.aadhaar_number} mono />
          <Field label="PAN Number" value={c.pan_number} mono />
          <Field label="Issuing Bank" value={c.bank_issuer} />
        </Section>

        <Section tag="BLOCKCHAIN" title="Blockchain Identity">
          <Field label="Wallet Address" value={c.wallet_address} mono full />
          <Field label="Document Hash" value={c.document_hash} mono full />
          <Field
            label="Blockchain Registration"
            value={c.blockchain_registered ? "✓ Registered" : "Not registered"}
          />
          <Field label="Block Number" value={c.block_number} />
          <Field label="Transaction Hash" value={c.transaction_hash} mono full />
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
        <span className="tag">MODULE 01</span>
        <h2>Customer Management</h2>
        <p>
          Search customers by Customer ID, wallet address or name, and
          open a customer to view their full profile and KYC details.
        </p>
      </div>

      <div className="panel">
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

          {search && (
            <button
              className="primary secondaryButton"
              type="button"
              onClick={() => {
                setSearch("");
                loadList("", 1);
              }}
            >
              Clear
            </button>
          )}
        </form>

        {error && <div className="portalLoginError">{error}</div>}

        <div className="tableWrap">
          <table className="dataTable">
            <thead>
              <tr>
                <th>Customer ID</th>
                <th>Name</th>
                <th>Wallet Address</th>
                <th>KYC</th>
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
                  onClick={() => openProfile(c.customer_id)}
                >
                  <td>{c.customer_id}</td>
                  <td>{c.full_name || "—"}</td>
                  <td className="mono">
                    {c.wallet_address
                      ? `${c.wallet_address.substring(0, 8)}...${c.wallet_address.substring(c.wallet_address.length - 6)}`
                      : "—"}
                  </td>
                  <td>
                    <span
                      className={
                        c.kyc_status === "Verified"
                          ? "statusBadge statusGood"
                          : "statusBadge statusWarn"
                      }
                    >
                      {c.kyc_status || "—"}
                    </span>
                  </td>
                  <td>
                    <span
                      className={
                        c.identity_revoked
                          ? "statusBadge statusBad"
                          : c.blockchain_registered
                            ? "statusBadge statusGood"
                            : "statusBadge statusMuted"
                      }
                    >
                      {c.identity_revoked
                        ? "Revoked"
                        : c.blockchain_registered
                          ? "Registered"
                          : "Pending"}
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
            {loadingProfile ? " · Loading profile..." : ""}
          </span>

          <div>
            <button
              className="primary secondaryButton"
              disabled={page <= 1 || loading}
              onClick={() => loadList(search, page - 1)}
            >
              ← Prev
            </button>{" "}
            <button
              className="primary secondaryButton"
              disabled={page >= totalPages || loading}
              onClick={() => loadList(search, page + 1)}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default BankCustomers;