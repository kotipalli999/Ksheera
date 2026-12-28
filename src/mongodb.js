
require("dotenv").config();

const mongoose = require("mongoose");

const {
    collectionAgentSchema,
    counterSchema,
    farmerSchema,
    milkCollectionSchema,
    farmerLedgerSchema,
    paymentSchema,
    paymentTransactionSchema,
    baseRateSchema,
    fatRateSchema
} = require("./schemas");

// ==========================================================
// MASTER DATABASE CONNECTION
// ==========================================================

if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing from environment variables.");
}

const connectDB = mongoose.connect(process.env.MONGODB_URI, {
    maxPoolSize: 50,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 10000
});

// ==========================================================
// MASTER DATABASE MODELS
// ==========================================================

const CollectionAgent =
    mongoose.models.CollectionAgent ||
    mongoose.model("CollectionAgent", collectionAgentSchema);

const Counter =
    mongoose.models.Counter ||
    mongoose.model("Counter", counterSchema);

// ==========================================================
// TENANT DATABASE CONNECTION (SaaS)
// ==========================================================

const tenantConnections = new Map();

async function getTenantConnection(databaseName) {

    // Validate tenant database name
    if (
        typeof databaseName !== "string" ||
        !/^ksheera_[a-zA-Z0-9_]+$/.test(databaseName)
    ) {
        throw new Error("Invalid tenant database name.");
    }

    // Return cached tenant models
    if (tenantConnections.has(databaseName)) {
        return tenantConnections.get(databaseName);
    }

    // Select tenant database using existing connection
    const connection = mongoose.connection.useDb(databaseName, {
        useCache: true
    });

    // Register tenant models
    const Farmer =
        connection.models.Farmer ||
        connection.model("Farmer", farmerSchema);

    const MilkCollection =
        connection.models.MilkCollection ||
        connection.model("MilkCollection", milkCollectionSchema);

    const FarmerLedger =
        connection.models.FarmerLedger ||
        connection.model("FarmerLedger", farmerLedgerSchema);

    const Payment =
        connection.models.Payment ||
        connection.model("Payment", paymentSchema);

    const PaymentTransaction =
        connection.models.PaymentTransaction ||
        connection.model("PaymentTransaction", paymentTransactionSchema);

    const BaseRate =
        connection.models.BaseRate ||
        connection.model("BaseRate", baseRateSchema);

    const FatRate =
        connection.models.FatRate ||
        connection.model("FatRate", fatRateSchema);

    const TenantCounter =
        connection.models.Counter ||
        connection.model("Counter", counterSchema);

    const tenantModels = {
        connection,
        Farmer,
        MilkCollection,
        FarmerLedger,
        Payment,
        PaymentTransaction,
        BaseRate,
        FatRate,
        Counter: TenantCounter
    };

    tenantConnections.set(databaseName, tenantModels);

    console.log(`Tenant DB Ready: ${databaseName}`);

    return tenantModels;
}

// ==========================================================
// EXPORTS
// ==========================================================

module.exports = {
    mongoose,
    connectDB,
    CollectionAgent,
    Counter,
    getTenantConnection,
    farmerLedgerSchema
};
