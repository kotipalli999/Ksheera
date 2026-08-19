require("dotenv").config();

const mongoose = require("mongoose");

const {
    collectionAgentSchema,
    counterSchema
} = require("./schemas");

mongoose.connect(process.env.MONGODB_URI)
.then(() => {
    console.log("MongoDB Atlas Connected Successfully");
})
.catch((err) => {
    console.log("MongoDB Connection Error:", err);
});

const CollectionAgent =
    mongoose.models.CollectionAgent ||
    mongoose.model(
        "CollectionAgent",
        collectionAgentSchema
    );

const Counter =
    mongoose.models.Counter ||
    mongoose.model(
        "Counter",
        counterSchema
    );

module.exports = {
    CollectionAgent,
    Counter
};