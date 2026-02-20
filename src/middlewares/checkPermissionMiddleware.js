const { Op } = require("sequelize");
const db = require("../models");
const { UserRoleMap, RolePermissionMap, Permission } = db;
module.exports = (permissionName) => {
  // eslint-disable-next-line no-unused-vars
  return async (req, res, next) => {
    if (req.query.userId) {
      let userRoles = await UserRoleMap.findAll({
        where: {
          userId: req.user.id,
        },
        attributes: ["roleId"],
      });

      let userRoleIds = userRoles.map((el) => el.roleId);

      let rolePermissionMap = await RolePermissionMap.findAll({
        where: {
          roleId: userRoleIds,
        },
        attributes: ["permissionId"],
      });

      let rolePermissionIds = rolePermissionMap.map((el) => el.permissionId);
      let userPermission = await Permission.findOne({
        where: {
          id: { [Op.in]: rolePermissionIds },
          name: permissionName,
        },
        attributes: ["id"],
        raw: true,
      });
      if (userPermission) {
        req.permission = true;
        return next();
      }
    }
    return next();
  };
};
