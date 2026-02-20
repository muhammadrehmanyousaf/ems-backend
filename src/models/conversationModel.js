"use strict";

module.exports = (sequelize, DataTypes) => {
  const Conversation = sequelize.define(
    "Conversation",
    {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: DataTypes.INTEGER,
      },
      participantOneId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
      },
      participantTwoId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
      },
      bookingId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: { model: "Bookings", key: "id" },
      },
      lastMessageText: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      lastMessageAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      lastMessageSenderId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      participantOneUnread: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
      },
      participantTwoUnread: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
      },
    },
    {
      tableName: "Conversations",
      timestamps: true,
      indexes: [
        { fields: ["participantOneId"] },
        { fields: ["participantTwoId"] },
        { fields: ["participantOneId", "participantTwoId"], unique: true },
        { fields: ["lastMessageAt"] },
        { fields: ["bookingId"] },
      ],
    }
  );

  Conversation.associate = function (models) {
    Conversation.belongsTo(models.User, {
      foreignKey: "participantOneId",
      as: "participantOne",
    });
    Conversation.belongsTo(models.User, {
      foreignKey: "participantTwoId",
      as: "participantTwo",
    });
    Conversation.belongsTo(models.Booking, {
      foreignKey: "bookingId",
      as: "booking",
    });
    Conversation.hasMany(models.ChatMessage, {
      foreignKey: "conversationId",
      as: "messages",
    });
  };

  return Conversation;
};
