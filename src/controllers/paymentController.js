const Stripe = require("stripe");
const {
  User,
  Booking,
  Business,
  BookingDetails,
  VendorBankDetails,
  VendorPayouts,
  PlatformSettings,
  PaymentIntent: PaymentIntentModel,
  PaymentTransaction,
} = require("../models");
const { apiResponse, updateHeldPayoutsToBank, sendEmail } = require("../utils");
const { paymentReceiptEmail, paymentFailedEmail, vendorPayoutEmail } = require("../templates/emailTemplates");
const db = require("../models");
const sequelize = db.sequelize;
const { Op } = require("sequelize");

const NotificationService = require("../services/notificationService");
const stripe = Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_yourkey");

/**
 * Get platform settings for fees and payment processing
 */
const getPlatformSettings = async () => {
  const settings = await PlatformSettings.findAll({
    where: {
      settingKey: {
        [Op.in]: ["platform_fee_percentage", "minimum_payout_amount"],
      },
    },
  });

  const settingsMap = {};
  settings.forEach((setting) => {
    settingsMap[setting.settingKey] = setting.settingValue;
  });

  return {
    platformFeePercentage: parseFloat(
      settingsMap.platform_fee_percentage || "5"
    ), // Default 5%
    minimumPayoutAmount: parseFloat(settingsMap.minimum_payout_amount || "100"), // Default 100
  };
};

/**
 * NEW ENDPOINT: Manually update held payouts for a vendor
 * Route: PATCH /api/vendor-payouts/:vendorId/update-held
 */
const updateVendorHeldPayouts = async (req, res) => {
  try {
    const { vendorId } = req.params;

    if (!vendorId) {
      return apiResponse(res, 400, false, "vendorId is required", null);
    }

    // Verify vendor exists
    const vendor = await User.findByPk(vendorId);
    if (!vendor) {
      return apiResponse(res, 404, false, "Vendor not found", null);
    }

    const result = await updateHeldPayoutsToBank(vendorId);

    if (result.success) {
      return apiResponse(res, 200, true, result.message, {
        vendorId: vendorId,
        vendorName: vendor.fullName,
        updatedPayouts: result.updatedCount,
        bankDetails: result.bankDetails,
      });
    } else {
      return apiResponse(res, 400, false, result.message, null);
    }
  } catch (error) {
    console.error("Error updating vendor held payouts:", error);
    return apiResponse(res, 500, false, error.message, null);
  }
};

/**
 * NEW ENDPOINT: Get vendor's held payouts that can be converted to bank transfer
 * Route: GET /api/vendor-payouts/:vendorId/held
 */
const getVendorHeldPayouts = async (req, res) => {
  try {
    const { vendorId } = req.params;

    if (!vendorId) {
      return apiResponse(res, 400, false, "vendorId is required", null);
    }

    // Find all held payouts for this vendor
    const heldPayouts = await VendorPayouts.findAll({
      where: {
        vendorId: vendorId,
        status: "scheduled",
        payoutMethod: "hold",
      },
      include: [
        {
          model: Booking,
          as: "booking",
          attributes: ["id", "customerName", "bookingDate", "bookingTime"],
        },
        {
          model: Business,
          as: "business",
          attributes: ["id", "name"],
        },
        {
          model: User,
          as: "vendor",
          attributes: ["id", "fullName", "email"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    // Check if vendor has verified bank details
    const bankDetails = await VendorBankDetails.findOne({
      where: {
        userId: vendorId,
        isActive: true,
        isVerified: true,
      },
      attributes: [
        "id",
        "bankName",
        "accountHolderName",
        "isActive",
        "isVerified",
      ],
    });

    const summary = {
      totalHeldPayouts: heldPayouts.length,
      totalHeldAmount: heldPayouts.reduce(
        (sum, p) => sum + Number(p.payoutAmount || 0),
        0
      ),
      canBeConverted: !!bankDetails,
      bankDetailsStatus: bankDetails ? "verified" : "missing_or_unverified",
    };

    return apiResponse(
      res,
      200,
      true,
      `${heldPayouts.length} held payouts found`,
      {
        heldPayouts,
        bankDetails,
        summary,
      }
    );
  } catch (error) {
    console.error("Error getting vendor held payouts:", error);
    return apiResponse(res, 500, false, error.message, null);
  }
};

/**
 * 1. Create PaymentIntent with duplicate prevention + DB tracking
 */
const createBookingPayment = async (req, res) => {
  try {
    const {
      bookingId,
      currency = "pkr",
      customerEmail,
      paymentType = "down_payment",
    } = req.body;

    if (!bookingId || !customerEmail) {
      return apiResponse(res, 400, false, "bookingId and customerEmail are required", null);
    }

    const booking = await Booking.findByPk(bookingId, {
      include: [{
        model: BookingDetails,
        as: "bookingDetails",
        include: [{ model: Business, as: "business", attributes: ["id", "name"] }],
      }],
    });

    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    const normalizedBookingEmail = booking.customerEmail.trim().toLowerCase();
    const normalizedRequestEmail = customerEmail.trim().toLowerCase();
    if (normalizedBookingEmail !== normalizedRequestEmail) {
      return apiResponse(res, 403, false, "Customer email does not match booking record", null);
    }

    // Validate booking status
    if (paymentType === "down_payment") {
      if (booking.status !== "Pending") return apiResponse(res, 400, false, `Down payment can only be made for Pending bookings. Current status: ${booking.status}`, null);
      if (booking.paymentStatus !== "Pending") return apiResponse(res, 400, false, `Down payment already processed. Payment status: ${booking.paymentStatus}`, null);
    } else if (paymentType === "remaining_payment") {
      if (booking.status !== "Confirmed") return apiResponse(res, 400, false, `Remaining payment can only be made for Confirmed bookings. Current status: ${booking.status}`, null);
      if (booking.paymentStatus === "Paid") return apiResponse(res, 400, false, "Booking is already fully paid", null);
    } else if (paymentType === "full_payment") {
      if (booking.status !== "Pending") return apiResponse(res, 400, false, `Full payment can only be made for Pending bookings. Current status: ${booking.status}`, null);
      if (booking.paymentStatus === "Paid") return apiResponse(res, 400, false, "Booking already fully paid", null);
    }

    const amount = paymentType === "down_payment"
      ? parseFloat(booking.downPayment)
      : paymentType === "remaining_payment"
      ? parseFloat(booking.totalAmount) - parseFloat(booking.downPayment)
      : parseFloat(booking.totalAmount);

    if (isNaN(amount) || amount <= 0) {
      return apiResponse(res, 500, false, "Invalid booking amounts configured on server", null);
    }

    // DUPLICATE PREVENTION: Check for existing pending payment intent
    const existingIntent = await PaymentIntentModel.findOne({
      where: {
        bookingId,
        paymentType,
        status: "pending",
      },
      order: [["createdAt", "DESC"]],
    });

    if (existingIntent) {
      // Verify the Stripe intent is still valid
      try {
        const stripeIntent = await stripe.paymentIntents.retrieve(existingIntent.stripePaymentIntentId);
        if (stripeIntent.status === "requires_payment_method" || stripeIntent.status === "requires_confirmation" || stripeIntent.status === "requires_action") {
          // Return existing valid intent
          console.log(`Reusing existing payment intent: ${existingIntent.stripePaymentIntentId} for booking ${bookingId}`);
          return apiResponse(res, 200, true, "Existing payment intent found", {
            clientSecret: existingIntent.clientSecret,
            paymentIntentId: existingIntent.stripePaymentIntentId,
            reused: true,
            bookingDetails: {
              id: booking.id,
              customerName: booking.customerName,
              bookingDate: booking.bookingDate,
              bookingTime: booking.bookingTime,
              status: booking.status,
              paymentStatus: booking.paymentStatus,
              businesses: booking.bookingDetails.map((bd) => ({ id: bd.business.id, name: bd.business.name })),
            },
            paymentDetails: { type: paymentType, amount, currency, expectedAmount: amount },
          });
        } else {
          // Intent is in a terminal state, mark it and create new
          existingIntent.status = stripeIntent.status === "succeeded" ? "succeeded" : "canceled";
          await existingIntent.save();
        }
      } catch (stripeErr) {
        // Stripe intent not found or error, mark as canceled
        existingIntent.status = "canceled";
        existingIntent.canceledAt = new Date();
        await existingIntent.save();
      }
    }

    // Cancel any other old pending intents for same booking+type
    const oldIntents = await PaymentIntentModel.findAll({
      where: {
        bookingId,
        paymentType,
        status: "pending",
      },
    });
    for (const old of oldIntents) {
      try {
        await stripe.paymentIntents.cancel(old.stripePaymentIntentId);
      } catch (e) { /* already canceled or succeeded */ }
      old.status = "canceled";
      old.canceledAt = new Date();
      await old.save();
    }

    // Create new Stripe payment intent
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100),
      currency,
      receipt_email: customerEmail,
      description: `${paymentType === "down_payment" ? "Down Payment" : paymentType === "remaining_payment" ? "Remaining Payment" : "Full Payment"} for Booking #${bookingId}`,
      metadata: {
        bookingId: bookingId.toString(),
        paymentType,
        customerEmail,
        customerName: booking.customerName,
        bookingDate: booking.bookingDate,
        businessCount: booking.bookingDetails.length.toString(),
        originalAmount: amount.toString(),
      },
      automatic_payment_methods: { enabled: true },
    });

    // Save to local DB
    await PaymentIntentModel.create({
      bookingId,
      stripePaymentIntentId: paymentIntent.id,
      paymentType,
      amount,
      currency,
      status: "pending",
      clientSecret: paymentIntent.client_secret,
      customerEmail,
      metadata: paymentIntent.metadata,
    });

    console.log(`Payment intent created: ${paymentIntent.id} for booking ${bookingId}`);

    return apiResponse(res, 200, true, "Payment intent created successfully", {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      bookingDetails: {
        id: booking.id,
        customerName: booking.customerName,
        bookingDate: booking.bookingDate,
        bookingTime: booking.bookingTime,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        businesses: booking.bookingDetails.map((bd) => ({ id: bd.business.id, name: bd.business.name })),
      },
      paymentDetails: { type: paymentType, amount, currency, expectedAmount: amount },
    });
  } catch (err) {
    console.error("Error creating payment intent:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * 2. Process down payment and create payout records for vendors
 */
const processDownPaymentToVendors = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bookingId } = req.body;
    console.log("Processing down payment for booking:", bookingId);
    if (!bookingId) {
      await t.rollback();
      return apiResponse(res, 400, false, "bookingId is required");
    }

    // Get platform settings
    const { platformFeePercentage } = await getPlatformSettings();

    const booking = await Booking.findByPk(bookingId, { transaction: t, lock: t.LOCK.UPDATE });
    console.log("Fetched booking:", booking);

    if (!booking) {
      await t.rollback();
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    if (booking.status.toLowerCase() !== "pending") {
      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Only pending bookings can accept down payment",
        null
      );
    }

    // Idempotency: check if down payment payouts already exist for this booking
    const existingPayouts = await VendorPayouts.findOne({
      where: { bookingId, originalAmount: { [Op.gt]: 0 } },
      transaction: t,
    });
    if (existingPayouts) {
      await t.rollback();
      return apiResponse(res, 400, false, "Down payment has already been processed for this booking");
    }

    // Fetch booking details
    const bookingDetails = await BookingDetails.findAll({
      where: { bookingId },
      include: [
        {
          model: Business,
          as: "business",
          include: [
            {
              model: User,
              as: "vendor",
            },
          ],
        },
      ],
      transaction: t,
    });

    const payoutRecords = [];

    for (const bd of bookingDetails) {
      const business = bd.business;
      const vendor = business.vendor;
      console.log("Processing business:", business);
      console.log("Processing vendor:", vendor);

      if (!vendor) continue;

      const downAmount = Number(bd.downPayment || 0);
      if (!downAmount || downAmount <= 0) continue;

      // Calculate platform fee and payout amount
      const platformFee = (downAmount * platformFeePercentage) / 100;
      const payoutAmount = downAmount - platformFee;

      // Get vendor's active bank details
      const bankDetails = await VendorBankDetails.findOne({
        where: {
          userId: vendor.id,
          isActive: true,
          isVerified: true,
        },
        transaction: t,
      });

      if (!bankDetails) {
        console.warn(`No verified bank details found for vendor ${vendor.id}`);
        // Continue processing other vendors, but note this issue
      }

      // Create payout record
      const payout = await VendorPayouts.create(
        {
          bookingId: booking.id,
          vendorId: vendor.id,
          businessId: business.id,
          originalAmount: downAmount,
          platformFee: platformFee,
          payoutAmount: payoutAmount,
          status: "scheduled", // Will be processed later
          payoutMethod: bankDetails ? "bank_transfer" : "hold", // Hold if no bank details
          scheduledDate: new Date(),
          notes: bankDetails
            ? `Down payment payout to ${bankDetails.bankName} - ${bankDetails.accountNumber}`
            : "Holding payout - no verified bank details",
        },
        { transaction: t }
      );

      // Update vendor balance atomically (prevents race conditions)
      await User.increment('balance', { by: payoutAmount, where: { id: vendor.id }, transaction: t });

      payoutRecords.push({
        payoutId: payout.id,
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        businessId: business.id,
        businessName: business.name,
        originalAmount: downAmount,
        platformFee: platformFee,
        payoutAmount: payoutAmount,
        status: payout.status,
        bankDetails: bankDetails
          ? {
              bankName: bankDetails.bankName,
              accountNumber: bankDetails.accountNumber ? bankDetails.accountNumber.slice(-4).padStart(bankDetails.accountNumber.length, "*") : null,
              accountHolderName: bankDetails.accountHolderName,
            }
          : null,
      });
    }
    console.log("payouts ", payoutRecords);

    // Update booking status to confirmed
    if (payoutRecords.length > 0) {
      booking.status = "Confirmed";
      booking.paymentStatus = "Partial";
      await booking.save({ transaction: t });
    }

    await t.commit();

    // Send payment receipt to customer + payout notifications to vendors (non-blocking)
    try {
      // Customer receipt
      if (booking.customerEmail) {
        const receiptData = paymentReceiptEmail({
          customerName: booking.customerName,
          bookingId: booking.id,
          amount: booking.downPayment,
          paymentType: "down_payment",
          bookingDate: booking.bookingDate,
        });
        sendEmail({ email: booking.customerEmail, ...receiptData }).catch(() => {});
      }

      // Vendor payout notifications
      for (const payout of payoutRecords) {
        if (payout.vendorId) {
          const vendor = await User.findByPk(payout.vendorId, { attributes: ["email", "fullName"] });
          if (vendor?.email) {
            const payoutData = vendorPayoutEmail({
              vendorName: vendor.fullName || payout.vendorName,
              bookingId: booking.id,
              businessName: payout.businessName,
              payoutAmount: payout.payoutAmount,
              platformFee: payout.platformFee,
              originalAmount: payout.originalAmount,
              payoutMethod: payout.status === "scheduled" ? (payout.bankDetails ? "bank_transfer" : "hold") : "hold",
              customerName: booking.customerName,
            });
            sendEmail({ email: vendor.email, ...payoutData }).catch(() => {});
          }
        }
      }
    } catch (emailErr) {
      console.error("[Payment] Down payment email failed:", emailErr.message);
    }

    // In-app notifications for vendor payouts (non-blocking)
    try {
      for (const payout of payoutRecords) {
        if (payout.vendorId) {
          await NotificationService.payment.payoutProcessed({
            vendorUserId: payout.vendorId,
            amount: payout.payoutAmount,
            bookingId: booking.id,
          });
        }
      }
    } catch (notifErr) {
      console.error("[Payment] Down payment vendor notification failed:", notifErr.message);
    }

    return apiResponse(
      res,
      200,
      true,
      "Down payment processed and payout records created",
      {
        bookingId: booking.id,
        totalPayouts: payoutRecords.length,
        payouts: payoutRecords,
      }
    );
  } catch (err) {
    await t.rollback();
    console.error("Error processing down payment:", err);
    return apiResponse(res, 500, false, err.message ?? "Server error", null);
  }
};

/**
 * 3. Process remaining payment and create payout records
 */
const processRemainingPaymentToVendors = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bookingId } = req.body;
    if (!bookingId) {
      await t.rollback();
      return apiResponse(res, 400, false, "bookingId is required");
    }

    const { platformFeePercentage } = await getPlatformSettings();

    const booking = await Booking.findByPk(bookingId, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!booking) {
      await t.rollback();
      return apiResponse(res, 404, false, "Booking not found");
    }

    if (booking.status.toLowerCase() !== "confirmed") {
      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Only confirmed bookings can accept remaining payment"
      );
    }

    const bookingDetails = await BookingDetails.findAll({
      where: { bookingId },
      include: [
        {
          model: Business,
          as: "business",
          include: [
            {
              model: User,
              as: "vendor",
            },
          ],
        },
      ],
      transaction: t,
    });

    const payoutRecords = [];

    for (const bd of bookingDetails) {
      const business = bd.business;
      const vendor = business.vendor;

      if (!vendor) continue;

      const totalAmount = Number(bd.totalAmount || 0);
      const downAmount = Number(bd.downPayment || 0);
      const remainingAmount = totalAmount - downAmount;

      if (!remainingAmount || remainingAmount <= 0) continue;

      // Check if remaining payment payout already exists
      const existingPayout = await VendorPayouts.findOne({
        where: {
          bookingId: booking.id,
          vendorId: vendor.id,
          businessId: business.id,
          originalAmount: remainingAmount,
        },
        transaction: t,
      });

      if (existingPayout) continue; // Skip if already processed

      const platformFee = (remainingAmount * platformFeePercentage) / 100;
      const payoutAmount = remainingAmount - platformFee;

      const bankDetails = await VendorBankDetails.findOne({
        where: {
          userId: vendor.id,
          isActive: true,
          isVerified: true,
        },
        transaction: t,
      });

      // Create payout record for remaining payment
      const payout = await VendorPayouts.create(
        {
          bookingId: booking.id,
          vendorId: vendor.id,
          businessId: business.id,
          originalAmount: remainingAmount,
          platformFee: platformFee,
          payoutAmount: payoutAmount,
          status: "scheduled",
          payoutMethod: bankDetails ? "bank_transfer" : "hold",
          scheduledDate: new Date(),
          notes: bankDetails
            ? `Remaining payment payout to ${bankDetails.bankName} - ${bankDetails.accountNumber} or ${bankDetails.iban}`
            : "Holding payout - no verified bank details",
        },
        { transaction: t }
      );

      // Atomic balance increment
      await User.increment('balance', { by: payoutAmount, where: { id: vendor.id }, transaction: t });

      payoutRecords.push({
        payoutId: payout.id,
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        businessId: business.id,
        businessName: business.name,
        originalAmount: remainingAmount,
        platformFee: platformFee,
        payoutAmount: payoutAmount,
        status: payout.status,
        bankDetails: bankDetails
          ? {
              bankName: bankDetails.bankName,
              accountNumber: bankDetails.accountNumber ? bankDetails.accountNumber.slice(-4).padStart(bankDetails.accountNumber.length, "*") : null,
              accountHolderName: bankDetails.accountHolderName,
            }
          : null,
      });
    }

    console.log("Remaining payment payouts:", payoutRecords);

    // Update booking status to completed
    if (payoutRecords.length > 0) {
      booking.status = "Completed";
      booking.paymentStatus = "Paid";
      await booking.save({ transaction: t });
    }

    await t.commit();

    // Send payment receipt to customer (non-blocking)
    try {
      if (booking.customerEmail) {
        const remainingAmount = Number(booking.totalAmount) - Number(booking.downPayment);
        const receiptData = paymentReceiptEmail({
          customerName: booking.customerName,
          bookingId: booking.id,
          amount: remainingAmount,
          paymentType: "remaining_payment",
          bookingDate: booking.bookingDate,
        });
        sendEmail({ email: booking.customerEmail, ...receiptData }).catch(() => {});
      }
    } catch (emailErr) {
      console.error("[Payment] Remaining payment email failed:", emailErr.message);
    }

    // In-app notifications for vendor payouts (non-blocking)
    try {
      for (const payout of payoutRecords) {
        if (payout.vendorId) {
          await NotificationService.payment.payoutProcessed({
            vendorUserId: payout.vendorId,
            amount: payout.payoutAmount,
            bookingId: booking.id,
          });
        }
      }
    } catch (notifErr) {
      console.error("[Payment] Remaining payment vendor notification failed:", notifErr.message);
    }

    return apiResponse(
      res,
      200,
      true,
      "Remaining payment processed and payout records created",
      {
        bookingId: booking.id,
        totalPayouts: payoutRecords.length,
        payouts: payoutRecords,
      }
    );
  } catch (err) {
    await t.rollback();
    console.error("Error processing remaining payment:", err);
    return apiResponse(res, 500, false, err.message ?? "Server error", null);
  }
};

