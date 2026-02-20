const express = require("express");
const { packageController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");
const packageRouter = express.Router();

packageRouter.post("/", auth(), packageController.createPackage);
packageRouter.post("/single-package", auth(), packageController.createSinglePackage);
packageRouter.get("/", packageController.getAllPackages);
packageRouter.get(
  "/vendor-packages",
  auth(),
  packageController.getAllPackagesByVendors
);
packageRouter.get("/:id", packageController.getPackageById);
packageRouter.patch("/:id", auth(), packageController.updatePackage);
packageRouter.delete("/:id", auth(), packageController.deletePackage);

module.exports = packageRouter;
