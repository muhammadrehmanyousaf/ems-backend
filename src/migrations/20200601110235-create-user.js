"use strict";

const users = [
  {
    fullName: "John",
    email: "johndoe@gmail.com",
    phoneNumber: "+1234567890",
    password: "$2b$10$Yy34LpfkrhbelIrUcIwtC.2MEP1dTVANI7fUIv5U.dOojGuU35Wue",
    brandLogo: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    // deletedAt: null,
    active: true,
  },
  {
    fullName: "Jane",
    email: "janesmith@gmail.com",
    phoneNumber: "+1987654321",
    password: "$2b$10$Yy34LpfkrhbelIrUcIwtC.2MEP1dTVANI7fUIv5U.dOojGuU35Wue",
    brandLogo: null,
    vendorType: "Wedding venue",
    isVendor: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    // deletedAt: null,
    active: true,
  },
  {
    fullName: "Alice",
    email: "alicejohnson@gmail.com",
    phoneNumber: "+1122334455",
    password: "$2b$10$Yy34LpfkrhbelIrUcIwtC.2MEP1dTVANI7fUIv5U.dOojGuU35Wue",
    brandLogo: null,
    vendorType: "Photographer",
    isVendor: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    // deletedAt: null,
    active: true,
  },
  {
    fullName: "Michael",
    email: "michaelbrown@gmail.com",
    phoneNumber: "+9988776655",
    password: "$2b$10$Yy34LpfkrhbelIrUcIwtC.2MEP1dTVANI7fUIv5U.dOojGuU35Wue",
    brandLogo: null,
    isVendor: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    // deletedAt: null,
    active: true,
  },
];

module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.createTable("Users", {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        fullName: { type: Sequelize.STRING },
        email: { type: Sequelize.STRING },
        phoneNumber: { type: Sequelize.STRING },
        password: { type: Sequelize.TEXT },
        bookingEmail: { type: Sequelize.STRING },
        website: { type: Sequelize.STRING },
        officeAddress: { type: Sequelize.STRING },
        officeGoogleLink: { type: Sequelize.STRING },
        brandLogo: { type: Sequelize.STRING },
        socialLinks: { type: Sequelize.JSON },
        city: { type: Sequelize.STRING },
        subArea: { type: Sequelize.STRING },
        primaryContactNumber: { type: Sequelize.STRING },
        secondaryContactNumber: { type: Sequelize.STRING },
        stripeAccountId: { type: Sequelize.STRING },
        balance: { type: Sequelize.FLOAT },
        vendorType: {
          type: Sequelize.ENUM([
            "Photographer",
            "Decorator",
            "Hena artist",
            "Makeup artist",
            "Wedding venue",
            "Car rental",
            "Catering",
            "Bridal wearing",
            "Wedding Invitations and Stationery",
          ]),
          defaultValue: "Photographer",
        },
        reviewProfile: { type: Sequelize.BOOLEAN },
        isVendor: { type: Sequelize.BOOLEAN },
        active: { type: Sequelize.BOOLEAN },
        defaultBusinessId: {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: {
            model: "Businesses",
            key: "id",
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
        // deletedAt: {
        //   allowNull: true,
        //   type: Sequelize.DATE,
        // },
      });
      await queryInterface.bulkInsert("Users", users);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.dropTable("Users CASCADE");
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  },
};
