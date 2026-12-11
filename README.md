# Project
Mini Project-Decentralized KYC & Digital Identity Management
A Blockchain-Based Framework for Secure, Privacy-Preserving Customer Authentication in Banking Applications.
1. Project Overview
This project develops a decentralized digital identity management framework using blockchain technology to improve customer KYC verification and authentication in banking applications.

The system allows a bank to verify customer identity, generate digital credentials, and store document and credential hashes on a blockchain. Personal information remains securely stored off-chain in MongoDB.

Customers authenticate themselves by signing a one-time challenge through MetaMask. The backend verifies the wallet signature, identity status, document integrity, credential validity, and revocation status before making an access decision.

The prototype consists of separate Bank and Customer portals, a backend API, MongoDB, and a Solidity smart contract deployed on a local Ganache blockchain.
2. Key Features
- Separate Bank and Customer portals.
- Bank officer login and authentication.
- Customer registration and KYC verification.
- Duplicate document detection using document hashing.
- Blockchain-based identity registration.
- Digital credential issuance and management.
- Credential expiration and revocation.
- MetaMask wallet integration.
- Challenge–response authentication using digital signatures.
- SHA-256 document and credential hash verification.
- Banking access decisions (Granted / Denied).
- Audit history and activity tracking.
- Off-chain storage of sensitive customer information.
3. Technology Stack
Category	Technologies
Frontend	React.js, Vite, JavaScript, HTML, CSS
Backend	Node.js, Express.js
Database	MongoDB
Blockchain	Ethereum-compatible blockchain, Ganache
Smart Contracts	Solidity
Blockchain Development	Hardhat, ethers.js
Wallet	MetaMask
Security	SHA-256, bcrypt, cryptographic signatures
Tools	VS Code, Git, GitHub4. System Architecture
The application follows a layered architecture:
1. Presentation Layer: React-based Bank Portal and Customer Portal.
2. Wallet Layer: MetaMask for transaction signing and customer challenge authentication.
3. Application Layer: Node.js and Express API for KYC, identity, credential, and authentication services.
4. Database Layer: MongoDB for customer records, credentials, authentication information, and audit logs.
5. Blockchain Layer: Solidity IdentityRegistry smart contract deployed on Ganache using Hardhat.
Data Storage
MongoDB – Off-chain
- Customer personal information
- KYC records
- Credential details
- Authentication challenges
- Access decisions
- Audit logs
Blockchain – On-chain
- SHA-256 document hashes
- Credential hashes
- Identity registration status
- Credential and identity revocation status
- Credential expiry information
Privacy: Personal information such as names, Aadhaar numbers, PAN numbers, and addresses is not stored directly on the blockchain.
5. Main Modules
Bank Portal
- Bank Officer Login
- Dashboard
- Customer Management
- KYC Verification
- Blockchain Identity Management
- Credential Management
- Authentication
- Access Decision
- Audit History
Customer Portal
- Customer Login
- Dashboard
- Profile Management
- KYC Status
- Digital Credential
- Wallet and Identity
- Challenge Signing and Authentication
- Banking Access
- Activity History
6. Working Methodology
Step 1 – Customer Registration
- Bank officer enters customer details.
- Backend validates the information.
- Duplicate document fingerprints are checked.
- Customer information is stored in MongoDB with Pending KYC status.
Step 2 – KYC Verification
- Bank officer reviews customer documents.
- KYC request is approved or rejected.
- Verification details are recorded.
Step 3 – Blockchain Identity Registration
- SHA-256 document hash is generated.
- Bank officer signs the transaction using MetaMask.
- IdentityRegistry stores the document hash and identity status on Ganache.
Step 4 – Credential Issuance
- Bank generates a digital credential.
- Credential details are stored in MongoDB.
- Credential hash is anchored on the blockchain.
- Credential validity and revocation are managed.
Step 5 – Customer Authentication
- Bank/backend generates a one-time challenge.
- Customer signs the challenge using MetaMask.
- Backend verifies the signature and registered wallet address.
Step 6 – Verification and Access Decision
- Identity registration is checked.
- Document hash integrity is verified.
- Credential status and expiry are checked.
- Revocation status is checked.
- Access is granted or denied based on the verification result.
Step 7 – Audit Logging
- Important activities and authentication decisions are recorded in MongoDB.
7. Smart Contract – IdentityRegistry.sol
The Solidity smart contract manages identity and credential information on the blockchain.
Function	Description
registerIdentity()	Registers a customer identity using a document hash.
getIdentity()	Retrieves registered identity information.
storeCredential()	Stores credential hash information.
getCredential()	Retrieves credential information.
revokeCredential()	Revokes a customer's credential.
revokeIdentity()	Revokes a registered identity.Blockchain Configuration
- Network: Ganache
- Chain ID: 1337
- RPC: http://127.0.0.1:8545
- Contract: IdentityRegistry.sol
8. Security Methods
- SHA-256 hashing for document and credential integrity.
- MetaMask signatures for wallet ownership verification.
- One-time challenge–response authentication.
- bcrypt password hashing for bank officer login.
- Identity and credential revocation checks.
- Credential expiration validation.
- Separation of personal data and blockchain records.
- Audit logging for important operations.
9. Testing and Results
The prototype was tested using 500 synthetic customer records on a local Ganache network.

Tested scenarios include:
- Bank officer authentication.
- KYC approval and rejection.
- Blockchain identity registration.
- Credential issuance and verification.
- Credential and identity revocation.
- Wallet signature verification.
- Incorrect wallet rejection.
- Authentication success and failure.
- Banking access decisions.
- Audit history.
The prototype demonstrated successful end-to-end identity registration, credential management, signature-based authentication, and access decisions.

The new customer registration interface is included in the report; its planned test scenarios remain to be executed.
10. Project Scope and Limitations
The current prototype uses one bank as both the credential issuer and verifier.

It demonstrates the core identity and authentication workflow using a local Ganache network and synthetic customer data.

Multi-bank integration, public blockchain deployment, real document upload and OCR, and production-grade key and session management are future enhancements.
11. Future Enhancements
- Multi-bank credential verification.
- Role-based smart contract access control.
- Zero-Knowledge Proof integration.
- W3C Decentralized Identifiers and Verifiable Credentials standards.
- Public blockchain testnet deployment.
- Secure document upload and OCR.
- Stronger customer authentication.
- Production-grade security and monitoring.
12. Conclusion
The project demonstrates how blockchain, cryptographic hashing, digital signatures, and off-chain database storage can work together to provide secure and privacy-preserving digital identity management for banking applications.

It establishes a prototype for reusable digital credentials, tamper-evident identity verification, and wallet-based customer authentication.

Project Domain: Blockchain | Web3 | Full-Stack Development | Digital Identity | Cybersecurity

Developed using: React.js, Node.js, Express.js, MongoDB, Solidity, Hardhat, Ganache, and MetaMask.
