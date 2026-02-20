"use strict";

const userRoles = [
  {
    userId: 3,
    businessId: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    userId: 3,
    businessId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },

  {
    userId: 2,
    businessId: 3,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    userId: 2,
    businessId: 4,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      await queryInterface.createTable("UserBusinessMaps", {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        businessId: {
          type: Sequelize.INTEGER,
        },
        userId: {
          type: Sequelize.INTEGER,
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
      await queryInterface.bulkInsert("UserBusinessMaps", userRoles);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("UserBusinessMaps");
  },
};
