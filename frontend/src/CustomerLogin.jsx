import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import "./portalLogin.css";

const API = "http://localhost:5000";

function CustomerLogin() {
  const navigate = useNavigate();
  const [customerId, setCustomerId] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API}/api/customer/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId: customerId.trim(), dateOfBirth })
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.message || "Login failed");
        return;
      }

      // Lightweight session, same pattern as the Bank Portal: no JWT,
      // just the customer object kept for this browser tab.
      sessionStorage.setItem("customerProfile", JSON.stringify(data.customer));
      navigate("/customer/dashboard");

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
        <span className="portalLoginTag">CUSTOMER PORTAL</span>
        <h2>Customer Login</h2>

        <label>Customer ID</label>
        <input
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          placeholder="CUST_0004"
          required
        />

        <label>Date of Birth</label>
        <input
          type="date"
          value={dateOfBirth}
          onChange={(e) => setDateOfBirth(e.target.value)}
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

export default CustomerLogin;