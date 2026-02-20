"use strict";

let roles = [
  {
    name: "super admin",
    description: null,
    type: "admin",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    name: "Vendor",
    description: null,
    type: "vendor",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    name: "User",
    description: null,
    type: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.createTable("Roles", {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        name: {
          type: Sequelize.STRING,
          allowNull: false,
        },
        description: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        type: {
          type: Sequelize.STRING,
          allowNull: false,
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
      await queryInterface.bulkInsert("Roles", roles);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.dropTable("Roles");
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
};
