const { apiResponse } = require("../utils");
const { Op } = require("sequelize");
const { Business, User } = require("../models");
const db = require("../models");
const sequelize = db.sequelize;

const { Package } = db;
const APIFeatures = require("../utils/apiFeatures");

// Create a package
const createPackage = async (req, res) => {
  let packages = req.body; // Expecting an array of package objects

  if (!Array.isArray(packages) || packages.length === 0) {
    return apiResponse(
      res,
      400,
      false,
      "Invalid data format, expected a non-empty array",
      null
    );
  }

  const transaction = await sequelize.transaction();
  try {
    // Extract all unique business IDs from the packages array
    const businessIds = [...new Set(packages.map((pkg) => pkg.businessId))];

    // Query the Business model to verify all provided businessIds exist
    const existingBusinesses = await Business.findAll({
      where: {
        id: {
          [Op.in]: businessIds,
        },
      },
    });

    // If one or more business IDs don't exist, abort the process.
    if (existingBusinesses.length !== businessIds.length) {
      // Identify the missing business IDs
      const existingIds = existingBusinesses.map((business) => business.id);
      const missingIds = businessIds.filter((id) => !existingIds.includes(id));

      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        `Package creation aborted. The following business ID(s) do not exist: ${missingIds.join(
          ", "
        )}`,
        null
      );
    }

    // (Optional) Convert package names to lowercase or perform additional modifications
    packages = packages.map((pkg) => ({
      ...pkg,
      name: pkg.name, // If needed, use pkg.name.toLowerCase()
    }));

    // Check for duplicate packages within the same business context
    // Create a map grouping package names by businessId to filter duplicates for each business.
    const duplicates = [];
    for (const businessId of businessIds) {
      const packageNames = packages
        .filter((pkg) => pkg.businessId === businessId)
        .map((pkg) => pkg.name);

      const existingPackages = await Package.findAll({
        where: {
          businessId,
          name: { [Op.in]: packageNames },
        },
      });
      if (existingPackages.length > 0) {
        duplicates.push(`Business ID ${businessId}`);
      }
    }

    if (duplicates.length > 0) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        `Duplicate package name(s) found for the following business ID(s): ${duplicates.join(
          ", "
        )}`,
        null
      );
    }

    // Bulk create packages if all validations pass
    const newPackages = await Package.bulkCreate(packages, { transaction });
    await transaction.commit();

    return apiResponse(
      res,
      200,
      true,
      "Packages created successfully",
      newPackages
    );
  } catch (error) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      error
    );
  }
};

// Create Single Package (single create)
const createSinglePackage = async (req, res) => {
  let { name, description, price, businessId } = req.body;

  const transaction = await sequelize.transaction();

  try {
    const existingPackage = await Package.findOne({
      where: {
        name,
        businessId,
      },
    });

    if (existingPackage) {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "A package with this name already exists for this business",
        null
      );
    }

    const newPackage = await Package.create(
      { name, description, price, businessId },
      { transaction }
    );
    await transaction.commit();
    return apiResponse(
      res,
      200,
      true,
      "Package created successfully",
      newPackage
    );
  } catch (error) {
    await transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      error
    );
  }
};

// Update a package
const updatePackage = async (req, res) => {
  let { id } = req.params;
  let { businessId, name, price, features } = req.body;
  const transaction = await sequelize.transaction();
  try {
    name = name.toLowerCase();

    let existingPackage = await Package.findOne({
      where: { id: { [Op.ne]: id }, name, businessId },
    });

    if (existingPackage) {
      transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "A package with this name already exists",
        null
      );
    }

    await Package.update(
      { businessId, name, price, features },
      { where: { id }, transaction }
    );

    const updatedPackage = await Package.findByPk(id);
    transaction.commit();
    return apiResponse(
      res,
      200,
      true,
      "Package updated successfully",
      updatedPackage
    );
  } catch (error) {
    transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      error
    );
  }
};

// Delete a package
const deletePackage = async (req, res) => {
  let { id } = req.params;
  const transaction = await sequelize.transaction();
  try {
    const packageToDelete = await Package.findByPk(id);
    if (!packageToDelete) {
      transaction.rollback();
      return apiResponse(res, 404, false, "Package not found", null);
    }

    await Package.destroy({ where: { id }, transaction });
    transaction.commit();
    return apiResponse(res, 200, true, "Package deleted successfully", null);
  } catch (error) {
    transaction.rollback();
    return apiResponse(
      res,
      400,
      false,
      error.message || "Something went wrong",
      error
    );
  }
};

// Get a single package
const getPackageById = async (req, res) => {
  let { id } = req.params;
  console.log("id", id);
  try {
    const packageData = await Package.findByPk(id, {
      include: [
        {
          model: Business,
          as: "business", // Fix the alias (should match the model association)
        },
      ],
    });
    if (!packageData) {
      return apiResponse(res, 404, false, "Package not found", null);
    }

    return apiResponse(res, 200, true, "Package found", packageData);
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

// Get all packages
const getAllPackages = async (req, res) => {
  try {
    const api = new APIFeatures(Package, req.query)
      .paginate()
      .sort()
      .includeFields([{ model: Business, as: "business" }])
      .searchLike(["name"], "search");

    const { count, rows } = await api.queryFindAndCount();
    return apiResponse(res, 200, true, `Packages fetched`, {
      results: rows,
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

// Get all packages
const getAllPackagesByVendors = async (req, res) => {
  try {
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

    const api = new APIFeatures(Package, req.query)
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
      .searchLike(["name"], "search");

    const { count, rows } = await api.queryFindAndCount();
    return apiResponse(res, 200, true, `Packages fetched`, {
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

module.exports = {
  createPackage,
  createSinglePackage,
  updatePackage,
  deletePackage,
  getPackageById,
  getAllPackages,
  getAllPackagesByVendors,
};
