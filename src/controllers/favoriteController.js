const {
  Favorite,
  Business,
  Role,
  UserRoleMap,
  sequelize,
} = require("../models");
const { apiResponse } = require("../utils");
const APIFeatures = require("../utils/apiFeatures");

const createFavorite = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { businessId } = req.body;
    const userId = req.user.id; // from auth middleware

    // Check if business exists
    const business = await Business.findByPk(businessId, { transaction });
    if (!business) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Business not found", null);
    }

    // Prevent duplicates
    const exists = await Favorite.findOne({
      where: { userId, businessId },
      transaction,
    });
    if (exists) {
      await transaction.rollback();
      return apiResponse(res, 400, false, "Already in favorites", null);
    }

    const favorite = await Favorite.create(
      { userId, businessId },
      { transaction }
    );

    await transaction.commit();
    return apiResponse(
      res,
      201,
      true,
      "Business favorited successfully",
      favorite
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

const getAllFavorites = async (req, res) => {
  try {
    const userId = req.user.id;

    // Fetch user's roles
    const userRoleMap = await UserRoleMap.findAll({
      where: { userId },
      attributes: ["roleId"],
    });

    const roleIds = userRoleMap.map((el) => el.roleId);

    const roles = await Role.findAll({
      where: { id: roleIds },
    });

    const roleNames = roles.map((r) => r.name?.toLowerCase());
    const isSuperAdmin = roleNames.includes("super admin");
    const isUser = roleNames.includes("user");

    // Restrict other roles
    if (!isSuperAdmin && !isUser) {
      return apiResponse(
        res,
        403,
        false,
        "You are not allowed to view favorites.",
        null
      );
    }

    const api = new APIFeatures(Favorite, req.query)
      .where(isSuperAdmin ? null : { userId })
      .paginate()
      .sort()
      .includeFields([{ model: Business, as: "business" }])
      .searchLike(["$business.name$"], "search");

    const { count, rows } = await api.queryFindAndCount();

    return apiResponse(res, 200, true, `Favorites fetched`, {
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
      null
    );
  }
};

const deleteFavorite = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const favorite = await Favorite.findOne({
      where: { id, userId },
      transaction,
    });

    if (!favorite) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Favorite not found", null);
    }

    await favorite.destroy({ transaction });
    await transaction.commit();
    return apiResponse(res, 200, true, "Favorite removed", null);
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

module.exports = {
  createFavorite,
  getAllFavorites,
  deleteFavorite,
};
