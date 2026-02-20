const { Notification } = require("../models");
const { getIO, isUserOnline } = require("../socket");

/**
 * NotificationService — creates, stores, and broadcasts notifications in real-time.
 *
 * Every notification is persisted to DB first, then pushed via Socket.io
 * to the user if they're online. If offline, they'll see it on next login.
 */
class NotificationService {
  /**
   * Create and send a notification to a single user
   */
  static async send({ userId, type, title, message, data = null }) {
    try {
      // 1. Persist to DB
      const notification = await Notification.create({
        userId,
        type,
        title,
        message,
        data,
      });

      // 2. Push via Socket.io if user is online
      try {
        const io = getIO();
        const payload = {
          id: notification.id,
          type: notification.type,
          title: notification.title,
          message: notification.message,
          data: notification.data,
          isRead: false,
          createdAt: notification.createdAt,
        };

        io.to(`user:${userId}`).emit("notification:new", payload);

        // Also update unread count
        const count = await Notification.count({
          where: { userId, isRead: false },
        });
        io.to(`user:${userId}`).emit("notification:unread-count", { count });
      } catch (socketErr) {
        // Socket not initialized yet (e.g. during startup) — notification is still saved
        console.log(
          `[Notification] Socket not available, notification saved to DB for user ${userId}`
        );
      }

      return notification;
    } catch (err) {
      console.error("[NotificationService] Failed to send notification:", err.message);
      return null;
    }
  }

  /**
   * Send notification to multiple users
   */
  static async sendToMany({ userIds, type, title, message, data = null }) {
    const results = await Promise.allSettled(
      userIds.map((userId) =>
        this.send({ userId, type, title, message, data })
      )
    );
    return results.filter((r) => r.status === "fulfilled").map((r) => r.value);
  }

  /**
   * Get notifications for a user (paginated)
   */
  static async getForUser(userId, { page = 1, limit = 20, unreadOnly = false } = {}) {
    const where = { userId };
    if (unreadOnly) {
      where.isRead = false;
    }

    const offset = (page - 1) * limit;

    const { rows, count } = await Notification.findAndCountAll({
      where,
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    });

    return {
      notifications: rows,
      total: count,
      page,
      totalPages: Math.ceil(count / limit),
      hasMore: offset + rows.length < count,
    };
  }

  /**
   * Get unread count
   */
  static async getUnreadCount(userId) {
    return Notification.count({ where: { userId, isRead: false } });
  }

  /**
   * Mark a single notification as read
   */
  static async markAsRead(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, userId },
    });
    if (!notification) return null;

    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();

    return notification;
  }

  /**
   * Mark all notifications as read for a user
   */
  static async markAllAsRead(userId) {
    const [updated] = await Notification.update(
      { isRead: true, readAt: new Date() },
      { where: { userId, isRead: false } }
    );
    return updated;
  }

  /**
   * Delete a notification
   */
  static async delete(notificationId, userId) {
    return Notification.destroy({
      where: { id: notificationId, userId },
    });
  }

  /**
   * Delete all read notifications older than X days (cleanup job)
   */
  static async cleanupOld(daysOld = 30) {
    const { Op } = require("sequelize");
    const cutoff = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);

    const deleted = await Notification.destroy({
      where: {
        isRead: true,
        createdAt: { [Op.lt]: cutoff },
      },
    });

    console.log(`[NotificationService] Cleaned up ${deleted} old notifications`);
    return deleted;
  }
}

// === PRESET NOTIFICATION HELPERS ===

/**
 * Booking-related notifications
 */
