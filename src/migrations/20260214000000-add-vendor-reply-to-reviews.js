"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Reviews", "vendorReply", {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn("Reviews", "vendorReplyDate", {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("Reviews", "vendorReply");
    await queryInterface.removeColumn("Reviews", "vendorReplyDate");
  },
};
