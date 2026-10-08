const mongoose = require("mongoose");
const { getTenantConnection } = require("../dbManager");
const { createModels } = require("../modelFactory");
const schemas = require("../schemas");

module.exports = async function (req, res, next) {
    console.log("Tenant Middleware Hit");

    try {

        // Always attach SuperAdmin model
        const masterDB = mongoose.connection.useDb("superadmin");

        req.models = {
            SuperAdmin:
                masterDB.models.SuperAdmin ||
                masterDB.model("SuperAdmin", schemas.superAdminSchema)
        };

        // If no tenant session, Super Admin login can still work
        if (!req.session.databaseName) {
            return next();
        }

        // Tenant database
        const db = await getTenantConnection(req.session.databaseName);

        req.db = db;

        // Add tenant models
        Object.assign(req.models, createModels(db, schemas));

        console.log("Tenant Loaded:", req.session.databaseName);

        next();

    } catch (error) {
        console.log("Tenant Middleware Error:", error);
        res.status(500).send("Database Connection Error");
    }
};