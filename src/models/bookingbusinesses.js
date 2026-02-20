'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class BookingBusinesses extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      BookingBusinesses.belongsTo(models.Booking, {
        foreignKey: "bookingId",
        as: "booking",
        onDelete: 'CASCADE',
      });

      BookingBusinesses.belongsTo(models.Business, {
        foreignKey: "businessId",
        as: "business",
        onDelete: 'CASCADE',
      });
    }
  }
  BookingBusinesses.init({
    bookingId: DataTypes.INTEGER,
    businessId: DataTypes.INTEGER,
    amount: DataTypes.FLOAT
  }, {
    sequelize,
    modelName: 'BookingBusinesses',
  });
  return BookingBusinesses;
};