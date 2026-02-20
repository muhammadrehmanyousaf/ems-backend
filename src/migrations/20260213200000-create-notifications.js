"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("Notifications", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      type: {
        type: Sequelize.ENUM(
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
        type: Sequelize.STRING,
        allowNull: false,
      },
      message: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      data: {
        type: Sequelize.JSON,
        allowNull: true,
      },
      isRead: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
      },
      readAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal("NOW()"),
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal("NOW()"),
      },
    });

    await queryInterface.addIndex("Notifications", ["userId"]);
    await queryInterface.addIndex("Notifications", ["userId", "isRead"]);
    await queryInterface.addIndex("Notifications", ["type"]);
    await queryInterface.addIndex("Notifications", ["createdAt"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("Notifications");
  },
};
