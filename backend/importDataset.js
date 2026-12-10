const XLSX = require("xlsx");
const { MongoClient } = require("mongodb");
const path = require("path");

const MONGO_URI = "mongodb://127.0.0.1:27017";
const DB_NAME = "decentralized_kyc";
const COLLECTION_NAME = "kyc";

async function importDataset() {

    // Excel file location
    const filePath = path.join(
        __dirname,
        "..",
        "dataset",
        "kyc_onchain_seed.xlsx"
    );

    console.log("Reading Excel file...");

    // Read Excel workbook
    const workbook = XLSX.readFile(filePath);

    // Get first sheet
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    // Convert Excel rows to JavaScript objects
    const records = XLSX.utils.sheet_to_json(worksheet);

    console.log("Records found:", records.length);

    if (records.length === 0) {
        console.log("No records found.");
        return;
    }

    // Connect to MongoDB
    const client = new MongoClient(MONGO_URI);

    try {
        await client.connect();

        console.log("Connected to MongoDB.");

        const db = client.db(DB_NAME);
        const collection = db.collection(COLLECTION_NAME);

        // Insert/update records — widened to carry the full customer
        // profile from the dataset instead of just the original 4 fields.
        // NOTE: wallet_private_key is only kept here to let the demo
        // Customer Portal act as that customer without manually creating
        // hundreds of MetaMask accounts. It is stripped out by the
        // backend (sanitizeCustomer) before ever reaching the frontend.
        // A real deployment would never store customer private keys
        // server-side at all.
        const operations = records.map((record) => ({
            updateOne: {
                filter: {
                    customer_id: record.customer_id
                },
                update: {
                    $set: {
                        customer_id: record.customer_id,
                        did: record.did,
                        full_name: record.full_name,
                        email: record.email,
                        phone: record.phone,
                        address: record.address,
                        date_of_birth: record.date_of_birth,
                        aadhaar_number: record.aadhaar_number,
                        pan_number: record.pan_number,
                        annual_income: record.annual_income,
                        kyc_status: record.kyc_status,
                        registration_date: record.registration_date,
                        bank_issuer: record.bank_issuer,
                        salt: record.salt,
                        document_hash: record.document_hash,
                        wallet_address: record.wallet_address,
                        wallet_private_key: record.wallet_private_key
                    }
                },
                upsert: true
            }
        }));

        await collection.bulkWrite(operations);

        const count = await collection.countDocuments();

        console.log("Import completed successfully!");
        console.log("Total KYC records in MongoDB:", count);

    } catch (error) {
        console.error("Import failed:", error);

    } finally {
        await client.close();
    }
}

importDataset();