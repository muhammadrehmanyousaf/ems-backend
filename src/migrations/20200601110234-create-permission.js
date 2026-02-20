"use strict";

let permissions = [
  // 1 show dashboard
  {
    name: "show dashboard",
    description: "show dashboard",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 2 show business
  {
    name: "show business",
    description: "show business",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 3 create business
  {
    name: "create business",
    description: "create business",
    parentId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 4 update business
  {
    name: "update business",
    description: "update business",
    parentId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 5 delete business
  {
    name: "delete business",
    description: "delete business",
    parentId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 6 show booking
  {
    name: "show booking",
    description: "show booking",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 7 create booking
  {
    name: "create booking",
    description: "create booking",
    parentId: 6,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 8 update booking
  {
    name: "update booking",
    description: "update booking",
    parentId: 6,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 9 delete booking
  {
    name: "delete booking",
    description: "delete booking",
    parentId: 6,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 10 show chat
  {
    name: "show chat",
    description: "show vouchers",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 11 show customer
  {
    name: "show customer",
    description: "show customer",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 12 create customer
  {
    name: "create customer",
    description: "create customer",
    parentId: 11,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 13 update customer
  {
    name: "update customer",
    description: "update customer",
    parentId: 11,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 14 delete customer
  {
    name: "delete customer",
    description: "delete customer",
    parentId: 11,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 15 show profile
  {
    name: "show profile",
    description: "show profile",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 16 show admin setting
  {
    name: "show admin setting",
    description: "show admin setting",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 17 vendor list
  {
    name: "vendor list",
    description: "vendor list",
    parentId: 16,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 18 Role
  {
    name: "show role",
    description: "show role",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 19 create role
  {
    name: "create role",
    description: "create role",
    parentId: 18,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 20 update role
  {
    name: "update role",
    description: "update role",
    parentId: 18,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 21 delete role
  {
    name: "delete Role",
    description: "delete Role",
    parentId: 18,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 22 user
  {
    name: "show user",
    description: "show user",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 23 create user
  {
    name: "create User",
    description: "create User",
    parentId: 22,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 24 update user
  {
    name: "update user",
    description: "update user",
    parentId: 22,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 25 delete user
  {
    name: "delete user",
    description: "delete user",
    parentId: 22,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 26 show permission
  {
    name: "show permission",
    description: "show permission",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 27 update permission
  {
    name: "update permission",
    description: "update permission",
    parentId: 26,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // 28 show user role permission
  {
    name: "show user role permission",
    description: "show user role permission",
    parentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  // update user role permission
  {
    name: "update user role permission",
    description: "update user role permission",
    parentId: 28,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

for (let i = 0; i < permissions.length; i++) {
  permissions[i].name = permissions[i].name.toLowerCase();
}

module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.createTable("Permissions", {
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
          type: Sequelize.STRING,
          allowNull: true,
        },
        parentId: {
          type: Sequelize.INTEGER,
          allowNull: true,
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
      await queryInterface.bulkInsert("Permissions", permissions);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.dropTable("Permissions");
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
};
