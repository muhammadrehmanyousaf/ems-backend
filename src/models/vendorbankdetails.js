"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class VendorBankDetails extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      // One vendor (User) can have many bank details
      VendorBankDetails.belongsTo(models.User, {
        foreignKey: "userId",
        as: "vendor",
        onDelete: 'CASCADE',
      });
    }
  }
  VendorBankDetails.init(
    {
      userId: DataTypes.INTEGER,
      bankName: DataTypes.STRING,
      accountHolderName: DataTypes.STRING,
      accountNumber: DataTypes.STRING,
      iban: DataTypes.STRING,
      branchCode: DataTypes.STRING,
      isActive: DataTypes.BOOLEAN,
      isVerified: DataTypes.BOOLEAN,
    },
    {
      sequelize,
      modelName: "VendorBankDetails",
      indexes: [
        { fields: ["userId"] },
      ],
    }
  );
  return VendorBankDetails;
};
