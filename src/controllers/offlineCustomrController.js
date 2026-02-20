const { offlineCustomer } = require("../models");
const { apiResponse } = require("../utils");
const db = require("../models");
const sequelize = db.sequelize;

const getAllOfflineCustomers = async (req, res) => {
  try {
    if (!req.user.isVendor) {
      return apiResponse(res, 403, false, "Only vendors can access this resource", null);
    }

    const offlineCustomers = await offlineCustomer.findAll({
      where: { createdByUserId: req.user.id },
    });

    return apiResponse(res, 200, true, `${offlineCustomers.length} customers found`, offlineCustomers);
  } catch (err) {
    return apiResponse(
      res,
      500,
      false,
      err.message || "Failed to fetch offline customers",
      null
    );
  }
};

const createOfflineCustomer = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    if (!req.user.isVendor) {
      await transaction.rollback();
      return apiResponse(res, 403, false, "Only vendors can create offline customers", null);
    }

    const { name, phoneno, email, address } = req.body;

    if (!name || !phoneno || !address) {
      await transaction.rollback();
      return apiResponse(res, 400, false, "Name, phone number and address are required", null);
    }

    const customer = await offlineCustomer.create({
      name,
      phoneno,
      email,
      address,
      createdByUserId: req.user.id,
    }, { transaction });

    await transaction.commit();
    return apiResponse(res, 201, true, "Offline customer created successfully", customer);
  } catch (err) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      err.message || "Failed to create offline customer",
      null
    );
  }
};

const updateOfflineCustomer = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    if (!req.user.isVendor) {
      await transaction.rollback();
      return apiResponse(res, 403, false, "Only vendors can update offline customers", null);
    }

    const { id } = req.params;
    const { name, phoneno, email, address } = req.body;

    const customer = await offlineCustomer.findOne({
      where: {
        id,
        createdByUserId: req.user.id,
      },
    });

    if (!customer) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Offline customer not found", null);
    }

    await customer.update(
      { name, phoneno, email, address },
      { transaction }
    );

    await transaction.commit();
    return apiResponse(res, 200, true, "Offline customer updated successfully", customer);
  } catch (err) {
    await transaction.rollback();
    return apiResponse(
      res,
      500,
      false,
      err.message || "Failed to update offline customer",
      null
    );
  }
};

const deleteOfflineCustomer = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    if (!req.user.isVendor) {
      await transaction.rollback();
      return apiResponse(res, 403, false, "Only vendors can delete offline customers", null);
    }

    const { id } = req.params;

    const customer = await offlineCustomer.findOne({
      where: {
        id,
        createdByUserId: req.user.id,
      },
    });

    if (!customer) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Offline customer not found", null);
    }

    await customer.destroy({ transaction });
    await transaction.commit();

    return apiResponse(res, 200, true, "Offline customer deleted successfully", null);
  } catch (err) {
    await transaction.rollback();
    return apiResponse(
      res,
      500,
      false,
      err.message || "Failed to delete offline customer",
      null
    );
  }
};


module.exports = {
  getAllOfflineCustomers,
  createOfflineCustomer,
  updateOfflineCustomer,
  deleteOfflineCustomer, // 👈 don’t forget this
};
