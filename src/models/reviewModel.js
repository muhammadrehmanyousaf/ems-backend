"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Review extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      Review.belongsTo(models.User, {
        foreignKey: "userId",
        as: "user",
        onDelete: 'CASCADE',
      });

      // Review belongs to a Business
      Review.belongsTo(models.Business, {
        foreignKey: "businessId",
        as: "business",
        onDelete: 'CASCADE',
      });

      // Optional: link review to the specific booking
      Review.belongsTo(models.Booking, {
        foreignKey: "bookingId",
        as: "booking",
        onDelete: 'SET NULL',
      });
    }
  }
  Review.init(
    {
      rating: DataTypes.INTEGER,
      comment: DataTypes.TEXT,
      userId: DataTypes.INTEGER,
      businessId: DataTypes.INTEGER,
      bookingId: DataTypes.INTEGER,
      vendorReply: DataTypes.TEXT,
      vendorReplyDate: DataTypes.DATE,
    },
    {
      sequelize,
      modelName: "Review",
      indexes: [
        { fields: ["businessId"] },
        { fields: ["userId"] },
        { fields: ["bookingId"] },
      ],
    }
  );
  return Review;
};
