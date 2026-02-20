"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Booking extends Model {
    static associate(models) {
      // define association here
      // Booking.belongsTo(models.User, {
      //   foreignKey: "vendorId",
      //   as: "vendor",
      // });

      Booking.hasMany(models.BookingDetails, {
        foreignKey: "bookingId",
        as: "bookingDetails",
        onDelete: 'CASCADE',
      });

      Booking.hasMany(models.BookingBusinesses, {
        foreignKey: "bookingId",
        as: "bookingBusinesses",
        onDelete: 'CASCADE',
      });

      Booking.hasMany(models.VendorPayouts, {
        foreignKey: "bookingId",
        as: "payouts",
      });
    }
  }

  Booking.init(
    {
      customerName: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      customerEmail: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      customerPhone: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      vendorIds: {
        type: DataTypes.ARRAY(DataTypes.INTEGER),
        allowNull: false,
      },
      bookingDate: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      bookingTime: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM([
          "Pending",
          "Confirmed",
          "Cancelled",
          "Completed",
        ]),
        defaultValue: "Pending",
      },
      totalAmount: DataTypes.FLOAT,
      paymentStatus: {
        type: DataTypes.ENUM([
          "Pending",
          "Paid",
          "Partial",
          "Cancelled",
          "Refunded",
          "Failed",
        ]),
        defaultValue: "Pending",
      },
      paymentMethod: DataTypes.STRING,
      downPayment: DataTypes.FLOAT,
      additionalRequests: DataTypes.TEXT,
      cancellationReason: DataTypes.TEXT,
      guestCount: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "Booking",
      indexes: [
        { fields: ["bookingDate"] },
        { fields: ["status"] },
        { fields: ["customerEmail"] },
        { fields: ["customerPhone"] },
        { fields: ["bookingDate", "status"], name: "idx_booking_date_status" },
      ],
    }
  );
  return Booking;
};
