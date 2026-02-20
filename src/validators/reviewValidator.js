const { body, param } = require("express-validator");

const addReviewValidations = () => {
  return [
    body("businessId")
      .notEmpty()
      .withMessage("Business ID is required")
      .isInt({ min: 1 })
      .withMessage("Business ID must be a positive integer"),
    body("bookingId")
      .notEmpty()
      .withMessage("Booking ID is required")
      .isInt({ min: 1 })
      .withMessage("Booking ID must be a positive integer"),
    body("rating")
      .notEmpty()
      .withMessage("Rating is required")
      .isInt({ min: 1, max: 5 })
      .withMessage("Rating must be between 1 and 5"),
    body("comment")
      .optional({ nullable: true })
      .isString()
      .withMessage("Comment must be a string")
      .isLength({ max: 2000 })
      .withMessage("Comment must not exceed 2000 characters"),
  ];
};

const getBusinessReviewsValidations = () => {
  return [
    param("businessId")
      .notEmpty()
      .withMessage("Business ID is required")
      .isInt({ min: 1 })
      .withMessage("Business ID must be a positive integer"),
  ];
};

module.exports = {
  addReviewValidations,
  getBusinessReviewsValidations,
};
