const { Conversation, ChatMessage, User, Booking } = require("../models");
const { apiResponse } = require("../utils");
const { Op } = require("sequelize");
const { isUserOnline } = require("../socket");

const USER_ATTRS = ["id", "fullName", "email", "brandLogo", "isVendor", "vendorType"];

/**
 * GET /api/v1/chat/conversations
 * List all conversations for the logged-in user
 */
const getConversations = async (req, res) => {
  try {
    const userId = req.user.id;

    const conversations = await Conversation.findAll({
      where: {
        [Op.or]: [
          { participantOneId: userId },
          { participantTwoId: userId },
        ],
        isActive: true,
      },
      include: [
        { model: User, as: "participantOne", attributes: USER_ATTRS },
        { model: User, as: "participantTwo", attributes: USER_ATTRS },
      ],
      order: [["lastMessageAt", "DESC NULLS LAST"], ["createdAt", "DESC"]],
    });

    // Transform: for each conversation, identify "the other person"
    const result = conversations.map((convo) => {
      const c = convo.toJSON();
      const isParticipantOne = c.participantOneId === userId;
      const otherUser = isParticipantOne ? c.participantTwo : c.participantOne;
      const unreadCount = isParticipantOne
        ? c.participantOneUnread
        : c.participantTwoUnread;

      return {
        id: c.id,
        otherUser: {
          ...otherUser,
          isOnline: isUserOnline(otherUser.id),
        },
        bookingId: c.bookingId,
        lastMessageText: c.lastMessageText,
        lastMessageAt: c.lastMessageAt,
        lastMessageSenderId: c.lastMessageSenderId,
        unreadCount,
        createdAt: c.createdAt,
      };
    });

    return apiResponse(res, 200, true, "Conversations retrieved", result);
  } catch (err) {
    console.error("getConversations error:", err);
    return apiResponse(res, 500, false, "Failed to retrieve conversations", null);
  }
};

/**
 * POST /api/v1/chat/conversations
 * Create or get existing conversation with another user
 */
const createOrGetConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { otherUserId, bookingId } = req.body;

    if (!otherUserId) {
      return apiResponse(res, 400, false, "otherUserId is required", null);
    }

    if (Number(otherUserId) === userId) {
      return apiResponse(res, 400, false, "Cannot create conversation with yourself", null);
    }

    // Verify the other user exists
    const otherUser = await User.findByPk(otherUserId, { attributes: USER_ATTRS });
    if (!otherUser) {
      return apiResponse(res, 404, false, "User not found", null);
    }

    // Normalize order: lower ID always goes first to ensure unique constraint
    const [pOneId, pTwoId] =
      userId < otherUserId
        ? [userId, otherUserId]
        : [otherUserId, userId];

    // Find existing or create
    let [conversation, created] = await Conversation.findOrCreate({
      where: {
        participantOneId: pOneId,
        participantTwoId: pTwoId,
      },
      defaults: {
        participantOneId: pOneId,
        participantTwoId: pTwoId,
        bookingId: bookingId || null,
        isActive: true,
      },
    });

    // If it was previously deactivated, reactivate
    if (!conversation.isActive) {
      conversation.isActive = true;
      await conversation.save();
    }

    // Reload with associations
    conversation = await Conversation.findByPk(conversation.id, {
      include: [
        { model: User, as: "participantOne", attributes: USER_ATTRS },
        { model: User, as: "participantTwo", attributes: USER_ATTRS },
      ],
    });

    const c = conversation.toJSON();
    const isParticipantOne = c.participantOneId === userId;
    const other = isParticipantOne ? c.participantTwo : c.participantOne;

    return apiResponse(res, created ? 201 : 200, true, "Conversation ready", {
      id: c.id,
      otherUser: {
        ...other,
        isOnline: isUserOnline(other.id),
      },
      bookingId: c.bookingId,
      lastMessageText: c.lastMessageText,
      lastMessageAt: c.lastMessageAt,
      unreadCount: isParticipantOne
        ? c.participantOneUnread
        : c.participantTwoUnread,
      createdAt: c.createdAt,
      created,
    });
  } catch (err) {
    console.error("createOrGetConversation error:", err);
    return apiResponse(res, 500, false, "Failed to create conversation", null);
  }
};

/**
 * GET /api/v1/chat/conversations/:id/messages
 * Get paginated messages for a conversation
 */
const getMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const conversationId = req.params.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const before = req.query.before; // cursor-based: messages before this ID

    // Verify participation
    const conversation = await Conversation.findOne({
      where: {
        id: conversationId,
        [Op.or]: [
          { participantOneId: userId },
          { participantTwoId: userId },
        ],
      },
    });

    if (!conversation) {
      return apiResponse(res, 404, false, "Conversation not found", null);
    }

    const where = { conversationId, isDeleted: false };
    if (before) {
      where.id = { [Op.lt]: before };
    }

    const messages = await ChatMessage.findAll({
      where,
      include: [
        {
          model: User,
          as: "sender",
          attributes: ["id", "fullName", "brandLogo"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: limit + 1, // Fetch one extra to detect hasMore
    });

    const hasMore = messages.length > limit;
    if (hasMore) messages.pop();

    // Return in chronological order (oldest first)
    messages.reverse();

    return apiResponse(res, 200, true, "Messages retrieved", {
      messages,
      hasMore,
      conversationId: Number(conversationId),
    });
  } catch (err) {
    console.error("getMessages error:", err);
    return apiResponse(res, 500, false, "Failed to retrieve messages", null);
  }
};

/**
 * GET /api/v1/chat/unread-total
 * Get total unread message count across all conversations
 */
const getTotalUnread = async (req, res) => {
  try {
    const userId = req.user.id;

    const conversations = await Conversation.findAll({
      where: {
        [Op.or]: [
          { participantOneId: userId },
          { participantTwoId: userId },
        ],
        isActive: true,
      },
      attributes: [
        "id",
        "participantOneId",
        "participantOneUnread",
        "participantTwoUnread",
      ],
    });

    let total = 0;
    conversations.forEach((c) => {
      total +=
        c.participantOneId === userId
          ? c.participantOneUnread || 0
          : c.participantTwoUnread || 0;
    });

    return apiResponse(res, 200, true, "Unread count", { count: total });
  } catch (err) {
    console.error("getTotalUnread error:", err);
    return apiResponse(res, 500, false, "Failed to get unread count", null);
  }
};

/**
 * GET /api/v1/chat/contacts
 * Get potential chat contacts (vendors the user has bookings with, or customers who booked with the vendor)
 */
const getChatContacts = async (req, res) => {
  try {
    const userId = req.user.id;
    const user = req.user;

    let contacts = [];

    if (user.isVendor) {
      // Vendor: find all customers who have bookings with their businesses
      const { Business, BookingDetails } = require("../models");
      const businesses = await Business.findAll({
        where: { userId },
        attributes: ["id"],
        raw: true,
      });
      const businessIds = businesses.map((b) => b.id);

      if (businessIds.length > 0) {
        const bookings = await Booking.findAll({
          attributes: ["id", "customerEmail", "customerName"],
          include: [
            {
              model: BookingDetails,
              as: "bookingDetails",
              where: { businessId: { [Op.in]: businessIds } },
              attributes: [],
              required: true,
            },
          ],
          group: ["Booking.id"],
        });

        // Find user accounts for these customer emails
        const customerEmails = [
          ...new Set(bookings.map((b) => b.customerEmail?.toLowerCase()).filter(Boolean)),
        ];

        if (customerEmails.length > 0) {
          const customers = await User.findAll({
            where: {
              email: { [Op.in]: customerEmails },
              id: { [Op.ne]: userId },
              active: true,
            },
            attributes: USER_ATTRS,
          });

          contacts = customers.map((c) => ({
            ...c.toJSON(),
            isOnline: isUserOnline(c.id),
            contactType: "customer",
          }));
        }
      }
    } else {
      // Customer: find all vendors from their bookings
      const bookings = await Booking.findAll({
        where: {
          customerEmail: {
            [Op.iLike]: user.email,
          },
        },
        attributes: ["vendorIds"],
      });

      const vendorIds = [
        ...new Set(bookings.flatMap((b) => b.vendorIds || []).filter(Boolean)),
      ];

      if (vendorIds.length > 0) {
        const vendors = await User.findAll({
          where: {
            id: { [Op.in]: vendorIds },
            active: true,
          },
          attributes: USER_ATTRS,
        });

        contacts = vendors.map((v) => ({
          ...v.toJSON(),
          isOnline: isUserOnline(v.id),
          contactType: "vendor",
        }));
      }
    }

    return apiResponse(res, 200, true, "Contacts retrieved", contacts);
  } catch (err) {
    console.error("getChatContacts error:", err);
    return apiResponse(res, 500, false, "Failed to get contacts", null);
  }
};

module.exports = {
  getConversations,
  createOrGetConversation,
  getMessages,
  getTotalUnread,
  getChatContacts,
};
