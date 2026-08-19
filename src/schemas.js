const mongoose = require("mongoose");

// ============================================================
// 📊 COUNTER SCHEMA
// ============================================================

const counterSchema = new mongoose.Schema(
    {
        _id: {
            type: String,
            required: true
        },

        seq: {
            type: Number,
            default: 0,
            min: 0
        }
    },
    {
        versionKey: false
    }
);


// ============================================================
// 👤 COLLECTION AGENT SCHEMA
// ⚠️ MASTER DATABASE ONLY
// ============================================================

const collectionAgentSchema = new mongoose.Schema(
    {
        agentId: {
            type: String,
            unique: true,
            index: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        username: {
            type: String,
            required: true,
            unique: true,
            index: true,
            trim: true
        },

        password: {
            type: String,
            required: true
        },

        mobile: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            trim: true,
            lowercase: true
        },

        centerName: {
            type: String,
            trim: true
        },

        village: {
            type: String,
            trim: true
        },

        // Tenant DB associated with this agent
        databaseName: {
            type: String,
            required: true,
            index: true,
            trim: true
        },

        createdAt: {
            type: Date,
            default: Date.now
        }
    }
);


// ============================================================
// 🔢 COLLECTION AGENT ID AUTO-INCREMENT
// ============================================================

collectionAgentSchema.pre("save", async function () {

    if (!this.isNew) {
        return;
    }

    const Counter = this.db.model("Counter");

    const counter = await Counter.findByIdAndUpdate(
        "agentId",
        {
            $inc: {
                seq: 1
            }
        },
        {
            new: true,
            upsert: true
        }
    );

    this.agentId =
        `AG-${String(counter.seq).padStart(4, "0")}`;
});


// ============================================================
// 🚜 FARMER SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const farmerSchema = new mongoose.Schema(
    {
        farmerId: {
            type: String,
            unique: true,
            index: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        username: {
            type: String,
            required: true,
            unique: true,
            index: true,
            trim: true
        },

        password: {
            type: String,
            required: true
        },

        mobile: {
            type: String,
            required: true,
            trim: true,
            index: true
        },

        village: {
            type: String,
            trim: true
        },

        preferredMilkType: {
    type: String,
    enum: [
        "Buffalo",
        "Cow",
        "Both"
    ],
    default: "Buffalo"
},

        status: {
            type: String,
            enum: [
                "Active",
                "Inactive"
            ],
            default: "Active",
            index: true
        },

        createdAt: {
            type: Date,
            default: Date.now
        }
    }
);


// ============================================================
// 🔢 FARMER ID AUTO-INCREMENT
// ============================================================

farmerSchema.pre("save", async function () {

    if (!this.isNew) {
        return;
    }

    const Counter = this.db.model("Counter");

    const counter = await Counter.findByIdAndUpdate(
        "farmerId",
        {
            $inc: {
                seq: 1
            }
        },
        {
            new: true,
            upsert: true
        }
    );

    this.farmerId =
        `FR-${String(counter.seq).padStart(4, "0")}`;
});


// ============================================================
// 🥛 MILK COLLECTION SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const milkCollectionSchema = new mongoose.Schema(
    {
        // ObjectId of CollectionAgent from MASTER DB
        // No ref because it belongs to another DB.
        collectionAgent: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            index: true
        },

        farmerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Farmer",
            required: true,
            index: true
        },

        session: {
            type: String,
            enum: [
                "Morning",
                "Evening"
            ],
            required: true
        },

        milkType: {
            type: String,
            enum: [
                "Buffalo",
                "Cow",
                "Mixed"
            ],
            required: true,
            index: true
        },

        readingSource: {
            type: String,
            enum: [
                "Machine",
                "Manual"
            ],
            default: "Machine"
        },

        liters: {
            type: Number,
            required: true,
            min: 0
        },

        fat: {
            type: Number,
            required: true,
            min: 0
        },

        snf: {
            type: Number,
            default: 0,
            min: 0
        },

        calcMethod: {
            type: String,
            enum: [
                "dynamicTS",
                "twoAxis",
                "fatBased"
            ],
            default: "dynamicTS"
        },

        rate: {
            type: Number,
            default: 0,
            min: 0
        },

        fatPrice: {
            type: Number,
            default: 0,
            min: 0
        },

        snfPrice: {
            type: Number,
            default: 0,
            min: 0
        },

        totalAmount: {
            type: Number,
            required: true,
            min: 0
        },

        collectionDate: {
            type: Date,
            default: Date.now,
            index: true
        },

        createdAt: {
            type: Date,
            default: Date.now,
            index: true
        }
    }
);


// ============================================================
// 🚨 PREVENT DUPLICATE MILK COLLECTION
// ============================================================
//
// One farmer should normally have only one collection
// per session per day.
//
// Example:
//
// Farmer FR-0001
// 18-Aug-2026 Morning  → allowed
// 18-Aug-2026 Morning  → duplicate
// 18-Aug-2026 Evening  → allowed
//
// ============================================================

milkCollectionSchema.index(
    {
        farmerId: 1,
        collectionDate: 1,
        session: 1
    }
);