/**
 * 4. Process full payment to vendors for a booking
 */
const processFullPaymentToVendors = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bookingId } = req.body;
    if (!bookingId) {
      await t.rollback();
      return apiResponse(res, 400, false, "bookingId is required");
    }

    const { platformFeePercentage } = await getPlatformSettings();

    const booking = await Booking.findByPk(bookingId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!booking) {
      await t.rollback();
      return apiResponse(res, 404, false, "Booking not found");
    }

    if (booking.status.toLowerCase() !== "pending") {
      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Full payment can only be processed for pending bookings"
      );
    }

    // Guard: if down payment was already processed, use remaining payment instead
    if (booking.paymentStatus === "Partial") {
      await t.rollback();
      return apiResponse(res, 400, false, "Down payment already processed. Use remaining payment endpoint instead.");
    }

    // Idempotency: check if full payment payouts already exist for this booking
    const existingPayouts = await VendorPayouts.findOne({
      where: { bookingId, originalAmount: { [Op.gt]: 0 } },
      transaction: t,
    });
    if (existingPayouts) {
      await t.rollback();
      return apiResponse(res, 400, false, "Payment has already been processed for this booking");
    }

    const bookingDetails = await BookingDetails.findAll({
      where: { bookingId },
      include: [
        {
          model: Business,
          as: "business",
          include: [{ model: User, as: "vendor" }],
        },
      ],
      transaction: t,
    });

    const payoutRecords = [];

    for (const bd of bookingDetails) {
      const business = bd.business;
      const vendor = business.vendor;
      if (!vendor) continue;

      const fullAmount = Number(bd.totalAmount || 0);
      if (!fullAmount || fullAmount <= 0) continue;

      const platformFee = (fullAmount * platformFeePercentage) / 100;
      const payoutAmount = fullAmount - platformFee;

      const bankDetails = await VendorBankDetails.findOne({
        where: { userId: vendor.id, isActive: true, isVerified: true },
        transaction: t,
      });

      const payout = await VendorPayouts.create(
        {
          bookingId: booking.id,
          vendorId: vendor.id,
          businessId: business.id,
          originalAmount: fullAmount,
          platformFee,
          payoutAmount,
          status: "scheduled",
          payoutMethod: bankDetails ? "bank_transfer" : "hold",
          scheduledDate: new Date(),
          notes: bankDetails
            ? `Full payment payout to ${bankDetails.bankName}`
            : "Holding payout - no verified bank details",
        },
        { transaction: t }
      );

      // Atomic balance increment (prevents race conditions)
      await User.increment('balance', { by: payoutAmount, where: { id: vendor.id }, transaction: t });

      payoutRecords.push({
        payoutId: payout.id,
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        businessId: business.id,
        businessName: business.name,
        originalAmount: fullAmount,
        platformFee,
        payoutAmount,
        status: payout.status,
      });
    }

    // Update booking as completed & paid
    booking.status = "Completed";
    booking.paymentStatus = "Paid";
    await booking.save({ transaction: t });

    await t.commit();

    // Send payment receipt email to customer (non-blocking)
    try {
      if (booking.customerEmail) {
        const receiptData = paymentReceiptEmail({
          customerName: booking.customerName,
          bookingId: booking.id,
          amount: Number(booking.totalAmount),
          paymentType: "full_payment",
          bookingDate: booking.bookingDate,
        });
        sendEmail({ email: booking.customerEmail, ...receiptData }).catch(() => {});
      }

      // Vendor payout email notifications
      for (const payout of payoutRecords) {
        if (payout.vendorId) {
          const vendor = await User.findByPk(payout.vendorId, { attributes: ["email", "fullName"] });
          if (vendor?.email) {
            const payoutData = vendorPayoutEmail({
              vendorName: vendor.fullName || payout.vendorName,
              bookingId: booking.id,
              businessName: payout.businessName,
              payoutAmount: payout.payoutAmount,
              platformFee: payout.platformFee,
              originalAmount: payout.originalAmount,
              payoutMethod: "bank_transfer",
              customerName: booking.customerName,
            });
            sendEmail({ email: vendor.email, ...payoutData }).catch(() => {});
          }
        }
      }
    } catch (emailErr) {
      console.error("[Payment] Full payment email failed:", emailErr.message);
    }

    // In-app notifications for vendor payouts (non-blocking)
    try {
      for (const payout of payoutRecords) {
        if (payout.vendorId) {
          await NotificationService.payment.payoutProcessed({
            vendorUserId: payout.vendorId,
            amount: payout.payoutAmount,
            bookingId: booking.id,
          });
        }
      }
    } catch (notifErr) {
      console.error("[Payment] Full payment vendor notification failed:", notifErr.message);
    }

    return apiResponse(res, 200, true, "Full payment processed successfully", {
      bookingId: booking.id,
      totalPayouts: payoutRecords.length,
      payouts: payoutRecords,
    });
  } catch (err) {
    await t.rollback();
    console.error("Error processing full payment:", err);
    return apiResponse(res, 500, false, err.message ?? "Server error", null);
  }
};

/**
 * 4. Process actual bank transfers for scheduled payouts
 */
