const fs = require("fs");
const path = require("path");

async function main() {

    const Registry =
        await ethers.getContractFactory("IdentityRegistry");

    const registry =
        await Registry.deploy();

    await registry.deployed();

    console.log(
        "IdentityRegistry deployed to:",
        registry.address
    );

    // Every deployment creates a brand-new contract at a new address.
    // Write that address straight into the backend's .env so the
    // backend (and, through /api/config, the frontend) always points
    // at the contract that was just deployed — no copy-pasting.
    const envPath = path.join(__dirname, "..", "..", "backend", ".env");

    if (!fs.existsSync(envPath)) {
        console.log("backend/.env not found. Set CONTRACT_ADDRESS manually to:", registry.address);
        return;
    }

    let env = fs.readFileSync(envPath, "utf8");

    if (/^CONTRACT_ADDRESS\s*=.*$/m.test(env)) {
        env = env.replace(
            /^CONTRACT_ADDRESS\s*=.*$/m,
            `CONTRACT_ADDRESS=${registry.address}`
        );
    } else {
        env += `\nCONTRACT_ADDRESS=${registry.address}\n`;
    }

    fs.writeFileSync(envPath, env);

    console.log("backend/.env updated with the new CONTRACT_ADDRESS.");
    console.log("Now restart the backend: Ctrl+C, then node server.js");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });