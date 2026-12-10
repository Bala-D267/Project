// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract IdentityRegistry {

    // ==========================================
    // IDENTITY
    // ==========================================

    struct Identity {
        bytes32 documentHash;
        bool verified;
        bool revoked;
        uint256 registeredAt;
    }

    mapping(address => Identity) private identities;


    // ==========================================
    // CREDENTIAL
    // ==========================================

    struct Credential {
        bytes32 credentialHash;
        address wallet;
        bool active;
        uint256 issuedAt;
    }

    mapping(address => Credential) private credentials;


    // ==========================================
    // EVENTS
    // ==========================================

    event IdentityRegistered(
        address indexed wallet,
        bytes32 documentHash
    );

    event IdentityRevoked(
        address indexed wallet
    );

    event CredentialStored(
        address indexed wallet,
        bytes32 credentialHash
    );

    event CredentialRevoked(
        address indexed wallet
    );


    // ==========================================
    // IDENTITY FUNCTIONS
    // ==========================================

    function registerIdentity(
        address wallet,
        bytes32 documentHash
    ) public {

        identities[wallet] = Identity(
            documentHash,
            true,
            false,
            block.timestamp
        );

        emit IdentityRegistered(
            wallet,
            documentHash
        );
    }


    function revokeIdentity(
        address wallet
    ) public {

        identities[wallet].revoked = true;

        emit IdentityRevoked(wallet);
    }


    function getIdentity(
        address wallet
    )
        public
        view
        returns (
            bytes32,
            bool,
            bool,
            uint256
        )
    {
        Identity memory id = identities[wallet];

        return (
            id.documentHash,
            id.verified,
            id.revoked,
            id.registeredAt
        );
    }


    // ==========================================
    // CREDENTIAL FUNCTIONS
    // ==========================================

    function storeCredential(
        address wallet,
        bytes32 credentialHash
    ) public {

        credentials[wallet] = Credential(
            credentialHash,
            wallet,
            true,
            block.timestamp
        );

        emit CredentialStored(
            wallet,
            credentialHash
        );
    }


    function getCredential(
        address wallet
    )
        public
        view
        returns (
            bytes32,
            address,
            bool,
            uint256
        )
    {
        Credential memory credential = credentials[wallet];

        return (
            credential.credentialHash,
            credential.wallet,
            credential.active,
            credential.issuedAt
        );
    }


    function revokeCredential(
        address wallet
    ) public {

        credentials[wallet].active = false;

        emit CredentialRevoked(wallet);
    }
}