const {
  Review,
  Booking,
  Business,
  User,
  UserRoleMap,
  Role,
  BookingDetails, // Changed from BookingBusinesses to BookingDetails
} = require("../models");
const { Op } = require("sequelize");
const { apiResponse } = require("../utils");
const NotificationService = require("../services/notificationService");

// ✅ Add a review
const addReview = async (req, res) => {
  try {
    const userId = req.user.id; // from auth middleware
    const { businessId, bookingId, rating, comment } = req.body;

    // Validate required fields
    if (!businessId || !bookingId || !rating) {
      return apiResponse(
        res,
        400,
        false,
        "Business ID, Booking ID, and rating are required",
        null
      );
    }

    // Fetch user's roles (single query with raw for performance)
    const userRoleMap = await UserRoleMap.findAll({
      where: { userId },
      attributes: ["roleId"],
      raw: true,
    });

    const roleIds = userRoleMap.map((el) => el.roleId);

    const roles = await Role.findAll({
      where: { id: roleIds },
      attributes: ["id", "name"],
      raw: true,
    });

    const roleNames = roles.map((r) => r.name?.toLowerCase());
    const isSuperAdmin = roleNames.includes("super admin");
    const isUser = roleNames.includes("user");

    // Restrict other roles
    if (!isSuperAdmin && !isUser) {
      return apiResponse(
        res,
        403,
        false,
        "You are not allowed to review.",
        null
      );
    }

    // Check if booking exists and has the specified business
    const booking = await Booking.findOne({
      where: { id: bookingId },
      attributes: ["id", "status", "customerEmail", "customerPhone"],
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          where: { businessId },
          attributes: ["id", "businessId"],
        },
      ],
    });

    if (!booking) {
      return apiResponse(
        res,
        404,
        false,
        "Booking not found for this business",
        null
      );
    }

    if (booking.status !== "Completed") {
      return apiResponse(
        res,
        403,
        false,
        "You can only review completed bookings",
        null
      );
    }

    // Additional check: Verify the booking is associated with the customer
    // You can match by email or phone since you don't have userId in Booking
    const user = await User.findByPk(userId, {
      attributes: ["id", "email", "phone", "mobile", "contactNumber"],
    });
    if (!user) {
      return apiResponse(res, 404, false, "User not found", null);
    }

    // Check if the booking belongs to this customer (by email or phone)
    const isCustomerBooking =
      booking.customerEmail?.toLowerCase() === user.email?.toLowerCase() ||
      booking.customerPhone === user.phone ||
      booking.customerPhone === user.mobile ||
      booking.customerPhone === user.contactNumber;

    if (!isCustomerBooking && !isSuperAdmin) {
      return apiResponse(
        res,
        403,
        false,
        "You can only review your own bookings",
        null
      );
    }

    // Check if review already exists for this user, business, and booking
    const existingReview = await Review.findOne({
      where: {
        userId,
        businessId,
        bookingId,
      },
      attributes: ["id"],
    });

    if (existingReview) {
      return apiResponse(
        res,
        400,
        false,
        "You already reviewed this booking for this business",
        null
      );
    }

    // Validate rating range
    if (rating < 1 || rating > 5) {
      return apiResponse(
        res,
        400,
        false,
        "Rating must be between 1 and 5",
        null
      );
    }

    const review = await Review.create({
      userId,
      businessId,
      bookingId,
      rating,
      comment: comment || null,
    });

    // Fetch the created review with user details
    const createdReview = await Review.findByPk(review.id, {
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "fullName", "email"],
        },
        {
          model: Business,
          as: "business",
          attributes: ["id", "name"],
        },
      ],
    });

    // Notify vendor about new review (non-blocking)
    if (createdReview.business) {
      Business.findByPk(businessId, { attributes: ["userId", "name"] })
        .then((biz) => {
          if (biz && biz.userId) {
            NotificationService.review.received({
              vendorUserId: biz.userId,
              reviewerName: user.fullName || user.email,
              rating,
              businessName: biz.name,
            });
          }
        })
        .catch(() => {});
    }

    return apiResponse(
      res,
      201,
      true,
      "Review added successfully",
      createdReview
    );
  } catch (error) {
    console.error("Error adding review:", error);
    return apiResponse(res, 500, false, error.message, null);
  }
};

