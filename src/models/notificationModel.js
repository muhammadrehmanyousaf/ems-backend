"use strict";

module.exports = (sequelize, DataTypes) => {
  const Notification = sequelize.define(
    "Notification",
    {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: DataTypes.INTEGER,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
      },
      type: {
        type: DataTypes.ENUM(
          "booking_created",
          "booking_approved",
          "booking_rejected",
          "booking_cancelled",
          "payment_received",
          "payment_failed",
          "payment_refunded",
          "payout_processed",
          "new_review",
          "welcome",
          "system"
        ),
        allowNull: false,
      },
      title: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      data: {
        type: DataTypes.JSON,
        allowNull: true,
      },
      isRead: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      readAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: "Notifications",
      timestamps: true,
      indexes: [
        { fields: ["userId"] },
        { fields: ["userId", "isRead"] },
        { fields: ["type"] },
        { fields: ["createdAt"] },
      ],
    }
  );

  Notification.associate = function (models) {
    Notification.belongsTo(models.User, {
      foreignKey: "userId",
      as: "user",
    });
  };

  return Notification;
};
