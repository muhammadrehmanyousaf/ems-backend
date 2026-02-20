// middlewares/superAdminMiddleware.js
const { apiResponse } = require("../utils");
const { Op } = require("sequelize");

const { User, UserRoleMap, Role } = require("../models");

// signature kept similar to your auth middleware for consistency:
// module.exports = (permission, condition) => async (req,res,next) => { ... }
// We ignore "permission" here but keep the param so routes calling the same signature still work.
module.exports = (permission, condition) =>
  async function (req, res, next) {
    try {
      // req.user should be set by your auth middleware (auth()) before this middleware
      if (!req.user || !req.user.id) {
        return apiResponse(
          res,
          401,
          false,
          "Unauthorized: user not found",
          null
        );
      }

      // Optionally re-fetch user with secret columns if caller asked for IncludePassword
      let user = req.user;
      if (condition && condition === "IncludePassword") {
        user = await User.scope("withSecretColumns").findOne({
          where: { id: req.user.id },
        });
        if (!user) {
          return apiResponse(res, 400, false, "User not found", null);
        }
      }

      // ensure account active
      if (user.active !== true) {
        return apiResponse(
          res,
          400,
          false,
          "Your account has been deactivated by admin, please activate your account first.",
          null
        );
      }

      // quick boolean check on user model
      if (user.isSuperAdmin === true) {
        // ensure req.user is the full user object
        req.user = user;
        return next();
      }

      // fallback: check UserRoleMap -> Role.name
      const userRoleMaps = await UserRoleMap.findAll({
        where: { userId: user.id },
        attributes: ["roleId"],
      });

      const roleIds = userRoleMaps.map((r) => r.roleId).filter(Boolean);
      if (roleIds.length === 0) {
        return apiResponse(
          res,
          403,
          false,
          "You are not authorized to access this resource",
          null
        );
      }

      const roles = await Role.findAll({
        where: { id: { [Op.in]: roleIds } },
        attributes: ["name"],
      });

      const roleNames = roles.map((r) =>
        r && r.name ? String(r.name).toLowerCase() : ""
      );
      const SUPER_ADMIN_NAME_VARIANTS = [
        "super admin",
        "superadmin",
        "super_admin",
      ];

      const isSuper = roleNames.some((n) =>
        SUPER_ADMIN_NAME_VARIANTS.includes(n)
      );
      if (!isSuper) {
        return apiResponse(
          res,
          403,
          false,
          "You are not authorized to access this resource",
          null
        );
      }

      // ok, user is super admin
      req.user = user;
      return next();
    } catch (err) {
      console.error("superAdminMiddleware error:", err);
      return apiResponse(res, 500, false, "Server error", null);
    }
  };
