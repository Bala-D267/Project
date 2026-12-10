const { MongoClient } = require("mongodb");
const bcrypt = require("bcrypt");

const MONGO_URI = "mongodb://127.0.0.1:27017";
const DB_NAME = "decentralized_kyc";
const COLLECTION_NAME = "bank_officers";

// Edit these before running, or add more officer entries.
// Passwords are hashed with bcrypt before being written to MongoDB —
// only the hash is ever stored.
const officers = [
    {
        bank_id: "BANK_001",
        bank_name: "Demo National Bank",
        branch_id: "BR_001",
        branch_name: "Main Branch",
        officer_id: "OFF_001",
        officer_name: "Officer One",
        email: "officer1@demobank.com",
        phone: "9999999999",
        role: "KYC Officer",
        password: "password123",
        account_status: "Active"
    }
];

async function seedBankOfficers() {
    const client = new MongoClient(MONGO_URI);

    try {
        await client.connect();
        console.log("Connected to MongoDB.");

        const db = client.db(DB_NAME);
        const collection = db.collection(COLLECTION_NAME);

        for (const officer of officers) {
            const password_hash = await bcrypt.hash(officer.password, 10);
            const { password, ...rest } = officer;

            await collection.updateOne(
                { officer_id: officer.officer_id },
                { $set: { ...rest, password_hash } },
                { upsert: true }
            );

            console.log(`Seeded officer: ${officer.officer_id} (${officer.email})`);
        }

        console.log("Bank officer seeding completed.");

    } catch (error) {
        console.error("Seeding failed:", error);

    } finally {
        await client.close();
    }
}

seedBankOfficers();