const processBankPayouts = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { payoutIds, autoConvertHeld = false } = req.body;

    if (!payoutIds || !Array.isArray(payoutIds) || payoutIds.length === 0) {
      await t.rollback();
      return apiResponse(res, 400, false, "payoutIds array is required");
    }

    // 1) If autoConvertHeld true -> attempt conversion per vendor (collect results)
    let conversionResults = [];
    if (autoConvertHeld) {
      // fetch vendor ids for these payoutIds
      const miniList = await VendorPayouts.findAll({
        where: { id: { [Op.in]: payoutIds } },
        attributes: ["vendorId"],
        transaction: t,
      });

      const uniqueVendorIds = [...new Set(miniList.map((p) => p.vendorId))];

      for (const vendorId of uniqueVendorIds) {
        try {
          // pass the transaction so util doesn't commit/rollback
          const conv = await updateHeldPayoutsToBank(vendorId, t);
          // conv should be an object with success, updatedCount, updatedPayoutIds, bankDetails, message
          conversionResults.push({ vendorId, ...conv });
        } catch (err) {
          console.error(
            `Error converting held payouts for vendor ${vendorId}:`,
            err
          );
          conversionResults.push({
            vendorId,
            success: false,
            updatedCount: 0,
            updatedPayoutIds: [],
            bankDetails: null,
            message: `Conversion error: ${err.message || err}`,
          });
        }
      }
    }

    // 2) Re-fetch requested payouts, include vendor & business for better reporting
    const requestedPayouts = await VendorPayouts.findAll({
      where: { id: { [Op.in]: payoutIds } },
      include: [
        { model: User, as: "vendor", attributes: ["id", "fullName", "email"] },
        { model: Business, as: "business", attributes: ["id", "name"] },
      ],
      transaction: t,
    });

    const foundIds = requestedPayouts.map((p) => p.id);
    const notFoundIds = payoutIds.filter((id) => !foundIds.includes(id));

    // 3) Determine eligible payouts (scheduled + bank_transfer)
    const eligiblePayouts = requestedPayouts.filter(
      (p) => p.status === "scheduled" && p.payoutMethod === "bank_transfer"
    );

    // 4) Determine notEligible for diagnostics
    const notEligible = requestedPayouts
      .filter(
        (p) => !(p.status === "scheduled" && p.payoutMethod === "bank_transfer")
      )
      .map((p) => ({
        payoutId: p.id,
        vendorId: p.vendorId,
        vendorName: p.vendor ? p.vendor.fullName : null,
        businessId: p.businessId,
        businessName: p.business ? p.business.name : null,
        status: p.status,
        payoutMethod: p.payoutMethod,
        originalAmount: p.originalAmount,
        payoutAmount: p.payoutAmount,
        reason:
          p.status !== "scheduled"
            ? "Not scheduled"
            : p.payoutMethod !== "bank_transfer"
            ? "Payout method not bank_transfer (likely hold - add bank details first)"
            : "Unknown",
      }));

    // If nothing eligible -> return detailed diagnostic (include conversionResults)
    if (eligiblePayouts.length === 0) {
      await t.commit();
      // split conversionResults into success/failed (if any)
      const convertedSuccess = conversionResults.filter(
        (c) => c.success && c.updatedCount > 0
      );
      const convertedFailed = conversionResults.filter(
        (c) => !c.success || c.updatedCount === 0
      );

      return apiResponse(res, 422, false, "No eligible payouts to process", {
        requested: payoutIds,
        notFound: notFoundIds,
        notEligible,
        conversionResults: {
          success: convertedSuccess,
          failed: convertedFailed,
        },
        summary: {
          totalRequested: payoutIds.length,
          eligible: 0,
          converted: convertedSuccess.reduce(
            (s, r) => s + (r.updatedCount || 0),
            0
          ),
          failedConversions: convertedFailed.length,
        },
      });
    }

    // 5) Process eligible payouts (simulate or call real bank API)
    const processedPayouts = [];
    const failedPayouts = [];

    for (const payout of eligiblePayouts) {
      try {
        // re-check bank details at processing time (defensive)
        const bankDetails = await VendorBankDetails.findOne({
          where: {
            userId: payout.vendorId,
            isActive: true,
            isVerified: true,
          },
          transaction: t,
        });

        if (!bankDetails) {
          // mark failed in DB
          payout.status = "failed";
          payout.notes = `${
            payout.notes || ""
          } | Failed: No verified bank details`;
          await payout.save({ transaction: t });

          failedPayouts.push({
            payoutId: payout.id,
            vendorId: payout.vendorId,
            vendorName: payout.vendor ? payout.vendor.fullName : null,
            businessId: payout.businessId,
            businessName: payout.business ? payout.business.name : null,
            error: "No verified bank details found",
          });
          continue;
        }

        // call bank transfer (simulate here)
        const bankTransferResult = await simulateBankTransfer({
          amount: payout.payoutAmount,
          bankName: bankDetails.bankName,
          accountNumber: bankDetails.accountNumber,
          accountHolderName: bankDetails.accountHolderName,
          iban: bankDetails.iban,
          branchCode: bankDetails.branchCode,
          reference: `PAYOUT-${payout.id}-${Date.now()}`,
        });

        if (bankTransferResult.success) {
          payout.status = "completed";
          payout.processedDate = new Date();
          payout.transactionReference = bankTransferResult.transactionId;
          payout.notes = `${payout.notes || ""} | Processed: ${
            bankTransferResult.transactionId
          }`;
          await payout.save({ transaction: t });

          processedPayouts.push({
            payoutId: payout.id,
            vendorId: payout.vendorId,
            vendorName: payout.vendor ? payout.vendor.fullName : null,
            businessId: payout.businessId,
            businessName: payout.business ? payout.business.name : null,
            amount: payout.payoutAmount,
            transactionId: bankTransferResult.transactionId,
          });
        } else {
          payout.status = "failed";
          payout.notes = `${payout.notes || ""} | Failed: ${
            bankTransferResult.error
          }`;
          await payout.save({ transaction: t });

          failedPayouts.push({
            payoutId: payout.id,
            vendorId: payout.vendorId,
            vendorName: payout.vendor ? payout.vendor.fullName : null,
            businessId: payout.businessId,
            businessName: payout.business ? payout.business.name : null,
            error: bankTransferResult.error,
          });
        }
      } catch (error) {
        console.error(`Error processing payout ${payout.id}:`, error);
        payout.status = "failed";
        payout.notes = `${payout.notes || ""} | Error: ${error.message}`;
        await payout.save({ transaction: t });

        failedPayouts.push({
          payoutId: payout.id,
          vendorId: payout.vendorId,
          vendorName: payout.vendor ? payout.vendor.fullName : null,
          businessId: payout.businessId,
          businessName: payout.business ? payout.business.name : null,
          error: error.message,
        });
      }
    }

    await t.commit();

    const totalEligible = eligiblePayouts.length;
    const successful = processedPayouts.length;
    const failed = failedPayouts.length;

    return apiResponse(
      res,
      200,
      true,
      `Processed ${successful} payouts successfully, ${failed} failed${
        conversionResults.length > 0
          ? `, attempted conversion for ${conversionResults.length} vendor(s)`
          : ""
      }`,
      {
        requested: payoutIds,
        notFound: notFoundIds,
        notEligible,
        processed: processedPayouts,
        failed: failedPayouts,
        conversionResults,
        summary: {
          totalRequested: payoutIds.length,
          eligible: totalEligible,
          successful,
          failed,
          converted: conversionResults.reduce(
            (s, r) => s + (r.updatedCount || 0),
            0
          ),
        },
      }
    );
  } catch (err) {
    await t.rollback();
    console.error("Error processing bank payouts:", err);
    return apiResponse(res, 500, false, err.message ?? "Server error", null);
  }
};

/**
 * 5. Get vendor payout history
 */
