"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class PaymentIntent extends Model {
    static associate(models) {
      PaymentIntent.belongsTo(models.Booking, {
        foreignKey: "bookingId",
        as: "booking",
      });
      PaymentIntent.hasMany(models.PaymentTransaction, {
        foreignKey: "paymentIntentId",
        as: "transactions",
      });
    }
  }

  PaymentIntent.init(
    {
      bookingId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      stripePaymentIntentId: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false,
      },
      paymentType: {
        type: DataTypes.ENUM("down_payment", "remaining_payment", "full_payment"),
        allowNull: false,
      },
      amount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
      },
      currency: {
        type: DataTypes.STRING(3),
        defaultValue: "pkr",
      },
      status: {
        type: DataTypes.ENUM("pending", "succeeded", "failed", "canceled"),
        defaultValue: "pending",
      },
      clientSecret: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      customerEmail: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      canceledAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      metadata: {
        type: DataTypes.JSON,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "PaymentIntent",
      indexes: [
        { fields: ["bookingId"] },
        { fields: ["stripePaymentIntentId"], unique: true },
        { fields: ["bookingId", "paymentType", "status"] },
      ],
    }
  );

  return PaymentIntent;
};
