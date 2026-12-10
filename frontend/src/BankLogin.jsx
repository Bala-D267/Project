import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import "./portalLogin.css";

const API = "http://localhost:5000";

function BankLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API}/api/bank/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Login failed");
        return;
      }

      // Lightweight session: no JWT, just the officer object kept for
      // this browser tab. BankApp.jsx will check for this on load and
      // redirect back to /bank/login if it's missing.
      sessionStorage.setItem("bankOfficer", JSON.stringify(data.officer));
      navigate("/bank/dashboard");

    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="portalLoginScreen">
      <form className="portalLoginCard" onSubmit={handleLogin}>
        <span className="portalLoginTag">BANK PORTAL</span>
        <h2>Officer Login</h2>

        <label>Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="officer1@demobank.com"
          required
        />

        <label>Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          required
        />

        {error && <div className="portalLoginError">{error}</div>}

        <button className="portalLoginButton" type="submit" disabled={loading}>
          {loading ? "Logging in..." : "Login"}
        </button>

        <Link className="portalLoginBack" to="/">← Back</Link>
      </form>
    </div>
  );
}

export default BankLogin;