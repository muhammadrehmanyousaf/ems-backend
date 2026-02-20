const express = require("express");
const router = express.Router();
const { reviewController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");
const { reviewValidator, validations } = require("../validators");

router.post(
  "/",
  auth(),
  reviewValidator.addReviewValidations(),
  validations,
  reviewController.addReview
);

router.get(
  "/my-reviews",
  auth(),
  reviewController.getUserReviews
);

router.patch(
  "/:reviewId/reply",
  auth(),
  reviewController.replyToReview
);

router.delete(
  "/:reviewId",
  auth(),
  reviewController.deleteReview
);

router.get(
  "/:businessId",
  reviewValidator.getBusinessReviewsValidations(),
  validations,
  reviewController.getBusinessReviews
);

module.exports = router;
