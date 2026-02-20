const moment = require("moment");
const { apiResponse } = require("../utils");
const bcrypt = require("bcryptjs");

const { User, UserRoleMap, Role, Business } = require("../models");

const { Op } = require("sequelize");

const db = require("../models");
const sequelize = db.sequelize;
const APIFeatures = require("../utils/apiFeatures");

// Create User ...
const createVendor = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    let { fullName, email, phoneNumber, password, roleIds = [] } = req.body;

    let user = await User.findOne({
      where: {
        email,
      },
      attributes: ["id"],
    });

    if (user) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        `User Already exists with Same email`,
        null
      );
    }

    password = await bcrypt.hash(password, 10);

    user = await User.create(
      {
        fullName,
        email,
        phoneNumber,
        password,
        active: true,
      },
      { transaction }
    );

    for (let i = 0; i < roleIds?.length; i++) {
      let roleId = roleIds[i];

      let role = await Role.findOne({
        where: {
          id: roleId,
          name: {
            [Op.ne]: "super admin",
          },
        },
      });

      if (!role) {
        await transaction.rollback();
        return apiResponse(res, 400, false, `Invalid group id`, null);
      }

      await UserRoleMap.create(
        {
          userId: user.id,
          roleId,
          type: "user",
        },
        { transaction }
      );
    }

    await transaction.commit();
    return apiResponse(res, 200, true, `User Created Successfully`, user);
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

const createUser = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    let { fullName, email, phoneNumber, password, roleIds = [] } = req.body;

    let user = await User.findOne({
      where: {
        email,
      },
      attributes: ["id"],
    });

    if (user) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        `User Already exists with Same email`,
        null
      );
    }

    password = await bcrypt.hash(password, 10);

    user = await User.create(
      {
        fullName,
        email,
        phoneNumber,
        password,
        active: true,
      },
      { transaction }
    );

    for (let i = 0; i < roleIds?.length; i++) {
      let roleId = roleIds[i];

      let role = await Role.findOne({
        where: {
          id: roleId,
          name: {
            [Op.ne]: "super admin",
          },
        },
      });

      if (!role) {
        await transaction.rollback();
        return apiResponse(res, 400, false, `Invalid group id`, null);
      }

      await UserRoleMap.create(
        {
          userId: user.id,
          roleId,
          type: "user",
        },
        { transaction }
      );
    }

    await transaction.commit();
    return apiResponse(res, 200, true, `User Created Successfully`, user);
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

const updateUser = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    let { id } = req.query;
    let { fullName, email, phoneNumber, password, roleIds = [] } = req.body;

    let user = await User.scope("withSecretColumns").findOne({
      where: {
        id,
      },
    });

    if (!user) {
      await transaction.rollback();
      return apiResponse(res, 404, false, `User Not Found`, null);
    }

    let existingUser = await User.findOne({
      where: {
        email,
        id: {
          [Op.ne]: id,
        },
      },
    });

    if (existingUser) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        `Another User Already exists with Same email`,
        null
      );
    }

    if (password) {
      password = await bcrypt.hash(password, 10);
    }

    await user.update(
      {
        fullName,
        email,
        phoneNumber,
        password: password ? password : user.password,
      },
      { transaction }
    );

    await UserRoleMap.destroy(
      {
        where: {
          userId: user.id,
        },
      },
      { transaction }
    );

    for (let i = 0; i < roleIds?.length; i++) {
      let roleId = roleIds[i];

      let role = await Role.findOne({
        where: {
          id: roleId,
          name: {
            [Op.ne]: "super admin",
          },
        },
      });

      if (!role) {
        await transaction.rollback();
        return apiResponse(res, 400, false, `Invalid group id`, null);
      }

      await UserRoleMap.create(
        {
          userId: user.id,
          roleId,
          type: "user",
        },
        { transaction }
      );
    }

    await transaction.commit();
    return apiResponse(res, 200, true, `User Updated Successfully`, null);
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

