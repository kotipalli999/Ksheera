// middleware/modelRegistry.js

const farmerSchema = new mongoose.Schema({
    farmerId: { type: String, unique: true, required: true },
    name: { type: String, required: true },
    username: { type: String, unique: true, required: true },
    password: { type: String, required: true },
    mobile: { type: String, required: true },
    village: { type: String },
    preferredMilkType: { type: String, default: 'Buffalo' },
    status: { type: String, default: 'Active' },
    createdAt: { type: Date, default: Date.now }
});

const milkCollectionSchema = new mongoose.Schema({ 
    collectionAgent: { 
        type: mongoose.Schema.Types.ObjectId,
        required: true 
    },
    farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farmer', required: true },
    session: { type: String, enum: ['Morning', 'Evening'], required: true },
    milkType: { type: String, required: true },
    readingSource: { type: String, default: 'Machine' },
    liters: { type: Number, required: true },
    fat: { type: Number, required: true },
    snf: { type: Number, default: 0 },
    calcMethod: {
    type: String,
    enum: ['dynamicTS', 'twoAxis', 'fatBased', 'manualRate'],
    default: 'fatBased'
},
rate: { type: Number, default: 0 },
manualRate: {
    type: Number,
    default: 0,
    min: 0
},
fatPrice: { type: Number, default: 0 },
    snfPrice: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    collectionDate: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now }
});

const paymentSchema = new mongoose.Schema({
    farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farmer', required: true },
    totalCollectionDays: { type: Number, default: 0 },
    totalLiters: { type: Number, default: 0 },
    totalMilkAmount: { type: Number, default: 0 },
    advanceAmount: { type: Number, default: 0 },
    bonusAmount: { type: Number, default: 0 },
    deductionAmount: { type: Number, default: 0 },
    netPayableAmount: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    balanceDue: { type: Number, default: 0 },
    farmerOutstanding: { type: Number, default: 0 },
    paymentStatus: { type: String, default: 'Pending' },
    lastPaymentMethod: { type: String, default: '' },
    lastPaymentDate: { type: Date, default: null },
    pdfGenerated: { type: Boolean, default: false },
    whatsappSent: { type: Boolean, default: false },
    remarks: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

const paymentTransactionSchema = new mongoose.Schema({
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true },
    farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farmer', required: true },
    transactionNumber: { type: String, unique: true, required: true },
    paymentType: { type: String, enum: ['Settlement', 'Advance', 'Bonus', 'Deduction'], required: true },
    transactionAmount: { type: Number, required: true },
    paymentMethod: { type: String, required: true },
    paymentDate: { type: Date, default: Date.now },
    remarks: { type: String, default: '' },
    transactionReference: { type: String, default: '' },
    paymentStatus: { type: String, default: 'Pending' },
    pdfGenerated: { type: Boolean, default: false },
    pdfGeneratedAt: { type: Date, default: null },
    whatsappSent: { type: Boolean, default: false },
    whatsappSentAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now }
});

const baseRateSchema = new mongoose.Schema({
    milkType: { type: String, required: true, unique: true },
    tsRate: { type: Number, default: 0 },
    fatPrice: { type: Number, default: 0 },
    snfPrice: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now }
});

const fatRateSchema = new mongoose.Schema({
    milkType: { type: String, required: true },
    fromFat: { type: Number, required: true },
    toFat: { type: Number, required: true },
    rate: { type: Number, required: true },
    effectiveFrom: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now }
});

// Model names
const MODEL_NAMES = {
    FARMER: 'Farmer',
    MILK_COLLECTION: 'MilkCollection',
    PAYMENT: 'Payment',
    PAYMENT_TRANSACTION: 'PaymentTransaction',
    BASE_RATE: 'BaseRate',
    FAT_RATE: 'FatRate'
};

// Cache for models per connection
const modelCache = new Map();

/**
 * Get all models for a tenant connection
 * @param {mongoose.Connection} connection - The tenant connection
 * @returns {Object} Model objects
 */
function getModels(connection) {
    // Check cache first
    const connectionId = connection.id;
    if (modelCache.has(connectionId)) {
        return modelCache.get(connectionId);
    }

    // Create models for this connection
    const models = {
        Farmer: connection.model(MODEL_NAMES.FARMER, farmerSchema),
        MilkCollection: connection.model(MODEL_NAMES.MILK_COLLECTION, milkCollectionSchema),
        Payment: connection.model(MODEL_NAMES.PAYMENT, paymentSchema),
        PaymentTransaction: connection.model(MODEL_NAMES.PAYMENT_TRANSACTION, paymentTransactionSchema),
        BaseRate: connection.model(MODEL_NAMES.BASE_RATE, baseRateSchema),
        FatRate: connection.model(MODEL_NAMES.FAT_RATE, fatRateSchema)
    };

    // Cache models
    modelCache.set(connectionId, models);

    return models;
}

/**
 * Clear model cache for a connection
 * @param {string} connectionId - The connection ID
 */
function clearModelCache(connectionId) {
    modelCache.delete(connectionId);
}

module.exports = {
    getModels,
    clearModelCache,
    MODEL_NAMES
};