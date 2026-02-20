const {
  VendorBankDetails,
  VendorPayouts,
  User,
  UserRoleMap,
  Role,
} = require("../models");
const { apiResponse } = require("../utils");
const { Op } = require("sequelize");
const db = require("../models");
const sequelize = db.sequelize;

/**
 * Add bank details for a vendor
 */
const addVendorBankDetails = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const vendorId = req.user.id;
    const {
      bankName,
      accountHolderName,
      accountNumber,
      iban,
      branchCode,
      isActive = true,
    } = req.body;

    // Validate required fields
    if (!bankName || !accountHolderName || !accountNumber) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Bank name, account holder name, and account number are required"
      );
    }

    // Check if vendor exists and is actually a vendor
    const vendor = await User.findByPk(vendorId, { transaction });
    if (!vendor || !vendor.isVendor) {
      await transaction.rollback();
      return apiResponse(res, 403, false, "Only vendors can add bank details");
    }

    // Check for duplicate account number for this vendor
    const existingBankDetails = await VendorBankDetails.findOne({
      where: {
        userId: vendorId,
        accountNumber: accountNumber,
        iban: iban,
      },
      transaction,
    });

    if (existingBankDetails) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Bank account with this account number already exists"
      );
    }

    // If this is set as active, deactivate all other bank details for this vendor
    if (isActive) {
      await VendorBankDetails.update(
        { isActive: false },
        {
          where: { userId: vendorId },
          transaction,
        }
      );
    }

    // Create new bank details
    const bankDetails = await VendorBankDetails.create(
      {
        userId: vendorId,
        bankName,
        accountHolderName,
        accountNumber,
        iban,
        branchCode,
        isActive,
        isVerified: false, // New accounts need verification
      },
      { transaction }
    );

    await transaction.commit();

    // Return bank details with masked account number for security
    const response = {
      ...bankDetails.toJSON(),
      accountNumber: accountNumber.replace(/(.{4})/, "****"), // Mask account number
    };

    return apiResponse(
      res,
      201,
      true,
      "Bank details added successfully. Verification pending.",
      response
    );
  } catch (error) {
    await transaction.rollback();
    console.error("Error adding vendor bank details:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error adding bank details: " + error.message
    );
  }
};

/**
 * Get all bank details for a vendor
 */
const getVendorBankDetails = async (req, res) => {
  try {
    const vendorId = req.user.id;

    const bankDetails = await VendorBankDetails.findAll({
      where: { userId: vendorId },
      order: [["createdAt", "DESC"]],
    });

    // Mask account numbers for security
    const maskedBankDetails = bankDetails.map((detail) => ({
      ...detail.toJSON(),
      accountNumber: detail.accountNumber.replace(/(.{4})/, "****"),
    }));

    return apiResponse(
      res,
      200,
      true,
      `${bankDetails.length} bank details found`,
      maskedBankDetails
    );
  } catch (error) {
    console.error("Error getting vendor bank details:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving bank details: " + error.message
    );
  }
};

/**
 * Update vendor bank details
 */
const updateVendorBankDetails = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const vendorId = req.user.id;
    const { id } = req.params;
    const {
      bankName,
      accountHolderName,
      accountNumber,
      iban,
      branchCode,
      isActive,
    } = req.body;

    const bankDetails = await VendorBankDetails.findOne({
      where: {
        id: id,
        userId: vendorId,
      },
      transaction,
    });

    if (!bankDetails) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Bank details not found");
    }

    // If account number is being changed, check for duplicates
    if (accountNumber && accountNumber !== bankDetails.accountNumber) {
      const existingBankDetails = await VendorBankDetails.findOne({
        where: {
          userId: vendorId,
          accountNumber: accountNumber,
          id: { [Op.ne]: id },
        },
        transaction,
      });

      if (existingBankDetails) {
        await transaction.rollback();
        return apiResponse(
          res,
          400,
          false,
          "Bank account with this account number already exists"
        );
      }
    }

    // If setting as active, deactivate others
    if (isActive === true) {
      await VendorBankDetails.update(
        { isActive: false },
        {
          where: {
            userId: vendorId,
            id: { [Op.ne]: id },
          },
          transaction,
        }
      );
    }

    // Update the bank details
    const updateData = {};
    if (bankName !== undefined) updateData.bankName = bankName;
    if (accountHolderName !== undefined)
      updateData.accountHolderName = accountHolderName;
    if (accountNumber !== undefined) {
      updateData.accountNumber = accountNumber;
      updateData.isVerified = false; // Re-verification needed if account number changes
    }
    if (iban !== undefined) updateData.iban = iban;
    if (branchCode !== undefined) updateData.branchCode = branchCode;
    if (isActive !== undefined) updateData.isActive = isActive;

    await bankDetails.update(updateData, { transaction });

    await transaction.commit();

    // Return updated details with masked account number
    const response = {
      ...bankDetails.toJSON(),
      accountNumber: bankDetails.accountNumber.replace(/(.{4})/, "****"),
    };

    return apiResponse(
      res,
      200,
      true,
      "Bank details updated successfully",
      response
    );
  } catch (error) {
    await transaction.rollback();
    console.error("Error updating vendor bank details:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error updating bank details: " + error.message
    );
  }
};

/**
 * Delete vendor bank details
 */
