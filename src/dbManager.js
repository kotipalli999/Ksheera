const mongoose = require("mongoose");

const connections = {};

async function getTenantConnection(databaseName) {

    try {

        // ✅ Added validation (no existing code changed)
        if (!databaseName) {
            throw new Error("Tenant database name is required.");
        }

        if (!databaseName.startsWith("ksheera_")) {
            throw new Error(`Invalid tenant database: ${databaseName}`);
        }

        if (connections[databaseName]) {
            return connections[databaseName];
        }

        const baseUri =
            process.env.MONGODB_URI;

        const tenantUri =
            baseUri.replace(
                "/?appName=Cluster0",
                `/${databaseName}?appName=Cluster0`
            );

        const connection =
            await mongoose
                .createConnection(tenantUri)
                .asPromise();

        connections[databaseName] =
            connection;

        console.log(
            `Connected To Tenant DB : ${databaseName}`
        );

        return connection;

    } catch (error) {

        console.log(
            "Tenant DB Connection Error:",
            error
        );

        throw error;
    }
}

module.exports = {
    getTenantConnection
};