// recalculateService.js
const { getTenantModels } = require("./middleware/tenantDb");

/**
 * Recalculate farmer financial summary
 * @param {string} farmerId - The farmer ID
 * @param {Object} models - Tenant-specific models (optional, will get from session if not provided)
 * @param {Object} session - Express session object (optional, if models not provided)
 */
async function recalculateFarmer(farmerId, models = null, session = null) {
    try {
        if (!farmerId) return;

        // Get tenant-specific models if not provided
        let tenantModels = models;
        if (!tenantModels && session) {
            // If session is provided, get models from tenant connection
            tenantModels = await getTenantModels(session.databaseName);
        }

        if (!tenantModels) {
            console.error("No tenant models available for recalculation");
            return;
        }

        const { MilkCollection, Payment, PaymentTransaction } = tenantModels;

        /* =========================
           COLLECTION TOTALS
        ========================= */
        const collections = await MilkCollection.find({ farmerId });

        let totalLiters = 0;
        let grossAmount = 0;
        const uniqueDays = new Set();

        
collections.forEach(item => {
    totalLiters += Number(item.liters || 0);
    grossAmount += Number(item.totalAmount || 0);

    // Use actual milk collection date instead of record creation date
    const collectionDay = item.collectionDate || item.createdAt;

    if (collectionDay) {
        const day = new Date(collectionDay);

        if (!Number.isNaN(day.getTime())) {
            uniqueDays.add(
                day.toISOString().split("T")[0]
            );
        }
    }
});

        /* =========================
           PAYMENT TRANSACTIONS
        ========================= */
        const transactions = await PaymentTransaction.find({ farmerId });

        let settlementAmount = 0;
        let transactionBonus = 0;
        let transactionDeduction = 0;
        let transactionAdvance = 0;

        transactions.forEach(item => {
            const amount = Number(item.transactionAmount || 0);

            if (item.paymentType === "Deduction") {
                transactionDeduction += amount;
            } else if (item.paymentType === "Bonus") {
                transactionBonus += amount;
            } else if (item.paymentType === "Advance") {
                transactionAdvance += amount;
            } else if (item.paymentType === "Settlement") {
                settlementAmount += amount;
            }
        });

        /* =========================
           PAYMENT DOCUMENT
        ========================= */
        let payment = await Payment.findOne({ farmerId });

        if (!payment) {
            payment = await Payment.create({
                farmerId,
                totalCollectionDays: 0,
                totalLiters: 0,
                totalMilkAmount: 0,
                advanceAmount: 0,
                bonusAmount: 0,
                deductionAmount: 0,
                netPayableAmount: 0,
                paidAmount: 0,
                balanceDue: 0,
                paymentStatus: "Pending"
            });
        }

        const advance = transactionAdvance;
        const bonus = transactionBonus;
        const deduction = transactionDeduction;

        const netPayableAmount = grossAmount + bonus - advance - deduction;
        const rawBalance = netPayableAmount - settlementAmount;
        const balanceDue = rawBalance > 0 ? rawBalance : 0;
        const farmerOutstanding = rawBalance < 0 ? Math.abs(rawBalance) : 0;

        let paymentStatus = "Pending";

        if (farmerOutstanding > 0) {
            paymentStatus = "Farmer Due";
        } else if (balanceDue === 0 && farmerOutstanding === 0) {
            paymentStatus = "Paid";
        } else if (settlementAmount > 0) {
            paymentStatus = "Partial";
        }

        await Payment.updateOne(
            { farmerId },
            {
                totalCollectionDays: uniqueDays.size,
                totalLiters,
                totalMilkAmount: grossAmount,
                advanceAmount: advance,
                bonusAmount: bonus,
                deductionAmount: deduction,
                paidAmount: settlementAmount,
                netPayableAmount,
                balanceDue,
                farmerOutstanding,
                paymentStatus
            }
        );

        console.log(`Recalculation completed for Farmer ${farmerId}`);
    } catch (err) {
        console.log("Recalculate Error:", err);
    }
}

/**
 * Recalculate farmer with explicit tenant models
 * @param {string} farmerId - The farmer ID
 * @param {Object} models - Tenant-specific models
 */
async function recalculateFarmerWithModels(farmerId, models) {
    return recalculateFarmer(farmerId, models);
}

module.exports = {
    recalculateFarmer,
    recalculateFarmerWithModels
};