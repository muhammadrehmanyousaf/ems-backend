"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class PlatformSettings extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
    }
  }
  PlatformSettings.init(
    {
      settingKey: DataTypes.STRING,
      settingValue: DataTypes.TEXT,
      settingType: DataTypes.STRING,
      description: DataTypes.TEXT,
    },
    {
      sequelize,
      modelName: "PlatformSettings",
    }
  );
  return PlatformSettings;
};