// ✅ Get reviews for a business
const getBusinessReviews = async (req, res) => {
  try {
    const { businessId } = req.params;

    if (!businessId) {
      return apiResponse(res, 400, false, "Business ID is required", null);
    }

    const reviews = await Review.findAll({
      where: { businessId },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "fullName"],
        },
        {
          model: Booking,
          as: "booking",
          attributes: ["id", "bookingDate", "bookingTime"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    // Calculate average rating
    const avgRating =
      reviews.length > 0
        ? (
            reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
          ).toFixed(1)
        : null;

    return apiResponse(res, 200, true, `${reviews.length} reviews found`, {
      reviews,
      averageRating: avgRating ? parseFloat(avgRating) : null,
      totalReviews: reviews.length,
    });
  } catch (error) {
    console.error("Error fetching reviews:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error fetching reviews: " + error.message,
      null
    );
  }
};

// ✅ Get user's reviews (optional - if you want to show user their own reviews)
const getUserReviews = async (req, res) => {
  try {
    const userId = req.user.id;

    const reviews = await Review.findAll({
      where: { userId },
      include: [
        {
          model: Business,
          as: "business",
          attributes: ["id", "name", "city", "subArea"],
        },
        {
          model: Booking,
          as: "booking",
          attributes: ["id", "bookingDate", "bookingTime"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    return apiResponse(
      res,
      200,
      true,
      `${reviews.length} reviews found`,
      reviews
    );
  } catch (error) {
    console.error("Error fetching user reviews:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error fetching user reviews: " + error.message,
      null
    );
  }
};

// ✅ Vendor replies to a review on their business
const replyToReview = async (req, res) => {
  try {
    const vendorUserId = req.user.id;
    const { reviewId } = req.params;
    const { reply } = req.body;

    if (!reply || !reply.trim()) {
      return apiResponse(res, 400, false, "Reply text is required", null);
    }

    const review = await Review.findByPk(reviewId, {
      include: [
        {
          model: Business,
          as: "business",
          attributes: ["id", "name", "userId"],
        },
      ],
    });

    if (!review) {
      return apiResponse(res, 404, false, "Review not found", null);
    }

    // Ensure the vendor owns the business this review is for
    if (review.business.userId !== vendorUserId) {
      return apiResponse(
        res,
        403,
        false,
        "You can only reply to reviews on your own business",
        null
      );
    }

    review.vendorReply = reply.trim();
    review.vendorReplyDate = new Date();
    await review.save();

    return apiResponse(res, 200, true, "Reply added successfully", review);
  } catch (error) {
    console.error("Error replying to review:", error);
    return apiResponse(res, 500, false, error.message, null);
  }
};

const deleteReview = async (req, res) => {
  try {
    const { reviewId } = req.params;

    const review = await Review.findByPk(reviewId, {
      include: [
        {
          model: Business,
          as: "business",
          attributes: ["id", "userId"],
        },
      ],
    });

    if (!review) {
      return apiResponse(res, 404, false, "Review not found", null);
    }

    // Only the review author, business owner, or super admin can delete
    const isSuperAdmin = req.user.isSuperAdmin === true;
    const isAuthor = review.userId === req.user.id;
    const isBusinessOwner = review.business && review.business.userId === req.user.id;

    if (!isSuperAdmin && !isAuthor && !isBusinessOwner) {
      return apiResponse(res, 403, false, "Not authorized to delete this review", null);
    }

    await review.destroy();
    return apiResponse(res, 200, true, "Review deleted successfully", null);
  } catch (error) {
    return apiResponse(res, 500, false, error.message || "Something went wrong", null);
  }
};

module.exports = {
  addReview,
  getBusinessReviews,
  getUserReviews,
  replyToReview,
  deleteReview,
};
