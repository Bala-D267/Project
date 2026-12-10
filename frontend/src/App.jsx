import { useState } from "react";
import { ethers } from "ethers";
import "./App.css";

const API = "http://localhost:5000";

const CONTRACT_ADDRESS =
  "0x5FbDB2315678afecb367f032d93F642f64180aa3";

const CONTRACT_ABI = [
  "function registerIdentity(address wallet, bytes32 documentHash) public",
  "function storeCredential(address wallet, bytes32 credentialHash) public",
  "function getIdentity(address wallet) view returns (bytes32, bool, bool, uint256)",
  "function getCredential(address wallet) view returns (bytes32, address, bool, uint256)"
];

function App() {
  const [active, setActive] = useState("00");
  const [wallet, setWallet] = useState("");
  const [customerId, setCustomerId] = useState("CUST_0001");
  const [customer, setCustomer] = useState(null);
  const [message, setMessage] = useState("");

  const [credential, setCredential] = useState(null);
  const [issuing, setIssuing] = useState(false);

  const [offchainData, setOffchainData] = useState(null);
  const [loadingStorage, setLoadingStorage] = useState(false);

  const [challenge, setChallenge] = useState("");
  const [proof, setProof] = useState("");
  const [generatingChallenge, setGeneratingChallenge] = useState(false);
  const [generatingProof, setGeneratingProof] = useState(false);

  const [verification, setVerification] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const [accessDecision, setAccessDecision] = useState(null);

  const [registrationTx, setRegistrationTx] = useState(null);
  const [credentialTx, setCredentialTx] = useState(null);

  // ---------------------------------------------------------
  // CONNECT METAMASK
  // ---------------------------------------------------------

  const connectWallet = async () => {
    try {
      if (!window.ethereum) {
        alert("MetaMask is not installed.");
        return;
      }

      const provider = new ethers.providers.Web3Provider(
        window.ethereum
      );

      await provider.send("eth_requestAccounts", []);

      const network = await provider.getNetwork();

      if (network.chainId !== 1337) {
        setMessage(
          `Wrong network. Please connect MetaMask to Ganache Chain ID 1337. Current chain: ${network.chainId}`
        );
        return;
      }

      const signer = provider.getSigner();
      const address = await signer.getAddress();

      setWallet(address);

      setMessage(
        `MetaMask connected successfully: ${address}`
      );
    } catch (error) {
      console.error(error);
      setMessage(
        error.message || "Unable to connect MetaMask."
      );
    }
  };

  // ---------------------------------------------------------
  // LOAD CUSTOMER
  // ---------------------------------------------------------

  const loadCustomer = async () => {
    try {
      const response = await fetch(
        `${API}/api/register/${customerId}`
      );

      const data = await response.json();

      if (data.success) {
        setCustomer(data.customer);
        setMessage("Customer record loaded successfully.");
      } else {
        setMessage(data.message);
      }
    } catch (error) {
      console.error(error);
      setMessage("Backend connection failed.");
    }
  };

  // ---------------------------------------------------------
  // REGISTER CUSTOMER ON BLOCKCHAIN
  // META MASK TRANSACTION
  // ---------------------------------------------------------

  const registerCustomer = async () => {
    try {
      if (!customer) {
        setMessage("Load the customer first.");
        return;
      }

      if (!window.ethereum) {
        setMessage("MetaMask is not installed.");
        return;
      }

      if (!customer.wallet_address) {
        setMessage("Customer wallet address is missing.");
        return;
      }

      if (!customer.document_hash) {
        setMessage("Customer document hash is missing.");
        return;
      }

      // Connect to MetaMask
      const provider = new ethers.providers.Web3Provider(
        window.ethereum
      );

      await provider.send("eth_requestAccounts", []);

      const network = await provider.getNetwork();

      if (network.chainId !== 1337) {
        setMessage(
          "Please connect MetaMask to the Ganache network (Chain ID 1337)."
        );
        return;
      }

      const signer = provider.getSigner();
      const bankAddress = await signer.getAddress();

      setWallet(bankAddress);

      // Connect to deployed smart contract
      const contract = new ethers.Contract(
        CONTRACT_ADDRESS,
        CONTRACT_ABI,
        signer
      );

      setMessage(
        "Please confirm the identity registration transaction in MetaMask..."
      );

      // -----------------------------------------------------
      // REAL BLOCKCHAIN TRANSACTION
      // -----------------------------------------------------

      const tx = await contract.registerIdentity(
        customer.wallet_address,
        customer.document_hash
      );

      setMessage(
        `Transaction submitted: ${tx.hash}. Waiting for confirmation...`
      );

      // Wait for Ganache to mine
      const receipt = await tx.wait();

      console.log("Identity registration receipt:", receipt);

      const txData = {
        transactionHash: receipt.transactionHash,
        blockNumber: receipt.blockNumber,
        walletAddress: customer.wallet_address
      };

      setRegistrationTx(txData);

      setMessage(
        `Identity registered successfully. Block ${receipt.blockNumber}`
      );

      // -----------------------------------------------------
      // SAVE TRANSACTION INFORMATION IN MONGODB
      // -----------------------------------------------------

      const response = await fetch(
        `${API}/api/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            customerId: customer.customer_id,
            walletAddress: customer.wallet_address,
            transactionHash: receipt.transactionHash,
            blockNumber: receipt.blockNumber,
            blockchainOnly: true
          })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(
          `Blockchain registration succeeded, but MongoDB update failed. Tx: ${receipt.transactionHash}`
        );
        return;
      }

      setMessage(
        `Identity registered successfully. Block: ${receipt.blockNumber} | Tx: ${receipt.transactionHash}`
      );

      setTimeout(() => {
        setActive("02");
      }, 2000);

    } catch (error) {
      console.error("Registration error:", error);

      if (error.code === 4001) {
        setMessage(
          "Transaction rejected in MetaMask."
        );
      } else {
        setMessage(
          error.reason ||
          error.data?.message ||
          error.message ||
          "Registration failed."
        );
      }
    }
  };

  // ---------------------------------------------------------
  // ISSUE CREDENTIAL
  // OFF-CHAIN CREDENTIAL + BLOCKCHAIN HASH
  // ---------------------------------------------------------

  const issueCredential = async () => {
    try {
      setIssuing(true);
      setMessage("");
      setCredentialTx(null);

      if (!window.ethereum) {
        setMessage("MetaMask is not installed.");
        return;
      }

      // Make sure customer is loaded
      let currentCustomer = customer;

      if (!currentCustomer) {
        const customerResponse = await fetch(
          `${API}/api/register/${customerId}`
        );

        const customerData =
          await customerResponse.json();

        if (!customerData.success) {
          setMessage(customerData.message);
          return;
        }

        currentCustomer = customerData.customer;
        setCustomer(currentCustomer);
      }

      if (!currentCustomer.wallet_address) {
        setMessage("Customer wallet address is missing.");
        return;
      }

      // -----------------------------------------------------
      // FIRST CREATE OFF-CHAIN CREDENTIAL
      // -----------------------------------------------------

      const response = await fetch(
        `${API}/api/credential/issue`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            customerId: customerId,
            blockchainOnly: false
          })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message);
        return;
      }

      setCredential(data);

      const credentialHash =
        data.credentialHash;

      if (!credentialHash) {
        setMessage(
          "Credential hash was not returned by the backend."
        );
        return;
      }

      // -----------------------------------------------------
      // CONNECT METAMASK
      // -----------------------------------------------------

      const provider =
        new ethers.providers.Web3Provider(
          window.ethereum
        );

      await provider.send(
        "eth_requestAccounts",
        []
      );

      const network =
        await provider.getNetwork();

      if (network.chainId !== 1337) {
        setMessage(
          "Please connect MetaMask to Ganache (Chain ID 1337)."
        );
        return;
      }

      const signer = provider.getSigner();

      const bankAddress =
        await signer.getAddress();

      setWallet(bankAddress);

      // -----------------------------------------------------
      // CONNECT CONTRACT
      // -----------------------------------------------------

      const contract =
        new ethers.Contract(
          CONTRACT_ADDRESS,
          CONTRACT_ABI,
          signer
        );

      setMessage(
        "Please confirm the credential blockchain transaction in MetaMask..."
      );

      // -----------------------------------------------------
      // REAL BLOCKCHAIN TRANSACTION
      // -----------------------------------------------------

      const tx =
        await contract.storeCredential(
          currentCustomer.wallet_address,
          credentialHash
        );

      setMessage(
        `Credential transaction submitted: ${tx.hash}. Waiting for confirmation...`
      );

      const receipt =
        await tx.wait();

      console.log(
        "Credential transaction receipt:",
        receipt
      );

      const txInfo = {
        transactionHash:
          receipt.transactionHash,
        blockNumber:
          receipt.blockNumber
      };

      setCredentialTx(txInfo);

      // -----------------------------------------------------
      // SAVE BLOCKCHAIN INFORMATION
      // -----------------------------------------------------

      const updateResponse =
        await fetch(
          `${API}/api/credential/issue`,
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json"
            },
            body: JSON.stringify({
              customerId:
                currentCustomer.customer_id,
              blockchainOnly: true,
              transactionHash:
                receipt.transactionHash,
              blockNumber:
                receipt.blockNumber,
              credentialHash:
                credentialHash
            })
          }
        );

      const updateData =
        await updateResponse.json();

      if (
        !updateResponse.ok ||
        !updateData.success
      ) {
        setMessage(
          `Credential stored on blockchain, but MongoDB blockchain metadata update failed. Tx: ${receipt.transactionHash}`
        );
        return;
      }

      setMessage(
        `KYC Credential issued successfully. Block: ${receipt.blockNumber} | Tx: ${receipt.transactionHash}`
      );

    } catch (error) {
      console.error(
        "Credential issuance error:",
        error
      );

      if (error.code === 4001) {
        setMessage(
          "Credential transaction rejected in MetaMask."
        );
      } else {
        setMessage(
          error.reason ||
          error.data?.message ||
          error.message ||
          "Credential issuance failed."
        );
      }
    } finally {
      setIssuing(false);
    }
  };

  // ---------------------------------------------------------
  // LOAD OFF-CHAIN DATA
  // ---------------------------------------------------------

  const loadOffchainData = async () => {
    try {
      setLoadingStorage(true);
      setMessage("");

      const response = await fetch(
        `${API}/api/customer/${customerId}`
      );

      const data = await response.json();

      if (data.success) {
        setOffchainData(data);
        setMessage(
          "Off-chain MongoDB data loaded successfully."
        );
      } else {
        setMessage(data.message);
      }

    } catch (error) {
      console.error(error);

      setMessage(
        "Unable to load off-chain data. Check the backend."
      );
    } finally {
      setLoadingStorage(false);
    }
  };

  // ---------------------------------------------------------
  // AUTHENTICATION CHALLENGE
  // ---------------------------------------------------------

  const generateChallenge = async () => {
    try {
      setGeneratingChallenge(true);
      setMessage("");
      setProof("");

      const walletAddress =
        customer?.wallet_address || wallet;

      if (!walletAddress) {
        setMessage(
          "Connect or load a wallet first."
        );
        return;
      }

      const response = await fetch(
        `${API}/api/auth/challenge`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json"
          },
          body: JSON.stringify({
            walletAddress:
              walletAddress
          })
        }
      );

      const data =
        await response.json();

      if (data.success) {
        setChallenge(data.challenge);

        setMessage(
          "Authentication challenge generated successfully."
        );
      } else {
        setMessage(data.message);
      }

    } catch (error) {
      console.error(error);

      setMessage(
        "Challenge generation failed. Check the backend."
      );
    } finally {
      setGeneratingChallenge(false);
    }
  };

  // ---------------------------------------------------------
  // AUTHENTICATION PROOF
  // ---------------------------------------------------------

  const generateProof = async () => {
    try {
      setGeneratingProof(true);
      setMessage("");

      const walletAddress =
        customer?.wallet_address || wallet;

      const documentHash =
        customer?.document_hash ||
        offchainData?.customer?.document_hash;

      if (!walletAddress) {
        setMessage(
          "Wallet address is required."
        );
        return;
      }

      if (!documentHash) {
        setMessage(
          "Document hash is required. Load the customer data first."
        );
        return;
      }

      if (!challenge) {
        setMessage(
          "Generate the authentication challenge first."
        );
        return;
      }

      const response = await fetch(
        `${API}/api/auth/proof`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json"
          },
          body: JSON.stringify({
            walletAddress,
            documentHash
          })
        }
      );

      const data =
        await response.json();

      if (data.success) {
        setProof(data.proof);

        setMessage(
          "Authentication proof generated successfully."
        );
      } else {
        setMessage(data.message);
      }

    } catch (error) {
      console.error(error);

      setMessage(
        "Proof generation failed. Check the backend."
      );
    } finally {
      setGeneratingProof(false);
    }
  };

  // ---------------------------------------------------------
  // VERIFY AUTHENTICATION
  // ---------------------------------------------------------

  const verifyAuthentication = async () => {
    try {
      setVerifying(true);
      setMessage("");
      setVerification(null);
      setAccessDecision(null);

      const walletAddress =
        customer?.wallet_address || wallet;

      const documentHash =
        customer?.document_hash ||
        offchainData?.customer?.document_hash;

      if (!walletAddress) {
        setMessage(
          "Wallet address is required."
        );
        return;
      }

      if (!documentHash) {
        setMessage(
          "Document hash is required."
        );
        return;
      }

      if (!challenge) {
        setMessage(
          "Authentication challenge is missing."
        );
        return;
      }

      if (!proof) {
        setMessage(
          "Authentication proof is missing."
        );
        return;
      }

      const response = await fetch(
        `${API}/api/auth/verify`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json"
          },
          body: JSON.stringify({
            walletAddress,
            documentHash,
            challenge,
            proof
          })
        }
      );

      const data =
        await response.json();

      setVerification(data);

      if (data.verified) {
        setMessage(
          "Identity verification successful."
        );
      } else {
        setMessage(data.message);
      }

    } catch (error) {
      console.error(error);

      setMessage(
        "Verification failed. Check the backend."
      );
    } finally {
      setVerifying(false);
    }
  };

  // ---------------------------------------------------------
  // ACCESS DECISION
  // ---------------------------------------------------------

  const makeAccessDecision = () => {
    if (!verification) {
      setMessage(
        "Please complete identity verification first."
      );
      return;
    }

    const checks =
      verification.checks;

    const accessGranted =
      verification.verified === true &&
      checks?.blockchainRegistered === true &&
      checks?.documentHashValid === true &&
      checks?.proofValid === true &&
      checks?.revoked === false;

    setAccessDecision(accessGranted);

    if (accessGranted) {
      setMessage(
        "Access granted successfully."
      );
    } else {
      setMessage(
        "Access denied. Identity verification failed."
      );
    }
  };

  // ---------------------------------------------------------
  // MENU
  // ---------------------------------------------------------

  const menu = [
    ["00", "Overview"],
    ["01", "Registration"],
    ["02", "Credential Issuance"],
    ["03", "Off-chain Storage"],
    ["04", "ZK-Proof Auth"],
    ["05", "Verification"],
    ["06", "Access Decision"]
  ];

  // ---------------------------------------------------------
  // UI
  // ---------------------------------------------------------

  return (
    <div className="app">

      <aside className="sidebar">

        <div className="logo">
          <div className="logoIcon">D</div>

          <div>
            <h2>Decentralized</h2>
            <span>KYC Identity</span>
          </div>
        </div>

        <div className="network">
          <span className="dot"></span>
          Ganache Network
        </div>

        <nav>
          {menu.map(([id, name]) => (
            <button
              key={id}
              className={
                active === id
                  ? "menu active"
                  : "menu"
              }
              onClick={() =>
                setActive(id)
              }
            >
              <span className="menuNumber">
                {id}
              </span>

              <span>{name}</span>
            </button>
          ))}
        </nav>

        <div className="sidebarBottom">
          <p>Bank Identity Platform</p>
          <small>
            Blockchain-secured authentication
          </small>
        </div>

      </aside>

      <main className="main">

        <header className="topbar">

          <div>
            <h1>
              {
                menu.find(
                  (item) =>
                    item[0] === active
                )?.[1]
              }
            </h1>

            <p>
              Decentralized Digital Identity Management
            </p>
          </div>

          <button
            className="walletButton"
            onClick={connectWallet}
          >
            <span>●</span>

            {wallet
              ? `${wallet.substring(
                  0,
                  6
                )}...${wallet.substring(
                  wallet.length - 4
                )}`
              : "Connect MetaMask"}
          </button>

        </header>

        {message && (
          <div className="message">
            {message}
          </div>
        )}

        {/* =====================================================
            MODULE 00
        ===================================================== */}

        {active === "00" && (
          <section className="content">

            <div className="hero">

              <div>
                <span className="tag">
                  BANKING IDENTITY INFRASTRUCTURE
                </span>

                <h2>
                  Secure. Private.
                  <br />
                  Tamper-Proof.
                </h2>

                <p>
                  A decentralized KYC identity framework
                  using blockchain, off-chain storage and
                  privacy-preserving authentication.
                </p>
              </div>

              <div className="heroGraphic">
                <div className="circle">
                  <div className="shield">
                    ◆
                  </div>
                </div>
              </div>

            </div>

            <h3 className="sectionTitle">
              System Overview
            </h3>

            <div className="cards">

              <div className="card">
                <span className="cardIcon">
                  ◈
                </span>
                <h3>500</h3>
                <p>KYC Records</p>
                <small>
                  MongoDB off-chain
                </small>
              </div>

              <div className="card">
                <span className="cardIcon">
                  ⬡
                </span>
                <h3>Blockchain</h3>
                <p>Identity Registry</p>
                <small>
                  Ganache / Ethereum
                </small>
              </div>

              <div className="card">
                <span className="cardIcon">
                  ✓
                </span>
                <h3>SHA-256</h3>
                <p>Document Integrity</p>
                <small>
                  Tamper detection
                </small>
              </div>

              <div className="card">
                <span className="cardIcon">
                  ◎
                </span>
                <h3>ZK-Proof</h3>
                <p>Authentication</p>
                <small>
                  Privacy-preserving
                </small>
              </div>

            </div>

            <div className="flow">

              <div className="flowTitle">
                Identity Verification Flow
              </div>

              <div className="flowSteps">

                <div>
                  01
                  <br />
                  <b>Registration</b>
                </div>

                <span>→</span>

                <div>
                  02
                  <br />
                  <b>Credential</b>
                </div>

                <span>→</span>

                <div>
                  03
                  <br />
                  <b>Blockchain</b>
                </div>

                <span>→</span>

                <div>
                  04
                  <br />
                  <b>ZK Proof</b>
                </div>

                <span>→</span>

                <div>
                  05
                  <br />
                  <b>Verification</b>
                </div>

                <span>→</span>

                <div>
                  06
                  <br />
                  <b>Access</b>
                </div>

              </div>

            </div>

          </section>
        )}

        {/* =====================================================
            MODULE 01 - REGISTRATION
        ===================================================== */}

        {active === "01" && (
          <section className="content">

            <div className="moduleHeader">

              <span className="tag">
                MODULE 01
              </span>

              <h2>
                Customer Registration
              </h2>

              <p>
                Retrieve verified KYC information and
                register the customer's decentralized
                identity on the blockchain.
              </p>

            </div>

            <div className="panel">

              <div className="formRow">

                <div className="formGroup">

                  <label>
                    Customer ID
                  </label>

                  <input
                    value={customerId}
                    onChange={(e) =>
                      setCustomerId(
                        e.target.value
                      )
                    }
                    placeholder="CUST_0001"
                  />

                </div>

                <button
                  className="primary"
                  onClick={loadCustomer}
                >
                  Load KYC Record
                </button>

              </div>

              {customer && (
                <div className="customerBox">

                  <div>
                    <label>
                      Customer ID
                    </label>

                    <strong>
                      {customer.customer_id}
                    </strong>
                  </div>

                  <div>
                    <label>
                      Wallet Address
                    </label>

                    <strong className="mono">
                      {customer.wallet_address}
                    </strong>
                  </div>

                  <div>
                    <label>
                      KYC Status
                    </label>

                    <strong className="verified">
                      ✓ {customer.kyc_status}
                    </strong>
                  </div>

                  <div>
                    <label>
                      Document Hash
                    </label>

                    <strong className="mono hash">
                      {customer.document_hash}
                    </strong>
                  </div>

                </div>
              )}

              {customer && (
                <button
                  className="primary registerButton"
                  onClick={
                    registerCustomer
                  }
                >
                  Register Identity on Blockchain
                </button>
              )}

              {registrationTx && (
                <div className="hashBox">

                  <label>
                    Blockchain Transaction
                  </label>

                  <div className="mono">
                    {registrationTx.transactionHash}
                  </div>

                  <label>
                    Block Number
                  </label>

                  <div>
                    {registrationTx.blockNumber}
                  </div>

                </div>
              )}

            </div>

          </section>
        )}

        {/* =====================================================
            MODULE 02 - CREDENTIAL
        ===================================================== */}

        {active === "02" && (
          <section className="content">

            <div className="moduleHeader">

              <span className="tag">
                MODULE 02
              </span>

              <h2>
                Credential Issuance
              </h2>

              <p>
                Generate a KYC Verifiable Credential
                and store its cryptographic hash on
                the blockchain.
              </p>

            </div>

            <div className="panel">

              <div className="formRow">

                <div className="formGroup">

                  <label>
                    Customer ID
                  </label>

                  <input
                    value={customerId}
                    onChange={(e) =>
                      setCustomerId(
                        e.target.value
                      )
                    }
                    placeholder="CUST_0001"
                  />

                </div>

                <button
                  className="primary"
                  onClick={
                    issueCredential
                  }
                  disabled={issuing}
                >
                  {issuing
                    ? "Issuing Credential..."
                    : "Issue KYC Credential"}
                </button>

              </div>

              {credential && (
                <div className="credentialCard">

                  <div className="credentialHeader">

                    <div>

                      <span className="tag">
                        VERIFIABLE CREDENTIAL
                      </span>

                      <h3>
                        KYC Identity Credential
                      </h3>

                    </div>

                    <span className="activeBadge">
                      ✓ ACTIVE
                    </span>

                  </div>

                  <div className="credentialGrid">

                    <div>
                      <label>
                        Credential Type
                      </label>

                      <strong>
                        {credential
                          .credential
                          .type}
                      </strong>
                    </div>

                    <div>
                      <label>
                        Customer ID
                      </label>

                      <strong>
                        {credential
                          .credential
                          .customerId}
                      </strong>
                    </div>

                    <div>
                      <label>
                        Wallet Address
                      </label>

                      <strong className="mono">
                        {credential
                          .credential
                          .walletAddress}
                      </strong>
                    </div>

                    <div>
                      <label>
                        Issuer
                      </label>

                      <strong>
                        {credential
                          .credential
                          .issuer}
                      </strong>
                    </div>

                    <div>
                      <label>
                        KYC Status
                      </label>

                      <strong className="verified">
                        ✓ Verified
                      </strong>
                    </div>

                    <div>
                      <label>
                        Issued At
                      </label>

                      <strong>
                        {new Date(
                          credential
                            .credential
                            .issuedAt
                        ).toLocaleString()}
                      </strong>
                    </div>

                  </div>

                  <div className="hashBox">

                    <label>
                      Credential SHA-256 Hash
                    </label>

                    <div className="mono">
                      {credential
                        .credentialHash}
                    </div>

                  </div>

                  {credentialTx && (
                    <div className="hashBox">

                      <label>
                        Blockchain Transaction Hash
                      </label>

                      <div className="mono">
                        {
                          credentialTx
                            .transactionHash
                        }
                      </div>

                      <label>
                        Blockchain Block Number
                      </label>

                      <div>
                        {
                          credentialTx
                            .blockNumber
                        }
                      </div>

                    </div>
                  )}

                </div>
              )}

              {credential && (
                <div className="nextStep">

                  <div>

                    <strong>
                      Step 02 completed
                    </strong>

                    <p>
                      KYC Verifiable Credential
                      has been successfully
                      issued and its hash has
                      been anchored on blockchain.
                    </p>

                  </div>

                  <button
                    className="primary"
                    onClick={() =>
                      setActive("03")
                    }
                  >
                    Continue to Off-chain Storage →
                  </button>

                </div>
              )}

            </div>

          </section>
        )}

        {/* =====================================================
            MODULE 03 - OFFCHAIN
        ===================================================== */}

        {active === "03" && (
          <section className="content">

            <div className="moduleHeader">

              <span className="tag">
                MODULE 03
              </span>

              <h2>
                Off-chain Storage
              </h2>

              <p>
                View KYC information and credentials
                stored securely off-chain in MongoDB.
                Raw personal information is not stored
                directly on the blockchain.
              </p>

            </div>

            <div className="panel">

              <div className="formRow">

                <div className="formGroup">

                  <label>
                    Customer ID
                  </label>

                  <input
                    value={customerId}
                    onChange={(e) =>
                      setCustomerId(
                        e.target.value
                      )
                    }
                    placeholder="CUST_0001"
                  />

                </div>

                <button
                  className="primary"
                  onClick={
                    loadOffchainData
                  }
                  disabled={
                    loadingStorage
                  }
                >
                  {loadingStorage
                    ? "Loading..."
                    : "Load Off-chain Data"}
                </button>

              </div>

              {offchainData && (
                <div className="storageContainer">

                  <div className="storageStatus">

                    <div>

                      <span className="storageIcon">
                        ▣
                      </span>

                      <div>
                        <strong>
                          MongoDB
                        </strong>

                        <small>
                          Off-chain storage
                        </small>
                      </div>

                    </div>

                    <span className="activeBadge">
                      ✓ CONNECTED
                    </span>

                  </div>

                  <div className="storageCard">

                    <div className="storageCardHeader">

                      <div>

                        <span className="tag">
                          KYC COLLECTION
                        </span>

                        <h3>
                          Customer KYC Record
                        </h3>

                      </div>

                      <span className="collectionBadge">
                        kyc
                      </span>

                    </div>

                    <div className="storageGrid">

                      <div>
                        <label>
                          Customer ID
                        </label>

                        <strong>
                          {
                            offchainData
                              .customer
                              .customer_id
                          }
                        </strong>
                      </div>

                      <div>
                        <label>
                          KYC Status
                        </label>

                        <strong className="verified">
                          ✓ {
                            offchainData
                              .customer
                              .kyc_status
                          }
                        </strong>
                      </div>

                      <div>
                        <label>
                          Wallet Address
                        </label>

                        <strong className="mono">
                          {
                            offchainData
                              .customer
                              .wallet_address
                          }
                        </strong>
                      </div>

                      <div>
                        <label>
                          Blockchain Registration
                        </label>

                        <strong className="verified">
                          {
                            offchainData
                              .customer
                              .blockchain_registered
                              ? "✓ Registered"
                              : "Not Registered"
                          }
                        </strong>
                      </div>

                      <div className="fullWidth">

                        <label>
                          Document Hash
                        </label>

                        <strong className="mono">
                          {
                            offchainData
                              .customer
                              .document_hash
                          }
                        </strong>

                      </div>

                      {offchainData
                        .customer
                        .transaction_hash && (
                        <div className="fullWidth">

                          <label>
                            Blockchain Transaction Hash
                          </label>

                          <strong className="mono">
                            {
                              offchainData
                                .customer
                                .transaction_hash
                            }
                          </strong>

                        </div>
                      )}

                    </div>

                  </div>

                  <div className="storageCard">

                    <div className="storageCardHeader">

                      <div>

                        <span className="tag">
                          CREDENTIAL COLLECTION
                        </span>

                        <h3>
                          Verifiable Credential
                        </h3>

                      </div>

                      <span className="collectionBadge">
                        credentials
                      </span>

                    </div>

                    {offchainData.credential ? (

                      <div className="storageGrid">

                        <div>
                          <label>
                            Credential Type
                          </label>

                          <strong>
                            {
                              offchainData
                                .credential
                                .type
                            }
                          </strong>
                        </div>

                        <div>
                          <label>
                            Status
                          </label>

                          <strong className="verified">
                            ✓ {
                              offchainData
                                .credential
                                .status
                            }
                          </strong>
                        </div>

                        <div>
                          <label>
                            Issuer
                          </label>

                          <strong>
                            {
                              offchainData
                                .credential
                                .issuer
                            }
                          </strong>
                        </div>

                        <div>
                          <label>
                            Issued At
                          </label>

                          <strong>
                            {new Date(
                              offchainData
                                .credential
                                .issuedAt
                            ).toLocaleString()}
                          </strong>
                        </div>

                        <div className="fullWidth">

                          <label>
                            Credential SHA-256 Hash
                          </label>

                          <strong className="mono">
                            {
                              offchainData
                                .credential
                                .credentialHash
                            }
                          </strong>

                        </div>

                      </div>

                    ) : (

                      <div className="emptyStorage">
                        No credential found for this customer.
                      </div>

                    )}

                  </div>

                  <div className="architectureNote">

                    <div className="noteIcon">
                      ✓
                    </div>

                    <div>

                      <strong>
                        Privacy Architecture
                      </strong>

                      <p>
                        Customer KYC information and
                        the verifiable credential remain
                        off-chain in MongoDB. The
                        blockchain stores cryptographic
                        hashes and status information.
                      </p>

                    </div>

                  </div>

                  <div className="nextStep">

                    <div>

                      <strong>
                        Step 03 completed
                      </strong>

                      <p>
                        Off-chain KYC and credential
                        data successfully retrieved.
                      </p>

                    </div>

                    <button
                      className="primary"
                      onClick={() =>
                        setActive("04")
                      }
                    >
                      Continue to ZK-Proof Authentication →
                    </button>

                  </div>

                </div>
              )}

            </div>

          </section>
        )}

        {/* =====================================================
            MODULE 04 - AUTHENTICATION
        ===================================================== */}

        {active === "04" && (
          <section className="content">

            <div className="moduleHeader">

              <span className="tag">
                MODULE 04
              </span>

              <h2>
                ZK-Proof Authentication
              </h2>

              <p>
                Authenticate the customer using a
                challenge and privacy-preserving proof
                without exposing raw KYC data.
              </p>

            </div>

            <div className="panel">

              <div className="storageStatus">

                <div>

                  <span className="storageIcon">
                    ◉
                  </span>

                  <div>

                    <strong>
                      Customer Wallet
                    </strong>

                    <small>
                      Authentication identity
                    </small>

                  </div>

                </div>

                <span className="activeBadge">
                  ✓ READY
                </span>

              </div>

              <div className="storageCard">

                <div className="storageCardHeader">

                  <div>

                    <span className="tag">
                      WALLET
                    </span>

                    <h3>
                      Authentication Wallet
                    </h3>

                  </div>

                </div>

                <div className="storageGrid">

                  <div className="fullWidth">

                    <label>
                      Wallet Address
                    </label>

                    <strong className="mono">
                      {
                        customer?.wallet_address ||
                        wallet ||
                        "Not available"
                      }
                    </strong>

                  </div>

                  <div>

                    <label>
                      Customer ID
                    </label>

                    <strong>
                      {
                        customer?.customer_id ||
                        customerId
                      }
                    </strong>

                  </div>

                  <div>

                    <label>
                      KYC Status
                    </label>

                    <strong className="verified">
                      ✓ {
                        customer?.kyc_status ||
                        "Verified"
                      }
                    </strong>

                  </div>

                </div>

              </div>

              <div className="storageCard">

                <div className="storageCardHeader">

                  <div>

                    <span className="tag">
                      STEP 01
                    </span>

                    <h3>
                      Authentication Challenge
                    </h3>

                  </div>

                </div>

                <p>
                  Generate a unique cryptographic
                  challenge for this authentication
                  session.
                </p>

                <button
                  className="primary"
                  onClick={
                    generateChallenge
                  }
                  disabled={
                    generatingChallenge
                  }
                >
                  {generatingChallenge
                    ? "Generating Challenge..."
                    : "Generate Authentication Challenge"}
                </button>

                {challenge && (
                  <div className="hashBox">

                    <label>
                      Challenge
                    </label>

                    <div className="mono">
                      {challenge}
                    </div>

                  </div>
                )}

              </div>

              {challenge && (
                <div className="storageCard">

                  <div className="storageCardHeader">

                    <div>

                      <span className="tag">
                        STEP 02
                      </span>

                      <h3>
                        Proof Generation
                      </h3>

                    </div>

                  </div>

                  <p>
                    Generate a SHA-256 proof using the
                    wallet, document hash and
                    authentication challenge.
                  </p>

                  <button
                    className="primary"
                    onClick={
                      generateProof
                    }
                    disabled={
                      generatingProof
                    }
                  >
                    {generatingProof
                      ? "Generating Proof..."
                      : "Generate Authentication Proof"}
                  </button>

                  {proof && (
                    <div className="hashBox">

                      <label>
                        Simulated ZK-Proof /
                        Proof-of-Possession
                      </label>

                      <div className="mono">
                        {proof}
                      </div>

                    </div>
                  )}

                </div>
              )}

              {proof && (
                <div className="nextStep">

                  <div>

                    <strong>
                      Step 04 completed
                    </strong>

                    <p>
                      Authentication proof generated
                      successfully. The proof is ready
                      for verification.
                    </p>

                  </div>

                  <button
                    className="primary"
                    onClick={() =>
                      setActive("05")
                    }
                  >
                    Continue to Verification →
                  </button>

                </div>
              )}

            </div>

          </section>
        )}

        {/* =====================================================
            MODULE 05 - VERIFICATION
        ===================================================== */}

        {active === "05" && (
          <section className="content">

            <div className="moduleHeader">

              <span className="tag">
                MODULE 05
              </span>

              <h2>
                Verification
              </h2>

              <p>
                Verify the customer's blockchain
                identity, document integrity and
                authentication proof.
              </p>

            </div>

            <div className="panel">

              <div className="storageStatus">

                <div>

                  <span className="storageIcon">
                    ✓
                  </span>

                  <div>

                    <strong>
                      Identity Verification
                    </strong>

                    <small>
                      Blockchain and proof validation
                    </small>

                  </div>

                </div>

                <span className="activeBadge">
                  {
                    verification?.verified
                      ? "✓ VERIFIED"
                      : "READY"
                  }
                </span>

              </div>

              <div className="storageCard">

                <div className="storageCardHeader">

                  <div>

                    <span className="tag">
                      IDENTITY
                    </span>

                    <h3>
                      Customer Identity
                    </h3>

                  </div>

                </div>

                <div className="storageGrid">

                  <div className="fullWidth">

                    <label>
                      Wallet Address
                    </label>

                    <strong className="mono">
                      {
                        customer?.wallet_address ||
                        wallet ||
                        "Not available"
                      }
                    </strong>

                  </div>

                  <div>

                    <label>
                      Customer ID
                    </label>

                    <strong>
                      {
                        customer?.customer_id ||
                        customerId
                      }
                    </strong>

                  </div>

                  <div>

                    <label>
                      KYC Status
                    </label>

                    <strong className="verified">
                      ✓ {
                        customer?.kyc_status ||
                        "Verified"
                      }
                    </strong>

                  </div>

                </div>

              </div>

              <div className="storageCard">

                <div className="storageCardHeader">

                  <div>

                    <span className="tag">
                      STEP 01
                    </span>

                    <h3>
                      Authentication Verification
                    </h3>

                  </div>

                </div>

                <p>
                  The backend verifies the
                  authentication proof, blockchain
                  identity and document hash.
                </p>

                <button
                  className="primary"
                  onClick={
                    verifyAuthentication
                  }
                  disabled={
                    verifying
                  }
                >
                  {verifying
                    ? "Verifying Identity..."
                    : "Verify Identity & Authentication"}
                </button>

              </div>

              {verification && (
                <div className="storageCard">

                  <div className="storageCardHeader">

                    <div>

                      <span className="tag">
                        VERIFICATION RESULT
                      </span>

                      <h3>
                        {
                          verification.verified
                            ? "Identity Verified"
                            : "Verification Failed"
                        }
                      </h3>

                    </div>

                    <span className="activeBadge">
                      {
                        verification.verified
                          ? "✓ SUCCESS"
                          : "✕ FAILED"
                      }
                    </span>

                  </div>

                  {verification.checks && (
                    <div className="storageGrid">

                      <div>

                        <label>
                          Blockchain Identity
                        </label>

                        <strong
                          className={
                            verification
                              .checks
                              .blockchainRegistered
                              ? "verified"
                              : ""
                          }
                        >
                          {
                            verification
                              .checks
                              .blockchainRegistered
                              ? "✓ Registered"
                              : "✕ Not Registered"
                          }
                        </strong>

                      </div>

                      <div>

                        <label>
                          Document Hash
                        </label>

                        <strong
                          className={
                            verification
                              .checks
                              .documentHashValid
                              ? "verified"
                              : ""
                          }
                        >
                          {
                            verification
                              .checks
                              .documentHashValid
                              ? "✓ Valid"
                              : "✕ Mismatch"
                          }
                        </strong>

                      </div>

                      <div>

                        <label>
                          Authentication Proof
                        </label>

                        <strong
                          className={
                            verification
                              .checks
                              .proofValid
                              ? "verified"
                              : ""
                          }
                        >
                          {
                            verification
                              .checks
                              .proofValid
                              ? "✓ Valid"
                              : "✕ Invalid"
                          }
                        </strong>

                      </div>

                      <div>

                        <label>
                          Revocation Status
                        </label>

                        <strong
                          className={
                            !verification
                              .checks
                              .revoked
                              ? "verified"
                              : ""
                          }
                        >
                          {
                            verification
                              .checks
                              .revoked
                              ? "✕ Revoked"
                              : "✓ Active"
                          }
                        </strong>

                      </div>

                    </div>
                  )}

                </div>
              )}

              {verification?.verified && (
                <div className="nextStep">

                  <div>

                    <strong>
                      Step 05 completed
                    </strong>

                    <p>
                      Customer identity and
                      authentication proof have been
                      successfully verified.
                    </p>

                  </div>

                  <button
                    className="primary"
                    onClick={() => {
                      setAccessDecision(null);
                      setActive("06");
                    }}
                  >
                    Continue to Access Decision →
                  </button>

                </div>
              )}

            </div>

          </section>
        )}

        {/* =====================================================
            MODULE 06 - ACCESS DECISION
        ===================================================== */}

        {active === "06" && (
          <section className="content">

            <div className="moduleHeader">

              <span className="tag">
                MODULE 06
              </span>

              <h2>
                Access Decision
              </h2>

              <p>
                Determine final banking access based
                on the verified blockchain identity,
                document integrity and authentication
                proof.
              </p>

            </div>

            <div className="panel">

              <div className="storageStatus">

                <div>

                  <span className="storageIcon">
                    ✓
                  </span>

                  <div>

                    <strong>
                      Banking Access Evaluation
                    </strong>

                    <small>
                      Final identity authorization
                    </small>

                  </div>

                </div>

                <span className="activeBadge">

                  {accessDecision === null
                    ? "READY"
                    : accessDecision
                      ? "✓ APPROVED"
                      : "✕ DENIED"}

                </span>

              </div>

              <div className="storageCard">

                <div className="storageCardHeader">

                  <div>

                    <span className="tag">
                      IDENTITY
                    </span>

                    <h3>
                      Customer Identity
                    </h3>

                  </div>

                </div>

                <div className="storageGrid">

                  <div className="fullWidth">

                    <label>
                      Wallet Address
                    </label>

                    <strong className="mono">
                      {
                        customer?.wallet_address ||
                        wallet ||
                        "Not available"
                      }
                    </strong>

                  </div>

                  <div>

                    <label>
                      Customer ID
                    </label>

                    <strong>
                      {
                        customer?.customer_id ||
                        customerId
                      }
                    </strong>

                  </div>

                  <div>

                    <label>
                      KYC Status
                    </label>

                    <strong className="verified">
                      ✓ {
                        customer?.kyc_status ||
                        "Verified"
                      }
                    </strong>

                  </div>

                </div>

              </div>

              <div className="storageCard">

                <div className="storageCardHeader">

                  <div>

                    <span className="tag">
                      STEP 01
                    </span>

                    <h3>
                      Access Authorization
                    </h3>

                  </div>

                </div>

                <p>
                  Evaluate the verified identity
                  before granting access to the
                  banking application.
                </p>

                <button
                  className="primary"
                  onClick={
                    makeAccessDecision
                  }
                >
                  Evaluate Access Decision
                </button>

              </div>

              {accessDecision !== null &&
                verification?.checks && (
                <div className="storageCard">

                  <div className="storageCardHeader">

                    <div>

                      <span className="tag">
                        STEP 02
                      </span>

                      <h3>
                        Verification Checks
                      </h3>

                    </div>

                    <span className="activeBadge">
                      {
                        accessDecision
                          ? "✓ ALL CHECKS PASSED"
                          : "✕ CHECK FAILED"
                      }
                    </span>

                  </div>

                  <div className="storageGrid">

                    <div>

                      <label>
                        Blockchain Identity
                      </label>

                      <strong
                        className={
                          verification
                            .checks
                            .blockchainRegistered
                            ? "verified"
                            : ""
                        }
                      >
                        {
                          verification
                            .checks
                            .blockchainRegistered
                            ? "✓ Registered"
                            : "✕ Not Registered"
                        }
                      </strong>

                    </div>

                    <div>

                      <label>
                        Document Hash
                      </label>

                      <strong
                        className={
                          verification
                            .checks
                            .documentHashValid
                            ? "verified"
                            : ""
                        }
                      >
                        {
                          verification
                            .checks
                            .documentHashValid
                            ? "✓ Valid"
                            : "✕ Mismatch"
                        }
                      </strong>

                    </div>

                    <div>

                      <label>
                        Authentication Proof
                      </label>

                      <strong
                        className={
                          verification
                            .checks
                            .proofValid
                            ? "verified"
                            : ""
                        }
                      >
                        {
                          verification
                            .checks
                            .proofValid
                            ? "✓ Valid"
                            : "✕ Invalid"
                        }
                      </strong>

                    </div>

                    <div>

                      <label>
                        Identity Status
                      </label>

                      <strong
                        className={
                          verification
                            .checks
                            .revoked === false
                            ? "verified"
                            : ""
                        }
                      >
                        {
                          verification
                            .checks
                            .revoked === false
                            ? "✓ Active"
                            : "✕ Revoked"
                        }
                      </strong>

                    </div>

                  </div>

                </div>
              )}

              {accessDecision !== null && (
                <div className="storageCard accessDecision">

                  <div className="storageCardHeader">

                    <div>

                      <span className="tag">
                        FINAL DECISION
                      </span>

                      <h3>
                        Banking Access
                      </h3>

                    </div>

                  </div>

                  {accessDecision ? (
                    <>
                      <div className="accessGranted">
                        ✓ ACCESS GRANTED
                      </div>

                      <p>
                        Identity successfully
                        authenticated. The customer
                        is eligible to access the
                        banking application.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="accessDenied">
                        ✕ ACCESS DENIED
                      </div>

                      <p>
                        The identity could not be
                        verified. Banking access is
                        denied.
                      </p>
                    </>
                  )}

                </div>
              )}

              {accessDecision === null && (
                <div className="nextStep">

                  <div>

                    <strong>
                      Access Decision Pending
                    </strong>

                    <p>
                      Click "Evaluate Access Decision"
                      to perform the final
                      authorization checks.
                    </p>

                  </div>

                </div>
              )}

            </div>

          </section>
        )}

      </main>
    </div>
  );
}

export default App;