import { useEffect, useState } from "react";
import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate
} from "react-router-dom";
import { ethers } from "ethers";
import "./App.css";
import "./dashboard.css";
import BankCustomers from "./BankCustomers.jsx";
import BankKyc from "./BankKyc.jsx";
import BankBlockchain from "./BankBlockchain.jsx";
import BankCredentials from "./BankCredentials.jsx";
import BankRevocation from "./BankRevocation.jsx";
import BankAuthentication from "./BankAuthentication.jsx";
import BankAccess from "./BankAccess.jsx";
import BankAudit from "./BankAudit.jsx";

const API = "http://localhost:5000";

const menu = [
  { path: "", label: "Dashboard", num: "00" },
  { path: "customers", label: "Customer Management", num: "01" },
  { path: "kyc", label: "KYC Verification", num: "02" },
  { path: "blockchain", label: "Blockchain Identity", num: "03" },
  { path: "credentials", label: "Credential Management", num: "04" },
  { path: "authentication", label: "Authentication", num: "05" },
  { path: "access", label: "Access Decision", num: "06" },
  { path: "revocation", label: "Revocation", num: "07" },
  { path: "audit", label: "Audit History", num: "08" }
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

function StatCard({ icon, value, label, note }) {
  return (
    <div className="card">
      <span className="cardIcon">{icon}</span>
      <h3>{value}</h3>
      <p>{label}</p>
      <small>{note}</small>
    </div>
  );
}

function BankOverview({ officer }) {
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/stats`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setStats(d.stats);
        else setStatsError("Could not load statistics.");
      })
      .catch(() =>
        setStatsError("Unable to reach the backend. Is server.js running?")
      );
  }, []);

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">BANK PORTAL</span>
        <h2>Welcome, {officer.officer_name}</h2>
        <p>
          You are signed in as a bank officer. Use the menu on the left to
          manage customers, verify KYC, register identities on the blockchain,
          issue credentials and run authentication.
        </p>
      </div>

      <div className="panel">
        <div className="customerBox" style={{ marginTop: 0 }}>
          <div><label>Bank</label><strong>{officer.bank_name} ({officer.bank_id})</strong></div>
          <div><label>Branch</label><strong>{officer.branch_name} ({officer.branch_id})</strong></div>
          <div><label>Officer</label><strong>{officer.officer_name}</strong></div>
          <div><label>Officer ID</label><strong>{officer.officer_id}</strong></div>
          <div><label>Role</label><strong>{officer.role}</strong></div>
        </div>
      </div>

      {statsError && (
        <div className="portalLoginError" style={{ marginTop: 18 }}>
          {statsError}
        </div>
      )}

      {stats && (
        <>
          <h3 className="sectionTitle">Customers &amp; KYC</h3>
          <div className="cards">
            <StatCard icon="◈" value={stats.totalCustomers} label="Total Customers" note="Stored off-chain in MongoDB" />
            <StatCard icon="✓" value={stats.kycVerified} label="KYC Verified" note="Approved by a bank officer" />
            <StatCard icon="…" value={stats.kycPending} label="KYC Pending" note="Awaiting review" />
            <StatCard icon="✕" value={stats.kycRejected} label="KYC Rejected" note="Declined with a reason" />
          </div>

          <h3 className="sectionTitle">Blockchain</h3>
          <div className="cards">
            <StatCard icon="⬡" value={stats.onChain} label="Identities Registered" note="Document hash on-chain" />
            <StatCard icon="⊘" value={stats.identitiesRevoked} label="Identities Revoked" note="Flagged as no longer trusted" />
            <StatCard icon="◎" value={stats.credentialsActive} label="Active Credentials" note="Fingerprint anchored on-chain" />
            <StatCard icon="⊗" value={stats.credentialsRevoked} label="Revoked Credentials" note="Withdrawn by the bank" />
          </div>

          <h3 className="sectionTitle">Authentication &amp; Access</h3>
          <div className="cards">
            <StatCard icon="✓" value={stats.authVerified} label="Authentications Passed" note="Signature, identity, credential" />
            <StatCard icon="✕" value={stats.authFailed} label="Authentications Failed" note="Rejected with a reason" />
            <StatCard icon="▲" value={stats.granted} label="Access Granted" note="Banking access approved" />
            <StatCard icon="▼" value={stats.denied} label="Access Denied" note="Banking access refused" />
          </div>
        </>
      )}
    </section>
  );
}

function BankApp() {
  const navigate = useNavigate();
  const location = useLocation();

  const [wallet, setWallet] = useState("");
  const [message, setMessage] = useState("");

  // ---- Session guard (lightweight, sessionStorage based) ----
  const stored = sessionStorage.getItem("bankOfficer");

  if (!stored) {
    return <Navigate to="/bank/login" replace />;
  }

  const officer = JSON.parse(stored);

  const current =
    menu.find(
      (m) =>
        m.path &&
        location.pathname.startsWith(`/bank/dashboard/${m.path}`)
    ) || menu[0];

  const logout = () => {
    sessionStorage.removeItem("bankOfficer");
    navigate("/bank/login");
  };

  // ---- MetaMask connect (bank officer's wallet signs all transactions) ----
  const connectWallet = async () => {
    try {
      if (!window.ethereum) {
        setMessage("MetaMask is not installed.");
        return;
      }

      const provider = new ethers.providers.Web3Provider(window.ethereum);
      await provider.send("eth_requestAccounts", []);

      const network = await provider.getNetwork();

      if (network.chainId !== 1337) {
        setMessage(
          `Wrong network. Connect MetaMask to Ganache (Chain ID 1337). Current chain: ${network.chainId}`
        );
        return;
      }

      const address = await provider.getSigner().getAddress();
      setWallet(address);
      setMessage(`MetaMask connected: ${address}`);
    } catch (error) {
      console.error(error);
      setMessage(error.message || "Unable to connect MetaMask.");
    }
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <div className="logoIcon">D</div>
          <div>
            <h2>Decentralized</h2>
            <span>Bank Portal</span>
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
                  ? `/bank/dashboard/${item.path}`
                  : "/bank/dashboard"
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
          <p>{officer.officer_name}</p>
          <small>
            {officer.officer_id} · {officer.role}
          </small>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>{current.label}</h1>
            <p>
              {officer.bank_name} · {officer.branch_name}
            </p>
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
          <Route index element={<BankOverview officer={officer} />} />
          <Route path="customers" element={<BankCustomers />} />
          <Route path="kyc" element={<BankKyc officer={officer} />} />
          <Route path="blockchain" element={<BankBlockchain officer={officer} />} />
          <Route path="credentials" element={<BankCredentials officer={officer} />} />
          <Route path="authentication" element={<BankAuthentication officer={officer} />} />
          <Route path="access" element={<BankAccess officer={officer} />} />
          <Route path="audit" element={<BankAudit />} />
          <Route path="revocation" element={<BankRevocation officer={officer} />} />
          {menu
            .filter((m) => m.path && m.path !== "customers" && m.path !== "kyc" && m.path !== "blockchain" && m.path !== "credentials" && m.path !== "revocation" && m.path !== "authentication" && m.path !== "access" && m.path !== "audit")
            .map((m) => (
              <Route
                key={m.path}
                path={m.path}
                element={<ComingSoon label={m.label} />}
              />
            ))}
          <Route path="*" element={<Navigate to="/bank/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default BankApp;