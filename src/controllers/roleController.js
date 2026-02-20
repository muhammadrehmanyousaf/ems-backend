const { apiResponse } = require("../utils");

const { Op } = require("sequelize");

const db = require("../models");
const sequelize = db.sequelize;

const { Role, UserRoleMap, User } = require("../models");

// create role controller
const createRole = async (req, res) => {
  let { name, description, userIds, type } = req.body;
  const transaction = await sequelize.transaction();
  try {
    name = name.toLowerCase();
    let role = await Role.findOne({
      where: {
        name,
      },
    });
    // if some role exists with same name, then don't create new one with same name
    if (role) {
      await transaction.rollback();
      return apiResponse(res, 400, false, "This role already exists", null);
    }

    role = await Role.create(
      {
        name,
        description,
        type,
      },
      { transaction }
    );

    let groupUserIds = [];
    for (let i = 0; i < userIds?.length; i++) {
      let existingRecord = await UserRoleMap.findOne({
        where: {
          roleId: role.id,
          userId: userIds[i],
        },
      });
      if (existingRecord) {
        continue;
      }
      groupUserIds.push({
        roleId: role.id,
        userId: userIds[i],
      });
    }
    await UserRoleMap.bulkCreate(groupUserIds, { transaction });
    await transaction.commit();
    return apiResponse(res, 200, true, `Role created successfully`, role);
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

// update role controller
const updateRole = async (req, res) => {
  const id = req.query.id;
  let { name, description, userIds, type } = req.body;

  const transaction = await sequelize.transaction();
  try {
    name = name.toLowerCase();

    // if some other role already exists with same name then don't update this with that existing name
    let existingRole = await Role.findOne({
      where: {
        id: {
          [Op.ne]: id,
        },
        name,
      },
    });

    if (existingRole) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "This role already exists, please change the name",
        null
      );
    }

    await Role.update(
      {
        name,
        description,
        type,
      },
      {
        where: { id: id },
      },
      { transaction }
    );
    const role = await Role.findByPk(id);

    const existingRoleUserMapRes = await UserRoleMap.findAll({
      where: { roleId: id },
      attributes: ["id"],
    });
    const existingRoleUserMapResIds = existingRoleUserMapRes.map((el) => {
      return el.id;
    });
    let groupUserIds = [];
    for (let i = 0; i < userIds?.length; i++) {
      groupUserIds.push({
        roleId: role.id,
        userId: userIds[i],
      });
    }
    await UserRoleMap.bulkCreate(groupUserIds, { transaction });
    await UserRoleMap.destroy({
      where: { id: existingRoleUserMapResIds },
    });
    await transaction.commit();
    return apiResponse(res, 200, true, `Role updated successfully`, role);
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

// Get Users With Roles Controller
// const getUsersWithRoles = async (req, res) => {
//   try {
//     let finalArr = [];

//     let superAdminRoleId = null;
//     let superAdminRoleRes = await Role.findOne({
//       where: {
//         name: "super admin",
//       },
//     });
//     superAdminRoleId = superAdminRoleRes.id;

//     let userRoleMapRes = await UserRoleMap.findAll({
//       where: {
//         roleId: superAdminRoleId,
//       },
//       attributes: ["userId"],
//     });

//     let superAdminIds = userRoleMapRes.map((el) => {
//       return el.userId;
//     });

//     let users = await User.findAll({
//       where: {
//         id: {
//           [Op.notIn]: superAdminIds,
//         },
//       },
//       attributes: ["id"],
//     });

//     let roles = await Role.findAll({
//       where: {
//         id: {
//           [Op.ne]: superAdminRoleId,
//         },
//       },
//       attributes: ["id"],
//     });

//     let recordId = 1;
//     for (let i = 0; i < users.length; i++) {
//       let arr = [];
//       let userId = users[i].id;
//       for (let j = 0; j < roles.length; j++) {
//         let roleId = roles[j].id;
//         let userRoleMapRes = await UserRoleMap.findOne({
//           where: {
//             userId,
//             roleId,
//           },
//         });
//         if (userRoleMapRes) {
//           arr.push({
//             id: recordId,
//             userId,
//             roleId,
//             hasRole: true,
//           });
//         } else {
//           arr.push({
//             id: recordId,
//             userId,
//             roleId,
//             hasRole: false,
//           });
//         }
//         recordId = recordId + 1;
//       }
//       finalArr.push(arr);
//     }

//     return apiResponse(res, 200, true, `All users with roles`, finalArr);
//   } catch (error) {
//     return apiResponse(
//       res,
//       400,
//       false,
//       error.message ? error.message : `Something went wrong`,
//       error
//     );
//   }
// };
const getUsersWithRoles = async (req, res) => {
  try {
    let superAdminRoleRes = await Role.findOne({
      where: { name: "super admin" },
    });

    if (!superAdminRoleRes) {
      return apiResponse(res, 400, false, "Super admin role not found");
    }

    let superAdminRoleId = superAdminRoleRes.id;

    let userRoleMapRes = await UserRoleMap.findAll({
      where: { roleId: superAdminRoleId },
      attributes: ["userId"],
    });

    let superAdminIds = userRoleMapRes.map((el) => el.userId);

    let users = await User.findAll({
      where: { id: { [Op.notIn]: superAdminIds } },
      attributes: ["id"],
    });

    let roles = await Role.findAll({
      where: { id: { [Op.ne]: superAdminRoleId } },
      attributes: ["id"],
    });

    // Fetch ALL user-role mappings in ONE query instead of N*M queries
    const userIds = users.map((u) => u.id);
    const roleIds = roles.map((r) => r.id);
    const allMappings = await UserRoleMap.findAll({
      where: {
        userId: { [Op.in]: userIds },
        roleId: { [Op.in]: roleIds },
      },
      attributes: ["userId", "roleId"],
      raw: true,
    });

    // Build a Set for O(1) lookup
    const mappingSet = new Set(
      allMappings.map((m) => `${m.userId}-${m.roleId}`)
    );

    let finalArr = [];
    let recordId = 1;
    for (let i = 0; i < users.length; i++) {
      let arr = [];
      let userId = users[i].id;
      for (let j = 0; j < roles.length; j++) {
        let roleId = roles[j].id;
        arr.push({
          id: recordId,
          userId,
          roleId,
          hasRole: mappingSet.has(`${userId}-${roleId}`),
        });
        recordId++;
      }
      finalArr.push(arr);
    }

    return apiResponse(res, 200, true, `All users with roles`, finalArr);
  } catch (error) {
    console.error("Error:", error);
    return apiResponse(
      res,
      400,
      false,
      error.message ? error.message : `Something went wrong`,
      null
    );
  }
};

// Add or Remove User Roles controller
const addOrRemoveUserRoles = async (req, res) => {
  const transaction = await sequelize.transaction();
  let { data } = req.body;
  try {
    let createUserRolesObjs = [];
    for (let i = 0; i < data.length; i++) {
      let userWithRole = await UserRoleMap.findOne({
        where: {
          roleId: data[i].roleId,
          userId: data[i].userId,
        },
      });
      if (data[i].hasRole) {
        if (!userWithRole) {
          createUserRolesObjs.push({
            roleId: data[i].roleId,
            userId: data[i].userId,
          });
        }
      } else {
        if (userWithRole) {
          await userWithRole.destroy({ transaction });
        }
      }
    }

    await UserRoleMap.bulkCreate(createUserRolesObjs, { transaction });

    await transaction.commit();
    return apiResponse(res, 200, true, `Successfully updated user roles`, null);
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

const getAllRoles = async (req, res) => {
  try {
    let roles = await Role.findAll({
      where: {
        name: {
          [Op.ne]: "super admin",
        },
      },
      include: [
        {
          model: User,
          as: "users",
          through: { attributes: [] },
          required: false,
          attributes: ["id", "fullName", "isVendor"],
        },
      ],
    });
    return apiResponse(res, 200, true, `${roles.length} roles found`, roles);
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

// get role by id
const getRoleById = async (req, res) => {
  try {
    let { id } = req.params;
    if (!id)
      return apiResponse(res, 404, false, "Invalid role to access", null);

    let role = await Role.findOne({
      where: {
        id, // Ensure the role matches the provided ID
        name: {
          [Op.ne]: "super admin", // Exclude "super admin"
        },
      },
      include: [
        {
          model: User,
          as: "users",
          through: { attributes: [] },
          required: false,
          attributes: ["id", "fullName", "isVendor"],
        },
      ],
    });

    if (!role) {
      return apiResponse(
        res,
        404,
        false,
        "Invalid role ID or access denied",
        null
      );
    }

    return apiResponse(res, 200, true, "Role found", role);
  } catch (error) {
    return apiResponse(
      res,
      400,
      false,
      error.message ? error.message : "Something went wrong",
      null
    );
  }
};

const userExistsAgainstRole = async (req, res) => {
  try {
    let userWithRole = await UserRoleMap.findOne({
      where: {
        roleId: req.query.roleId,
      },
      attributes: ["id"],
    });

    let exists = false;
    if (userWithRole) {
      exists = true;
    }
    return apiResponse(res, 200, true, ``, exists);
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

const deleteRole = async (req, res) => {
  try {
    let userWithRole = await UserRoleMap.findOne({
      where: {
        roleId: req.query.roleId,
      },
      attributes: ["id"],
    });

    if (userWithRole) {
      return apiResponse(
        res,
        400,
        false,
        `This role can't be deleted as some users exist against this role.`,
        null
      );
    }

    await Role.destroy({
      where: {
        id: req.query.roleId,
      },
    });
    return apiResponse(res, 200, true, `role deleted successfully`, null);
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
  createRole,
  updateRole,
  addOrRemoveUserRoles,
  getUsersWithRoles,
  getAllRoles,
  userExistsAgainstRole,
  deleteRole,
  getRoleById,
};
