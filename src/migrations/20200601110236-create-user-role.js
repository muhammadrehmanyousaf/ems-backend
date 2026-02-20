"use strict";

const userRoles = [
  {
    userId: 1,
    roleId: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    userId: 2,
    roleId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },

  {
    userId: 3,
    roleId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    userId: 4,
    roleId: 3,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];
module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.createTable("UserRoleMaps", {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        userId: {
          type: Sequelize.INTEGER,
          onDelete: "CASCADE",
          references: {
            model: "Users",
            key: "id",
            as: "userId",
          },
        },
        roleId: {
          type: Sequelize.INTEGER,
          onDelete: "CASCADE",
          references: {
            model: "Roles",
            key: "id",
            as: "roleId",
          },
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
      await queryInterface.bulkInsert("UserRoleMaps", userRoles);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.dropTable("UserRoleMaps");
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
};
