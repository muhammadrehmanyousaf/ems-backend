const { body, param } = require("express-validator");

const createBookingValidations = () => {
  return [
    body("customerName")
      .notEmpty()
      .withMessage("Customer name is required")
      .isString()
      .withMessage("Customer name must be a string")
      .trim(),
    body("customerEmail")
      .notEmpty()
      .withMessage("Customer email is required")
      .isEmail()
      .withMessage("Invalid email format")
      .normalizeEmail(),
    body("customerPhone")
      .notEmpty()
      .withMessage("Customer phone number is required")
      .isString()
      .withMessage("Phone number must be a string")
      .trim(),
    body("bookingDate")
      .notEmpty()
      .withMessage("Booking date is required")
      .isISO8601()
      .withMessage("Invalid date format (use YYYY-MM-DD)"),
    body("bookingTime")
      .notEmpty()
      .withMessage("Booking time is required")
      .isIn(["09:00", "14:00", "18:00"])
      .withMessage("Invalid booking time. Allowed slots: 09:00, 14:00, 18:00"),
    body("vendors")
      .isArray({ min: 1 })
      .withMessage("At least one vendor booking detail is required"),
    body("vendors.*.businessId")
      .notEmpty()
      .withMessage("Business ID is required for each vendor")
      .isInt({ min: 1 })
      .withMessage("Business ID must be a positive integer"),
    body("vendors.*.totalAmount")
      .notEmpty()
      .withMessage("Total amount is required for each vendor")
      .isFloat({ min: 0 })
      .withMessage("Total amount must be a non-negative number"),
    body("vendors.*.downPayment")
      .notEmpty()
      .withMessage("Down payment is required for each vendor")
      .isFloat({ min: 0 })
      .withMessage("Down payment must be a non-negative number"),
    body("vendors.*.packageId")
      .optional({ nullable: true })
      .isInt({ min: 1 })
      .withMessage("Package ID must be a positive integer"),
    body("vendors.*.menuId")
      .optional({ nullable: true })
      .isInt({ min: 1 })
      .withMessage("Menu ID must be a positive integer"),
    body("vendors.*.specialRequests")
      .optional({ nullable: true })
      .isString()
      .withMessage("Special requests must be a string"),
    body("guestCount")
      .optional()
      .isInt({ min: 1 })
      .withMessage("Guest count must be at least 1"),
  ];
};

const updateBookingValidations = () => {
  return [
    param("id")
      .notEmpty()
      .withMessage("Booking ID is required")
      .isInt({ min: 1 })
      .withMessage("Booking ID must be a positive integer"),
    body("bookingDate")
      .optional()
      .isISO8601()
      .withMessage("Invalid date format (use YYYY-MM-DD)"),
    body("bookingTime")
      .optional()
      .isIn(["09:00", "14:00", "18:00"])
      .withMessage("Invalid booking time. Allowed slots: 09:00, 14:00, 18:00"),
    body("totalAmount")
      .optional()
      .isFloat({ min: 0 })
      .withMessage("Total amount must be a non-negative number"),
    body("downPayment")
      .optional()
      .isFloat({ min: 0 })
      .withMessage("Down payment must be a non-negative number"),
    body("additionalRequests")
      .optional()
      .isString()
      .withMessage("Additional requests must be a string"),
    body("guestCount")
      .optional()
      .isInt({ min: 1 })
      .withMessage("Guest count must be at least 1"),
  ];
};

module.exports = {
  createBookingValidations,
  updateBookingValidations,
};
