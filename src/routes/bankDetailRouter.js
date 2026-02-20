const express = require("express");
const bankDetailRouter = express.Router();

// Import controllers
const { bankDetailsController } = require("../controllers");
const { bankDetailValidator, validations } = require("../validators");

// Import middleware (assuming you have these)
const auth = require("../middlewares/authMiddleware");
const superAdminMiddleware = require("../middlewares/superAdminMiddleware");

// =====================================
// VENDOR BANK DETAILS ROUTES
// =====================================

/**
 * @route   POST /api/bank-details
 * @desc    Add new bank details for vendor
 * @access  Private (Vendor)
 */
bankDetailRouter.post(
  "/bank-details",
  auth(),
  bankDetailValidator.addBankDetailsValidations(),
  validations,
  bankDetailsController.addVendorBankDetails
);

/**
 * @route   GET /api/bank-details
 * @desc    Get all bank details for logged-in vendor
 * @access  Private (Vendor)
 */
bankDetailRouter.get(
  "/vendor-bank-details",
  auth(),
  bankDetailsController.getVendorBankDetails
);

/**
 * @route   PUT /api/bank-details/:id
 * @desc    Update specific bank details
 * @access  Private (Vendor - own details only)
 */
bankDetailRouter.patch(
  "/bank-details/:id",
  auth(),
  bankDetailValidator.updateBankDetailsValidations(),
  validations,
  bankDetailsController.updateVendorBankDetails
);

/**
 * @route   DELETE /api/bank-details/:id
 * @desc    Delete specific bank details
 * @access  Private (Vendor - own details only)
 */
bankDetailRouter.delete(
  "/bank-details/:id",
  auth(),
  bankDetailsController.deleteVendorBankDetails
);

/**
 * @route   PATCH /api/bank-details/:id/set-active
 * @desc    Set specific bank details as active
 * @access  Private (Vendor - own details only)
 */
bankDetailRouter.patch(
  "/bank-details/:id/set-active",
  auth(),
  bankDetailsController.setActiveBankDetails
);

// =====================================
// ADMIN BANK DETAILS ROUTES
// =====================================

/**
 * @route   GET /api/admin/bank-details
 * @desc    Get all vendor bank details with filters
 * @access  Private (Super Admin only)
 */
bankDetailRouter.get(
  "/admin/bank-details",
  auth(),
  superAdminMiddleware(),
  bankDetailsController.getAllVendorBankDetails
);

/**
 * @route   PATCH /api/admin/bank-details/:id/verify
 * @desc    Verify or reject vendor bank details
 * @access  Private (Super Admin only)
 */
bankDetailRouter.patch(
  "/admin/bank-details/:id/verify",
  auth(),
  superAdminMiddleware(),
  bankDetailsController.verifyVendorBankDetails
);

/**
 * @route   GET /api/admin/vendors/:vendorId/bank-details
 * @desc    Get bank details for specific vendor
 * @access  Private (Super Admin only)
 */
bankDetailRouter.get(
  "/admin/vendors/:vendorId/bank-details",
  auth(),
  superAdminMiddleware(),
  bankDetailsController.getVendorBankDetailsByVendorId
);

module.exports = bankDetailRouter;
