'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class BookingDetails extends Model {
    static associate(models) {
      BookingDetails.belongsTo(models.Booking, {
        foreignKey: 'bookingId',
        as: 'booking',
        onDelete: 'CASCADE',
      });

      BookingDetails.belongsTo(models.Business, {
        foreignKey: 'businessId',
        as: 'business',
        onDelete: 'CASCADE',
      });

      BookingDetails.belongsTo(models.Package, {
        foreignKey: 'packageId',
        as: 'package'
      });

      BookingDetails.belongsTo(models.Menu, {
        foreignKey: 'menuId',
        as: 'menu'
      });
    }
  }

  BookingDetails.init({
    bookingId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    businessId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    packageId: {
      type: DataTypes.INTEGER
    },
    menuId: {
      type: DataTypes.INTEGER
    },
    totalAmount: {
      type: DataTypes.FLOAT,
      allowNull: false
    },
    downPayment: {
      type: DataTypes.FLOAT,
      allowNull: false
    },
    specialRequests: DataTypes.TEXT
  }, {
    sequelize,
    modelName: 'BookingDetails',
    indexes: [
      { fields: ['bookingId'] },
      { fields: ['businessId'] },
      { fields: ['bookingId', 'businessId'], name: 'idx_bookingdetails_booking_business' },
    ],
  });

  return BookingDetails;
}; 