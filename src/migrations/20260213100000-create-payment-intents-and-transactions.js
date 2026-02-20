"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Create PaymentIntents table
    await queryInterface.createTable("PaymentIntents", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      bookingId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Bookings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      stripePaymentIntentId: {
        type: Sequelize.STRING,
        unique: true,
        allowNull: false,
      },
      paymentType: {
        type: Sequelize.ENUM("down_payment", "remaining_payment", "full_payment"),
        allowNull: false,
      },
      amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      currency: {
        type: Sequelize.STRING(3),
        defaultValue: "pkr",
      },
      status: {
        type: Sequelize.ENUM("pending", "succeeded", "failed", "canceled"),
        defaultValue: "pending",
      },
      clientSecret: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      customerEmail: {
        type: Sequelize.STRING,
        allowNull: true,
      },
      canceledAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      metadata: {
        type: Sequelize.JSON,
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

    // Indexes for PaymentIntents
    await queryInterface.addIndex("PaymentIntents", ["bookingId"]);
    await queryInterface.addIndex("PaymentIntents", ["bookingId", "paymentType", "status"]);

    // Create PaymentTransactions table
    await queryInterface.createTable("PaymentTransactions", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      bookingId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Bookings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      paymentIntentId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "PaymentIntents", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      },
      stripeChargeId: {
        type: Sequelize.STRING,
        allowNull: true,
      },
      amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      currency: {
        type: Sequelize.STRING(3),
        defaultValue: "pkr",
      },
      paymentType: {
        type: Sequelize.ENUM("down_payment", "remaining_payment", "full_payment"),
        allowNull: false,
      },
      paymentMethod: {
        type: Sequelize.STRING(50),
        defaultValue: "stripe",
      },
      status: {
        type: Sequelize.ENUM("pending", "completed", "failed", "refunded"),
        defaultValue: "pending",
      },
      customerEmail: {
        type: Sequelize.STRING,
        allowNull: true,
      },
      receiptUrl: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      failureReason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      refundedAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      refundAmount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: true,
      },
      stripeRefundId: {
        type: Sequelize.STRING,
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

    // Indexes for PaymentTransactions
    await queryInterface.addIndex("PaymentTransactions", ["bookingId"]);
    await queryInterface.addIndex("PaymentTransactions", ["paymentIntentId"]);
    await queryInterface.addIndex("PaymentTransactions", ["status"]);
    await queryInterface.addIndex("PaymentTransactions", ["customerEmail"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("PaymentTransactions");
    await queryInterface.dropTable("PaymentIntents");
  },
};
