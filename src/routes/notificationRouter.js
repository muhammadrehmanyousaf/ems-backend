const express = require("express");
const notificationController = require("../controllers/notificationController");
const auth = require("../middlewares/authMiddleware");
const notificationRouter = express.Router();

// All routes require authentication
notificationRouter.get("/", auth(), notificationController.getNotifications);
notificationRouter.get("/unread-count", auth(), notificationController.getUnreadCount);
notificationRouter.patch("/read-all", auth(), notificationController.markAllAsRead);
notificationRouter.patch("/:id/read", auth(), notificationController.markAsRead);
notificationRouter.delete("/:id", auth(), notificationController.deleteNotification);

module.exports = notificationRouter;
