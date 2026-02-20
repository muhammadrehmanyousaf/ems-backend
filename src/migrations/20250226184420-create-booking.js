"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("Bookings", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      customerName: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      customerEmail: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      customerPhone: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      vendorIds: {
        type: Sequelize.ARRAY(Sequelize.INTEGER),
        allowNull: false,
      },
      bookingDate: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      bookingTime: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      status: {
        type: Sequelize.ENUM([
          "Pending",
          "Confirmed",
          "Cancelled",
          "Completed",
        ]),
        defaultValue: "Pending",
      },
      totalAmount: {
        type: Sequelize.FLOAT,
      },
      paymentStatus: {
        type: Sequelize.ENUM([
          "Pending",
          "Paid",
          "Partial",
          "Cancelled",
          "Refunded",
          "Failed",
        ]),
        defaultValue: "Pending",
      },
      paymentMethod: {
        type: Sequelize.STRING,
      },
      downPayment: {
        type: Sequelize.FLOAT,
      },
      additionalRequests: {
        type: Sequelize.TEXT,
      },
      cancellationReason: {
        type: Sequelize.TEXT,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
    });
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("Bookings");
  },
};
