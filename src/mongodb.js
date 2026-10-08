require("dotenv").config();

const mongoose = require("mongoose");

const {
    collectionAgentSchema,
    counterSchema,
    farmerSchema,
    milkCollectionSchema,
    farmerLedgerSchema,       // NEW
    paymentSchema,
    paymentTransactionSchema,
    baseRateSchema,
    fatRateSchema
} = require("./schemas");
// ==========================================================
// MASTER DATABASE CONNECTION
// ==========================================================

mongoose.connect(process.env.MONGODB_URI)
.then(() => {
    console.log("MongoDB Atlas Connected Successfully");
})
.catch((err) => {
    console.log("MongoDB Connection Error:", err);
});

// ==========================================================
// MASTER DATABASE MODELS
// ==========================================================

// Collection Agent = Tenant (Master Database)
const CollectionAgent =
    mongoose.models.CollectionAgent ||
    mongoose.model("CollectionAgent", collectionAgentSchema);

// Counter Collection
const Counter =
    mongoose.models.Counter ||
    mongoose.model("Counter", counterSchema);

// ==========================================================
// TENANT DATABASE CONNECTION (SaaS)
// ==========================================================

const tenantConnections = {};

async function getTenantConnection(databaseName) {

    if (!databaseName) {
        throw new Error("Tenant database name is required.");
    }

    if (tenantConnections[databaseName]) {
        return tenantConnections[databaseName];
    }

    const connection = mongoose.connection.useDb(databaseName, {
        useCache: true
    });

    // ============================
    // Tenant Models
    // ============================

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

    tenantConnections[databaseName] = {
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

    console.log(`Tenant DB Ready : ${databaseName}`);

    return tenantConnections[databaseName];
}
// ==========================================================
// EXPORTS
// ==========================================================

module.exports = {
    mongoose,
    CollectionAgent,
    Counter,
    getTenantConnection,
    farmerLedgerSchema   // ✅ ADD THIS LINE
};