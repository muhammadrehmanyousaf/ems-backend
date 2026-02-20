"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Package extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      Package.belongsTo(models.Business, {
        foreignKey: "businessId",
        as: "business",
        onDelete: 'CASCADE',
      });
    }
  }
  Package.init(
    {
      businessId: DataTypes.INTEGER,
      name: DataTypes.STRING,
      price: DataTypes.FLOAT,
      features: DataTypes.ARRAY(DataTypes.STRING),
    },
    {
      sequelize,
      modelName: "Package",
      indexes: [
        { fields: ["businessId"] },
      ],
    }
  );
  return Package;
};
