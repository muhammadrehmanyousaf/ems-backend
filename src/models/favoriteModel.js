"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Favorite extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      Favorite.belongsTo(models.User, {
        foreignKey: "userId",
        as: "user",
        onDelete: 'CASCADE',
      });

      Favorite.belongsTo(models.Business, {
        foreignKey: "businessId",
        as: "business",
        onDelete: 'CASCADE',
      });
    }
  }
  Favorite.init(
    {
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      businessId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: "Favorite",
      indexes: [
        { fields: ["userId"] },
        { fields: ["businessId"] },
        { fields: ["userId", "businessId"], unique: true, name: "idx_favorite_user_business" },
      ],
    }
  );
  return Favorite;
};
