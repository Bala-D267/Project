const { MongoClient } = require("mongodb");
const crypto = require("crypto");

const MONGO_URI = "mongodb://127.0.0.1:27017";
const DB_NAME = "decentralized_kyc";
const COLLECTION_NAME = "kyc";

// Sample pools used ONLY to generate realistic-looking demo data for
// profile fields that are blank in the source spreadsheet. This is
// placeholder project data, not real personal information, and it
// never touches wallet_address, document_hash, kyc_status,
// blockchain_registered or transaction_hash.
//
// NOTE: wallet_private_key is intentionally left untouched here. A
// private key must mathematically correspond to its wallet address —
// fabricating one would make it cryptographically invalid. The
// Customer Portal connects via MetaMask directly instead of relying
// on a stored key.

const firstNames = ["Aarav","Vivaan","Aditya","Ishaan","Kabir","Ananya","Diya","Myra","Sara","Anika",
    "Rohan","Karthik","Priya","Neha","Sanjay","Meera","Arjun","Kavya","Nikhil","Pooja"];
const lastNames = ["Sharma","Verma","Gupta","Iyer","Reddy","Nair","Menon","Rao","Patel","Singh",
    "Kumar","Das","Chatterjee","Mehta","Joshi","Kapoor","Bose","Pillai","Chauhan","Bhatt"];
const cities = [
    { city: "Chennai", state: "Tamil Nadu", pincode: "600001" },
    { city: "Mumbai", state: "Maharashtra", pincode: "400001" },
    { city: "Bengaluru", state: "Karnataka", pincode: "560001" },
    { city: "Delhi", state: "Delhi", pincode: "110001" },
    { city: "Hyderabad", state: "Telangana", pincode: "500001" },
    { city: "Kolkata", state: "West Bengal", pincode: "700001" },
    { city: "Pune", state: "Maharashtra", pincode: "411001" },
    { city: "Ahmedabad", state: "Gujarat", pincode: "380001" }
];
const occupations = ["Software Engineer","Bank Manager","Teacher","Doctor","Accountant",
    "Business Owner","Government Employee","Consultant","Designer","Analyst"];
const employers = ["TCS","Infosys","Wipro","HDFC Bank","ICICI Bank","State Bank of India",
    "Self Employed","Reliance Industries","Cognizant","Tech Mahindra"];

function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function randomDigits(length) {
    let result = "";
    for (let i = 0; i < length; i++) {
        result += Math.floor(Math.random() * 10);
    }
    return result;
}

function randomPAN() {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let pan = "";
    for (let i = 0; i < 5; i++) pan += letters[Math.floor(Math.random() * letters.length)];
    pan += randomDigits(4);
    pan += letters[Math.floor(Math.random() * letters.length)];
    return pan;
}

function randomDOB() {
    const year = 1965 + Math.floor(Math.random() * 38);
    const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, "0");
    const day = String(1 + Math.floor(Math.random() * 28)).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function randomRegistrationDate() {
    const now = new Date();
    const past = new Date(now.getTime() - Math.floor(Math.random() * 2 * 365 * 24 * 60 * 60 * 1000));
    return past.toISOString().split("T")[0];
}

async function fillDemoProfiles() {
    const client = new MongoClient(MONGO_URI);

    try {
        await client.connect();
        console.log("Connected to MongoDB.");

        const db = client.db(DB_NAME);
        const collection = db.collection(COLLECTION_NAME);

        const cursor = collection.find({
            $or: [
                { full_name: null },
                { full_name: { $exists: false } }
            ]
        });

        let updated = 0;

        for await (const doc of cursor) {
            const firstName = pick(firstNames);
            const lastName = pick(lastNames);
            const fullName = `${firstName} ${lastName}`;
            const location = pick(cities);
            const emailSafeName = fullName.toLowerCase().replace(/\s+/g, ".");

            const update = {
                did: doc.did || `did:ethr:${doc.wallet_address || "0x0"}`,
                full_name: fullName,
                email: doc.email || `${emailSafeName}@example.com`,
                phone: doc.phone || `9${randomDigits(9)}`,
                address: doc.address ||
                    `${1 + Math.floor(Math.random() * 200)}, ${pick(["MG Road","Anna Salai","Park Street","Brigade Road","Church Street","Ring Road"])}, ${location.city}`,
                city: doc.city || location.city,
                state: doc.state || location.state,
                pincode: doc.pincode || location.pincode,
                country: doc.country || "India",
                date_of_birth: doc.date_of_birth || randomDOB(),
                aadhaar_number: doc.aadhaar_number || randomDigits(12),
                pan_number: doc.pan_number || randomPAN(),
                annual_income: doc.annual_income || (300000 + Math.floor(Math.random() * 1700000)),
                occupation: doc.occupation || pick(occupations),
                employer: doc.employer || pick(employers),
                registration_date: doc.registration_date || randomRegistrationDate(),
                bank_issuer: doc.bank_issuer || "Demo National Bank",
                salt: doc.salt || crypto.randomBytes(8).toString("hex")
                // wallet_private_key deliberately NOT generated here.
            };

            await collection.updateOne(
                { _id: doc._id },
                { $set: update }
            );

            updated++;
        }

        console.log(`Filled demo profile data for ${updated} customer record(s).`);

    } catch (error) {
        console.error("Fill failed:", error);
    } finally {
        await client.close();
    }
}

fillDemoProfiles();