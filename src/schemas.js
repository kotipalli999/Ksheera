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
    // ============================================================
    // AGENT AUTO ID
    // ============================================================
    agentId: {
        type: String,
        unique: true,
        index: true
    },

    // ============================================================
    // SAAS TENANT DETAILS (NEW)
    // ============================================================
    tenantId: {
        type: String,
        required: true,
        unique: true,
        index: true,
        trim: true
    },

    tenantName: {
        type: String,
        required: true,
        trim: true,
        index: true
    },

    databaseName: {
        type: String,
        required: true,
        unique: true,
        index: true,
        trim: true
    },

    // ============================================================
    // DAIRY OWNER DETAILS (NEW)
    // ============================================================
    ownerName: {
        type: String,
        required: true,
        trim: true
    },

    ownerEmail: {
        type: String,
        required: true,
        trim: true,
        lowercase: true
    },

    ownerMobile: {
        type: String,
        required: true,
        trim: true
    },

    district: {
        type: String,
        required: true,
        trim: true
    },

    mandal: {
        type: String,
        required: true,
        trim: true
    },

    plan: {
        type: String,
        required: true,
        trim: true
    },

    // ============================================================
    // COLLECTION AGENT DETAILS
    // ============================================================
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
        trim: true,
        lowercase: true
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
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
        index: true
    },

    // ============================================================
    // COLLECTION CENTER DETAILS
    // ============================================================
    centerName: {
        type: String,
        required: true,
        trim: true
    },

    village: {
        type: String,
        trim: true
    },

    // ============================================================
    // ACCOUNT STATUS
    // ============================================================
    status: {
        type: String,
        enum: ["Active", "Inactive", "Blocked"],
        default: "Active"
    },

    subscriptionStatus: {
        type: String,
        enum: ["Trial", "Active", "Expired", "Suspended"],
        default: "Trial"
    },

    role: {
        type: String,
        default: "COLLECTION_AGENT"
    },

    // ============================================================
    // LOGIN TRACKING
    // ============================================================
    lastLoginAt: {
        type: Date,
        default: null
    },

    passwordChangedAt: {
        type: Date,
        default: null
    },
    // PASSWORD RESET
resetPasswordToken: {
    type: String,
    default: null,
    select: false
},

resetPasswordExpires: {
    type: Date,
    default: null,
    select: false
}

},
{
    collection: "collectionagents",
    timestamps: true
}
);

// ============================================================
// COLLECTION AGENT ID AUTO-INCREMENT (UNCHANGED)
// ============================================================

collectionAgentSchema.pre("save", async function () {

    if (!this.isNew) return;

    const Counter = this.db.model("Counter");

    const counter = await Counter.findByIdAndUpdate(
        "agentId",
        { $inc: { seq: 1 } },
        {
            returnDocument: "after",
            upsert: true
        }
    );

    this.agentId = `AG-${String(counter.seq).padStart(4, "0")}`;

});
// ============================================================
// 🚜 FARMER SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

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
    }

},
{
    timestamps: true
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
            returnDocument: "after",
            upsert: true
        }
    );

    this.farmerId = `FR-${String(counter.seq).padStart(4, "0")}`;
});

// ============================================================
// 🥛 MILK COLLECTION SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

