const express = require("express");
const { vendorController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");
const { userValidator, validations } = require("../validators");
const superAdminMiddleware = require("../middlewares/superAdminMiddleware");
const vendorRouter = express.Router();

vendorRouter.get("/", auth("vendor list"), vendorController.getVendors);
vendorRouter.get("/type/:type", vendorController.getBusinessesWithVendorType);
vendorRouter.get("/:id", auth(), vendorController.getUserById);

vendorRouter.patch("/", auth(), superAdminMiddleware(), vendorController.updateUser);

module.exports = vendorRouter;
