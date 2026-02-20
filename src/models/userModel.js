"use strict";

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    // define association here
    static associate(models) {
      // Existing associations
      User.belongsToMany(models.Role, {
        foreignKey: "userId",
        as: "roles",
        through: "UserRoleMap",
      });

      User.hasMany(models.Business, {
        foreignKey: "userId",
        as: "businesses",
        onDelete: 'CASCADE',
      });

      User.hasMany(models.Favorite, {
        foreignKey: "userId",
        as: "favorites",
        onDelete: 'CASCADE',
      });

      User.hasMany(models.VendorPayouts, {
        foreignKey: "vendorId",
        as: "payouts",
        onDelete: 'CASCADE',
      });

      User.hasMany(models.VendorBankDetails, {
        foreignKey: "userId",
        as: "bankDetails",
        onDelete: 'CASCADE',
      });
    }
  }
  User.init(
    {
      fullName: DataTypes.STRING,
      email: DataTypes.STRING,
      phoneNumber: DataTypes.STRING,
      password: DataTypes.TEXT,
      bookingEmail: DataTypes.STRING,
      website: DataTypes.STRING,
      officeAddress: DataTypes.STRING,
      officeGoogleLink: DataTypes.STRING,
      brandLogo: DataTypes.STRING,
      socialLinks: DataTypes.JSON,
      city: DataTypes.STRING,
      subArea: DataTypes.STRING,
      primaryContactNumber: DataTypes.STRING,
      secondaryContactNumber: DataTypes.STRING,
      vendorType: {
        type: DataTypes.ENUM([
          "Photographer",
          "Decorator",
          "Henna artist",
          "Makeup artist",
          "Wedding venue",
          "Car rental",
          "Catering",
          "Bridal wearing",
          "Wedding Invitations and Stationery",
        ]),
      },
      reviewProfile: DataTypes.BOOLEAN,
      isVendor: DataTypes.BOOLEAN,
      active: DataTypes.BOOLEAN,
      stripeAccountId: DataTypes.STRING, // Stripe account ID for vendor payouts
      balance: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
      },
      passwordResetToken: DataTypes.STRING,
      passwordResetExpires: DataTypes.DATE,
      emailVerified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
    },
    {
      defaultScope: {
        attributes: { exclude: ["password", "passwordResetToken", "passwordResetExpires"] },
      },
      scopes: {
        withSecretColumns: {
          attributes: { include: ["password"] },
        },
      },
      sequelize,
      modelName: "User",
      indexes: [
        { fields: ["email"], unique: true },
        { fields: ["phoneNumber"] },
        { fields: ["vendorType"] },
        { fields: ["isVendor", "reviewProfile", "active"], name: "idx_user_vendor_active" },
      ],
    }
  );

  User.authenticate = async (email, password) => {
    const user = await User.scope("withSecretColumns").findOne({
      where: {
        email,
      },
    });
    if (!user) {
      return {
        status: false,
        message: "No user found with this email",
      };
    } else {
      let passwordCompared = await bcrypt.compare(password, user.password);
      if (passwordCompared) {
        return {
          status: true,
          data: user,
        };
      }
    }
    return {
      status: false,
      message: "Password Incorrect",
    };
  };
  //generate jwt token
  User.prototype.generateToken = function () {
    const userId = this.id;
    // eslint-disable-next-line no-undef
    let token = jwt.sign({ userId }, process.env.JWT_SECRET, {
      // eslint-disable-next-line no-undef
      expiresIn: process.env.JWT_EXPIRES_IN,
    });

    return token;
  };
  return User;
};
