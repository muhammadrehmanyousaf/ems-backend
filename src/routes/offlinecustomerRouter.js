// ✅ offlineCustomerRoutes.js (Router)
const express = require("express");
const offlinecustomerRouter = express.Router();

const { offlineCustomerController } = require("../controllers");
const {
  offlineCustomerValidator,
  validations,
} = require("../validators");
const auth = require("../middlewares/authMiddleware");
const checkVendorRole = require("../middlewares/checkVendorRole");

offlinecustomerRouter.post(
  "/",
  auth(),
  checkVendorRole,
  offlineCustomerValidator.createOfflineCustomerValidator(),
  validations,
  offlineCustomerController.createOfflineCustomer
);

offlinecustomerRouter.get(
  "/",
  auth(),
  checkVendorRole,
  offlineCustomerController.getAllOfflineCustomers
);

offlinecustomerRouter.patch(
  "/:id",
  auth(),
  checkVendorRole,
  offlineCustomerValidator.createOfflineCustomerValidator(),
  validations,
  offlineCustomerController.updateOfflineCustomer
);

offlinecustomerRouter.delete(
  "/:id",
  auth(),
  checkVendorRole,
  offlineCustomerController.deleteOfflineCustomer
);

module.exports = offlinecustomerRouter;
