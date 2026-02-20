"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Users", "passwordResetToken", {
      type: Sequelize.STRING,
      allowNull: true,
    });
    await queryInterface.addColumn("Users", "passwordResetExpires", {
      type: Sequelize.DATE,
      allowNull: true,
    });
    await queryInterface.addColumn("Users", "emailVerified", {
      type: Sequelize.BOOLEAN,
      allowNull: true,
      defaultValue: false,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("Users", "passwordResetToken");
    await queryInterface.removeColumn("Users", "passwordResetExpires");
    await queryInterface.removeColumn("Users", "emailVerified");
  },
};