// Get Users ...
const getUsers = async (req, res) => {
  try {
    const api = new APIFeatures(User, req.query)
      .paginate()
      .sort()
      .includeFields([
        {
          model: Role,
          as: "roles",
          through: { attributes: [] },
          required: false,
          attributes: ["id", "name"],
        },
      ])
      .searchLike(["fullName", "email", "phoneNumber"], "search");

    const { count, rows } = await api.queryFindAndCount();
    const filtered = rows.filter(
      (u) => !u.roles?.find?.((r) => r.name === "super admin")
    );

    return apiResponse(res, 200, true, `Users fetched`, {
      results: filtered,
      meta: {
        total: count,
        page: api.page,
        limit: api.limit,
        totalPages: Math.ceil(count / api.limit) || 1,
      },
    });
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

// Get Users ...
const getUserById = async (req, res) => {
  try {
    let { id } = req.params;
    if (!id)
      return apiResponse(res, 400, false, "Please provide valid employee id");
    let user = await User.findOne({
      order: [["createdAt", "DESC"]],
      where: { id },
      include: [
        {
          model: Role,
          as: "roles",
          through: { attributes: [] },
          required: false,
          attributes: ["id", "name"],
        },
      ],
    });

    if (!user) {
      return apiResponse(res, 404, false, "User not found", null);
    }

    if (user.roles?.length) {
      let isSuperAdmin = user.roles.find((el) => el.name === "super admin");
      if (isSuperAdmin) {
        return apiResponse(
          res,
          400,
          false,
          "You don't have access to get super admin profile"
        );
      }
    }
    return apiResponse(res, 200, true, `User found`, user);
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

// Update User ...
const updateEmployee = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    let { id } = req.query;
    let {
      fullName,
      email,
      phoneNumber,
      password,
      // roleIds = [],
    } = req.body;

    let user = await User.scope("withSecretColumns").findOne({
      where: {
        id,
      },
    });

    if (!user) {
      await transaction.rollback();
      return apiResponse(res, 404, false, `User Not Found`, null);
    }
    let existingUser;
    if (email) {
      existingUser = await User.findOne({
        where: {
          email,
          id: {
            [Op.ne]: id,
          },
        },
      });
    }

    if (existingUser) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        `Another User Already exists with Same email`,
        null
      );
    }

    if (password) {
      password = await bcrypt.hash(password, 10);
    }

    await user.update(
      {
        fullName,
        email,
        phoneNumber,
        password: password ? password : user.password,
      },
      { transaction }
    );

    // await UserRoleMap.destroy(
    //   {
    //     where: {
    //       userId: user.id,
    //     },
    //   },
    //   { transaction }
    // );

    // for (let i = 0; i < roleIds?.length; i++) {
    //   let roleId = roleIds[i];

    //   let role = await Role.findOne({
    //     where: {
    //       id: roleId,
    //       name: {
    //         [Op.ne]: "super admin",
    //       },
    //     },
    //   });

    //   if (!role) {
    //     transaction.rollback();
    //     return apiResponse(res, 400, false, `Invalid group id`, null);
    //   }

    //   await UserRoleMap.create(
    //     {
    //       userId: user.id,
    //       roleId,
    //       type: "user",
    //     },
    //     { transaction }
    //   );
    // }

    await transaction.commit();
    return apiResponse(res, 200, true, `User Updated Successfully`, null);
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

const uploadProfilePicture = async (req, res) => {
  try {
    let id = req.user.id;
    if (!req.file) {
      return apiResponse(
        res,
        400,
        false,
        "Please provide profile picture",
        null
      );
    }
    let user = await User.findByPk(id);

    // eslint-disable-next-line no-undef
    let picture = `${process.env.SERVER_URL}/images/users/${req.file.filename}`;
    await user.update({
      picture,
    });
    return apiResponse(
      res,
      200,
      true,
      "User profile picture updated successfully",
      user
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

// Change User Status
const changeUserStatus = async (req, res) => {
  try {
    let { id, active } = req.query;

    let user = await User.findOne({
      where: {
        id,
      },
    });

    if (!user) {
      return apiResponse(res, 404, false, `User Not Found`, null);
    }

    const userRoleMap = await UserRoleMap.findAll({
      where: {
        userId: req.user.id,
      },
      attributes: ["roleId"],
    });

    const roleIds = userRoleMap.map((el) => el.roleId);
    const role = await Role.findOne({
      where: {
        id: roleIds,
        name: "super admin",
      },
    });
    if (!role) {
      return apiResponse(
        res,
        401,
        false,
        "You are not authorized to perform this action"
      );
    }

    await user.update({ active });

    return apiResponse(
      res,
      200,
      true,
      `User status updated successfully`,
      null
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

// Change User Status
const changeVendorProfileStatus = async (req, res) => {
  try {
    let { id, reviewProfile } = req.query;

    let user = await User.findOne({
      where: {
        id,
      },
    });

    if (!user) {
      return apiResponse(res, 404, false, `User not found`, null);
    }

    if (!user.isVendor) {
      return apiResponse(res, 404, false, `You are not vendor`, null);
    }

    const userRoleMap = await UserRoleMap.findAll({
      where: {
        userId: req.user.id,
      },
      attributes: ["roleId"],
    });

    const roleIds = userRoleMap.map((el) => el.roleId);
    const role = await Role.findOne({
      where: {
        id: roleIds,
        name: "super admin",
      },
    });
    if (!role) {
      return apiResponse(
        res,
        401,
        false,
        "You are not authorized to perform this action"
      );
    }
    if (!reviewProfile) {
      return apiResponse(
        res,
        404,
        false,
        "make sure you send review profile with this request"
      );
    }

    await user.update({ reviewProfile });

    return apiResponse(
      res,
      200,
      true,
      `Vendor profile review updated successfully`,
      null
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

// Get My Profile Info ...
const getMyProfileInfo = async (req, res) => {
  try {
    let user = await User.findOne({
      where: {
        id: req.user.id,
      },
      include: [
        {
          model: Role,
          as: "roles",
        },
      ],
    });

    user.dataValues.isSuperAdmin =
      user?.roles?.find((el) => el.name === "super admin") ?? false;
    let token = req.headers.authorization.split(" ")[1];
    return apiResponse(res, 200, true, `User Details`, {
      user,
      token,
    });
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

const deleteUser = async (req, res) => {
  try {
    let id = req.query.id;
    let user = await User.findByPk(id);
    if (!user) {
      return apiResponse(res, 404, false, "User not found");
    }
    await UserRoleMap.destroy({
      where: {
        userId: user.id,
      },
    });
    await user.destroy();
    return apiResponse(res, 200, true, "User deleted successfully");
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

const setDefaultBusiness = async (req, res) => {
  try {
    const userId = req.user.id;
    const { businessId } = req.body;

    let user = await User.findOne({ where: { id: userId } });
    if (!user) {
      return apiResponse(res, 404, false, `Vendor not found`, null);
    }
    if (!user.isVendor) {
      return apiResponse(
        res,
        403,
        false,
        "You are not authorized to access vendor bookings",
        null
      );
    }

    // Check if business belongs to user
    const business = await Business.findOne({
      where: { id: businessId, userId },
    });
    if (!business)
      return apiResponse(res, 404, false, "Business not found", null);

    await User.update(
      { defaultBusinessId: businessId },
      { where: { id: userId } }
    );
    return apiResponse(res, 200, true, "Default business updated", {
      businessId,
    });
  } catch (error) {
    return apiResponse(res, 500, false, error.message, null);
  }
};

module.exports = {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  uploadProfilePicture,
  getMyProfileInfo,
  changeUserStatus,
  // createEmployee,
  updateEmployee,
  getUserById,
  changeVendorProfileStatus,
  setDefaultBusiness,
};
