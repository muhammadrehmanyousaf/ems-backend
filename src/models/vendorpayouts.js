"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class VendorPayouts extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      // A payout belongs to a booking
      VendorPayouts.belongsTo(models.Booking, {
        foreignKey: "bookingId",
        as: "booking",
        onDelete: 'SET NULL',
      });

      // A payout belongs to a vendor (User)
      VendorPayouts.belongsTo(models.User, {
        foreignKey: "vendorId",
        as: "vendor",
        onDelete: 'CASCADE',
      });

      // A payout belongs to a business
      VendorPayouts.belongsTo(models.Business, {
        foreignKey: "businessId",
        as: "business",
        onDelete: 'CASCADE',
      });
    }
  }
  VendorPayouts.init(
    {
      bookingId: DataTypes.INTEGER,
      vendorId: DataTypes.INTEGER,
      businessId: DataTypes.INTEGER,
      originalAmount: DataTypes.FLOAT,
      platformFee: DataTypes.FLOAT,
      payoutAmount: DataTypes.FLOAT,
      status: DataTypes.STRING,
      payoutMethod: DataTypes.STRING,
      transactionReference: DataTypes.STRING,
      scheduledDate: DataTypes.DATE,
      processedDate: DataTypes.DATE,
      notes: DataTypes.TEXT,
    },
    {
      sequelize,
      modelName: "VendorPayouts",
      indexes: [
        { fields: ["bookingId"] },
        { fields: ["vendorId"] },
        { fields: ["businessId"] },
        { fields: ["status"] },
      ],
    }
  );
  return VendorPayouts;
};