// ============================================================
// 🥛 MILK COLLECTION SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const milkCollectionSchema = new mongoose.Schema(
{
    // ============================================================
    // COLLECTION AGENT (MASTER DATABASE)
    // ============================================================
    collectionAgent: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        index: true
    },

    // ============================================================
    // AUTO COLLECTION ID
    // ============================================================
    collectionId: {
        type: String,
        unique: true,
        index: true
    },

    // ============================================================
    // FARMER REFERENCE (TENANT DATABASE)
    // ============================================================
    farmerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Farmer",
        required: true,
        index: true
    },

    // ============================================================
    // FARMER SNAPSHOT
    // ============================================================
    farmerCode: {
        type: String,
        required: true,
        index: true
    },

    farmerName: {
        type: String,
        required: true,
        trim: true
    },

    village: {
        type: String,
        trim: true
    },

    // ============================================================
    // SESSION
    // ============================================================
    session: {
        type: String,
        enum: ["Morning", "Evening"],
        required: true,
        index: true
    },

    // ============================================================
    // MILK TYPE
    // ============================================================
    milkType: {
        type: String,
        enum: ["Buffalo", "Cow", "Mixed"],
        required: true,
        index: true
    },

    // ============================================================
    // MACHINE / MANUAL ENTRY
    // ============================================================
    readingSource: {
        type: String,
        enum: ["Machine", "Manual"],
        default: "Machine"
    },

    // ============================================================
    // MILK VALUES
    // ============================================================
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

    // ============================================================
    // CALCULATION METHOD
    // ============================================================
    calcMethod: {
    type: String,
    enum: ["dynamicTS", "twoAxis", "fatBased", "manualRate"],
    default: "fatBased"
},
    // ============================================================
    // RATE DETAILS
    // ============================================================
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
manualRate: {
    type: Number,
    default: 0,
    min: 0
},
    totalAmount: {
        type: Number,
        required: true,
        min: 0
    },

    // ============================================================
    // COLLECTION DATE
    // ============================================================
    collectionDate: {
        type: Date,
        default: Date.now,
        index: true
    }

},
{
    timestamps: true
});

// ============================================================
// ONE COLLECTION PER FARMER PER SESSION PER DAY
// ============================================================

milkCollectionSchema.index(
    {
        farmerId: 1,
        collectionDate: 1,
        session: 1
    },
    {
        unique: true
    }
);

// ============================================================
// AUTO GENERATE MILK COLLECTION ID
// ============================================================

milkCollectionSchema.pre("save", async function () {

    if (!this.isNew) return;

    const Counter = this.db.model("Counter");

    const counter = await Counter.findByIdAndUpdate(
        "collectionId",
        { $inc: { seq: 1 } },
        {
            returnDocument: "after",
            upsert: true
        }
    );

    this.collectionId = `MC-${String(counter.seq).padStart(6, "0")}`;
});
//farmer ledger schema//
// ============================================================
// 📒 FARMER LEDGER SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

const farmerLedgerSchema = new mongoose.Schema(
{
    ledgerId: {
        type: String,
        unique: true,
        index: true
    },

    farmerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Farmer",
        required: true,
        index: true
    },

    transactionType: {
        type: String,
        enum: [
            "Milk Collection",
            "Payment",
            "Advance",
            "Deduction",
            "Bonus",
            "Adjustment"
        ],
        required: true
    },

    // Reference to MilkCollection / PaymentTransaction / etc.
    referenceId: {
        type: String,
        default: ""
    },

    description: {
        type: String,
        default: ""
    },

    credit: {
        type: Number,
        default: 0,
        min: 0
    },

    debit: {
        type: Number,
        default: 0,
        min: 0
    },

    balance: {
        type: Number,
        default: 0
    },

    transactionDate: {
        type: Date,
        default: Date.now,
        index: true
    },

    remarks: {
        type: String,
        default: ""
    }

},
{
    timestamps: true
}
);

// ============================================================
// 🔢 LEDGER ID AUTO-INCREMENT
// ============================================================

farmerLedgerSchema.pre("save", async function () {

    if (!this.isNew) return;

    const Counter = this.db.model("Counter");

    const counter = await Counter.findByIdAndUpdate(
        "ledgerId",
        { $inc: { seq: 1 } },
        {
            returnDocument: "after",
            upsert: true
        }
    );

    this.ledgerId = `LD-${String(counter.seq).padStart(6, "0")}`;
});
// ============================================================
// 💳 PAYMENT SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

// ============================================================
// 💳 PAYMENT SCHEMA
// ⚠️ TENANT DATABASE ONLY
// One payment summary document per farmer.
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
    }

},
{
    timestamps: true
});
// ============================================================
// 💰 PAYMENT TRANSACTION SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

