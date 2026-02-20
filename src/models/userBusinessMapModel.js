"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class UserBusinessMap extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
    }
  }
  UserBusinessMap.init(
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true, // Ensure auto-increment
        primaryKey: true,
      },
      businessId: { type: DataTypes.INTEGER, allowNull: false },
      userId: { type: DataTypes.INTEGER, allowNull: false },
    },
    {
      sequelize,
      modelName: "UserBusinessMap",
    }
  );
  return UserBusinessMap;
};
