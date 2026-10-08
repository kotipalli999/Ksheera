const mongoose = require("mongoose");

function createModels(db, schemas) {
    return {

       
        Farmer:
            db.models.Farmer ||
            db.model(
                "Farmer",
                schemas.farmerSchema
            ),

        MilkCollection:
            db.models.MilkCollection ||
            db.model(
                "MilkCollection",
                schemas.milkCollectionSchema
            ),
            FarmerLedger:
    db.models.FarmerLedger ||
    db.model(
        "FarmerLedger",
        schemas.farmerLedgerSchema
    ),

        BaseRate:
            db.models.BaseRate ||
            db.model(
                "BaseRate",
                schemas.baseRateSchema
            ),

        FatRate:
            db.models.FatRate ||
            db.model(
                "FatRate",
                schemas.fatRateSchema
            ),

        Payment:
            db.models.Payment ||
            db.model(
                "Payment",
                schemas.paymentSchema
            ),

        PaymentTransaction:
            db.models.PaymentTransaction ||
            db.model(
                "PaymentTransaction",
                schemas.paymentTransactionSchema
            ),

        Counter:
            db.models.Counter ||
            db.model(
                "Counter",
                schemas.counterSchema
            )
    };
}

module.exports = {
    createModels
};