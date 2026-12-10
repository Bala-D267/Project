import { useEffect, useState } from "react";
import { ethers } from "ethers";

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

function BankRevocation({ officer }) {
  const [customerId, setCustomerId] = useState("");
  const [config, setConfig] = useState(null);

  const [customer, setCustomer] = useState(null);
  const [identity, setIdentity] = useState(null);
  const [credential, setCredential] = useState(null);

  const [loading, setLoading] = useState(false);
  const [workingIdentity, setWorkingIdentity] = useState(false);
  const [workingCredential, setWorkingCredential] = useState(false);

  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetch(`${API}/api/config`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setConfig(d);
        else setError("Could not load contract configuration.");
      })
      .catch(() =>
        setError("Unable to reach the backend. Is server.js running?")
      );
  }, []);

  const loadAll = async (id) => {
    const [idRes, credRes] = await Promise.all([
      fetch(`${API}/api/blockchain/identity/${encodeURIComponent(id)}`).then((r) => r.json()),
      fetch(`${API}/api/credential/${encodeURIComponent(id)}`).then((r) => r.json())
    ]);
    return { idRes, credRes };
  };

  const handleLoad = async (e) => {
    e.preventDefault();
    const id = customerId.trim();
    if (!id) return;

    try {
      setLoading(true);
      setError("");
      setNotice("");
      setProgress("");
      setCustomer(null);
      setIdentity(null);
      setCredential(null);

      const { idRes, credRes } = await loadAll(id);

      if (!idRes.success) {
        setError(idRes.message || "Failed to load blockchain identity");
        return;
      }

      setCustomer(idRes.customer);
      setIdentity(idRes.onChain);
      setCredential(credRes.success ? credRes : null);
    } catch (err) {
      console.error(err);
      setError("Unable to reach the backend. Is server.js running?");
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    const { idRes, credRes } = await loadAll(customer.customer_id);
    if (idRes.success) {
      setCustomer(idRes.customer);
      setIdentity(idRes.onChain);
    }
    setCredential(credRes.success ? credRes : null);
  };

  const getContract = async () => {
    if (!window.ethereum) throw new Error("MetaMask is not installed.");
    if (!config) throw new Error("Contract configuration has not loaded from the backend.");

    const provider = new ethers.providers.Web3Provider(window.ethereum);
    await provider.send("eth_requestAccounts", []);

    const network = await provider.getNetwork();
    if (network.chainId !== config.chainId) {
      throw new Error(
        `Wrong network. Switch MetaMask to Ganache (Chain ID ${config.chainId}). Current chain: ${network.chainId}`
      );
    }

    return new ethers.Contract(config.contractAddress, config.abi, provider.getSigner());
  };

  // ------------------------------------------------------------------
  // REVOKE IDENTITY
  // ------------------------------------------------------------------
  const revokeIdentity = async () => {
    try {
      setWorkingIdentity(true);
      setError("");
      setNotice("");

      const contract = await getContract();

      setProgress("Confirm the identity revocation in the MetaMask popup...");
      const tx = await contract.revokeIdentity(customer.wallet_address);

      setProgress("Waiting for Ganache to mine the transaction...");
      const receipt = await tx.wait();

      setProgress("Recording the revocation in MongoDB...");
      const response = await fetch(`${API}/api/blockchain/revoke-identity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customer.customer_id,
          transactionHash: receipt.transactionHash,
          blockNumber: receipt.blockNumber,
          officerId: officer.officer_id
        })
      });

      const result = await response.json();
      await refresh();

      if (!result.success) {
        setError(result.message);
      } else {
        setNotice("Identity revoked on the blockchain.");
      }
    } catch (err) {
      console.error(err);
      if (err.code === 4001 || err.code === "ACTION_REJECTED") {
        setError("Transaction rejected in MetaMask.");
      } else {
        setError(err.reason || err.error?.message || err.message || "Revocation failed.");
      }
    } finally {
      setWorkingIdentity(false);
      setProgress("");
    }
  };

  // ------------------------------------------------------------------
  // REVOKE CREDENTIAL
  // ------------------------------------------------------------------
  const revokeCredentialAction = async () => {
    try {
      setWorkingCredential(true);
      setError("");
      setNotice("");

      const contract = await getContract();

      setProgress("Confirm the credential revocation in the MetaMask popup...");
      const tx = await contract.revokeCredential(customer.wallet_address);

      setProgress("Waiting for Ganache to mine the transaction...");
      const receipt = await tx.wait();

      setProgress("Recording the revocation in MongoDB...");
      const response = await fetch(`${API}/api/blockchain/revoke-credential`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customer.customer_id,
          transactionHash: receipt.transactionHash,
          blockNumber: receipt.blockNumber,
          officerId: officer.officer_id
        })
      });

      const result = await response.json();
      await refresh();

      if (!result.success) {
        setError(result.message);
      } else {
        setNotice("Credential revoked on the blockchain.");
      }
    } catch (err) {
      console.error(err);
      if (err.code === 4001 || err.code === "ACTION_REJECTED") {
        setError("Transaction rejected in MetaMask.");
      } else {
        setError(err.reason || err.error?.message || err.message || "Revocation failed.");
      }
    } finally {
      setWorkingCredential(false);
      setProgress("");
    }
  };

  const credOnChain = credential?.onChain;

  return (
    <section className="content">
      <div className="moduleHeader">
        <span className="tag">MODULE 07</span>
        <h2>Revocation</h2>
        <p>
          Withdraw a customer's on-chain identity or credential. Both actions
          are transactions signed by your MetaMask wallet, and cannot be
          undone by this app — a revoked identity or credential would need a
          fresh registration/issuance to become active again.
        </p>
      </div>

      <div className="panel">
        <form className="formRow" onSubmit={handleLoad}>
          <div className="formGroup">
            <label>Customer ID</label>
            <input
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="CUST_0004"
            />
          </div>

          <button className="primary" type="submit" disabled={loading}>
            {loading ? "Loading..." : "Load Customer"}
          </button>
        </form>

        {error && <div className="portalLoginError">{error}</div>}
        {notice && (
          <div className="successNote" style={{ marginTop: 18 }}>
            {notice}
          </div>
        )}
        {progress && <div className="infoNote">{progress}</div>}
      </div>

      {customer && identity && (
        <>
          <Section
            tag="IDENTITY"
            title="Blockchain Identity"
            badge={
              <span
                className={
                  identity.revoked
                    ? "statusBadge statusBad"
                    : identity.registered
                      ? "statusBadge statusGood"
                      : "statusBadge statusMuted"
                }
              >
                {identity.revoked
                  ? "Revoked"
                  : identity.registered
                    ? "Registered"
                    : "Not registered"}
              </span>
            }
          >
            <div className="storageGrid">
              <Field
                label="Customer"
                value={`${customer.full_name || ""} (${customer.customer_id})`}
              />
              <Field label="Wallet Address" value={customer.wallet_address} mono full />
              <Field
                label="Registered At"
                value={fmtChainTime(identity.registeredAt)}
              />
            </div>

            <div className="decisionBar">
              {!identity.registered ? (
                <p className="decisionHint">
                  This identity is not registered on the blockchain — there is
                  nothing to revoke.
                </p>
              ) : identity.revoked ? (
                <p className="decisionHint">
                  This identity has already been revoked.
                </p>
              ) : (
                <button
                  className="primary dangerButton"
                  onClick={revokeIdentity}
                  disabled={workingIdentity || workingCredential}
                >
                  {workingIdentity ? "Waiting..." : "Revoke Identity"}
                </button>
              )}
            </div>
          </Section>

          <Section
            tag="CREDENTIAL"
            title="Blockchain Credential"
            badge={
              credOnChain && (
                <span
                  className={
                    credOnChain.active ? "statusBadge statusGood" : "statusBadge statusBad"
                  }
                >
                  {credOnChain.active ? "Active" : "Revoked"}
                </span>
              )
            }
          >
            {credOnChain ? (
              <>
                <div className="storageGrid">
                  <Field
                    label="Credential Hash (on-chain)"
                    value={credOnChain.credentialHash}
                    mono
                    full
                  />
                  <Field
                    label="Anchored At"
                    value={fmtChainTime(credOnChain.issuedAt)}
                  />
                </div>

                <div className="decisionBar">
                  {!credOnChain.active ? (
                    <p className="decisionHint">
                      This credential has already been revoked.
                    </p>
                  ) : (
                    <button
                      className="primary dangerButton"
                      onClick={revokeCredentialAction}
                      disabled={workingIdentity || workingCredential}
                    >
                      {workingCredential ? "Waiting..." : "Revoke Credential"}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="emptyStorage">
                No credential has been anchored on the blockchain for this
                wallet.
              </div>
            )}
          </Section>
        </>
      )}
    </section>
  );
}

export default BankRevocation;