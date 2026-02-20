"use strict";

let platformSettings = [
  {
    settingKey: "platform_fee_percentage",
    settingValue: "5.0",
    settingType: "float",
    description: "Platform fee percentage charged on vendor payouts",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    settingKey: "minimum_payout_amount",
    settingValue: "100.0",
    settingType: "float",
    description: "Minimum amount required for vendor payout",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    settingKey: "payout_schedule_days",
    settingValue: "2",
    settingType: "integer",
    description: "Number of business days before processing payouts",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    settingKey: "enable_auto_payouts",
    settingValue: "false",
    settingType: "boolean",
    description: "Enable automatic processing of payouts",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      await queryInterface.createTable("PlatformSettings", {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        settingKey: {
          type: Sequelize.STRING,
        },
        settingValue: {
          type: Sequelize.TEXT,
        },
        settingType: {
          type: Sequelize.STRING,
        },
        description: {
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
      await queryInterface.bulkInsert("PlatformSettings", platformSettings);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
  async down(queryInterface, Sequelize) {
    try {
      await queryInterface.bulkDelete("PlatformSettings");
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
};
