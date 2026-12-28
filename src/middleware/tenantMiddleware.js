
const mongoose = require("mongoose");
const { getTenantConnection } = require("../mongodb");
const schemas = require("../schemas");

module.exports = async function (req, res, next) {
    console.log("Tenant Middleware Hit");

    try {
        // Attach SuperAdmin model from master database
        const masterDB = mongoose.connection.useDb("superadmin", {
            useCache: true
        });

        req.models = {
            SuperAdmin:
                masterDB.models.SuperAdmin ||
                masterDB.model("SuperAdmin", schemas.superAdminSchema)
        };

        // No tenant selected yet (Super Admin login)
        if (!req.session.databaseName) {
            return next();
        }

        // Load tenant database and models
        const tenant = await getTenantConnection(
            req.session.databaseName
        );

        // Attach tenant connection
        req.db = tenant.connection;

        // Attach tenant models
        const { connection, ...tenantModels } = tenant;
        Object.assign(req.models, tenantModels);

        console.log("Tenant Loaded:", req.session.databaseName);

        return next();

    } catch (error) {
        console.error("Tenant Middleware Error:", error);
        return res.status(500).send("Database Connection Error");
    }
};
