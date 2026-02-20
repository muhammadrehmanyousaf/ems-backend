const { apiResponse } = require("../utils");
const NotificationService = require("../services/notificationService");

/**
 * GET /notifications
 * Get paginated notifications for the logged-in user
 */
const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const unreadOnly = req.query.unreadOnly === "true";

    const result = await NotificationService.getForUser(userId, {
      page,
      limit,
      unreadOnly,
    });

    return apiResponse(res, 200, true, "Notifications retrieved", result);
  } catch (err) {
    console.error("getNotifications error:", err);
    return apiResponse(res, 500, false, "Failed to retrieve notifications", null);
  }
};

/**
 * GET /notifications/unread-count
 * Get unread notification count
 */
const getUnreadCount = async (req, res) => {
  try {
    const count = await NotificationService.getUnreadCount(req.user.id);
    return apiResponse(res, 200, true, "Unread count retrieved", { count });
  } catch (err) {
    console.error("getUnreadCount error:", err);
    return apiResponse(res, 500, false, "Failed to get unread count", null);
  }
};

/**
 * PATCH /notifications/:id/read
 * Mark a single notification as read
 */
const markAsRead = async (req, res) => {
  try {
    const notification = await NotificationService.markAsRead(
      req.params.id,
      req.user.id
    );
    if (!notification) {
      return apiResponse(res, 404, false, "Notification not found", null);
    }
    return apiResponse(res, 200, true, "Notification marked as read", notification);
  } catch (err) {
    console.error("markAsRead error:", err);
    return apiResponse(res, 500, false, "Failed to mark as read", null);
  }
};

/**
 * PATCH /notifications/read-all
 * Mark all notifications as read
 */
const markAllAsRead = async (req, res) => {
  try {
    const count = await NotificationService.markAllAsRead(req.user.id);
    return apiResponse(res, 200, true, `Marked ${count} notifications as read`, {
      updated: count,
    });
  } catch (err) {
    console.error("markAllAsRead error:", err);
    return apiResponse(res, 500, false, "Failed to mark all as read", null);
  }
};

/**
 * DELETE /notifications/:id
 * Delete a single notification
 */
const deleteNotification = async (req, res) => {
  try {
    const deleted = await NotificationService.delete(req.params.id, req.user.id);
    if (!deleted) {
      return apiResponse(res, 404, false, "Notification not found", null);
    }
    return apiResponse(res, 200, true, "Notification deleted", null);
  } catch (err) {
    console.error("deleteNotification error:", err);
    return apiResponse(res, 500, false, "Failed to delete notification", null);
  }
};

module.exports = {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};
