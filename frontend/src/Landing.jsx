import { useNavigate } from "react-router-dom";
import "./landing.css";

function Landing() {
  const navigate = useNavigate();

  return (
    <div className="landingScreen">
      <div className="landingCard">

        <div className="landingLogo">
          <div className="landingLogoIcon">D</div>
          <div>
            <h2>Decentralized</h2>
            <span>KYC Identity</span>
          </div>
        </div>

        <p className="landingSubtitle">
          Secure, privacy-preserving identity verification for banking
          and financial applications.
        </p>

        <div className="landingButtons">
          <button
            className="landingButton landingBankButton"
            onClick={() => navigate("/bank/login")}
          >
            🏦 Bank Login
          </button>

          <button
            className="landingButton landingCustomerButton"
            onClick={() => navigate("/customer/login")}
          >
            👤 Customer Login
          </button>
        </div>

      </div>
    </div>
  );
}

export default Landing;