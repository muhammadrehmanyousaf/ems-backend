"use strict";

module.exports = (sequelize, DataTypes) => {
  const ChatMessage = sequelize.define(
    "ChatMessage",
    {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: DataTypes.INTEGER,
      },
      conversationId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: "Conversations", key: "id" },
      },
      senderId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      messageType: {
        type: DataTypes.ENUM("text", "image", "file", "system"),
        defaultValue: "text",
      },
      attachmentUrl: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      attachmentName: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      isRead: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      readAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      isEdited: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      isDeleted: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
    },
    {
      tableName: "ChatMessages",
      timestamps: true,
      indexes: [
        { fields: ["conversationId"] },
        { fields: ["senderId"] },
        { fields: ["conversationId", "createdAt"] },
        { fields: ["conversationId", "isRead"] },
      ],
    }
  );

  ChatMessage.associate = function (models) {
    ChatMessage.belongsTo(models.Conversation, {
      foreignKey: "conversationId",
      as: "conversation",
    });
    ChatMessage.belongsTo(models.User, {
      foreignKey: "senderId",
      as: "sender",
    });
  };

  return ChatMessage;
};
