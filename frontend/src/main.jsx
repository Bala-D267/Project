import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
import Landing from './Landing.jsx'
import BankLogin from './BankLogin.jsx'
import BankApp from './BankApp.jsx'
import CustomerLogin from './CustomerLogin.jsx'
import CustomerApp from './CustomerApp.jsx'

// Temporary placeholders — each is replaced by a real component in the
// next steps (CustomerLogin, CustomerApp). Only the import
// line + the matching <Route element={...}> need to change later; the
// route paths themselves stay the same.
function ComingSoon({ label }) {
  return (
    <div style={{ padding: 60, textAlign: "center", fontFamily: "Arial, sans-serif" }}>
      <h2>{label}</h2>
      <p style={{ color: "#64748b" }}>This screen will be added in the next step.</p>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/bank/login" element={<BankLogin />} />
        <Route path="/bank/dashboard/*" element={<BankApp />} />
        <Route path="/customer/login" element={<CustomerLogin />} />
        <Route path="/customer/dashboard/*" element={<CustomerApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)