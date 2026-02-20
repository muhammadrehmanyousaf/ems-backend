const express = require("express");
const { permissionController } = require("../controllers");
const { permissionValidator, validations } = require("../validators");
const auth = require("../middlewares/authMiddleware");
const superAdminMiddleware = require("../middlewares/superAdminMiddleware");
const permissionRouter = express.Router();

permissionRouter.patch(
  "/add-or-remove-role-permissions",
  auth(),
  superAdminMiddleware(),
  permissionValidator.permissionToRoleValidations(),
  validations,
  permissionController.addOrRemoveRolePermissions
);

permissionRouter.get(
  "/",
  auth(),
  permissionController.getAllPermissionsWithChildPermissions
);

permissionRouter.get(
  "/permissions-for-loggedin-user",
  auth(),
  permissionController.getPermissionsForLoggedInUser
);

permissionRouter.get(
  "/get-roles-with-permissions",
  auth(),
  permissionController.getRolesWithPermissions
);

module.exports = permissionRouter;
