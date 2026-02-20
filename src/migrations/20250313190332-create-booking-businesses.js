"use strict";
let bookingBusinesses = [
  {
    id: 1,
    businessId: 1,
    bookingId: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      await queryInterface.createTable("BookingBusinesses", {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        bookingId: {
          type: Sequelize.INTEGER,
        },
        businessId: {
          type: Sequelize.INTEGER,
        },
        amount: {
          type: Sequelize.FLOAT,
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
      await queryInterface.bulkInsert("BookingBusinesses", bookingBusinesses);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("BookingBusinesses");
  },
};
