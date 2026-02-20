"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class DateHold extends Model {
    static associate(models) {
      DateHold.belongsTo(models.Business, {
        foreignKey: "businessId",
        as: "business",
      });
      DateHold.belongsTo(models.User, {
        foreignKey: "userId",
        as: "user",
      });
    }
  }

  DateHold.init(
    {
      businessId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      holdDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      holdTime: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM(["active", "expired", "converted"]),
        defaultValue: "active",
      },
    },
    {
      sequelize,
      modelName: "DateHold",
      indexes: [
        {
          fields: ["businessId", "holdDate", "holdTime", "status"],
          name: "idx_datehold_biz_date_time_status",
        },
        { fields: ["userId"] },
        { fields: ["expiresAt"] },
      ],
    }
  );

  return DateHold;
};