NotificationService.booking = {
  async created({ booking, customerUserId, vendorUserIds }) {
    // Notify customer
    await NotificationService.send({
      userId: customerUserId,
      type: "booking_created",
      title: "Booking Confirmed",
      message: `Your booking #${booking.id} has been submitted successfully. You'll be notified once vendors confirm.`,
      data: { bookingId: booking.id },
    });

    // Notify each vendor
    await NotificationService.sendToMany({
      userIds: vendorUserIds,
      type: "booking_created",
      title: "New Booking Received",
      message: `A new booking #${booking.id} has been placed. Please review and confirm.`,
      data: { bookingId: booking.id },
    });
  },

  async approved({ booking, customerUserId }) {
    await NotificationService.send({
      userId: customerUserId,
      type: "booking_approved",
      title: "Booking Approved",
      message: `Great news! Your booking #${booking.id} has been approved. You can now proceed with payment.`,
      data: { bookingId: booking.id },
    });
  },

  async rejected({ booking, customerUserId, reason }) {
    await NotificationService.send({
      userId: customerUserId,
      type: "booking_rejected",
      title: "Booking Rejected",
      message: reason
        ? `Your booking #${booking.id} was not approved. Reason: ${reason}`
        : `Your booking #${booking.id} was not approved. Please contact support for details.`,
      data: { bookingId: booking.id, reason },
    });
  },

  async cancelled({ booking, notifyUserIds }) {
    await NotificationService.sendToMany({
      userIds: notifyUserIds,
      type: "booking_cancelled",
      title: "Booking Cancelled",
      message: `Booking #${booking.id} has been cancelled.`,
      data: { bookingId: booking.id },
    });
  },
};

/**
 * Payment-related notifications
 */
NotificationService.payment = {
  async received({ bookingId, amount, customerUserId }) {
    const formatted = `Rs. ${Number(amount).toLocaleString()}`;
    await NotificationService.send({
      userId: customerUserId,
      type: "payment_received",
      title: "Payment Successful",
      message: `Your payment of ${formatted} for booking #${bookingId} was processed successfully.`,
      data: { bookingId, amount },
    });
  },

  async failed({ bookingId, customerUserId, reason }) {
    await NotificationService.send({
      userId: customerUserId,
      type: "payment_failed",
      title: "Payment Failed",
      message: `Your payment for booking #${bookingId} could not be processed. ${reason || "Please try again."}`,
      data: { bookingId, reason },
    });
  },

  async refunded({ bookingId, amount, customerUserId }) {
    const formatted = `Rs. ${Number(amount).toLocaleString()}`;
    await NotificationService.send({
      userId: customerUserId,
      type: "payment_refunded",
      title: "Refund Processed",
      message: `A refund of ${formatted} for booking #${bookingId} has been initiated.`,
      data: { bookingId, amount },
    });
  },

  async payoutProcessed({ vendorUserId, amount, bookingId }) {
    const formatted = `Rs. ${Number(amount).toLocaleString()}`;
    await NotificationService.send({
      userId: vendorUserId,
      type: "payout_processed",
      title: "Payout Scheduled",
      message: `A payout of ${formatted} for booking #${bookingId} has been scheduled to your account.`,
      data: { bookingId, amount },
    });
  },

  /**
   * Notify vendors that a customer payment was received for their booking
   */
  async vendorPaymentReceived({ bookingId, amount, paymentType, vendorUserIds, customerName }) {
    const formatted = `Rs. ${Number(amount).toLocaleString()}`;
    const typeLabel = paymentType === "down_payment" ? "down payment" : paymentType === "full_payment" ? "full payment" : "remaining payment";
    await NotificationService.sendToMany({
      userIds: vendorUserIds,
      type: "payment_received",
      title: "Customer Payment Received",
      message: `${customerName} made a ${typeLabel} of ${formatted} for booking #${bookingId}.`,
      data: { bookingId, amount, paymentType },
    });
  },

  /**
   * Notify vendors about a refund on their booking
   */
  async vendorRefundNotified({ bookingId, amount, vendorUserIds, customerName }) {
    const formatted = `Rs. ${Number(amount).toLocaleString()}`;
    await NotificationService.sendToMany({
      userIds: vendorUserIds,
      type: "payment_refunded",
      title: "Booking Refunded",
      message: `A refund of ${formatted} was issued for booking #${bookingId} by ${customerName}.`,
      data: { bookingId, amount },
    });
  },
};

/**
 * Review notification
 */
NotificationService.review = {
  async received({ vendorUserId, reviewerName, rating, businessName }) {
    await NotificationService.send({
      userId: vendorUserId,
      type: "new_review",
      title: "New Review",
      message: `${reviewerName} left a ${rating}-star review on ${businessName}.`,
      data: { reviewerName, rating, businessName },
    });
  },
};

/**
 * System/welcome notifications
 */
NotificationService.system = {
  async welcome({ userId, userName }) {
    await NotificationService.send({
      userId,
      type: "welcome",
      title: "Welcome to EMS!",
      message: `Hi ${userName}, welcome aboard! Start exploring vendors and plan your perfect event.`,
      data: null,
    });
  },
};

module.exports = NotificationService;
