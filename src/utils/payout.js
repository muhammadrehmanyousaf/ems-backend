// const { VendorBankDetails, VendorPayouts } = require("../models");

// const updateHeldPayoutsToBank = async (vendorId, transaction = null) => {
//   const t = transaction || (await sequelize.transaction());
//   const shouldCommit = !transaction;

//   try {
//     // Find all held payouts for this vendor
//     const heldPayouts = await VendorPayouts.findAll({
//       where: {
//         vendorId: vendorId,
//         status: "scheduled",
//         payoutMethod: "hold",
//       },
//       transaction: t,
//     });

//     if (heldPayouts.length === 0) {
//       if (shouldCommit) await t.commit();
//       return {
//         success: true,
//         message: "No held payouts found for this vendor",
//         updatedCount: 0,
//       };
//     }

//     // Verify vendor has active and verified bank details
//     const bankDetails = await VendorBankDetails.findOne({
//       where: {
//         userId: vendorId,
//         isActive: true,
//         isVerified: true,
//       },
//       transaction: t,
//     });

//     if (!bankDetails) {
//       if (shouldCommit) await t.commit();
//       return {
//         success: false,
//         message: "No verified bank details found for vendor",
//         updatedCount: 0,
//       };
//     }

//     // Update all held payouts to bank_transfer
//     const updateResult = await VendorPayouts.update(
//       {
//         payoutMethod: "bank_transfer",
//         notes: sequelize.fn(
//           "CONCAT",
//           sequelize.col("notes"),
//           ` | Updated to bank_transfer on ${new Date().toISOString()} - Bank: ${
//             bankDetails.bankName
//           }`
//         ),
//       },
//       {
//         where: {
//           vendorId: vendorId,
//           status: "scheduled",
//           payoutMethod: "hold",
//         },
//         transaction: t,
//       }
//     );

//     if (shouldCommit) await t.commit();

//     return {
//       success: true,
//       message: `Updated ${updateResult[0]} held payouts to bank_transfer`,
//       updatedCount: updateResult[0],
//       bankDetails: {
//         bankName: bankDetails.bankName,
//         accountHolderName: bankDetails.accountHolderName,
//       },
//     };
//   } catch (error) {
//     if (shouldCommit) await t.rollback();
//     throw error;
//   }
// };

// module.exports = updateHeldPayoutsToBank;

const {
  VendorBankDetails,
  VendorPayouts,
  sequelize: _sequelize,
} = require("../models");
const db = require("../models");
const sequelize = db.sequelize; // ensure sequelize available
const { Op } = require("sequelize");

const updateHeldPayoutsToBank = async (vendorId, transaction = null) => {
  // If caller passed transaction, use it and don't commit/rollback here.
  // Otherwise, create our own transaction and commit/rollback inside.
  const externalTx = !!transaction;
  const t = transaction || (await sequelize.transaction());

  try {
    // 1) find held payouts and collect their ids
    const heldPayouts = await VendorPayouts.findAll({
      where: {
        vendorId,
        status: "scheduled",
        payoutMethod: "hold",
      },
      attributes: [
        "id",
        "bookingId",
        "originalAmount",
        "payoutAmount",
        "notes",
      ],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!heldPayouts || heldPayouts.length === 0) {
      if (!externalTx) await t.commit();
      return {
        success: true,
        vendorId,
        message: "No held payouts found for this vendor",
        updatedCount: 0,
        updatedPayoutIds: [],
        bankDetails: null,
      };
    }

    const heldIds = heldPayouts.map((p) => p.id);

    // 2) check vendor bank details
    const bankDetails = await VendorBankDetails.findOne({
      where: {
        userId: vendorId,
        isActive: true,
        isVerified: true,
      },
      attributes: [
        "id",
        "bankName",
        "accountHolderName",
        "accountNumber",
        "iban",
      ],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!bankDetails) {
      if (!externalTx) await t.commit();
      return {
        success: false,
        vendorId,
        message: "No verified bank details found for vendor",
        updatedCount: 0,
        updatedPayoutIds: [],
        bankDetails: null,
      };
    }

    // 3) update held payouts -> bank_transfer and append notes
    const updateResult = await VendorPayouts.update(
      {
        payoutMethod: "bank_transfer",
        notes: sequelize.fn(
          "CONCAT",
          sequelize.col("notes"),
          ` | Updated to bank_transfer on ${new Date().toISOString()} - Bank: ${
            bankDetails.bankName
          }`
        ),
      },
      {
        where: {
          id: { [Op.in]: heldIds },
        },
        transaction: t,
      }
    );

    const updatedCount = Array.isArray(updateResult)
      ? updateResult[0]
      : updateResult; // sequelize returns [count] for update

    if (!externalTx) await t.commit();

    return {
      success: true,
      vendorId,
      message: `Updated ${updatedCount} held payout(s) to bank_transfer`,
      updatedCount: updatedCount,
      updatedPayoutIds: heldIds,
      bankDetails: {
        bankName: bankDetails.bankName,
        accountHolderName: bankDetails.accountHolderName,
      },
    };
  } catch (error) {
    if (!externalTx) await t.rollback();
    throw error;
  }
};

module.exports = updateHeldPayoutsToBank;