// ============================================================
// 💰 PAYMENT TRANSACTION SCHEMA
// ⚠️ TENANT DATABASE ONLY
// Stores every payment transaction for a farmer.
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
    }

},
{
    timestamps: true
}
);


// ============================================================
// 🔢 TRANSACTION NUMBER AUTO-INCREMENT
// ============================================================

paymentTransactionSchema.pre("save", async function () {

    if (!this.isNew) return;

    const Counter = this.db.model("Counter");

    const counter = await Counter.findByIdAndUpdate(
        "transactionNumber",
        { $inc: { seq: 1 } },
        {
            returnDocument: "after",
            upsert: true
        }
    );

    this.transactionNumber =
        `TXN-${String(counter.seq).padStart(4, "0")}`;
});

// ============================================================
// 📊 BASE RATE SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

// ============================================================
// 📊 BASE RATE SCHEMA
// ⚠️ TENANT DATABASE ONLY
// Stores base milk rate configuration for each milk type.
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
    }

},
{
    timestamps: true
});
// ============================================================
// 🥛 FAT RATE SCHEMA
// ⚠️ TENANT DATABASE ONLY
// ============================================================

// ============================================================
// 🥛 FAT RATE SCHEMA
// ⚠️ TENANT DATABASE ONLY
// Stores fat-wise rate slabs for each milk type.
// ============================================================

const fatRateSchema = new mongoose.Schema(
{
    // ============================================================
    // MILK TYPE (Separate Charts for Cow & Buffalo)
    // ============================================================
    milkType: {
        type: String,
        required: true,
        enum: ["Buffalo", "Cow"],
        index: true
    },

    // ============================================================
    // FAT SLAB RANGE
    // ============================================================
    fromFat: {
        type: Number,
        required: true,
        min: 0
    },

    toFat: {
    type: Number,
    required: true,
    min: 0,
    validate: {
        validator: function (value) {
            return value >= this.fromFat;
        },
        message: "toFat must be greater than or equal to fromFat"
    }
},
    // Rate Per Liter for this FAT Slab
    rate: {
        type: Number,
        required: true,
        min: 0
    },

    // ============================================================
    // CHART VERSION (Effective Date)
    // ============================================================
    effectiveFrom: {
        type: Date,
        required: true,
        index: true
    }

},
{
    collection: "fatrates",
    timestamps: true
}
);

// ============================================================
// INDEXES
// ============================================================

// Faster search during Milk Collection
fatRateSchema.index({
    milkType: 1,
    effectiveFrom: -1,
    fromFat: 1
});

// Prevent duplicate slab for same chart
fatRateSchema.index(
    {
        milkType: 1,
        effectiveFrom: 1,
        fromFat: 1,
        toFat: 1
    },
    {
        unique: true
    }
);
const superAdminSchema = new mongoose.Schema(
  {
    superAdminId: {
      type: String,
      required: true,
      unique: true,
      default: "SA001"
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,   // bcrypt hashed password
    },
    resetPasswordToken: {
    type: String,
    default: null,
    select: false
},

resetPasswordExpires: {
    type: Date,
    default: null,
    select: false
},

    mobile: {
      type: String,
      required: true,
      trim: true,
    },

    role: {
      type: String,
      enum: ["SUPER_ADMIN"],
      default: "SUPER_ADMIN",
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    }
  },
  {
    collection: "superadmins",
    timestamps: true      // Automatically creates createdAt & updatedAt
  }
);



// ============================================================
// 📤 EXPORTS
// ============================================================

module.exports = {
    counterSchema,
    collectionAgentSchema,
    farmerSchema,
    milkCollectionSchema,
    farmerLedgerSchema,
    paymentSchema,
    paymentTransactionSchema,
    baseRateSchema,
    superAdminSchema,   // ✅ Use camelCase
    fatRateSchema
};