const getVendorPayouts = async (req, res) => {
  try {
    const vendorId = req.user.id;
    const { status, dateFrom, dateTo } = req.query;

    const whereClause = { vendorId };

    if (status) {
      whereClause.status = status;
    }

    if (dateFrom && dateTo) {
      whereClause.createdAt = {
        [Op.between]: [new Date(dateFrom), new Date(dateTo)],
      };
    }

    const payouts = await VendorPayouts.findAll({
      where: whereClause,
      include: [
        {
          model: Booking,
          as: "booking",
          attributes: ["id", "customerName", "bookingDate", "bookingTime"],
        },
        {
          model: Business,
          as: "business",
          attributes: ["id", "name"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const summary = {
      total: payouts.length,
      totalAmount: payouts.reduce((sum, p) => sum + Number(p.payoutAmount || 0), 0),
      totalFees: payouts.reduce((sum, p) => sum + Number(p.platformFee || 0), 0),
      byStatus: {},
    };

    // Group by status
    payouts.forEach((payout) => {
      const status = payout.status || "unknown";
      if (!summary.byStatus[status]) {
        summary.byStatus[status] = { count: 0, amount: 0 };
      }
      summary.byStatus[status].count++;
      summary.byStatus[status].amount += Number(payout.payoutAmount || 0);
    });

    return apiResponse(res, 200, true, `${payouts.length} payouts found`, {
      payouts,
      summary,
    });
  } catch (error) {
    console.error("Error getting vendor payouts:", error);
    return apiResponse(res, 500, false, error.message, null);
  }
};

/**
 * 6. Get all payouts (Super Admin only)
 */
const getAllPayouts = async (req, res) => {
  try {
    const {
      status,
      vendorId,
      dateFrom,
      dateTo,
      limit = 50,
      offset = 0,
    } = req.query;

    const whereClause = {};

    if (status) whereClause.status = status;
    if (vendorId) whereClause.vendorId = vendorId;

    if (dateFrom && dateTo) {
      whereClause.createdAt = {
        [Op.between]: [new Date(dateFrom), new Date(dateTo)],
      };
    }

    const payouts = await VendorPayouts.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: "vendor",
          attributes: ["id", "fullName", "email"],
        },
        {
          model: Booking,
          as: "booking",
          attributes: ["id", "customerName", "bookingDate", "bookingTime"],
        },
        {
          model: Business,
          as: "business",
          attributes: ["id", "name"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: parseInt(limit),
      offset: parseInt(offset),
    });

    const summary = {
      total: payouts.count,
      totalAmount: 0,
      totalFees: 0,
      byStatus: {},
    };

    // Calculate summary from all matching records (not just current page)
    const allPayouts = await VendorPayouts.findAll({
      where: whereClause,
      attributes: ["payoutAmount", "platformFee", "status"],
    });

    allPayouts.forEach((payout) => {
      summary.totalAmount += Number(payout.payoutAmount || 0);
      summary.totalFees += Number(payout.platformFee || 0);

      const status = payout.status || "unknown";
      if (!summary.byStatus[status]) {
        summary.byStatus[status] = { count: 0, amount: 0 };
      }
      summary.byStatus[status].count++;
      summary.byStatus[status].amount += Number(payout.payoutAmount || 0);
    });

    return apiResponse(res, 200, true, `${payouts.count} payouts found`, {
      payouts: payouts.rows,
      pagination: {
        total: payouts.count,
        limit: parseInt(limit),
        offset: parseInt(offset),
        pages: Math.ceil(payouts.count / limit),
      },
      summary,
    });
  } catch (error) {
    console.error("Error getting all payouts:", error);
    return apiResponse(res, 500, false, error.message, null);
  }
};

/**
 * WARNING: This is a SIMULATED bank transfer for development only.
 * In production, replace with actual bank API integration (e.g., JazzCash, Easypaisa, or bank transfer API).
 * DO NOT use in production - payments will randomly fail with Math.random().
 */
const simulateBankTransfer = async (transferData) => {
  return new Promise((resolve) => {
    setTimeout(() => {
      // Simulate 95% success rate
      const success = Math.random() > 0.05;

      if (success) {
        resolve({
          success: true,
          transactionId: `TXN${Date.now()}${Math.random()
            .toString(36)
            .substr(2, 9)
            .toUpperCase()}`,
          message: "Transfer completed successfully",
        });
      } else {
        resolve({
          success: false,
          error:
            "Bank transfer failed - insufficient funds or invalid account details",
        });
      }
    }, 2000); // Simulate 2 second processing time
  });
};

/**
 * Stripe Webhook Handler
 * Verifies payment events from Stripe and updates booking status accordingly.
 * Route: POST /api/v1/payments/webhook
 */
const handleStripeWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!endpointSecret) {
    console.error("STRIPE_WEBHOOK_SECRET not configured");
    return res.status(500).json({ error: "Webhook not configured" });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
  } catch (err) {
    console.error("Webhook signature verification failed:", err.message);
    return res.status(400).json({ error: "Invalid signature" });
  }

  const transaction = await sequelize.transaction();
  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object;
        const bookingId = paymentIntent.metadata?.bookingId;
        if (!bookingId) break;

        const booking = await Booking.findByPk(bookingId, {
          lock: transaction.LOCK.UPDATE,
          transaction,
        });
        if (!booking) break;

        // Idempotency: check if this intent was already processed
        const localIntent = await PaymentIntentModel.findOne({
          where: { stripePaymentIntentId: paymentIntent.id },
          lock: transaction.LOCK.UPDATE,
          transaction,
        });
        if (localIntent && localIntent.status === "succeeded") {
          // Already processed — skip to prevent duplicate updates
          await transaction.commit();
          return res.json({ received: true });
        }

        const paymentType = paymentIntent.metadata?.paymentType || "down_payment";

        if (paymentType === "full_payment") {
          booking.paymentStatus = "Paid";
          booking.status = "Confirmed";
        } else if (paymentType === "down_payment") {
          booking.paymentStatus = "Partial";
          booking.status = "Confirmed";
        } else if (paymentType === "remaining_payment") {
          booking.paymentStatus = "Paid";
        }

        booking.paymentMethod = "stripe";
        await booking.save({ transaction });

        // Track in local DB
        if (localIntent) {
          localIntent.status = "succeeded";
          await localIntent.save({ transaction });

          // Create transaction record only if not already created
          const existingTxn = await PaymentTransaction.findOne({
            where: { paymentIntentId: localIntent.id, status: "completed" },
            transaction,
          });
          if (!existingTxn) {
            await PaymentTransaction.create({
              bookingId: booking.id,
              paymentIntentId: localIntent.id,
              stripeChargeId: paymentIntent.latest_charge || null,
              amount: paymentIntent.amount / 100,
              currency: paymentIntent.currency,
              paymentType,
              paymentMethod: "stripe",
              status: "completed",
              customerEmail: paymentIntent.metadata?.customerEmail || booking.customerEmail,
              receiptUrl: paymentIntent.charges?.data?.[0]?.receipt_url || null,
            }, { transaction });
          }
        }

        // Send payment receipt email (non-blocking, after commit)
        const successBookingData = {
          customerName: paymentIntent.metadata?.customerName || booking.customerName,
          bookingId: booking.id,
          amount: (paymentIntent.amount / 100),
          paymentType,
          bookingDate: booking.bookingDate,
          customerEmail: paymentIntent.metadata?.customerEmail || booking.customerEmail,
        };
        // Defer email sending to after transaction commit
        process.nextTick(async () => {
          try {
            const receiptData = paymentReceiptEmail(successBookingData);
            await sendEmail({ email: successBookingData.customerEmail, ...receiptData });
          } catch (e) {
            console.error("[Webhook] Payment receipt email failed:", e.message);
          }
          // Real-time notification — customer
          try {
            const customerUser = await User.findOne({
              where: { email: successBookingData.customerEmail },
              attributes: ["id"],
            });
            if (customerUser) {
              await NotificationService.payment.received({
                bookingId: booking.id,
                amount: paymentIntent.amount / 100,
                customerUserId: customerUser.id,
              });
            }
          } catch (ne) {
            console.error("[Webhook] Payment notification failed:", ne.message);
          }
          // Real-time notification — vendors
          try {
            const bDetails = await BookingDetails.findAll({
              where: { bookingId: booking.id },
              include: [{ model: Business, as: "business", include: [{ model: User, as: "vendor", attributes: ["id"] }] }],
            });
            const vendorUserIds = bDetails
              .map(bd => bd.business?.vendor?.id)
              .filter(Boolean);
            if (vendorUserIds.length > 0) {
              await NotificationService.payment.vendorPaymentReceived({
                bookingId: booking.id,
                amount: paymentIntent.amount / 100,
                paymentType,
                vendorUserIds,
                customerName: paymentIntent.metadata?.customerName || booking.customerName,
              });
            }
          } catch (ve) {
            console.error("[Webhook] Vendor payment notification failed:", ve.message);
          }
        });
        break;
      }

      case "payment_intent.payment_failed": {
        const failedIntent = event.data.object;
        const failedBookingId = failedIntent.metadata?.bookingId;
        if (!failedBookingId) break;

        // Idempotency: check if this intent was already marked failed
        const failedLocalIntent = await PaymentIntentModel.findOne({
          where: { stripePaymentIntentId: failedIntent.id },
          lock: transaction.LOCK.UPDATE,
          transaction,
        });
        if (failedLocalIntent && failedLocalIntent.status === "failed") {
          await transaction.commit();
          return res.json({ received: true });
        }

        const failedBooking = await Booking.findByPk(failedBookingId, {
          lock: transaction.LOCK.UPDATE,
          transaction,
        });
        if (failedBooking && failedBooking.paymentStatus === "Pending") {
          failedBooking.paymentStatus = "Failed";
          await failedBooking.save({ transaction });

          if (failedLocalIntent) {
            failedLocalIntent.status = "failed";
            await failedLocalIntent.save({ transaction });

            await PaymentTransaction.create({
              bookingId: failedBooking.id,
              paymentIntentId: failedLocalIntent.id,
              amount: failedIntent.amount / 100,
              currency: failedIntent.currency,
              paymentType: failedIntent.metadata?.paymentType || "down_payment",
              paymentMethod: "stripe",
              status: "failed",
              customerEmail: failedIntent.metadata?.customerEmail || failedBooking.customerEmail,
              failureReason: failedIntent.last_payment_error?.message || "Payment failed",
            }, { transaction });
          }

          // Send payment failed email (non-blocking, after commit)
          const failData = {
            customerName: failedIntent.metadata?.customerName || failedBooking.customerName,
            bookingId: failedBooking.id,
            amount: (failedIntent.amount / 100),
            bookingDate: failedBooking.bookingDate,
            customerEmail: failedIntent.metadata?.customerEmail || failedBooking.customerEmail,
          };
          process.nextTick(async () => {
            try {
              const failedData = paymentFailedEmail(failData);
              await sendEmail({ email: failData.customerEmail, ...failedData });
            } catch (e) {
              console.error("[Webhook] Payment failed email error:", e.message);
            }
            // Real-time notification — customer
            try {
              const customerUser = await User.findOne({
                where: { email: failData.customerEmail },
                attributes: ["id"],
              });
              if (customerUser) {
                await NotificationService.payment.failed({
                  bookingId: failedBooking.id,
                  customerUserId: customerUser.id,
                  reason: failedIntent.last_payment_error?.message,
                });
              }
            } catch (ne) {
              console.error("[Webhook] Payment failed notification error:", ne.message);
            }
            // Real-time notification — vendors (payment failed)
            try {
              const bDetails = await BookingDetails.findAll({
                where: { bookingId: failedBooking.id },
                include: [{ model: Business, as: "business", include: [{ model: User, as: "vendor", attributes: ["id"] }] }],
              });
              const vendorIds = bDetails.map(bd => bd.business?.vendor?.id).filter(Boolean);
              if (vendorIds.length > 0) {
                await NotificationService.sendToMany({
                  userIds: vendorIds,
                  type: "payment_failed",
                  title: "Customer Payment Failed",
                  message: `Payment for booking #${failedBooking.id} by ${failData.customerName} failed. The customer may retry.`,
                  data: { bookingId: failedBooking.id },
                });
              }
            } catch (ve) {
              console.error("[Webhook] Vendor payment failed notification error:", ve.message);
            }
          });
        }
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object;
        const refundBookingId = charge.metadata?.bookingId;
        if (!refundBookingId) break;

        const refundBooking = await Booking.findByPk(refundBookingId, {
          lock: transaction.LOCK.UPDATE,
          transaction,
        });
        if (refundBooking) {
          refundBooking.paymentStatus = "Refunded";
          refundBooking.status = "Cancelled";
          await refundBooking.save({ transaction });

          // Notify customer + vendors about refund (deferred to after commit)
          const refundAmount = (charge.amount_refunded || charge.amount) / 100;
          const refundCustomerEmail = charge.metadata?.customerEmail || refundBooking.customerEmail;
          process.nextTick(async () => {
            try {
              const custUser = await User.findOne({ where: { email: refundCustomerEmail }, attributes: ["id"] });
              if (custUser) {
                await NotificationService.payment.refunded({
                  bookingId: refundBooking.id,
                  amount: refundAmount,
                  customerUserId: custUser.id,
                });
              }
            } catch (e) { console.error("[Webhook] Refund customer notification failed:", e.message); }
            try {
              const bDetails = await BookingDetails.findAll({
                where: { bookingId: refundBooking.id },
                include: [{ model: Business, as: "business", include: [{ model: User, as: "vendor", attributes: ["id"] }] }],
              });
              const vIds = bDetails.map(bd => bd.business?.vendor?.id).filter(Boolean);
              if (vIds.length > 0) {
                await NotificationService.payment.vendorRefundNotified({
                  bookingId: refundBooking.id,
                  amount: refundAmount,
                  vendorUserIds: vIds,
                  customerName: refundBooking.customerName,
                });
              }
            } catch (e) { console.error("[Webhook] Refund vendor notification failed:", e.message); }
          });
        }
        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    await transaction.commit();
    return res.status(200).json({ received: true });
  } catch (error) {
    await transaction.rollback();
    console.error("Webhook processing error:", error);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
};

/**
 * Check for existing incomplete payment intent
 * GET /api/v1/payments/check-existing-intent?bookingId=X&paymentType=Y
 */
const checkExistingPaymentIntent = async (req, res) => {
  try {
    const { bookingId, paymentType } = req.query;

    if (!bookingId || !paymentType) {
      return apiResponse(res, 400, false, "bookingId and paymentType are required", null);
    }

    const existingIntent = await PaymentIntentModel.findOne({
      where: {
        bookingId: Number(bookingId),
        paymentType,
        status: "pending",
      },
      order: [["createdAt", "DESC"]],
    });

    if (!existingIntent) {
      return apiResponse(res, 200, true, "No existing payment intent found", null);
    }

    // Verify it's still valid on Stripe
    try {
      const stripeIntent = await stripe.paymentIntents.retrieve(existingIntent.stripePaymentIntentId);
      if (["requires_payment_method", "requires_confirmation", "requires_action"].includes(stripeIntent.status)) {
        return apiResponse(res, 200, true, "Existing payment intent found", {
          clientSecret: existingIntent.clientSecret,
          paymentIntentId: existingIntent.stripePaymentIntentId,
          paymentDetails: {
            type: existingIntent.paymentType,
            amount: Number(existingIntent.amount),
            currency: existingIntent.currency,
            expectedAmount: Number(existingIntent.amount),
          },
        });
      }
      // Intent is in terminal state
      existingIntent.status = stripeIntent.status === "succeeded" ? "succeeded" : "canceled";
      await existingIntent.save();
      return apiResponse(res, 200, true, "No active payment intent found", null);
    } catch (stripeErr) {
      existingIntent.status = "canceled";
      existingIntent.canceledAt = new Date();
      await existingIntent.save();
      return apiResponse(res, 200, true, "No active payment intent found", null);
    }
  } catch (err) {
    console.error("Error checking existing payment intent:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Cancel all incomplete payment intents for a booking
 * POST /api/v1/payments/cancel-incomplete-intents
 */
const cancelIncompletePaymentIntents = async (req, res) => {
  try {
    const { bookingId } = req.body;

    if (!bookingId) {
      return apiResponse(res, 400, false, "bookingId is required", null);
    }

    const pendingIntents = await PaymentIntentModel.findAll({
      where: {
        bookingId: Number(bookingId),
        status: "pending",
      },
    });

    let canceledCount = 0;
    for (const intent of pendingIntents) {
      try {
        await stripe.paymentIntents.cancel(intent.stripePaymentIntentId);
      } catch (e) { /* already in terminal state */ }
      intent.status = "canceled";
      intent.canceledAt = new Date();
      await intent.save();
      canceledCount++;
    }

    return apiResponse(res, 200, true, `${canceledCount} payment intent(s) canceled`, {
      canceledCount,
      bookingId: Number(bookingId),
    });
  } catch (err) {
    console.error("Error canceling incomplete intents:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Cleanup duplicate/stale payment intents (admin utility)
 * POST /api/v1/payments/cleanup-duplicates
 */
const cleanupDuplicatePaymentIntents = async (req, res) => {
  try {
    // Find all pending intents older than 24 hours
    const staleDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const staleIntents = await PaymentIntentModel.findAll({
      where: {
        status: "pending",
        createdAt: { [Op.lt]: staleDate },
      },
    });

    let cleanedCount = 0;
    for (const intent of staleIntents) {
      try {
        await stripe.paymentIntents.cancel(intent.stripePaymentIntentId);
      } catch (e) { /* ignore */ }
      intent.status = "canceled";
      intent.canceledAt = new Date();
      await intent.save();
      cleanedCount++;
    }

    return apiResponse(res, 200, true, `Cleaned up ${cleanedCount} stale payment intent(s)`, {
      cleanedCount,
      cutoffDate: staleDate,
    });
  } catch (err) {
    console.error("Error cleaning up duplicates:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Get payment history for the logged-in user
 * GET /api/v1/payments/history
 */
const getPaymentHistory = async (req, res) => {
  try {
    const user = req.user;
    const email = user.email ? user.email.trim().toLowerCase() : null;

    if (!email) {
      return apiResponse(res, 200, true, "No payment history", []);
    }

    // Vendors see payments for their businesses; customers see their own payments
    let whereClause;
    const bookingInclude = {
      model: Booking,
      as: "booking",
      attributes: ["id", "customerName", "customerEmail", "customerPhone", "bookingDate", "bookingTime", "totalAmount", "downPayment", "status"],
      include: [{
        model: BookingDetails,
        as: "bookingDetails",
        attributes: ["id", "businessId", "totalAmount"],
        include: [{ model: Business, as: "business", attributes: ["id", "name"] }],
      }],
    };

    // Check if user owns businesses (treat as vendor regardless of isVendor flag)
    const businesses = await Business.findAll({
      where: { userId: user.id },
      attributes: ["id"],
      raw: true,
    });
    const businessIds = businesses.map((b) => b.id);

    if (businessIds.length > 0) {
      // Vendor path: show payments for their businesses
      whereClause = {
        status: "completed",
      };
      bookingInclude.include[0].where = { businessId: { [Op.in]: businessIds } };
      bookingInclude.required = true;
      bookingInclude.include[0].required = true;
    } else {
      whereClause = {
        customerEmail: db.Sequelize.where(
          db.Sequelize.fn("LOWER", db.Sequelize.col("PaymentTransaction.customerEmail")),
          email
        ),
        status: "completed",
      };
    }

    const transactions = await PaymentTransaction.findAll({
      where: whereClause,
      include: [bookingInclude],
      order: [["createdAt", "DESC"]],
    });

    const history = transactions.map(t => ({
      id: t.id,
      bookingId: t.bookingId,
      amount: Number(t.amount),
      currency: t.currency,
      paymentType: t.paymentType,
      paymentMethod: t.paymentMethod,
      status: t.status,
      receiptUrl: t.receiptUrl,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      booking: t.booking ? {
        id: t.booking.id,
        customerName: t.booking.customerName,
        customerEmail: t.booking.customerEmail,
        customerPhone: t.booking.customerPhone,
        bookingDate: t.booking.bookingDate,
        bookingTime: t.booking.bookingTime,
        totalAmount: t.booking.totalAmount,
        downPayment: t.booking.downPayment,
        status: t.booking.status,
      } : null,
      bookingDetails: t.booking?.bookingDetails?.map(bd => ({
        id: bd.id,
        businessId: bd.businessId,
        totalAmount: bd.totalAmount,
        business: bd.business ? { id: bd.business.id, name: bd.business.name } : null,
      })) || [],
    }));

    return apiResponse(res, 200, true, `${history.length} payment(s) found`, history);
  } catch (err) {
    console.error("Error fetching payment history:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Get pending payments for the logged-in user
 * GET /api/v1/payments/pending
 */
const getPendingPayments = async (req, res) => {
  try {
    const user = req.user;
    const email = user.email ? user.email.trim().toLowerCase() : null;

    if (!email) {
      return apiResponse(res, 200, true, "No pending payments", []);
    }

    // Find bookings where payment is not complete
    const bookings = await Booking.findAll({
      where: {
        [Op.and]: [
          db.Sequelize.where(
            db.Sequelize.fn("LOWER", db.Sequelize.col("Booking.customerEmail")),
            email
          ),
          {
            paymentStatus: { [Op.in]: ["Pending", "Partial", "Failed"] },
            status: { [Op.ne]: "Cancelled" },
          },
        ],
      },
      include: [{
        model: BookingDetails,
        as: "bookingDetails",
        attributes: ["id", "businessId", "totalAmount", "downPayment"],
        include: [{ model: Business, as: "business", attributes: ["id", "name"] }],
      }],
      order: [["createdAt", "DESC"]],
    });

    const pending = bookings.map(b => {
      const totalAmount = Number(b.totalAmount || 0);
      const downPayment = Number(b.downPayment || 0);

      let paymentType, amount;
      if (b.paymentStatus === "Pending") {
        paymentType = "down_payment";
        amount = downPayment || Math.round(totalAmount * 0.2);
      } else if (b.paymentStatus === "Partial") {
        paymentType = "remaining_payment";
        amount = totalAmount - downPayment;
      } else {
        paymentType = "down_payment";
        amount = downPayment || Math.round(totalAmount * 0.2);
      }

      return {
        id: b.id,
        bookingId: b.id,
        customerName: b.customerName,
        bookingDate: b.bookingDate,
        businesses: b.bookingDetails?.map(bd => ({
          id: bd.business?.id,
          name: bd.business?.name,
        })) || [],
        paymentType,
        amount,
        currency: "pkr",
        status: b.status,
        paymentStatus: b.paymentStatus,
        totalAmount,
        createdAt: b.createdAt,
      };
    });

    return apiResponse(res, 200, true, `${pending.length} pending payment(s) found`, pending);
  } catch (err) {
    console.error("Error fetching pending payments:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Get payment status for a specific booking
 * GET /api/v1/payments/booking-status/:bookingId
 */
const getBookingPaymentStatus = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const booking = await Booking.findByPk(bookingId, {
      attributes: ["id", "status", "paymentStatus", "totalAmount", "downPayment", "customerName", "customerEmail", "bookingDate", "bookingTime"],
    });

    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    const totalAmount = Number(booking.totalAmount || 0);
    const downPayment = Number(booking.downPayment || 0);

    // Calculate paid amount from completed transactions
    const completedTransactions = await PaymentTransaction.findAll({
      where: { bookingId: Number(bookingId), status: "completed" },
      attributes: ["amount", "paymentType", "createdAt"],
      order: [["createdAt", "DESC"]],
    });

    const paidAmount = completedTransactions.reduce((sum, t) => sum + Number(t.amount), 0);
    const remainingAmount = Math.max(0, totalAmount - paidAmount);

    return apiResponse(res, 200, true, "Booking payment status retrieved", {
      bookingId: booking.id,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      totalAmount,
      downPayment,
      paidAmount,
      remainingAmount,
      transactions: completedTransactions.map(t => ({
        amount: Number(t.amount),
        paymentType: t.paymentType,
        date: t.createdAt,
      })),
    });
  } catch (err) {
    console.error("Error fetching booking payment status:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Process refund for a booking
 * POST /api/v1/payments/refund
 */
const processRefund = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bookingId, reason } = req.body;

    if (!bookingId) {
      await t.rollback();
      return apiResponse(res, 400, false, "bookingId is required", null);
    }

    const booking = await Booking.findByPk(bookingId, { transaction: t });
    if (!booking) {
      await t.rollback();
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    if (booking.paymentStatus === "Refunded") {
      await t.rollback();
      return apiResponse(res, 400, false, "Booking has already been refunded", null);
    }

    // Find all succeeded payment intents for this booking
    const succeededIntents = await PaymentIntentModel.findAll({
      where: { bookingId: Number(bookingId), status: "succeeded" },
      transaction: t,
    });

    if (succeededIntents.length === 0) {
      await t.rollback();
      return apiResponse(res, 400, false, "No successful payments found to refund", null);
    }

    let totalRefunded = 0;
    const refundResults = [];

    for (const intent of succeededIntents) {
      try {
        const refund = await stripe.refunds.create({
          payment_intent: intent.stripePaymentIntentId,
          reason: "requested_by_customer",
        });

        const refundAmount = refund.amount / 100;
        totalRefunded += refundAmount;

        // Record refund transaction
        await PaymentTransaction.create({
          bookingId: Number(bookingId),
          paymentIntentId: intent.id,
          stripeChargeId: refund.charge,
          amount: refundAmount,
          currency: refund.currency,
          paymentType: intent.paymentType,
          paymentMethod: "stripe",
          status: "refunded",
          customerEmail: intent.customerEmail,
          refundedAt: new Date(),
          refundAmount: refundAmount,
          stripeRefundId: refund.id,
        }, { transaction: t });

        refundResults.push({
          paymentIntentId: intent.stripePaymentIntentId,
          refundId: refund.id,
          amount: refundAmount,
          status: refund.status,
        });
      } catch (stripeErr) {
        console.error(`Refund failed for intent ${intent.stripePaymentIntentId}:`, stripeErr.message);
        refundResults.push({
          paymentIntentId: intent.stripePaymentIntentId,
          error: stripeErr.message,
        });
      }
    }

    // Update booking status
    if (totalRefunded > 0) {
      booking.paymentStatus = "Refunded";
      booking.status = "Cancelled";
      booking.cancellationReason = reason || "Payment refunded";
      await booking.save({ transaction: t });
    }

    await t.commit();

    // Real-time notifications (non-blocking)
    if (totalRefunded > 0) {
      // Notify customer
      if (booking.customerEmail) {
        User.findOne({ where: { email: booking.customerEmail }, attributes: ["id"] })
          .then((customerUser) => {
            if (customerUser) {
              NotificationService.payment.refunded({
                bookingId: Number(bookingId),
                amount: totalRefunded,
                customerUserId: customerUser.id,
              });
            }
          })
          .catch(() => {});
      }

      // Notify vendors about the refund
      try {
        const bDetails = await BookingDetails.findAll({
          where: { bookingId: Number(bookingId) },
          include: [{ model: Business, as: "business", include: [{ model: User, as: "vendor", attributes: ["id"] }] }],
        });
        const vendorUserIds = bDetails.map(bd => bd.business?.vendor?.id).filter(Boolean);
        if (vendorUserIds.length > 0) {
          await NotificationService.payment.vendorRefundNotified({
            bookingId: Number(bookingId),
            amount: totalRefunded,
            vendorUserIds,
            customerName: booking.customerName,
          });
        }
      } catch (ve) {
        console.error("[Refund] Vendor refund notification failed:", ve.message);
      }
    }

    return apiResponse(res, 200, true, `Refund processed: Rs. ${totalRefunded.toLocaleString()} refunded`, {
      bookingId: Number(bookingId),
      totalRefunded,
      refunds: refundResults,
    });
  } catch (err) {
    await t.rollback();
    console.error("Error processing refund:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Create a Stripe Checkout Session (no publishable key needed on frontend)
 * The frontend simply redirects the user to the returned URL.
 */
const createCheckoutSession = async (req, res) => {
  try {
    const {
      bookingId,
      customerEmail,
      paymentType = "down_payment",
    } = req.body;

    if (!bookingId || !customerEmail) {
      return apiResponse(res, 400, false, "bookingId and customerEmail are required", null);
    }

    const booking = await Booking.findByPk(bookingId, {
      include: [{
        model: BookingDetails,
        as: "bookingDetails",
        include: [{ model: Business, as: "business", attributes: ["id", "name"] }],
      }],
    });

    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    const normalizedBookingEmail = booking.customerEmail.trim().toLowerCase();
    const normalizedRequestEmail = customerEmail.trim().toLowerCase();
    if (normalizedBookingEmail !== normalizedRequestEmail) {
      return apiResponse(res, 403, false, "Customer email does not match booking record", null);
    }

    // Validate booking status (same logic as createBookingPayment)
    if (paymentType === "down_payment") {
      if (booking.status !== "Pending") return apiResponse(res, 400, false, `Down payment can only be made for Pending bookings. Current status: ${booking.status}`, null);
      if (booking.paymentStatus !== "Pending") return apiResponse(res, 400, false, `Down payment already processed. Payment status: ${booking.paymentStatus}`, null);
    } else if (paymentType === "remaining_payment") {
      if (booking.status !== "Confirmed") return apiResponse(res, 400, false, `Remaining payment can only be made for Confirmed bookings. Current status: ${booking.status}`, null);
      if (booking.paymentStatus === "Paid") return apiResponse(res, 400, false, "Booking is already fully paid", null);
    } else if (paymentType === "full_payment") {
      if (booking.status !== "Pending") return apiResponse(res, 400, false, `Full payment can only be made for Pending bookings. Current status: ${booking.status}`, null);
      if (booking.paymentStatus === "Paid") return apiResponse(res, 400, false, "Booking already fully paid", null);
    }

    const amount = paymentType === "down_payment"
      ? parseFloat(booking.downPayment)
      : paymentType === "remaining_payment"
      ? parseFloat(booking.totalAmount) - parseFloat(booking.downPayment)
      : parseFloat(booking.totalAmount);

    if (isNaN(amount) || amount <= 0) {
      return apiResponse(res, 500, false, "Invalid booking amounts configured on server", null);
    }

    const businessNames = booking.bookingDetails.map(bd => bd.business?.name || "Business").join(", ");
    const typeLabel = paymentType === "down_payment" ? "Down Payment" : paymentType === "remaining_payment" ? "Remaining Payment" : "Full Payment";

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3001";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: customerEmail,
      line_items: [{
        price_data: {
          currency: "pkr",
          product_data: {
            name: `${typeLabel} — Booking #${bookingId}`,
            description: `${businessNames} • ${booking.customerName}`,
          },
          unit_amount: Math.round(amount * 100),
        },
        quantity: 1,
      }],
      metadata: {
        bookingId: bookingId.toString(),
        paymentType,
        customerEmail,
        customerName: booking.customerName,
        bookingDate: booking.bookingDate,
        businessCount: booking.bookingDetails.length.toString(),
        originalAmount: amount.toString(),
      },
      success_url: `${frontendUrl}/user/payments?session_id={CHECKOUT_SESSION_ID}&bookingId=${bookingId}&paymentType=${paymentType}`,
      cancel_url: `${frontendUrl}/user/payments?cancelled=true&bookingId=${bookingId}`,
    });

    // Also save a record in our PaymentIntent table so we can track it
    await PaymentIntentModel.create({
      bookingId,
      stripePaymentIntentId: session.id, // store session id here for tracking
      paymentType,
      amount,
      currency: "pkr",
      status: "pending",
      clientSecret: session.id, // not a real client secret, just a reference
      customerEmail,
      metadata: session.metadata,
    });

    console.log(`Checkout session created: ${session.id} for booking ${bookingId}`);

    return apiResponse(res, 200, true, "Checkout session created", {
      sessionId: session.id,
      url: session.url,
      amount,
      paymentType,
    });
  } catch (err) {
    console.error("Error creating checkout session:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Verify a completed Checkout Session and process the payment
 * Called from the frontend after Stripe redirects back.
 */
const verifyCheckoutSession = async (req, res) => {
  try {
    const { sessionId, bookingId, paymentType } = req.query;

    if (!sessionId) {
      return apiResponse(res, 400, false, "sessionId is required", null);
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (!session) {
      return apiResponse(res, 404, false, "Checkout session not found", null);
    }

    if (session.payment_status !== "paid") {
      return apiResponse(res, 400, false, `Payment not completed. Status: ${session.payment_status}`, {
        sessionId: session.id,
        status: session.payment_status,
      });
    }

    // Get booking info from session metadata or query params
    const resolvedBookingId = session.metadata?.bookingId || bookingId;
    const resolvedPaymentType = session.metadata?.paymentType || paymentType || "down_payment";

    if (!resolvedBookingId) {
      return apiResponse(res, 400, false, "Could not determine booking ID", null);
    }

    const booking = await Booking.findByPk(resolvedBookingId);
    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    // Idempotency: Check if this session was already processed
    const existingRecord = await PaymentIntentModel.findOne({
      where: {
        stripePaymentIntentId: sessionId,
        status: "succeeded",
      },
    });

    if (existingRecord) {
      return apiResponse(res, 200, true, "Payment already processed", {
        alreadyProcessed: true,
        bookingId: resolvedBookingId,
        paymentType: resolvedPaymentType,
      });
    }

    // Update local payment intent record
    const localRecord = await PaymentIntentModel.findOne({
      where: { stripePaymentIntentId: sessionId },
    });
    if (localRecord) {
      localRecord.status = "succeeded";
      await localRecord.save();
    }

    // Create transaction record
    const existingTxn = await PaymentTransaction.findOne({
      where: { paymentIntentId: localRecord?.id, status: "completed" },
    });
    if (!existingTxn && localRecord) {
      await PaymentTransaction.create({
        bookingId: resolvedBookingId,
        paymentIntentId: localRecord.id,
        stripeChargeId: session.payment_intent || null,
        amount: session.amount_total / 100,
        currency: session.currency,
        paymentType: resolvedPaymentType,
        paymentMethod: "stripe",
        status: "completed",
        customerEmail: session.metadata?.customerEmail || booking.customerEmail,
      });
    }

    // Update booking status based on payment type
    if (resolvedPaymentType === "full_payment") {
      booking.paymentStatus = "Paid";
      booking.status = "Confirmed";
    } else if (resolvedPaymentType === "down_payment") {
      booking.paymentStatus = "Partial";
      booking.status = "Confirmed";
    } else if (resolvedPaymentType === "remaining_payment") {
      booking.paymentStatus = "Paid";
    }
    booking.paymentMethod = "stripe";
    await booking.save();

    console.log(`Checkout session ${sessionId} verified and processed for booking ${resolvedBookingId}`);

    return apiResponse(res, 200, true, "Payment verified and processed", {
      bookingId: resolvedBookingId,
      paymentType: resolvedPaymentType,
      amount: session.amount_total / 100,
      status: "success",
    });
  } catch (err) {
    console.error("Error verifying checkout session:", err);
    return apiResponse(res, 500, false, err.message, null);
  }
};

/**
 * Return Stripe publishable key to the frontend
 */
const getStripeConfig = async (req, res) => {
  const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
  if (!publishableKey) {
    return apiResponse(res, 500, false, "Stripe publishable key is not configured on the server", null);
  }
  return apiResponse(res, 200, true, "Stripe config", { publishableKey });
};

module.exports = {
  getStripeConfig,
  updateVendorHeldPayouts,
  createBookingPayment,
  createCheckoutSession,
  verifyCheckoutSession,
  processDownPaymentToVendors,
  processRemainingPaymentToVendors,
  processFullPaymentToVendors,
  processBankPayouts,
  getVendorPayouts,
  getAllPayouts,
  handleStripeWebhook,
  checkExistingPaymentIntent,
  cancelIncompletePaymentIntents,
  cleanupDuplicatePaymentIntents,
  getPaymentHistory,
  getPendingPayments,
  getBookingPaymentStatus,
  processRefund,
};
