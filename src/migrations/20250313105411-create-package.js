"use strict";

let packages = [
  {
    name: "Basic Package",
    price: 1000,
    features: ["Catering", "Music"],
    businessId: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    name: "Premium Package",
    price: 5000,
    features: ["Decoration", "Photography"],
    businessId: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    name: "Basic Package",
    price: 1000,
    features: ["Catering", "Music"],
    businessId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    name: "Premium Package",
    price: 5000,
    features: ["Decoration", "Photography"],
    businessId: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      await queryInterface.createTable("Packages", {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        businessId: {
          type: Sequelize.INTEGER,
        },
        name: {
          type: Sequelize.STRING,
        },
        price: {
          type: Sequelize.FLOAT,
        },
        features: {
          type: Sequelize.ARRAY(Sequelize.STRING), // Use ARRAY type instead of JSONB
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
      await queryInterface.bulkInsert("Packages", packages);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("Packages");
  },
};