const deleteVendorBankDetails = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const vendorId = req.user.id;
    const { id } = req.params;

    const bankDetails = await VendorBankDetails.findOne({
      where: {
        id: id,
        userId: vendorId,
      },
      transaction,
    });

    if (!bankDetails) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Bank details not found");
    }

    // Check if this bank detail is being used in any pending payouts
    const pendingPayouts = await VendorPayouts.findOne({
      where: {
        vendorId: vendorId,
        status: { [Op.in]: ["scheduled", "processing"] },
      },
      transaction,
    });

    if (pendingPayouts && bankDetails.isActive) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Cannot delete active bank details with pending payouts"
      );
    }

    await bankDetails.destroy({ transaction });

    // If this was the active account, make another account active if available
    if (bankDetails.isActive) {
      const otherBankDetails = await VendorBankDetails.findOne({
        where: { userId: vendorId },
        order: [["createdAt", "DESC"]],
        transaction,
      });

      if (otherBankDetails) {
        await otherBankDetails.update({ isActive: true }, { transaction });
      }
    }

    await transaction.commit();

    return apiResponse(
      res,
      200,
      true,
      "Bank details deleted successfully",
      null
    );
  } catch (error) {
    await transaction.rollback();
    console.error("Error deleting vendor bank details:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error deleting bank details: " + error.message
    );
  }
};

/**
 * Set active bank account for vendor
 */
const setActiveBankDetails = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const vendorId = req.user.id;
    const { id } = req.params;

    // First, deactivate all bank details for this vendor
    await VendorBankDetails.update(
      { isActive: false },
      {
        where: { userId: vendorId },
        transaction,
      }
    );

    // Then activate the selected one
    const [updatedCount] = await VendorBankDetails.update(
      { isActive: true },
      {
        where: {
          id: id,
          userId: vendorId,
        },
        transaction,
      }
    );

    if (updatedCount === 0) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Bank details not found");
    }

    await transaction.commit();

    return apiResponse(
      res,
      200,
      true,
      "Active bank account updated successfully",
      null
    );
  } catch (error) {
    await transaction.rollback();
    console.error("Error setting active bank details:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error setting active bank account: " + error.message
    );
  }
};

// ADMIN FUNCTIONS

/**
 * Get all vendor bank details (Super Admin only)
 */
const getAllVendorBankDetails = async (req, res) => {
  try {
    const {
      vendorId,
      isVerified,
      isActive,
      limit = 50,
      offset = 0,
    } = req.query;

    const whereClause = {};
    if (vendorId) whereClause.userId = vendorId;
    if (isVerified !== undefined)
      whereClause.isVerified = isVerified === "true";
    if (isActive !== undefined) whereClause.isActive = isActive === "true";

    const bankDetails = await VendorBankDetails.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: "vendor",
          attributes: ["id", "fullName", "email", "phoneNumber"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: parseInt(limit),
      offset: parseInt(offset),
    });

    // Mask account numbers for security (even for admin)
    const maskedBankDetails = bankDetails.rows.map((detail) => ({
      ...detail.toJSON(),
      accountNumber: detail.accountNumber.replace(/(.{4})/, "****"),
    }));

    return apiResponse(
      res,
      200,
      true,
      `${bankDetails.count} bank details found`,
      {
        bankDetails: maskedBankDetails,
        pagination: {
          total: bankDetails.count,
          limit: parseInt(limit),
          offset: parseInt(offset),
          pages: Math.ceil(bankDetails.count / limit),
        },
      }
    );
  } catch (error) {
    console.error("Error getting all vendor bank details:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving bank details: " + error.message
    );
  }
};

/**
 * Verify vendor bank details (Super Admin only)
 */
const verifyVendorBankDetails = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { isVerified, notes } = req.body;

    const bankDetails = await VendorBankDetails.findByPk(id, {
      include: [
        {
          model: User,
          as: "vendor",
          attributes: ["id", "fullName", "email"],
        },
      ],
      transaction,
    });

    if (!bankDetails) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Bank details not found");
    }

    await bankDetails.update(
      {
        isVerified: isVerified,
        // You might want to add a notes field to track verification comments
      },
      { transaction }
    );

    await transaction.commit();

    // You might want to send notification to vendor about verification status
    // await sendVerificationNotification(bankDetails.vendor, isVerified);

    return apiResponse(
      res,
      200,
      true,
      `Bank details ${isVerified ? "verified" : "rejected"} successfully`,
      {
        bankDetailsId: id,
        vendorId: bankDetails.userId,
        vendorName: bankDetails.vendor.fullName,
        isVerified: isVerified,
      }
    );
  } catch (error) {
    await transaction.rollback();
    console.error("Error verifying vendor bank details:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error verifying bank details: " + error.message
    );
  }
};

/**
 * Get vendor bank details by vendor ID (Super Admin only)
 */
const getVendorBankDetailsByVendorId = async (req, res) => {
  try {
    const { vendorId } = req.params;

    const vendor = await User.findByPk(vendorId, {
      attributes: ["id", "fullName", "email", "isVendor"],
    });

    if (!vendor) {
      return apiResponse(res, 404, false, "Vendor not found");
    }

    if (!vendor.isVendor) {
      return apiResponse(res, 400, false, "User is not a vendor");
    }

    const bankDetails = await VendorBankDetails.findAll({
      where: { userId: vendorId },
      order: [["createdAt", "DESC"]],
    });

    // Mask account numbers
    const maskedBankDetails = bankDetails.map((detail) => ({
      ...detail.toJSON(),
      accountNumber: detail.accountNumber.replace(/(.{4})/, "****"),
    }));

    return apiResponse(
      res,
      200,
      true,
      `${bankDetails.length} bank details found for vendor`,
      {
        vendor: vendor,
        bankDetails: maskedBankDetails,
      }
    );
  } catch (error) {
    console.error("Error getting vendor bank details by vendor ID:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving bank details: " + error.message
    );
  }
};

module.exports = {
  addVendorBankDetails,
  getVendorBankDetails,
  updateVendorBankDetails,
  deleteVendorBankDetails,
  setActiveBankDetails,
  // Admin functions
  getAllVendorBankDetails,
  verifyVendorBankDetails,
  getVendorBankDetailsByVendorId,
};
