import { useState } from "react";
import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate
} from "react-router-dom";
import { getSignerForAddress } from "./walletUtils.js";
import "./App.css";
import "./dashboard.css";
import CustomerKyc from "./CustomerKyc.jsx";
import CustomerCredential from "./CustomerCredential.jsx";
import CustomerWallet from "./CustomerWallet.jsx";
import CustomerAuthentication from "./CustomerAuthentication.jsx";
import CustomerAccess from "./CustomerAccess.jsx";
import CustomerHistory from "./CustomerHistory.jsx";

const menu = [
  { path: "", label: "Dashboard", num: "00" },
  { path: "profile", label: "Profile", num: "01" },
  { path: "kyc", label: "KYC", num: "02" },
  { path: "credential", label: "Digital Credential", num: "03" },
  { path: "wallet", label: "Wallet & Identity", num: "04" },
  { path: "authentication", label: "Authentication", num: "05" },
  { path: "access", label: "Banking Access", num: "06" },
  { path: "history", label: "History", num: "07" }
];

function ComingSoon({ label }) {
  return (
    <section className="content">
      <div className="comingSoon">
        <div className="comingIcon">◈</div>
        <h2>{label}</h2>
        <p>This module will be built in an upcoming step.</p>
      </div>
    </section>
  );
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

function CustomerOverview({ customer }) {
  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">CUSTOMER PORTAL</span>
        <h2>Welcome, {customer.full_name || customer.customer_id}</h2>
        <p>
          Use the menu on the left to view your profile, KYC status, digital
          credential, and to authenticate for banking access.
        </p>
      </div>

      <div className="panel">
        <div className="customerBox" style={{ marginTop: 0 }}>
          <div><label>Customer ID</label><strong>{customer.customer_id}</strong></div>
          <div>
            <label>KYC Status</label>
            <strong className={customer.kyc_status === "Verified" ? "verified" : ""}>
              {customer.kyc_status}
            </strong>
          </div>
          <div><label>Registered Wallet</label><strong className="mono">{customer.wallet_address || "—"}</strong></div>
        </div>
      </div>
    </section>
  );
}

function CustomerProfile({ customer }) {
  const c = customer;

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 01</span>
        <h2>Profile</h2>
        <p>Your personal, contact and professional information on file.</p>
      </div>

      <Section tag="PERSONAL" title="Personal Information">
        <Field label="Customer ID" value={c.customer_id} />
        <Field label="Full Name" value={c.full_name} />
        <Field label="Date of Birth" value={c.date_of_birth} />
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
    </section>
  );
}

function CustomerApp() {
  const navigate = useNavigate();
  const location = useLocation();

  const [wallet, setWallet] = useState("");
  const [message, setMessage] = useState("");

  // ---- Session guard (lightweight, sessionStorage based) ----
  const stored = sessionStorage.getItem("customerProfile");
  const customer = stored ? JSON.parse(stored) : null;

  if (!stored) {
    return <Navigate to="/customer/login" replace />;
  }

  const current =
    menu.find(
      (m) =>
        m.path &&
        location.pathname.startsWith(`/customer/dashboard/${m.path}`)
    ) || menu[0];

  const logout = () => {
    sessionStorage.removeItem("customerProfile");
    navigate("/customer/login");
  };

  // ---- MetaMask connect ----
  // The customer connects their OWN wallet here — there is no stored
  // private key. This must be the same wallet_address already on file
  // (set when the bank registered this customer's identity) for
  // authentication to succeed later.
  const connectWallet = async () => {
    try {
      if (!customer.wallet_address) {
        setMessage("No registered wallet is on file for this customer.");
        return;
      }

      const { address } = await getSignerForAddress(customer.wallet_address);
      setWallet(address);
      setMessage(`MetaMask connected: ${address}`);
    } catch (error) {
      console.error(error);
      if (error.code === 4001) {
        setMessage("Connection request rejected in MetaMask.");
      } else {
        setMessage(error.message || "Unable to connect MetaMask.");
      }
    }
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <div className="logoIcon">D</div>
          <div>
            <h2>Decentralized</h2>
            <span>Customer Portal</span>
          </div>
        </div>

        <div className="network">
          <span className="dot"></span>
          Ganache Network
        </div>

        <nav>
          {menu.map((item) => (
            <NavLink
              key={item.num}
              to={
                item.path
                  ? `/customer/dashboard/${item.path}`
                  : "/customer/dashboard"
              }
              end={!item.path}
              className={({ isActive }) =>
                isActive ? "menu active" : "menu"
              }
            >
              <span className="menuNumber">{item.num}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebarBottom">
          <p>{customer.full_name || customer.customer_id}</p>
          <small>{customer.customer_id}</small>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>{current.label}</h1>
            <p>{customer.customer_id}</p>
          </div>

          <div className="topbarActions">
            <button className="walletButton" onClick={connectWallet}>
              <span>●</span>
              {wallet
                ? `${wallet.substring(0, 6)}...${wallet.substring(wallet.length - 4)}`
                : "Connect MetaMask"}
            </button>

            <button className="logoutButton" onClick={logout}>
              Logout
            </button>
          </div>
        </header>

        {message && <div className="message">{message}</div>}

        <Routes>
          <Route index element={<CustomerOverview customer={customer} />} />
          <Route path="profile" element={<CustomerProfile customer={customer} />} />
          <Route path="kyc" element={<CustomerKyc customer={customer} />} />
          <Route path="credential" element={<CustomerCredential customer={customer} />} />
          <Route path="wallet" element={<CustomerWallet customer={customer} />} />
          <Route path="authentication" element={<CustomerAuthentication customer={customer} />} />
          <Route path="access" element={<CustomerAccess customer={customer} />} />
          <Route path="history" element={<CustomerHistory customer={customer} />} />
          {menu
            .filter((m) => m.path && m.path !== "profile" && m.path !== "kyc" && m.path !== "credential" && m.path !== "wallet" && m.path !== "authentication" && m.path !== "access" && m.path !== "history")
            .map((m) => (
              <Route
                key={m.path}
                path={m.path}
                element={<ComingSoon label={m.label} />}
              />
            ))}
          <Route path="*" element={<Navigate to="/customer/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default CustomerApp;