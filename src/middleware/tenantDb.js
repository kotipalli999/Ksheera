const { getTenantConnection }
    = require("../dbManager");

const { createModels }
    = require("../modelFactory");

const schemas =
    require("../schemas");

module.exports =
async function (
    req,
    res,
    next
) {
    console.log("Tenant Middleware Hit");
console.log("DB Name:", req.session.databaseName);


    try {

        if (
            !req.session.databaseName
        ) {
            return next();
        }

        const db =
            await getTenantConnection(
                req.session.databaseName
            );

        req.db = db;

        req.models =
            createModels(
                db,
                schemas
            );
            console.log(
    "Tenant Loaded:",
    req.session.databaseName
);

        next();

    } catch (error) {

        console.log(
            "Tenant Middleware Error:",
            error
        );

        res
            .status(500)
            .send(
                "Database Connection Error"
            );
    }
};