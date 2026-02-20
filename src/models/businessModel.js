"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Business extends Model {
    static associate(models) {
      // define association here
      Business.belongsTo(models.User, {
        foreignKey: "userId",
        as: "vendor",
      });

      Business.hasMany(models.BookingDetails, {
        foreignKey: "businessId",
        as: "bookingDetails",
        onDelete: 'CASCADE',
      });

      Business.hasMany(models.Package, {
        foreignKey: "businessId",
        as: "packages",
        onDelete: 'CASCADE',
      });

      Business.hasMany(models.Menu, {
        foreignKey: "businessId",
        as: "menus",
        onDelete: 'CASCADE',
      });

      Business.hasMany(models.Favorite, {
        foreignKey: "businessId",
        as: "favorites",
        onDelete: 'CASCADE',
      });

      Business.hasMany(models.VendorPayouts, {
        foreignKey: "businessId",
        as: "payouts",
        onDelete: 'CASCADE',
      });
    }
  }
  Business.init(
    {
      name: DataTypes.STRING,
      city: DataTypes.STRING,
      subArea: DataTypes.STRING,
      staff: DataTypes.ARRAY(DataTypes.STRING),
      minimumPrice: DataTypes.FLOAT,
      description: DataTypes.STRING,
      additionalInfo: DataTypes.STRING,
      downPaymentType: {
        type: DataTypes.ENUM(["Percentage", "Fixed Amount"]),
      },
      downPayment: DataTypes.FLOAT,
      covidComplaint: DataTypes.BOOLEAN,
      cancelationPolicy: DataTypes.STRING,
      starterPrice: DataTypes.FLOAT,
      services: DataTypes.STRING,
      images: DataTypes.ARRAY(DataTypes.STRING),
      subBusinessType: DataTypes.STRING,
      cityCovered: DataTypes.ARRAY(DataTypes.STRING),
      travelToClientHome: DataTypes.BOOLEAN,
      serviceProvided: DataTypes.ARRAY(DataTypes.STRING),
      expertise: DataTypes.ARRAY(DataTypes.STRING),
      amenities: DataTypes.ARRAY(DataTypes.STRING),
      maxCapacity: DataTypes.INTEGER,
      minCapacity: DataTypes.INTEGER,
      catering: DataTypes.BOOLEAN,
      parking: DataTypes.BOOLEAN,
      carParkingCapacity: DataTypes.INTEGER,
      sellMehndi: DataTypes.BOOLEAN,
      hasTeam: DataTypes.BOOLEAN,
      instruction: DataTypes.STRING,
      provideDecorationItem: DataTypes.BOOLEAN,
      provideFoodTesting: DataTypes.BOOLEAN,
      provideSoundSystem: DataTypes.BOOLEAN, // Note: Possible typo 'SoundSystem'?
      provideSeatingArrangement: DataTypes.BOOLEAN,
      provideWaiter: DataTypes.BOOLEAN,
      providePlate: DataTypes.BOOLEAN,
    },
    {
      sequelize,
      modelName: "Business",
      indexes: [
        { fields: ["userId"] },
        { fields: ["subBusinessType"] },
        { fields: ["city"] },
      ],
    }
  );
  return Business;
};
