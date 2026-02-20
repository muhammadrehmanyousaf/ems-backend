/* eslint-disable no-unused-vars */
"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class UserRoleMap extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
    }
  }
  UserRoleMap.init(
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true, // Ensure auto-increment
        primaryKey: true,
      },
      roleId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: "UserRoleMap",
      indexes: [
        { fields: ["userId"] },
        { fields: ["roleId"] },
        { fields: ["userId", "roleId"], unique: true, name: "idx_userrolemap_user_role" },
      ],
    }
  );

  return UserRoleMap;
};
