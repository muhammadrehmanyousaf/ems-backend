const { apiResponse } = require("../utils");

const { Op } = require("sequelize");
const db = require("../models");
const sequelize = db.sequelize;

const {
  Permission,
  Role,
  RolePermissionMap,
  UserRoleMap,
} = require("../models");

// Get Roles With Permissions Controller
const getRolesWithPermissions = async (req, res) => {
  try {
    let roles = await Role.findAll({
      where: {
        name: {
          [Op.ne]: "super admin",
        },
      },
    });

    // Get all permissions with children in 1 query using self-join ordering
    let parentPermissions = await Permission.findAll({
      where: { parentId: null },
    });

    let permissions = [];
    const childPermissions = await Permission.findAll({
      where: {
        parentId: { [Op.in]: parentPermissions.map((p) => p.id) },
      },
    });

    // Interleave parents and their children
    for (let i = 0; i < parentPermissions.length; i++) {
      permissions.push(parentPermissions[i]);
      const children = childPermissions.filter(
        (c) => c.parentId === parentPermissions[i].id
      );
      permissions = permissions.concat(children);
    }

    // Fetch ALL role-permission mappings in ONE query
    const permissionIds = permissions.map((p) => p.id);
    const roleIds = roles.map((r) => r.id);
    const allMappings = await RolePermissionMap.findAll({
      where: {
        permissionId: { [Op.in]: permissionIds },
        roleId: { [Op.in]: roleIds },
      },
      attributes: ["permissionId", "roleId"],
      raw: true,
    });

    // Build a Set for O(1) lookup
    const mappingSet = new Set(
      allMappings.map((m) => `${m.permissionId}-${m.roleId}`)
    );

    let finalArr = [];
    let recordId = 0;
    for (let i = 0; i < permissions.length; i++) {
      let innerArray = [];
      for (let j = 0; j < roles.length; j++) {
        recordId++;
        innerArray.push({
          id: recordId,
          permissionId: permissions[i].id,
          roleId: roles[j].id,
          isAllowed: mappingSet.has(`${permissions[i].id}-${roles[j].id}`),
        });
      }
      finalArr.push(innerArray);
    }

    return apiResponse(res, 200, true, `All roles with permissions`, finalArr);
  } catch (error) {
    return apiResponse(
      res,
      400,
      false,
      error.message ? error.message : `Something went wrong`,
      null
    );
  }
};

// Add or Remove Role Permissions controller
const addOrRemoveRolePermissions = async (req, res) => {
  const transaction = await sequelize.transaction();
  let { data } = req.body;
  try {
    let createRolePermissionObjs = [];
    for (let i = 0; i < data.length; i++) {
      let roleWithPermission = await RolePermissionMap.findOne({
        where: {
          roleId: data[i].roleId,
          permissionId: data[i].permissionId,
        },
      });
      if (data[i].isAllowed) {
        if (!roleWithPermission) {
          createRolePermissionObjs.push({
            roleId: data[i].roleId,
            permissionId: data[i].permissionId,
          });
        }
      } else {
        if (roleWithPermission) {
          await roleWithPermission.destroy({ transaction });
        }
      }
    }

    await RolePermissionMap.bulkCreate(createRolePermissionObjs, {
      transaction,
    });

    await transaction.commit();
    return apiResponse(
      res,
      200,
      true,
      `Successfully updated permission roles`,
      null
    );
  } catch (error) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message ? error.message : `Something went wrong`,
      null
    );
  }
};

// Get All Permissions With Child Permissions ...
const getAllPermissionsWithChildPermissions = async (req, res) => {
  try {
    let parentPermissions = await Permission.findAll({
      where: { parentId: null },
    });

    // Get all children in ONE query
    const childPermissions = await Permission.findAll({
      where: {
        parentId: { [Op.in]: parentPermissions.map((p) => p.id) },
      },
    });

    // Build final array with parent-child ordering
    let finalArr = [];
    for (let i = 0; i < parentPermissions.length; i++) {
      finalArr.push(parentPermissions[i]);
      const children = childPermissions.filter(
        (c) => c.parentId === parentPermissions[i].id
      );
      finalArr = finalArr.concat(children);
    }

    return apiResponse(
      res,
      200,
      true,
      `${finalArr.length} permissions found`,
      finalArr
    );
  } catch (error) {
    return apiResponse(
      res,
      400,
      false,
      error.message ? error.message : `Something went wrong`,
      null
    );
  }
};

const getPermissionsForLoggedInUser = async (req, res) => {
  try {
    let userRoleMap = await UserRoleMap.findAll({
      where: {
        userId: req.user.id,
      },
      attributes: ["roleId"],
    });

    let roleIds = userRoleMap.map((el) => {
      return el.roleId;
    });

    let rolePermissionMapsRes = await RolePermissionMap.findAll({
      where: {
        roleId: roleIds,
      },
      attributes: ["permissionId"],
    });

    let permissionIds = rolePermissionMapsRes.map((el) => {
      return el.permissionId;
    });

    let permissionsRes = await Permission.findAll({
      where: {
        id: permissionIds,
      },
      attributes: ["name"],
    });

    let permissionsArr = permissionsRes.map((el) => {
      return el.name;
    });

    return apiResponse(
      res,
      200,
      true,
      `${permissionsArr.length} permissions found`,
      permissionsArr
    );
  } catch (error) {
    return apiResponse(
      res,
      400,
      false,
      error.message ? error.message : `Something went wrong`,
      null
    );
  }
};

module.exports = {
  addOrRemoveRolePermissions,
  getRolesWithPermissions,
  getAllPermissionsWithChildPermissions,
  getPermissionsForLoggedInUser,
};
