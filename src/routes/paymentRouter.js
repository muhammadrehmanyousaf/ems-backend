const express = require("express");
const { paymentController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");
const superAdminMiddleware = require("../middlewares/superAdminMiddleware");
const paymentRouter = express.Router();

// === STRIPE CONFIG ===

// Return Stripe publishable key to frontend
paymentRouter.get(
  "/config",
  auth(),
  paymentController.getStripeConfig
);

// === PAYMENT INTENT MANAGEMENT ===

// Check for existing payment intent (duplicate prevention)
paymentRouter.get(
  "/check-existing-intent",
  auth(),
  paymentController.checkExistingPaymentIntent
);

// Create payment intent (with duplicate prevention)
paymentRouter.post(
  "/create-payment-intent",
  auth(),
  paymentController.createBookingPayment
);

// Cancel incomplete payment intents for a booking
paymentRouter.post(
  "/cancel-incomplete-intents",
  auth(),
  paymentController.cancelIncompletePaymentIntents
);

// === CHECKOUT SESSIONS (no publishable key needed) ===

// Create a Stripe Checkout Session and return the hosted payment URL
paymentRouter.post(
  "/create-checkout-session",
  auth(),
  paymentController.createCheckoutSession
);

// Verify a completed Checkout Session and process the payment
paymentRouter.get(
  "/verify-checkout-session",
  auth(),
  paymentController.verifyCheckoutSession
);

// Cleanup stale/duplicate payment intents (admin)
paymentRouter.post(
  "/cleanup-duplicates",
  auth(),
  paymentController.cleanupDuplicatePaymentIntents
);

// === PAYMENT PROCESSING ===

// Process down payment
paymentRouter.post(
  "/process-down-payment",
  auth(),
  paymentController.processDownPaymentToVendors
);

// Process full payment
paymentRouter.post(
  "/process-full-payment",
  auth(),
  paymentController.processFullPaymentToVendors
);

// Process remaining payment
paymentRouter.post(
  "/process-remaining-payment",
  auth(),
  paymentController.processRemainingPaymentToVendors
);

// Process refund
paymentRouter.post(
  "/refund",
  auth(),
  paymentController.processRefund
);

// === PAYMENT HISTORY & STATUS ===

// Get logged-in user's payment history
paymentRouter.get(
  "/history",
  auth(),
  paymentController.getPaymentHistory
);

// Get logged-in user's pending payments
paymentRouter.get(
  "/pending",
  auth(),
  paymentController.getPendingPayments
);

// Get payment status for a specific booking
paymentRouter.get(
  "/booking-status/:bookingId",
  auth(),
  paymentController.getBookingPaymentStatus
);

// === VENDOR PAYOUTS ===

// Get vendor's payout history
paymentRouter.get(
  "/vendor-payouts",
  auth(),
  paymentController.getVendorPayouts
);

// === SUPER ADMIN ===

// Get all payouts (super admin)
paymentRouter.get(
  "/all-payouts",
  auth(),
  superAdminMiddleware(),
  paymentController.getAllPayouts
);

// Process bank payouts (super admin)
paymentRouter.post(
  "/process-bank-payouts",
  auth(),
  superAdminMiddleware(),
  paymentController.processBankPayouts
);

// === STRIPE WEBHOOK ===

// Stripe webhook - must use raw body, no auth (verified by Stripe signature)
paymentRouter.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  paymentController.handleStripeWebhook
);

module.exports = paymentRouter;
