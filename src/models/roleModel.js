"use strict";

const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Role extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here

      Role.belongsToMany(models.User, {
        foreignKey: "roleId",
        as: "users",
        through: "UserRoleMap",
      });

      Role.belongsToMany(models.Permission, {
        foreignKey: "roleId",
        as: "permissions",
        through: "RolePermissionMap",
      });
    }
  }
  Role.init(
    {
      name: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
      },
      description: DataTypes.TEXT,
      type: {
        type: DataTypes.STRING,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: "Role",
    }
  );

  return Role;
};