// ============================================================
// 💳 PAYMENT SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const paymentSchema = new mongoose.Schema(
    {
        farmerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Farmer",
            required: true,
            unique: true,
            index: true
        },

        totalCollectionDays: {
            type: Number,
            default: 0,
            min: 0
        },

        totalLiters: {
            type: Number,
            default: 0,
            min: 0
        },

        totalMilkAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        advanceAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        bonusAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        deductionAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        netPayableAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        paidAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        balanceDue: {
            type: Number,
            default: 0,
            min: 0
        },

        farmerOutstanding: {
            type: Number,
            default: 0,
            min: 0
        },

        paymentStatus: {
            type: String,
            enum: [
                "Pending",
                "Partial",
                "Paid",
                "Farmer Due"
            ],
            default: "Pending",
            index: true
        },

        lastPaymentMethod: {
            type: String,
            default: ""
        },

        lastPaymentDate: {
            type: Date,
            default: null
        },

        pdfGenerated: {
            type: Boolean,
            default: false
        },

        whatsappSent: {
            type: Boolean,
            default: false
        },

        remarks: {
            type: String,
            default: "",
            trim: true
        },

        createdAt: {
            type: Date,
            default: Date.now
        },

        updatedAt: {
            type: Date,
            default: Date.now
        }
    }
);


// ============================================================
// 💰 PAYMENT TRANSACTION SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const paymentTransactionSchema = new mongoose.Schema(
    {
        paymentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Payment",
            required: true,
            index: true
        },

        farmerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Farmer",
            required: true,
            index: true
        },

        transactionNumber: {
            type: String,
            unique: true,
            index: true
        },

        paymentType: {
            type: String,
            enum: [
                "Settlement",
                "Advance",
                "Bonus",
                "Deduction"
            ],
            required: true,
            index: true
        },

        transactionAmount: {
            type: Number,
            required: true,
            min: 0
        },

        paymentMethod: {
            type: String,
            enum: [
                "Cash",
                "UPI",
                "Bank Transfer",
                "Cheque"
            ],
            required: true
        },

        paymentDate: {
            type: Date,
            default: Date.now,
            index: true
        },

        remarks: {
            type: String,
            default: "",
            trim: true
        },

        transactionReference: {
            type: String,
            default: "",
            trim: true
        },

        paymentStatus: {
            type: String,
            enum: [
                "Pending",
                "Completed",
                "Cancelled"
            ],
            default: "Completed",
            index: true
        },

        pdfGenerated: {
            type: Boolean,
            default: false
        },

        pdfGeneratedAt: {
            type: Date,
            default: null
        },

        whatsappSent: {
            type: Boolean,
            default: false
        },

        whatsappSentAt: {
            type: Date,
            default: null
        },

        createdAt: {
            type: Date,
            default: Date.now
        }
    }
);


// ============================================================
// 🔢 TRANSACTION NUMBER AUTO-INCREMENT
// ============================================================

paymentTransactionSchema.pre(
    "save",
    async function () {

        if (!this.isNew) {
            return;
        }

        const Counter =
            this.db.model("Counter");

        const counter =
            await Counter.findByIdAndUpdate(
                "transactionNumber",
                {
                    $inc: {
                        seq: 1
                    }
                },
                {
                    new: true,
                    upsert: true
                }
            );

        this.transactionNumber =
            `TXN-${String(counter.seq).padStart(4, "0")}`;
    }
);


// ============================================================
// 📊 BASE RATE SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const baseRateSchema = new mongoose.Schema(
    {
        milkType: {
            type: String,
            required: true,
            unique: true,
            enum: [
                "Buffalo",
                "Cow",
                "Mixed"
            ],
            index: true
        },

        tsRate: {
            type: Number,
            default: 0,
            min: 0
        },

        fatPrice: {
            type: Number,
            default: 0,
            min: 0
        },

        snfPrice: {
            type: Number,
            default: 0,
            min: 0
        },

        updatedAt: {
            type: Date,
            default: Date.now
        }
    }
);


// ============================================================
// 🥛 FAT RATE SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const fatRateSchema = new mongoose.Schema(
    {
        milkType: {
            type: String,
            required: true,
            enum: [
                "Buffalo",
                "Cow",
                "Mixed"
            ],
            index: true
        },

        fromFat: {
            type: Number,
            required: true,
            min: 0
        },

        toFat: {
            type: Number,
            required: true,
            min: 0
        },

        rate: {
            type: Number,
            required: true,
            min: 0
        },

        effectiveFrom: {
            type: Date,
            required: true,
            index: true
        },

        createdAt: {
            type: Date,
            default: Date.now
        }
    }
);


// ============================================================
// 📈 FAT RATE INDEX
// ============================================================

fatRateSchema.index({
    milkType: 1,
    effectiveFrom: -1,
    fromFat: 1
});


// ============================================================
// 📤 EXPORTS
// ============================================================

module.exports = {

    counterSchema,

    collectionAgentSchema,

    farmerSchema,

    milkCollectionSchema,

    paymentSchema,

    paymentTransactionSchema,

    baseRateSchema,

    fatRateSchema

};