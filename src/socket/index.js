const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { User } = require("../models");

let io = null;

// Map of userId -> Set of socket IDs (supports multiple tabs/devices)
const userSockets = new Map();

/**
 * Initialize Socket.io server on the existing HTTP server
 */
function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: function (origin, callback) {
        callback(null, true);
      },
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    transports: ["websocket", "polling"],
  });

  // JWT authentication middleware
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(" ")[1];

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findOne({ where: { id: decoded.userId } });

      if (!user || !user.active) {
        return next(new Error("Invalid or inactive user"));
      }

      socket.userId = user.id;
      socket.userEmail = user.email;
      socket.userName = user.fullName || user.username;
      next();
    } catch (err) {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.userId;
    console.log(`[Socket] User ${userId} connected (socket: ${socket.id})`);

    // Register user socket
    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    userSockets.get(userId).add(socket.id);

    // Join personal room
    socket.join(`user:${userId}`);

    // === NOTIFICATION EVENTS ===

    const { Notification } = require("../models");
    Notification.count({ where: { userId, isRead: false } })
      .then((count) => {
        socket.emit("notification:unread-count", { count });
      })
      .catch(() => {});

    socket.on("notification:mark-read", async (data) => {
      try {
        const { notificationId } = data;
        await Notification.update(
          { isRead: true, readAt: new Date() },
          { where: { id: notificationId, userId } }
        );
        const count = await Notification.count({
          where: { userId, isRead: false },
        });
        io.to(`user:${userId}`).emit("notification:unread-count", { count });
      } catch (err) {
        socket.emit("notification:error", { message: "Failed to mark as read" });
      }
    });

    socket.on("notification:mark-all-read", async () => {
      try {
        await Notification.update(
          { isRead: true, readAt: new Date() },
          { where: { userId, isRead: false } }
        );
        io.to(`user:${userId}`).emit("notification:unread-count", { count: 0 });
      } catch (err) {
        socket.emit("notification:error", {
          message: "Failed to mark all as read",
        });
      }
    });

    // === CHAT EVENTS ===

    const { Conversation, ChatMessage } = require("../models");

    // Join conversation room
    socket.on("chat:join", async (data) => {
      const { conversationId } = data;
      try {
        // Verify user is a participant
        const convo = await Conversation.findOne({
          where: {
            id: conversationId,
            [require("sequelize").Op.or]: [
              { participantOneId: userId },
              { participantTwoId: userId },
            ],
          },
        });
        if (!convo) {
          return socket.emit("chat:error", { message: "Conversation not found" });
        }
        socket.join(`conversation:${conversationId}`);
        socket.currentConversationId = conversationId;

        // Mark messages as read when joining
        const isParticipantOne = convo.participantOneId === userId;
        await ChatMessage.update(
          { isRead: true, readAt: new Date() },
          {
            where: {
              conversationId,
              senderId: isParticipantOne
                ? convo.participantTwoId
                : convo.participantOneId,
              isRead: false,
            },
          }
        );

        // Reset unread count
        if (isParticipantOne) {
          convo.participantOneUnread = 0;
        } else {
          convo.participantTwoUnread = 0;
        }
        await convo.save();

        // Notify the other participant about read receipts
        const otherUserId = isParticipantOne
          ? convo.participantTwoId
          : convo.participantOneId;
        io.to(`user:${otherUserId}`).emit("chat:messages-read", {
          conversationId,
          readBy: userId,
          readAt: new Date(),
        });
      } catch (err) {
        socket.emit("chat:error", { message: "Failed to join conversation" });
      }
    });

    // Leave conversation room
    socket.on("chat:leave", (data) => {
      const { conversationId } = data;
      socket.leave(`conversation:${conversationId}`);
      socket.currentConversationId = null;
    });

    // Send message
    socket.on("chat:send-message", async (data) => {
      const { conversationId, content, messageType = "text" } = data;
      try {
        const { Op } = require("sequelize");

        // Verify participation
        const convo = await Conversation.findOne({
          where: {
            id: conversationId,
            [Op.or]: [
              { participantOneId: userId },
              { participantTwoId: userId },
            ],
          },
        });
        if (!convo) {
          return socket.emit("chat:error", { message: "Conversation not found" });
        }

        // Create message
        const message = await ChatMessage.create({
          conversationId,
          senderId: userId,
          content: content.trim(),
          messageType,
        });

        // Update conversation metadata
        const isParticipantOne = convo.participantOneId === userId;
        const otherUserId = isParticipantOne
          ? convo.participantTwoId
          : convo.participantOneId;

        convo.lastMessageText = content.trim().substring(0, 200);
        convo.lastMessageAt = new Date();
        convo.lastMessageSenderId = userId;

        // Check if other user is currently viewing this conversation
        const otherInRoom = isOtherUserInConversationRoom(
          otherUserId,
          conversationId
        );

        if (!otherInRoom) {
          // Increment unread count for the other user
          if (isParticipantOne) {
            convo.participantTwoUnread = (convo.participantTwoUnread || 0) + 1;
          } else {
            convo.participantOneUnread = (convo.participantOneUnread || 0) + 1;
          }
        } else {
          // Other user is in the room — mark as read immediately
          message.isRead = true;
          message.readAt = new Date();
          await message.save();
        }

        await convo.save();

        // Build message payload
        const sender = await User.findByPk(userId, {
          attributes: ["id", "fullName", "brandLogo"],
        });

        const messagePayload = {
          id: message.id,
          conversationId,
          senderId: userId,
          content: message.content,
          messageType: message.messageType,
          isRead: message.isRead,
          readAt: message.readAt,
          createdAt: message.createdAt,
          sender: {
            id: sender.id,
            fullName: sender.fullName,
            brandLogo: sender.brandLogo,
          },
        };

        // Broadcast to conversation room (both users if viewing)
        io.to(`conversation:${conversationId}`).emit(
          "chat:new-message",
          messagePayload
        );

        // Also send to the other user's personal room for conversation list update
        io.to(`user:${otherUserId}`).emit("chat:conversation-updated", {
          conversationId,
          lastMessageText: convo.lastMessageText,
          lastMessageAt: convo.lastMessageAt,
          lastMessageSenderId: userId,
          senderName: sender.fullName,
          unreadCount: isParticipantOne
            ? convo.participantTwoUnread
            : convo.participantOneUnread,
        });

        // Send confirmation back to sender
        socket.emit("chat:message-sent", {
          tempId: data.tempId,
          message: messagePayload,
        });
      } catch (err) {
        console.error("[Chat] Send message error:", err.message);
        socket.emit("chat:error", { message: "Failed to send message" });
      }
    });

    // Typing indicator
    socket.on("chat:typing", (data) => {
      const { conversationId, isTyping } = data;
      socket.to(`conversation:${conversationId}`).emit("chat:user-typing", {
        conversationId,
        userId,
        userName: socket.userName,
        isTyping,
      });
    });

    // Mark messages as read
    socket.on("chat:mark-read", async (data) => {
      const { conversationId } = data;
      try {
        const { Op } = require("sequelize");
        const convo = await Conversation.findOne({
          where: {
            id: conversationId,
            [Op.or]: [
              { participantOneId: userId },
              { participantTwoId: userId },
            ],
          },
        });
        if (!convo) return;

        const isParticipantOne = convo.participantOneId === userId;
        const otherUserId = isParticipantOne
          ? convo.participantTwoId
          : convo.participantOneId;

        await ChatMessage.update(
          { isRead: true, readAt: new Date() },
          {
            where: {
              conversationId,
              senderId: otherUserId,
              isRead: false,
            },
          }
        );

        if (isParticipantOne) {
          convo.participantOneUnread = 0;
        } else {
          convo.participantTwoUnread = 0;
        }
        await convo.save();

        // Notify the other user about read receipts
        io.to(`user:${otherUserId}`).emit("chat:messages-read", {
          conversationId,
          readBy: userId,
          readAt: new Date(),
        });
      } catch (err) {
        console.error("[Chat] Mark read error:", err.message);
      }
    });

    // Online status request — client asks for a specific user's status
    socket.on("chat:check-online", (data) => {
      const { userIds } = data;
      if (!Array.isArray(userIds)) return;

      const statuses = {};
      userIds.forEach((uid) => {
        statuses[uid] = isUserOnline(uid);
      });
      socket.emit("chat:online-status", statuses);
    });

    // === DISCONNECT ===

    socket.on("disconnect", (reason) => {
      console.log(`[Socket] User ${userId} disconnected (${reason})`);
      const sockets = userSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(userId);
          // Broadcast offline status to anyone who cares
          io.emit("chat:user-offline", { userId });
        }
      }
    });

    // Broadcast online status on connect
    io.emit("chat:user-online", { userId });
  });

  console.log("[Socket] Socket.io initialized");
  return io;
}

/**
 * Check if a user is currently viewing a specific conversation room
 */
function isOtherUserInConversationRoom(userId, conversationId) {
  const sockets = userSockets.get(userId);
  if (!sockets) return false;

  for (const socketId of sockets) {
    const socket = io.sockets.sockets.get(socketId);
    if (socket && socket.currentConversationId === conversationId) {
      return true;
    }
  }
  return false;
}

function getIO() {
  if (!io) {
    throw new Error("Socket.io not initialized. Call initSocket first.");
  }
  return io;
}

function isUserOnline(userId) {
  return userSockets.has(userId) && userSockets.get(userId).size > 0;
}

function getOnlineUserCount() {
  return userSockets.size;
}

function getOnlineUserIds() {
  return Array.from(userSockets.keys());
}

module.exports = {
  initSocket,
  getIO,
  isUserOnline,
  getOnlineUserCount,
  getOnlineUserIds,
};
