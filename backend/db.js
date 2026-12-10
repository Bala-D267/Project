const { MongoClient } = require("mongodb");

const MONGO_URI = "mongodb://127.0.0.1:27017";

const client = new MongoClient(MONGO_URI);

let db;

async function connectDB() {
    try {
        await client.connect();

        db = client.db("decentralized_kyc");

        console.log("MongoDB connected successfully");

        return db;
    } catch (error) {
        console.error("MongoDB connection failed:", error);
        throw error;
    }
}

function getDB() {
    return db;
}

module.exports = {
    connectDB,
    getDB
};