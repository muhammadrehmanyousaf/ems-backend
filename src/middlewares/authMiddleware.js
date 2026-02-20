const jwt = require("jsonwebtoken");
const { apiResponse } = require("../utils");
const { Op } = require("sequelize");

const {
  User,
  Permission,
  UserRoleMap,
  RolePermissionMap,
} = require("../models");

module.exports = (permission, condition) =>
  async function (req, res, next) {
    // Get token from header
    let token;
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return apiResponse(
        res,
        401,
        false,
        "You are not logged in, please login to get access",
        null
      );
    }

    // Verify token
    try {
      // eslint-disable-next-line no-undef
      let decoded = jwt.verify(token, process.env.JWT_SECRET);

      let user = null;
      if (
        condition != undefined &&
        condition != null &&
        condition == "IncludePassword"
      ) {
        user = await User.scope("withSecretColumns").findOne({
          where: {
            id: decoded.userId,
          },
        });
      } else {
        user = await User.findOne({
          where: {
            id: decoded.userId,
          },
        });
      }

      if (!user) {
        return apiResponse(
          res,
          400,
          false,
          `User for this token does'nt exist anymore.`,
          null
        );
      }

      if (user.active != true) {
        return apiResponse(
          res,
          400,
          false,
          `Your account had been deactivated by admin, Please get your account activated first to perform any action`,
          null
        );
      }

      if (permission != undefined && permission != null) {
        let permissionRes = await Permission.findOne({
          where: {
            name: permission,
          },
        });

        if (!permissionRes) {
          return apiResponse(
            res,
            400,
            false,
            `Please verify permission name in your route`,
            null
          );
        }

        // Logic to check if the logged in user's role does have the permission to perform this action
        let userRoleMaps = await UserRoleMap.findAll({
          where: {
            userId: user.id,
          },
          attributes: ["roleId"],
        });
        let roleIds = userRoleMaps.map((record) => {
          return record.roleId;
        });
        let isPermitted = await RolePermissionMap.count({
          where: {
            permissionId: permissionRes.id,
            roleId: {
              [Op.in]: roleIds,
            },
          },
        });

        if (isPermitted < 1) {
          return apiResponse(
            res,
            403,
            false,
            `You don't have permission to perform this action`,
            null
          );
        }
      }
      console.log("auth middleware user", user);
      req.user = user;

      next();
    } catch (error) {
      return apiResponse(
        res,
        400,
        false,
        error.message ? error.message : `Token is invalid`,
        error
      );
    }
  };
