async function main() {

    const Registry =
        await ethers.getContractFactory("IdentityRegistry");

    const registry = await Registry.attach(
    "0xeDE12e4e81d2A8D1db81346F537f54Cb1C734EB0"
    );


    const accounts =
        await ethers.getSigners();

    const wallet =
        accounts[0].address;

    console.log("Wallet:", wallet);

    const documentHash =
        ethers.utils.formatBytes32String("KYC123");

    console.log(
        "Document Hash:",
        documentHash
    );

    const tx =
        await registry.registerIdentity(
            wallet,
            documentHash
        );

    await tx.wait();

    console.log(
        "Identity registered successfully"
    );

    const identity =
        await registry.getIdentity(wallet);

    console.log(
        "Blockchain Identity:"
    );

    console.log(identity);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });