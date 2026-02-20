const { apiResponse } = require("../utils");
const { Op } = require("sequelize");
const db = require("../models");
const sequelize = db.sequelize;

const { Menu, Business, User } = db;
const APIFeatures = require("../utils/apiFeatures");

// Create Menus (bulk create)
const createMenu = async (req, res) => {
  let menus = req.body; // Expecting array of menus

  const transaction = await sequelize.transaction();

  try {
    // Normalize titles (optional)
    menus = menus.map((menu) => ({
      ...menu,
      title: menu.title,
    }));

    // Check for existing menu titles for the same business
    const existingMenus = await Menu.findAll({
      where: {
        title: {
          [Op.in]: menus.map((menu) => menu.title),
        },
        businessId: menus[0].businessId,
      },
    });

    if (existingMenus.length > 0) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "One or more menus already exist for this business",
        null
      );
    }

    const titles = menus.map((menu) => menu.title);
    const duplicateTitles = titles.filter(
      (title, index) => titles.indexOf(title) !== index
    );
    if (duplicateTitles.length > 0) {
      return apiResponse(
        res,
        400,
        false,
        "Duplicate titles found in the submitted menus.",
        null
      );
    }

    const newMenus = await Menu.bulkCreate(menus, { transaction });
    await transaction.commit();
    return apiResponse(res, 200, true, "Menus created successfully", newMenus);
  } catch (error) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      null
    );
  }
};

// Create Menus (single create)
const createSingleMenu = async (req, res) => {
  let { title, price, data, businessId } = req.body; // Single menu object

  const transaction = await sequelize.transaction();

  try {
    // Check for existing menu title for the same business
    const existingMenu = await Menu.findOne({
      where: {
        title, // simple equality check
        businessId,
      },
    });

    if (existingMenu) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "A menu with this title already exists for this business",
        null
      );
    }

    // Create the menu directly (not bulkCreate)
    const newMenu = await Menu.create(
      { title, price, data, businessId },
      { transaction }
    );
    await transaction.commit();
    return apiResponse(res, 200, true, "Menu created successfully", newMenu);
  } catch (error) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      null
    );
  }
};

// Update Menu
const updateMenu = async (req, res) => {
  const { id } = req.params;
  const { businessId, title, price, data } = req.body;
  const transaction = await sequelize.transaction();

  try {
    const existing = await Menu.findOne({
      where: {
        id: { [Op.ne]: id },
        title,
        businessId,
      },
    });

    if (existing) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Menu with this title already exists",
        null
      );
    }

    await Menu.update({ title, price, data }, { where: { id }, transaction });

    const updatedMenu = await Menu.findByPk(id);
    await transaction.commit();
    return apiResponse(
      res,
      200,
      true,
      "Menu updated successfully",
      updatedMenu
    );
  } catch (error) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      null
    );
  }
};

// Delete Menu
const deleteMenu = async (req, res) => {
  const { id } = req.params;
  const transaction = await sequelize.transaction();

  try {
    const menu = await Menu.findByPk(id);
    if (!menu) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Menu not found", null);
    }

    await Menu.destroy({ where: { id }, transaction });
    await transaction.commit();
    return apiResponse(res, 200, true, "Menu deleted successfully", null);
  } catch (error) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      null
    );
  }
};

// Get Single Menu
const getMenuById = async (req, res) => {
  const { id } = req.params;

  try {
    const menu = await Menu.findByPk(id, {
      include: [
        {
          model: Business,
          as: "business",
        },
      ],
    });

    if (!menu) {
      return apiResponse(res, 404, false, "Menu not found", null);
    }

    return apiResponse(res, 200, true, "Menu found", menu);
  } catch (error) {
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      null
    );
  }
};

// Get All Menus (Optionally by Business)
const getAllMenus = async (req, res) => {
  const { businessId } = req.query;

  try {
    const api = new APIFeatures(Menu, req.query)
      .where(businessId ? { businessId } : null)
      .paginate()
      .sort()
      .includeFields([{ model: Business, as: "business" }])
      .searchLike(["title"], "search");

    const { count, rows } = await api.queryFindAndCount();

    return apiResponse(res, 200, true, `Menus fetched`, {
      data: rows,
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
      error.message || "Something went wrong",
      error
    );
  }
};

// Get All Menus (Optionally by Business)
const getAllMenusByVendors = async (req, res) => {
  const vendorId = req.user.id;
  const businessId = req.user.defaultBusinessId;

  let user = await User.findOne({ where: { id: vendorId } });
  if (!user) {
    return apiResponse(res, 404, false, `User not found`, null);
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

  if (!businessId)
    return apiResponse(res, 400, false, "No default business selected", null);

  try {
    const api = new APIFeatures(Menu, req.query)
      // .where(businessId ? { businessId } : null)
      .paginate()
      .sort()
      .includeFields([
        {
          model: Business,
          as: "business",
          where: { id: businessId },
          attributes: ["id", "name", "userId"],
        },
      ])
      .searchLike(["title"], "search");

    const { count, rows } = await api.queryFindAndCount();

    return apiResponse(res, 200, true, `${rows.length} Menus fetched`, {
      data: rows,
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
      error.message || "Something went wrong",
      null
    );
  }
};

module.exports = {
  createMenu,
  createSingleMenu,
  updateMenu,
  deleteMenu,
  getMenuById,
  getAllMenus,
  getAllMenusByVendors,
};
