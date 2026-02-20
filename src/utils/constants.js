// Booking statuses and valid transitions
const BOOKING_STATUS = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const VALID_STATUS_TRANSITIONS = {
  [BOOKING_STATUS.PENDING]: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.CONFIRMED]: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.COMPLETED]: [],
  [BOOKING_STATUS.CANCELLED]: [],
};

const PAYMENT_STATUS = {
  PENDING: "Pending",
  PARTIAL: "Partial",
  PAID: "Paid",
  REFUNDED: "Refunded",
};

const VENDOR_TYPES = [
  "Photographer",
  "Decorator",
  "Hena artist",
  "Makeup artist",
  "Wedding venue",
  "Car rental",
  "Catering",
  "Bridal wearing",
  "Wedding Invitations and Stationery",
];

const ALLOWED_BOOKING_SLOTS = ["09:00", "14:00", "18:00"];

const DOWN_PAYMENT_TYPES = ["Percentage", "Fixed Amount"];

module.exports = {
  BOOKING_STATUS,
  VALID_STATUS_TRANSITIONS,
  PAYMENT_STATUS,
  VENDOR_TYPES,
  ALLOWED_BOOKING_SLOTS,
  DOWN_PAYMENT_TYPES,
};
