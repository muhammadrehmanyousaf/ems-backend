// ✅ offlinecustomer.js (Model)
'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class offlineCustomer extends Model {
    static associate(models) {
      offlineCustomer.belongsTo(models.User, {
        foreignKey: 'createdByUserId',
        as: 'creator',
      });
    }
  }
  offlineCustomer.init(
    {
      name: DataTypes.STRING,
      phoneno: DataTypes.STRING,
      email: DataTypes.STRING,
      address: DataTypes.STRING,
      createdByUserId: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: 'offlineCustomer',
    }
  );
  return offlineCustomer;
};