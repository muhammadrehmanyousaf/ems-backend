"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Create Conversations table
    await queryInterface.createTable("Conversations", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      participantOneId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      participantTwoId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      bookingId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "Bookings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      },
      lastMessageText: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      lastMessageAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      lastMessageSenderId: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      participantOneUnread: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      participantTwoUnread: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal("NOW()"),
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal("NOW()"),
      },
    });

    await queryInterface.addIndex("Conversations", ["participantOneId"]);
    await queryInterface.addIndex("Conversations", ["participantTwoId"]);
    await queryInterface.addIndex("Conversations", ["participantOneId", "participantTwoId"], {
      unique: true,
    });
    await queryInterface.addIndex("Conversations", ["lastMessageAt"]);
    await queryInterface.addIndex("Conversations", ["bookingId"]);

    // Create ChatMessages table
    await queryInterface.createTable("ChatMessages", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      conversationId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Conversations", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      senderId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "Users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      content: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      messageType: {
        type: Sequelize.ENUM("text", "image", "file", "system"),
        defaultValue: "text",
      },
      attachmentUrl: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      attachmentName: {
        type: Sequelize.STRING,
        allowNull: true,
      },
      isRead: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
      },
      readAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      isEdited: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
      },
      isDeleted: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal("NOW()"),
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal("NOW()"),
      },
    });

    await queryInterface.addIndex("ChatMessages", ["conversationId"]);
    await queryInterface.addIndex("ChatMessages", ["senderId"]);
    await queryInterface.addIndex("ChatMessages", ["conversationId", "createdAt"]);
    await queryInterface.addIndex("ChatMessages", ["conversationId", "isRead"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("ChatMessages");
    await queryInterface.dropTable("Conversations");
  },
};
