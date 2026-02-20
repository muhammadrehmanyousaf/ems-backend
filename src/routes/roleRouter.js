const express = require("express");
const { roleController } = require("../controllers");
const { roleValidator, validations } = require("../validators");
const auth = require("../middlewares/authMiddleware");
const superAdminMiddleware = require("../middlewares/superAdminMiddleware");
const roleRouter = express.Router();

roleRouter.post(
  "/",
  auth(),
  superAdminMiddleware(),
  roleValidator.createRoleValidations(),
  validations,
  roleController.createRole
);

roleRouter.patch(
  "/add-or-remove-user-roles",
  auth(),
  superAdminMiddleware(),
  roleValidator.userToRolesValidations(),
  validations,
  roleController.addOrRemoveUserRoles
);

roleRouter.get(
  "/user-exists-against-role",
  auth(),
  roleValidator.roleIdRequiredValidations(),
  validations,
  roleController.userExistsAgainstRole
);

roleRouter.get("/", auth(), roleController.getAllRoles);
roleRouter.get("/:id", auth(), roleController.getRoleById);

roleRouter.get(
  "/get-users-with-roles",
  auth(),
  validations,
  roleController.getUsersWithRoles
);

roleRouter.patch(
  "/",
  auth(),
  superAdminMiddleware(),
  roleValidator.updateRoleValidations(),
  validations,
  roleController.updateRole
);

roleRouter.delete(
  "/",
  auth(),
  superAdminMiddleware(),
  roleValidator.roleIdRequiredValidations(),
  validations,
  roleController.deleteRole
);

module.exports = roleRouter;
