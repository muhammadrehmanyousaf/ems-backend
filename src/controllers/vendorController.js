const moment = require("moment");
const { apiResponse } = require("../utils");
const bcrypt = require("bcryptjs");

const { Business, User, UserRoleMap, Role } = require("../models");

const { Op } = require("sequelize");

const db = require("../models");
const sequelize = db.sequelize;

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
const getVendors = async (req, res) => {
  try {
    let usersFound = await User.findAll({
      order: [["createdAt", "DESC"]],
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
    const users = [];
    for (let i = 0; i < usersFound.length; i++) {
      let user = usersFound[i];
      if (user.roles?.length) {
        let isSuperAdmin = user.roles.find((el) => el.name === "super admin");
        if (isSuperAdmin && user.isVendor) {
          users.push(user);
        }
      } else {
        users.push(user);
      }
    }
    return apiResponse(res, 200, true, `${users?.length} users found`, users);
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

const getBusinessesWithVendorType = async (req, res) => {
  try {
    // Extract the type from the route parameter
    const { type } = req.params;
    // Find businesses with the specific type
    const businesses = await User.findAll({
      where: {
        vendorType: type, // assuming 'type' is a column in your Business model
      },
      include: [
        {
          model: Business,
          as: "businesses",
        },
      ],
    });

    if (!businesses || businesses.length === 0) {
      return res
        .status(404)
        .json({ message: `No businesses of type ${type} found` });
    }

    return res.status(200).json({
      status: true,
      message: `${businesses.length} businesses of type ${type} found`,
      businesses: businesses,
    });
  } catch (error) {
    return res.status(400).json({
      status: false,
      message: "Something went wrong",
      data: null,
    });
  }
};

module.exports = {
  // getUsers,
  getVendors,
  createUser,
  updateUser,
  getUserById,
  getBusinessesWithVendorType,
};
