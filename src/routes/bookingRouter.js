const express = require("express");
const { bookingController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");
const { bookingValidator, validations } = require("../validators");
const superAdminMiddleware = require("../middlewares/superAdminMiddleware");
const bookingRouter = express.Router();

// Route for a simple user to create a booking
bookingRouter.post(
  "/",
  auth(),
  bookingValidator.createBookingValidations(),
  validations,
  bookingController.createBooking
);

// Route for vendor to approve a booking
bookingRouter.patch(
  "/:id/approve",
  auth(),
  validations,
  bookingController.approveBooking
);

// Route for a simple user to confirm payment
bookingRouter.patch(
  "/:id/payment",
  auth(),
  validations,
  bookingController.confirmPayment
);

bookingRouter.get(
  "/",
  auth(),
  validations,
  bookingController.getVendorBookings
);

bookingRouter.get(
  "/simple-user-bookings",
  auth(),
  validations,
  bookingController.getSimpleUserBookings
);

// Check availability for businesses on a date/time (read-only)
bookingRouter.post(
  "/check-availability",
  auth(),
  bookingController.checkAvailability
);

// Get bulk availability for businesses over a month
bookingRouter.get(
  "/availability",
  auth(),
  bookingController.getBusinessAvailabilityBulk
);

// Create a temporary date hold
bookingRouter.post(
  "/hold",
  auth(),
  bookingController.createDateHold
);

// Release a date hold
bookingRouter.delete(
  "/hold/:holdId",
  auth(),
  bookingController.releaseDateHold
);

// New route for getting booking with availability context
bookingRouter.get(
  "/:id/with-availability",
  auth(),
  bookingController.getBookingWithAvailability
);

// fetch all booking super admin
bookingRouter.get(
  "/admin/bookings",
  auth(),
  superAdminMiddleware(),
  bookingController.getAllBookingsForSuperAdmin
);

// fetch booking along specific vendor's booking
bookingRouter.get(
  "/admin/vendors/:vendorId/bookings",
  auth(),
  superAdminMiddleware(),
  bookingController.getVendorBookingsBySuperAdmin
);

// Vendor records offline payment (down payment, remaining, full)
bookingRouter.patch(
  "/:id/record-payment",
  auth(),
  bookingController.recordPayment
);

bookingRouter.patch(
  "/:id/cancel",
  auth(),
  bookingController.cancelBooking
);

bookingRouter.patch(
  "/:id",
  auth(),
  bookingValidator.updateBookingValidations(),
  validations,
  bookingController.updateBooking
);

module.exports = bookingRouter;
