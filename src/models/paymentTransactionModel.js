"use strict";

const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class PaymentTransaction extends Model {
    static associate(models) {
      PaymentTransaction.belongsTo(models.Booking, {
        foreignKey: "bookingId",
        as: "booking",
      });
      PaymentTransaction.belongsTo(models.PaymentIntent, {
        foreignKey: "paymentIntentId",
        as: "paymentIntent",
      });
    }
  }

  PaymentTransaction.init(
    {
      bookingId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      paymentIntentId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      stripeChargeId: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      amount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
      },
      currency: {
        type: DataTypes.STRING(3),
        defaultValue: "pkr",
      },
      paymentType: {
        type: DataTypes.ENUM("down_payment", "remaining_payment", "full_payment"),
        allowNull: false,
      },
      paymentMethod: {
        type: DataTypes.STRING(50),
        defaultValue: "stripe",
      },
      status: {
        type: DataTypes.ENUM("pending", "completed", "failed", "refunded"),
        defaultValue: "pending",
      },
      customerEmail: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      receiptUrl: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      failureReason: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      refundedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      refundAmount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: true,
      },
      stripeRefundId: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "PaymentTransaction",
      indexes: [
        { fields: ["bookingId"] },
        { fields: ["paymentIntentId"] },
        { fields: ["status"] },
        { fields: ["customerEmail"] },
      ],
    }
  );

  return PaymentTransaction;
};
