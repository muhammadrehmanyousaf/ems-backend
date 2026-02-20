'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Menu extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      // Menu.belongsTo(models.Business, {
      //   foreignKey: 'businessId',
      //   as: 'business'
      // });
      Menu.belongsTo(models.Business, {
        foreignKey: "businessId",
        as: "business",
        onDelete: 'CASCADE',
      });
    }
  }
  Menu.init({
    title: DataTypes.STRING,
    price: DataTypes.FLOAT,
    data: DataTypes.JSON,
    businessId: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'Menu',
    indexes: [
      { fields: ['businessId'] },
    ],
  });
  return Menu;
};