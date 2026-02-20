const moment = require("moment");
const {
  Booking,
  User,
  Business,
  Menu,
  Package,
  BookingDetails,
  UserRoleMap,
  Role,
  DateHold,
} = require("../models");
const db = require("../models");
const sequelize = db.sequelize;
const { Op } = require("sequelize");
const { apiResponse, sendEmail } = require("../utils");
const { BOOKING_STATUS, VALID_STATUS_TRANSITIONS } = require("../utils/constants");
const { bookingConfirmationEmail, vendorNewBookingEmail, bookingApprovedEmail } = require("../templates/emailTemplates");

const { ALLOWED_BOOKING_SLOTS } = require("../utils/constants");
const NotificationService = require("../services/notificationService");

function emptyStringsToNull(input) {
  if (input === "") {
    return null;
  }
  if (Array.isArray(input)) {
    return input.map(emptyStringsToNull);
  }
  if (input !== null && typeof input === "object") {
    return Object.fromEntries(
      Object.entries(input).map(([key, value]) => [
        key,
        emptyStringsToNull(value),
      ])
    );
  }
  return input;
}

// Helper function to get updated availability after booking - IMPROVED VERSION
const getBusinessAvailabilityAfterBooking = async (
  businessIds,
  bookingDate,
  transaction
) => {
  const availability = {};

  try {
    for (const businessId of businessIds) {
      // Get next 7 days availability for this business
      const businessAvailability = [];

      for (let i = 0; i < 7; i++) {
        const checkDate = moment(bookingDate)
          .add(i, "days")
          .format("YYYY-MM-DD");
        const dayAvailability = await getAlternativeTimeSlots(
          [businessId],
          checkDate,
          transaction
        );
        businessAvailability.push(dayAvailability);
      }

      availability[businessId] = {
        businessId,
        nextWeekAvailability: businessAvailability,
      };
    }

    return availability;
  } catch (error) {
    console.error("Error getting business availability after booking:", error);
    return {};
  }
};

// Enhanced createBooking function in bookingController.js
// Fixed createBooking function in bookingController.js
const createBooking = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    // 0) Convert empty strings to nulls
    const validatedBody = emptyStringsToNull(req.body);

    const {
      customerName,
      customerEmail,
      customerPhone,
      bookingDate,
      bookingTime,
      vendors, // This contains the businesses selected
    } = validatedBody;

    if (!ALLOWED_BOOKING_SLOTS.includes(bookingTime)) {
      return apiResponse(
        res,
        400,
        false,
        "Invalid booking time. Allowed slots: " + ALLOWED_BOOKING_SLOTS.join(", ")
      );
    }

    // 1) Validate inputs
    if (!vendors || !Array.isArray(vendors) || vendors.length === 0) {
      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        "At least one vendor booking detail is required."
      );
    }

    // 2) Get business IDs and fetch business details with vendor information
    const businessIds = vendors.map((v) => v.businessId);

    const requestedBusinesses = await Business.findAll({
      where: {
        id: { [Op.in]: businessIds },
      },
      attributes: ["id", "name", "userId", "downPaymentType", "downPayment", "minimumPrice", "maxCapacity", "minCapacity"],
      include: [
        { model: Package, as: "packages", required: false },
        { model: Menu, as: "menus", required: false },
      ],
      transaction: t,
    });

    if (requestedBusinesses.length !== businessIds.length) {
      const foundBusinessIds = requestedBusinesses.map((b) => b.id);
      const missingBusinessIds = businessIds.filter(
        (id) => !foundBusinessIds.includes(id)
      );

      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        `The following business IDs do not exist: ${missingBusinessIds.join(
          ", "
        )}`
      );
    }

    // 3) DERIVE vendorIds from selected businesses (NEW LOGIC)
    const vendorIds = [...new Set(requestedBusinesses.map((b) => b.userId))];

    // 4) Verify all vendors exist and are active
    const vendorUsers = await User.findAll({
      where: {
        id: { [Op.in]: vendorIds },
        active: true,
      },
      attributes: ["id", "fullName", "email"],
      transaction: t,
    });

    if (vendorUsers.length !== vendorIds.length) {
      const foundVendorIds = vendorUsers.map((u) => u.id);
      const missingVendorIds = vendorIds.filter(
        (id) => !foundVendorIds.includes(id)
      );

      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        `The following vendors are not found or inactive: ${missingVendorIds.join(
          ", "
        )}`
      );
    }

    // 5) VALIDATION: Ensure all businesses belong to the derived vendors
    const businessVendorMap = requestedBusinesses.reduce((map, business) => {
      map[business.id] = business.userId;
      return map;
    }, {});

    const invalidBusinessVendorPairs = [];
    requestedBusinesses.forEach((business) => {
      if (!vendorIds.includes(business.userId)) {
        invalidBusinessVendorPairs.push({
          businessId: business.id,
          businessName: business.name,
          actualVendorId: business.userId,
        });
      }
    });

    if (invalidBusinessVendorPairs.length > 0) {
      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Some selected businesses do not belong to the expected vendors",
        {
          invalidPairs: invalidBusinessVendorPairs,
          derivedVendorIds: vendorIds,
        }
      );
    }

    // 5B) Validate guest count against business capacity
    const guestCount = req.body.guestCount ? parseInt(req.body.guestCount, 10) : null;
    if (guestCount) {
      const capacityIssues = [];
      requestedBusinesses.forEach((business) => {
        if (business.maxCapacity && guestCount > business.maxCapacity) {
          capacityIssues.push({
            businessId: business.id,
            businessName: business.name,
            maxCapacity: business.maxCapacity,
            guestCount,
            issue: "exceeds_max",
          });
        }
      });
      if (capacityIssues.length > 0) {
        const names = capacityIssues.map((c) => `${c.businessName} (max: ${c.maxCapacity})`).join(", ");
        await t.rollback();
        return apiResponse(
          res,
          400,
          false,
          `Guest count (${guestCount}) exceeds capacity for: ${names}`,
          { capacityIssues }
        );
      }
    }

    // 6) Check for booking conflicts
    const conflictingBookingDetails = await BookingDetails.findAll({
      where: {
        businessId: { [Op.in]: businessIds },
      },
      include: [
        {
          model: Booking,
          as: "booking",
          where: {
            bookingDate,
            bookingTime,
            status: { [Op.ne]: "Cancelled" },
          },
          attributes: [
            "id",
            "customerName",
            "bookingDate",
            "bookingTime",
            "status",
          ],
          required: true,
        },
        {
          model: Business,
          as: "business",
          attributes: ["id", "name"],
          required: true,
        },
      ],
      transaction: t,
    });

    if (conflictingBookingDetails.length > 0) {
      const conflictingBusinesses = conflictingBookingDetails.reduce(
        (acc, detail) => {
          if (!acc.find((item) => item.id === detail.businessId)) {
            acc.push({
              id: detail.businessId,
              name: detail.business.name,
            });
          }
          return acc;
        },
        []
      );

      const conflictingBusinessNames = conflictingBusinesses.map((b) => b.name);
      const conflictingBusinessIds = conflictingBusinesses.map((b) => b.id);

      const alternativeSlots = await getAlternativeTimeSlots(
        businessIds,
        bookingDate,
        t
      );

      await t.rollback();
      return apiResponse(
        res,
        400,
        false,
        `These businesses are already booked at ${bookingTime} on ${bookingDate}: ${conflictingBusinessNames.join(
          ", "
        )}`,
        {
          conflictingBusinesses: conflictingBusinessNames,
          conflictingBusinessIds: conflictingBusinessIds,
          requestedDate: bookingDate,
          requestedTime: bookingTime,
          alternativeSlots: alternativeSlots,
        }
      );
    }

    // 7) Recalculate total amount and down payment from actual DB data (don't trust frontend values)
    const businessMap = {};
    requestedBusinesses.forEach(b => {
      const bj = b.toJSON ? b.toJSON() : b;
      businessMap[bj.id] = bj;
    });

    vendors.forEach(vendor => {
      const biz = businessMap[vendor.businessId];
      if (!biz) return;

      // Look up actual package price from DB
      let actualTotal = 0;
      if (vendor.packageId && biz.packages) {
        const pkg = biz.packages.find(p => p.id === vendor.packageId);
        if (pkg) actualTotal += parseFloat(pkg.price) || 0;
      }
      if (vendor.menuId && biz.menus) {
        const menu = biz.menus.find(m => m.id === vendor.menuId);
        if (menu) actualTotal += parseFloat(menu.price) || 0;
      }
      // Fallback to minimumPrice if no package/menu selected
      if (actualTotal === 0 && !vendor.packageId && !vendor.menuId) {
        actualTotal = parseFloat(biz.minimumPrice) || 0;
      }

      // Calculate down payment from business settings
      const dpType = (biz.downPaymentType || '').toLowerCase();
      const dpValue = parseFloat(biz.downPayment) || 0;
      let actualDownPayment = 0;
      if (dpType === 'percentage' || dpType === 'percent') {
        actualDownPayment = Math.round(actualTotal * (dpValue / 100));
      } else {
        actualDownPayment = dpValue;
      }

      // Override frontend values with server-calculated values
      vendor.totalAmount = actualTotal;
      vendor.downPayment = actualDownPayment;
    });

    const totalAmount = vendors.reduce(
      (sum, vendor) => sum + vendor.totalAmount,
      0
    );
    const totalDownPayment = vendors.reduce(
      (sum, vendor) => sum + vendor.downPayment,
      0
    );
    console.log("Server-calculated totals:", { totalAmount, totalDownPayment, vendors: vendors.map(v => ({ businessId: v.businessId, packageId: v.packageId, totalAmount: v.totalAmount, downPayment: v.downPayment })) });
    // 8) Create the main booking with DERIVED vendorIds array
    const booking = await Booking.create(
      {
        customerName,
        customerEmail,
        customerPhone,
        vendorIds, // This is now derived from selected businesses
        bookingDate,
        bookingTime,
        totalAmount,
        downPayment: totalDownPayment,
        guestCount,
        status: "Pending",
        paymentStatus: "Pending",
      },
      {
        transaction: t,
        returning: true,
        attributes: {
          exclude: ["userId"],
        },
      }
    );

    // 9) Create booking details for each business
    const bookingDetailsData = vendors.map((vendor) => ({
      bookingId: booking.id,
      businessId: vendor.businessId,
      packageId: vendor.packageId,
      menuId: vendor.menuId,
      totalAmount: vendor.totalAmount,
      downPayment: vendor.downPayment,
      specialRequests: vendor.specialRequests,
    }));

    const createdBookingDetails = await BookingDetails.bulkCreate(
      bookingDetailsData,
      {
        transaction: t,
        returning: true,
        attributes: {
          exclude: ["userId"],
        },
      }
    );

    // 10) Get updated availability for the businesses after booking
    const updatedAvailability = await getBusinessAvailabilityAfterBooking(
      businessIds,
      bookingDate,
      t
    );

    // 11) Commit transaction
    await t.commit();

    // 12) Fetch and return the complete booking with all details
    const result = await Booking.findOne({
      attributes: [
        "id",
        "customerName",
        "customerEmail",
        "customerPhone",
        "vendorIds", // This now contains derived vendor IDs
        "bookingDate",
        "bookingTime",
        "status",
        "totalAmount",
        "paymentStatus",
        "paymentMethod",
        "downPayment",
        "additionalRequests",
        "cancellationReason",
        "createdAt",
        "updatedAt",
      ],
      where: { id: booking.id },
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: [
            "id",
            "bookingId",
            "businessId",
            "packageId",
            "menuId",
            "totalAmount",
            "downPayment",
            "specialRequests",
            "createdAt",
            "updatedAt",
          ],
          include: [
            {
              model: Business,
              as: "business",
              attributes: [
                "id",
                "name",
                "city",
                "subArea",
                "description",
                "services",
                "userId", // Include vendor ID
              ],
            },
            {
              model: Package,
              as: "package",
              attributes: ["id", "name", "price", "features"],
            },
            {
              model: Menu,
              as: "menu",
              attributes: ["id", "title", "price", "data"],
            },
          ],
        },
      ],
    });

    // Send booking confirmation emails (non-blocking)
    try {
      // Email to customer
      const businesses = result.bookingDetails?.map(bd => ({
        name: bd.business?.name || "Vendor",
        amount: bd.totalAmount,
      })) || [];

      const confirmationData = bookingConfirmationEmail({
        customerName,
        bookingId: booking.id,
        bookingDate,
        bookingTime,
        totalAmount,
        downPayment: totalDownPayment,
        businesses,
      });
      sendEmail({ email: customerEmail, ...confirmationData }).catch(() => {});
      
      // Email to each vendor
      for (const vendor of vendorUsers) {
        const vendorBusinesses = result.bookingDetails?.filter(
          bd => bd.business?.userId === vendor.id
        ) || [];
        for (const bd of vendorBusinesses) {
          const vendorEmail = vendorNewBookingEmail({
            vendorName: vendor.fullName,
            customerName,
            bookingId: booking.id,
            bookingDate,
            bookingTime,
            businessName: bd.business?.name || "Your Business",
            amount: bd.totalAmount,
          });
          sendEmail({ email: vendor.email, ...vendorEmail }).catch(() => {});
        }
      }
    } catch (emailErr) {
      console.error("[Booking] Email notification failed:", emailErr.message);
    }

    // Real-time notifications (non-blocking)
    NotificationService.booking
      .created({
        booking: { id: booking.id },
        customerUserId: req.user?.id,
        vendorUserIds: vendorIds,
      })
      .catch((err) => console.error("[Booking] Notification failed:", err.message));

    return apiResponse(
      res,
      201,
      true,
      `Dear Customer, a payment of ${totalDownPayment} RS is required to finalize your booking. We appreciate your prompt attention to this matter`,
      {
        booking: result,
        updatedAvailability: updatedAvailability,
        involvedVendors: vendorUsers.map((v) => ({
          id: v.id,
          name: v.fullName,
          email: v.email,
        })),
      }
    );
  } catch (err) {
    await t.rollback();
    console.error("Error creating booking:", err);
    if (err.original) {
      console.error("Original error:", err.original);
    }
    const detail = err.original?.detail || err.original?.message || err.message || "Unknown error";
    return apiResponse(
      res,
      500,
      false,
      `Error creating booking: ${detail}`,
      null
    );
  }
};

// Helper function to get alternative time slots for the same date - IMPROVED VERSION
const getAlternativeTimeSlots = async (businessIds, date, transaction) => {
  const defaultTimeSlots = ["09:00", "14:00", "18:00"];

  try {
    // Get all booking details for these businesses on this date that are not cancelled
    const dayBookingDetails = await BookingDetails.findAll({
      where: {
        businessId: { [Op.in]: businessIds },
      },
      include: [
        {
          model: Booking,
          as: "booking",
          where: {
            bookingDate: date,
            status: { [Op.ne]: "Cancelled" },
          },
          attributes: ["bookingTime", "status"],
          required: true,
        },
      ],
      attributes: ["businessId"],
      transaction,
    });

    // Extract unique booked time slots
    const bookedSlots = [
      ...new Set(dayBookingDetails.map((detail) => detail.booking.bookingTime)),
    ];

    const availableSlots = defaultTimeSlots.filter(
      (slot) => !bookedSlots.includes(slot)
    );

    return {
      date,
      totalSlots: defaultTimeSlots.length,
      availableSlots,
      bookedSlots,
      availableCount: availableSlots.length,
    };
  } catch (error) {
    console.error("Error getting alternative time slots:", error);
    // Return default structure in case of error
    return {
      date,
      totalSlots: defaultTimeSlots.length,
      availableSlots: defaultTimeSlots,
      bookedSlots: [],
      availableCount: defaultTimeSlots.length,
    };
  }
};

// Add a new function to get booking with availability context
const getBookingWithAvailability = async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findOne({
      attributes: [
        "id",
        "customerName",
        "customerEmail",
        "customerPhone",
        "vendorId",
        "bookingDate",
        "bookingTime",
        "status",
        "totalAmount",
        "paymentStatus",
        "paymentMethod",
        "downPayment",
        "additionalRequests",
        "cancellationReason",
        "createdAt",
        "updatedAt",
      ],
      where: { id },
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: [
            "id",
            "bookingId",
            "businessId",
            "packageId",
            "menuId",
            "totalAmount",
            "downPayment",
            "specialRequests",
            "createdAt",
            "updatedAt",
          ],
          include: [
            {
              model: Business,
              as: "business",
              attributes: [
                "id",
                "name",
                "city",
                "subArea",
                "description",
                "services",
              ],
            },
            {
              model: Package,
              as: "package",
              attributes: ["id", "name", "price", "features"],
            },
            {
              model: Menu,
              as: "menu",
              attributes: ["id", "title", "price", "data"],
            },
          ],
        },
      ],
    });

    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found");
    }

    // Get availability context for the businesses in this booking
    const businessIds = booking.bookingDetails.map(
      (detail) => detail.businessId
    );
    const availabilityContext = await getBusinessAvailabilityAfterBooking(
      businessIds,
      booking.bookingDate
    );

    return apiResponse(
      res,
      200,
      true,
      "Booking retrieved with availability context",
      {
        booking,
        availabilityContext,
      }
    );
  } catch (error) {
    console.error("Error getting booking with availability:", error);
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving booking",
      null
    );
  }
};

const updateBooking = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;

    // Retrieve the booking record within the transaction.
    const booking = await Booking.findByPk(id, {
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: ["businessId"],
        },
      ],
      transaction,
    });

    if (!booking) {
      await transaction.rollback();
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    // Ensure the booking belongs to the authenticated user.
    // Match by customer email, or check if the user is a vendor who owns a business in the booking.
    const isCustomer = booking.customerEmail === req.user.email;
    let isVendorOwner = false;
    if (!isCustomer) {
      const businessIds = (booking.bookingDetails || []).map(d => d.businessId).filter(Boolean);
      if (businessIds.length > 0) {
        const ownedCount = await Business.count({
          where: { id: { [Op.in]: businessIds }, userId: req.user.id },
          transaction,
        });
        isVendorOwner = ownedCount > 0;
      }
    }
    const isSuperAdmin = req.user.role === "superadmin";
    if (!isCustomer && !isVendorOwner && !isSuperAdmin) {
      await transaction.rollback();
      return apiResponse(
        res,
        403,
        false,
        "Not authorized to update this booking",
        null
      );
    }

    // Only allow update if booking is still pending.
    if (booking.status !== "Pending") {
      await transaction.rollback();
      return apiResponse(
        res,
        400,
        false,
        "Only pending bookings can be updated",
        null
      );
    }

    // Allowed fields to update.
    const updateFields = {};
    const allowedFields = [
      "bookingDate",
      "bookingTime",
      "totalAmount",
      "downPayment",
      "additionalRequests",
      "guestCount",
    ];
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updateFields[field] = req.body[field];
      }
    });

    // Check for date/time conflict if bookingDate or bookingTime are being updated.
    if (updateFields.bookingDate || updateFields.bookingTime) {
      const newBookingDate = updateFields.bookingDate || booking.bookingDate;
      const newBookingTime = updateFields.bookingTime || booking.bookingTime;

      // Get the business IDs from this booking
      const businessIds = booking.bookingDetails.map(
        (detail) => detail.businessId
      );

      // Check for conflicts using the same logic as createBooking
      const conflictingBookingDetails = await BookingDetails.findAll({
        where: {
          businessId: { [Op.in]: businessIds },
        },
        include: [
          {
            model: Booking,
            as: "booking",
            where: {
              bookingDate: newBookingDate,
              bookingTime: newBookingTime,
              status: { [Op.ne]: "Cancelled" },
              id: { [Op.ne]: id }, // Exclude the current booking
            },
            attributes: ["id", "customerName"],
            required: true,
          },
        ],
        transaction,
      });

      if (conflictingBookingDetails.length > 0) {
        await transaction.rollback();
        return apiResponse(
          res,
          400,
          false,
          "Another booking already exists for the new date and time",
          null
        );
      }
    }

    // Update the booking record.
    await booking.update(updateFields, { transaction });
    await transaction.commit();
    return apiResponse(res, 200, true, "Booking updated successfully", booking);
  } catch (error) {
    if (transaction) await transaction.rollback();
    console.error("Error updating booking:", error);
    return apiResponse(res, 500, false, "Error updating booking", null);
  }
};

const approveBooking = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const vendorId = req.user.id;

    const booking = await Booking.findByPk(id, {
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          include: [
            {
              model: Business,
              as: "business",
              attributes: ["id", "userId"],
            },
          ],
        },
      ],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!booking) {
      await t.rollback();
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    // Verify this vendor owns at least one business in the booking
    const vendorOwnsBooking = booking.bookingDetails.some(
      (detail) => detail.business && detail.business.userId === vendorId
    );
    if (!vendorOwnsBooking) {
      await t.rollback();
      return apiResponse(res, 403, false, "You are not authorized to approve this booking", null);
    }

    // Validate status transition
    if (booking.status !== "Pending") {
      await t.rollback();
      return apiResponse(res, 400, false, `Cannot approve a booking with status: ${booking.status}`, null);
    }

    booking.status = "Confirmed";
    await booking.save({ transaction: t });
    await t.commit();

    // Send approval email to customer (non-blocking)
    try {
      if (booking.customerEmail) {
        const approvalData = bookingApprovedEmail({
          customerName: booking.customerName,
          bookingId: booking.id,
          bookingDate: booking.bookingDate,
          bookingTime: booking.bookingTime,
        });
        sendEmail({ email: booking.customerEmail, ...approvalData }).catch(() => {});
      }
    } catch (emailErr) {
      console.error("[Booking] Approval email failed:", emailErr.message);
    }

    // Real-time notification to customer (non-blocking)
    if (booking.customerEmail) {
      User.findOne({ where: { email: booking.customerEmail }, attributes: ["id"] })
        .then((customerUser) => {
          if (customerUser) {
            NotificationService.booking.approved({
              booking: { id: booking.id },
              customerUserId: customerUser.id,
            });
          }
        })
        .catch(() => {});
    }

    return apiResponse(res, 200, true, "Booking approved successfully.", booking);
  } catch (error) {
    console.error("Error approving booking:", error);
    return apiResponse(res, 500, false, "Error approving booking", null);
  }
};

const confirmPayment = async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findByPk(id, {
      attributes: ["id", "paymentStatus", "customerName", "customerEmail", "customerPhone", "bookingDate", "bookingTime", "totalAmount", "downPayment"],
    });

    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    // Verify the authenticated user matches the booking customer
    const userEmail = req.user.email ? req.user.email.trim().toLowerCase() : "";
    const bookingEmail = booking.customerEmail ? booking.customerEmail.trim().toLowerCase() : "";
    if (userEmail !== bookingEmail) {
      return apiResponse(res, 403, false, "You are not authorized to confirm payment for this booking", null);
    }

    // Validate payment status transition
    if (booking.paymentStatus === "Paid") {
      return apiResponse(res, 400, false, "Payment has already been confirmed", null);
    }

    booking.paymentStatus = "Paid";
    await booking.save();
    return apiResponse(res, 200, true, "Payment confirmed successfully.", booking);
  } catch (error) {
    console.error("Error confirming payment:", error);
    return apiResponse(res, 500, false, "Error confirming payment", null);
  }
};

const getVendorBookings = async (req, res) => {
  try {
    const vendorId = req.user.id;
    const {
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      sortOrder = "DESC",
      search,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;
    const order = sortOrder?.toUpperCase() === "ASC" ? "ASC" : "DESC";
    const allowedSort = [
      "createdAt",
      "bookingDate",
      "status",
      "totalAmount",
      "customerName",
    ];
    const sortField = allowedSort.includes(sortBy) ? sortBy : "createdAt";

    // Find businesses owned by this user (determines vendor scope)
    const businesses = await Business.findAll({
      where: { userId: vendorId },
      attributes: ["id"],
      raw: true,
    });

    if (!businesses || businesses.length === 0) {
      return apiResponse(res, 200, true, "No businesses found for this vendor", {
        data: [],
        filters: { total: 0, page: pageNum, limit: limitNum },
      });
    }

    const businessIds = businesses.map((b) => b.id);

    // Build where clause — use Op.contains (same as analytics) for reliable type handling
    const vendorCondition = {
      [Op.or]: [
        { vendorIds: { [Op.contains]: [vendorId] } },
        { "$bookingDetails.businessId$": { [Op.in]: businessIds } },
      ],
    };

    // Add search filter
    const searchCondition = search
      ? {
          [Op.or]: [
            { customerName: { [Op.iLike]: `%${search}%` } },
            { customerEmail: { [Op.iLike]: `%${search}%` } },
            { customerPhone: { [Op.iLike]: `%${search}%` } },
            { status: { [Op.iLike]: `%${search}%` } },
          ],
        }
      : {};

    const whereClause = search
      ? { [Op.and]: [vendorCondition, searchCondition] }
      : vendorCondition;

    const bookingAttributes = [
      "id",
      "customerName",
      "customerEmail",
      "customerPhone",
      "vendorIds",
      "bookingDate",
      "bookingTime",
      "status",
      "totalAmount",
      "paymentStatus",
      "paymentMethod",
      "downPayment",
      "additionalRequests",
      "cancellationReason",
      "createdAt",
      "updatedAt",
    ];

    const bookingInclude = [
      {
        model: BookingDetails,
        as: "bookingDetails",
        attributes: [
          "id",
          "bookingId",
          "businessId",
          "packageId",
          "menuId",
          "totalAmount",
          "downPayment",
          "specialRequests",
          "createdAt",
          "updatedAt",
        ],
        include: [
          {
            model: Business,
            as: "business",
            attributes: ["id", "name", "city", "subArea", "description", "services", "userId"],
          },
          {
            model: Package,
            as: "package",
            attributes: ["id", "name", "price", "features"],
          },
          {
            model: Menu,
            as: "menu",
            attributes: ["id", "title", "price", "data"],
          },
        ],
      },
    ];

    // Get total count first (using subQuery to avoid join count issues)
    const { count: total } = await Booking.findAndCountAll({
      attributes: ["id"],
      where: whereClause,
      include: bookingInclude,
      distinct: true,
      col: "id",
    });

    // Get paginated bookings
    const bookings = await Booking.findAll({
      attributes: bookingAttributes,
      where: whereClause,
      include: bookingInclude,
      order: [[sortField, order]],
      limit: limitNum,
      offset,
      subQuery: false,
    });

    // Filter booking details to only include those relevant to this vendor
    const filteredBookings = bookings.map((booking) => {
      const bookingData = booking.toJSON();
      bookingData.bookingDetails = bookingData.bookingDetails.filter(
        (detail) => detail.business && detail.business.userId === vendorId
      );
      return bookingData;
    });

    return apiResponse(
      res,
      200,
      true,
      `${total} bookings retrieved successfully`,
      {
        data: filteredBookings,
        filters: { total, page: pageNum, limit: limitNum },
      }
    );
  } catch (error) {
    console.error("Error retrieving vendor bookings:", error);
    if (error.original) {
      console.error("Original error:", error.original);
    }
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving vendor bookings",
      null
    );
  }
};

const getSimpleUserBookings = async (req, res) => {
  try {
    const user = req.user;
    if (!user || !user.id) {
      return apiResponse(res, 401, false, "Unauthorized: user not found", null);
    }

    // --- role check: either use req.user.roles array OR fallback to UserRoleMap ---
    let roleIds = [];
    if (Array.isArray(user.roles) && user.roles.length > 0) {
      // support Role instances like in your example (Role { dataValues: { id: 3, ... } })
      roleIds = user.roles
        .map((r) => (r && r.dataValues ? r.dataValues.id : r.id || r.roleId))
        .filter(Boolean)
        .map(Number);
    } else {
      // fallback: read from UserRoleMap (you already have this model)
      const userRoleMap = await UserRoleMap.findAll({
        where: { userId: user.id },
        attributes: ["roleId"],
      });
      roleIds = userRoleMap
        .map((r) => Number(r.roleId))
        .filter((n) => !isNaN(n));
    }

    if (!roleIds.includes(3)) {
      return apiResponse(
        res,
        403,
        false,
        "You have not permission to access this route",
        null
      );
    }

    // --- build normalized match values ---
    const email = user.email ? user.email.trim().toLowerCase() : null;
    const rawPhones = [user.phone, user.mobile, user.contactNumber]
      .filter(Boolean)
      .map((p) => String(p).trim());

    // normalize phones to digits only in JS (for later SQL comparison)
    const normalizedPhones = rawPhones
      .map((p) => p.replace(/\D/g, ""))
      .filter(Boolean);
    if (!email && normalizedPhones.length === 0) {
      return apiResponse(
        res,
        200,
        true,
        "No identifying info found for this user",
        []
      );
    }

    // --- build Sequelize where conditions ---
    const orConditions = [];

    // email: case-insensitive match using LOWER() (Postgres-safe)
    if (email) {
      // use db.Sequelize to access fn/col - db was required at top of your file
      orConditions.push(
        db.Sequelize.where(
          db.Sequelize.fn("LOWER", db.Sequelize.col("Booking.customerEmail")),
          email
        )
      );
    }

    // phone: strip non-digits in DB and compare to normalized value.
    // This uses Postgres regexp_replace(..., '\\D', '', 'g')
    if (normalizedPhones.length) {
      // build OR for each phone possibility
      const phoneSubConditions = normalizedPhones.map((normPhone) =>
        db.Sequelize.where(
          // replace non-digits in booking.customerPhone and compare
          db.Sequelize.fn(
            "regexp_replace",
            db.Sequelize.col("Booking.customerPhone"),
            "\\D",
            "",
            "g"
          ),
          normPhone
        )
      );
      if (phoneSubConditions.length === 1) {
        orConditions.push(phoneSubConditions[0]);
      } else {
        orConditions.push({ [Op.or]: phoneSubConditions });
      }
    }

    // --- perform the query (same includes as vendor side) ---
    const bookings = await Booking.findAll({
      attributes: [
        "id",
        "customerName",
        "customerEmail",
        "customerPhone",
        "bookingDate",
        "bookingTime",
        "status",
        "totalAmount",
        "paymentStatus",
        "paymentMethod",
        "downPayment",
        "additionalRequests",
        "cancellationReason",
        "createdAt",
        "updatedAt",
      ],
      where: {
        [Op.or]: orConditions,
      },
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: [
            "id",
            "bookingId",
            "businessId",
            "packageId",
            "menuId",
            "totalAmount",
            "downPayment",
            "specialRequests",
            "createdAt",
            "updatedAt",
          ],
          include: [
            {
              model: Business,
              as: "business",
              attributes: [
                "id",
                "name",
                "city",
                "subArea",
                "description",
                "services",
              ],
            },
            {
              model: Package,
              as: "package",
              attributes: ["id", "name", "price", "features"],
            },
            {
              model: Menu,
              as: "menu",
              attributes: ["id", "title", "price", "data"],
            },
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    return apiResponse(
      res,
      200,
      true,
      `${bookings.length} bookings found`,
      bookings
    );
  } catch (error) {
    console.error("Error retrieving simple user bookings:", error);
    if (error.original) console.error("Original error:", error.original);
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving user bookings",
      null
    );
  }
};

/**
 * GET /admin/bookings
 * Only super admin can call this — returns all bookings
 * Optional query params you can add later: ?status=Pending&date=2025-08-22 etc.
 */
const getAllBookingsForSuperAdmin = async (req, res) => {
  try {
    // fetch all bookings (same include as other handlers)
    const bookings = await Booking.findAll({
      attributes: [
        "id",
        "customerName",
        "customerEmail",
        "customerPhone",
        "bookingDate",
        "bookingTime",
        "status",
        "totalAmount",
        "paymentStatus",
        "paymentMethod",
        "downPayment",
        "additionalRequests",
        "cancellationReason",
        "createdAt",
        "updatedAt",
      ],
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: [
            "id",
            "bookingId",
            "businessId",
            "packageId",
            "menuId",
            "totalAmount",
            "downPayment",
            "specialRequests",
            "createdAt",
            "updatedAt",
          ],
          include: [
            {
              model: Business,
              as: "business",
              attributes: [
                "id",
                "name",
                "city",
                "subArea",
                "description",
                "services",
              ],
            },
            {
              model: Package,
              as: "package",
              attributes: ["id", "name", "price", "features"],
            },
            {
              model: Menu,
              as: "menu",
              attributes: ["id", "title", "price", "data"],
            },
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    return apiResponse(
      res,
      200,
      true,
      `${bookings.length} bookings retrieved`,
      bookings
    );
  } catch (error) {
    console.error("Error retrieving all bookings for super admin:", error);
    if (error.original) console.error("Original error:", error.original);
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving bookings",
      null
    );
  }
};

/**
 * GET /admin/vendors/:vendorId/bookings
 * Only super admin can call this — returns bookings for a given vendor
 */
const getVendorBookingsBySuperAdmin = async (req, res) => {
  try {
    const vendorId = Number(req.params.vendorId);
    if (!vendorId || isNaN(vendorId)) {
      return apiResponse(res, 400, false, "Invalid vendorId param", null);
    }

    // ensure vendor exists (we allow superadmin to view even if user.isVendor isn't true,
    // but we still check user exists)
    const vendor = await User.findByPk(vendorId, {
      attributes: ["id", "fullName"],
    });
    if (!vendor) {
      return apiResponse(
        res,
        404,
        false,
        "User not found against this name",
        null
      );
    }

    // first get businesses owned by the vendor (only need IDs)
    const businesses = await Business.findAll({
      where: { userId: vendorId },
      attributes: ["id"],
      raw: true,
    });
    const businessIds = businesses.map((b) => b.id);

    // get bookings either created by vendor or related to vendor's businesses
    const bookings = await Booking.findAll({
      attributes: [
        "id",
        "customerName",
        "customerEmail",
        "customerPhone",
        "vendorIds",
        "bookingDate",
        "bookingTime",
        "status",
        "totalAmount",
        "paymentStatus",
        "paymentMethod",
        "downPayment",
        "additionalRequests",
        "cancellationReason",
        "createdAt",
        "updatedAt",
      ],
      where: {
        [Op.or]: [
          { vendorIds: { [Op.contains]: [vendorId] } },
          businessIds.length
            ? { "$bookingDetails.businessId$": { [Op.in]: businessIds } }
            : null,
        ].filter(Boolean),
      },
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: [
            "id",
            "bookingId",
            "businessId",
            "packageId",
            "menuId",
            "totalAmount",
            "downPayment",
            "specialRequests",
            "createdAt",
            "updatedAt",
          ],
          include: [
            {
              model: Business,
              as: "business",
              attributes: [
                "id",
                "name",
                "city",
                "subArea",
                "description",
                "services",
              ],
            },
            {
              model: Package,
              as: "package",
              attributes: ["id", "name", "price", "features"],
            },
            {
              model: Menu,
              as: "menu",
              attributes: ["id", "title", "price", "data"],
            },
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    return apiResponse(
      res,
      200,
      true,
      `${bookings.length} bookings retrieved for vendor ${vendor.fullName}`,
      bookings
    );
  } catch (error) {
    console.error("Error retrieving vendor bookings by super admin:", error);
    if (error.original) console.error("Original error:", error.original);
    return apiResponse(
      res,
      500,
      false,
      "Error retrieving vendor bookings",
      null
    );
  }
};

const cancelBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const booking = await Booking.findByPk(id);
    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found", null);
    }

    // Only Pending or Confirmed bookings can be cancelled
    if (!["Pending", "Confirmed"].includes(booking.status)) {
      return apiResponse(
        res,
        400,
        false,
        `Cannot cancel a booking with status "${booking.status}"`,
        null
      );
    }

    // Verify the user is the booking owner, a vendor involved, or super admin
    const isSuperAdmin = req.user.isSuperAdmin === true;
    const isCustomer = booking.userId === req.user.id;
    const isVendor =
      booking.vendorIds && booking.vendorIds.includes(req.user.id);

    if (!isSuperAdmin && !isCustomer && !isVendor) {
      return apiResponse(
        res,
        403,
        false,
        "Not authorized to cancel this booking",
        null
      );
    }

    booking.status = BOOKING_STATUS.CANCELLED;
    if (reason) {
      booking.notes = reason;
    }
    await booking.save();

    // Send notifications (non-blocking)
    try {
      const notifyUserIds = [...(booking.vendorIds || [])];
      if (booking.userId && !notifyUserIds.includes(booking.userId)) {
        notifyUserIds.push(booking.userId);
      }
      // Also notify the user who triggered the cancellation
      if (req.user.id && !notifyUserIds.includes(req.user.id)) {
        notifyUserIds.push(req.user.id);
      }

      NotificationService.booking
        .cancelled({
          booking: { id: booking.id },
          notifyUserIds,
        })
        .catch((err) =>
          console.error("[CancelBooking] Notification failed:", err.message)
        );
    } catch (_) {
      // notification failure shouldn't block the response
    }

    return apiResponse(res, 200, true, "Booking cancelled successfully", booking);
  } catch (error) {
    return apiResponse(
      res,
      500,
      false,
      error.message || "Something went wrong",
      null
    );
  }
};

// Check availability for given businesses on a date/time (read-only, no booking created)
const checkAvailability = async (req, res) => {
  try {
    const { businessIds, bookingDate, bookingTime } = req.body;
    if (!businessIds || !Array.isArray(businessIds) || businessIds.length === 0) {
      return apiResponse(res, 400, false, "businessIds array is required");
    }
    if (!bookingDate || !bookingTime) {
      return apiResponse(res, 400, false, "bookingDate and bookingTime are required");
    }

    const conflictingDetails = await BookingDetails.findAll({
      where: { businessId: { [Op.in]: businessIds } },
      include: [
        {
          model: Booking,
          as: "booking",
          where: {
            bookingDate,
            bookingTime,
            status: { [Op.ne]: "Cancelled" },
          },
          attributes: ["id", "bookingDate", "bookingTime", "status"],
          required: true,
        },
        {
          model: Business,
          as: "business",
          attributes: ["id", "name"],
          required: true,
        },
      ],
    });

    if (conflictingDetails.length === 0) {
      return apiResponse(res, 200, true, "All businesses are available", {
        available: true,
        conflicts: [],
        alternativeSlots: null,
      });
    }

    const conflicts = [];
    const seen = new Set();
    conflictingDetails.forEach((d) => {
      if (!seen.has(d.businessId)) {
        seen.add(d.businessId);
        conflicts.push({ businessId: d.businessId, businessName: d.business.name });
      }
    });

    const alternativeSlots = await getAlternativeTimeSlots(businessIds, bookingDate, null);

    return apiResponse(res, 200, true, "Some businesses have conflicts", {
      available: false,
      conflicts,
      alternativeSlots,
    });
  } catch (error) {
    console.error("Error checking availability:", error);
    return apiResponse(res, 500, false, "Error checking availability", null);
  }
};

// Get bulk availability for businesses over a month
const getBusinessAvailabilityBulk = async (req, res) => {
  try {
    const { businessIds, month } = req.query;
    if (!businessIds || !month) {
      return apiResponse(res, 400, false, "businessIds and month (YYYY-MM) are required");
    }

    const ids = String(businessIds).split(",").map(Number).filter(Boolean);
    if (ids.length === 0) {
      return apiResponse(res, 400, false, "At least one valid businessId is required");
    }

    // Parse month to get start/end dates
    const startDate = new Date(`${month}-01T00:00:00Z`);
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 1);

    const allSlots = ALLOWED_BOOKING_SLOTS || ["09:00", "14:00", "18:00"];

    const bookedDetails = await BookingDetails.findAll({
      where: { businessId: { [Op.in]: ids } },
      include: [
        {
          model: Booking,
          as: "booking",
          where: {
            bookingDate: { [Op.gte]: startDate, [Op.lt]: endDate },
            status: { [Op.ne]: "Cancelled" },
          },
          attributes: ["bookingDate", "bookingTime"],
          required: true,
        },
      ],
      attributes: ["businessId"],
    });

    // Build availability map: { businessId: { "YYYY-MM-DD": { bookedSlots, availableSlots } } }
    const availability = {};
    ids.forEach((id) => { availability[id] = {}; });

    bookedDetails.forEach((detail) => {
      const bId = detail.businessId;
      const dateStr = moment(detail.booking.bookingDate).format("YYYY-MM-DD");
      if (!availability[bId][dateStr]) {
        availability[bId][dateStr] = { bookedSlots: [], availableSlots: [...allSlots] };
      }
      const slot = detail.booking.bookingTime;
      if (!availability[bId][dateStr].bookedSlots.includes(slot)) {
        availability[bId][dateStr].bookedSlots.push(slot);
        availability[bId][dateStr].availableSlots = availability[bId][dateStr].availableSlots.filter(
          (s) => s !== slot
        );
      }
    });

    return apiResponse(res, 200, true, "Availability retrieved", { availability });
  } catch (error) {
    console.error("Error getting bulk availability:", error);
    return apiResponse(res, 500, false, "Error getting availability", null);
  }
};

// Create a temporary 10-minute hold on a date/time slot
const createDateHold = async (req, res) => {
  try {
    const { businessId, holdDate, holdTime } = req.body;
    const userId = req.user.id;

    if (!businessId || !holdDate || !holdTime) {
      return apiResponse(res, 400, false, "businessId, holdDate, and holdTime are required");
    }

    // Expire any stale holds first
    await DateHold.update(
      { status: "expired" },
      { where: { expiresAt: { [Op.lt]: new Date() }, status: "active" } }
    );

    // Check for existing active hold by another user
    const existingHold = await DateHold.findOne({
      where: {
        businessId,
        holdDate,
        holdTime,
        status: "active",
        userId: { [Op.ne]: userId },
      },
    });

    if (existingHold) {
      return apiResponse(res, 409, false, "This slot is currently held by another user", {
        heldUntil: existingHold.expiresAt,
      });
    }

    // Check if user already has a hold on this slot
    const userHold = await DateHold.findOne({
      where: { businessId, holdDate, holdTime, status: "active", userId },
    });

    if (userHold) {
      // Extend the hold
      userHold.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await userHold.save();
      return apiResponse(res, 200, true, "Hold extended", {
        holdId: userHold.id,
        expiresAt: userHold.expiresAt,
      });
    }

    // Create new hold
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const hold = await DateHold.create({
      businessId,
      holdDate,
      holdTime,
      userId,
      expiresAt,
      status: "active",
    });

    return apiResponse(res, 201, true, "Date hold created", {
      holdId: hold.id,
      expiresAt: hold.expiresAt,
    });
  } catch (error) {
    console.error("Error creating date hold:", error);
    return apiResponse(res, 500, false, "Error creating hold", null);
  }
};

// Release a date hold
const releaseDateHold = async (req, res) => {
  try {
    const { holdId } = req.params;
    const userId = req.user.id;

    const hold = await DateHold.findOne({
      where: { id: holdId, userId, status: "active" },
    });

    if (!hold) {
      return apiResponse(res, 404, false, "Hold not found or already expired");
    }

    hold.status = "expired";
    await hold.save();

    return apiResponse(res, 200, true, "Hold released");
  } catch (error) {
    console.error("Error releasing date hold:", error);
    return apiResponse(res, 500, false, "Error releasing hold", null);
  }
};

// Vendor records an offline payment (down payment, remaining, or full)
const recordPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { paymentType, paymentMethod } = req.body;
    // paymentType: "down_payment" | "remaining" | "full_payment"
    // paymentMethod: "cash" | "bank_transfer" | "credit_card" | "debit_card" | etc.

    if (!paymentType || !["down_payment", "remaining", "full_payment"].includes(paymentType)) {
      return apiResponse(res, 400, false, "Invalid payment type. Must be: down_payment, remaining, or full_payment");
    }

    const booking = await Booking.findByPk(id, {
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: ["businessId"],
          include: [{ model: Business, as: "business", attributes: ["id", "userId"] }],
        },
      ],
    });

    if (!booking) {
      return apiResponse(res, 404, false, "Booking not found");
    }

    // Verify vendor owns a business in this booking
    const vendorOwns = booking.bookingDetails.some(
      (d) => d.business && d.business.userId === req.user.id
    );
    if (!vendorOwns && !req.user.isSuperAdmin) {
      return apiResponse(res, 403, false, "Not authorized to record payment for this booking");
    }

    // Determine new statuses based on payment type
    let newPaymentStatus;
    let newBookingStatus = booking.status;

    if (paymentType === "down_payment") {
      if (booking.paymentStatus === "Paid") {
        return apiResponse(res, 400, false, "Booking is already fully paid");
      }
      newPaymentStatus = "Partial";
      if (booking.status === "Pending") newBookingStatus = "Confirmed";
    } else if (paymentType === "remaining") {
      if (booking.paymentStatus !== "Partial") {
        return apiResponse(res, 400, false, "Remaining payment can only be recorded after down payment");
      }
      newPaymentStatus = "Paid";
    } else if (paymentType === "full_payment") {
      if (booking.paymentStatus === "Paid") {
        return apiResponse(res, 400, false, "Booking is already fully paid");
      }
      newPaymentStatus = "Paid";
      if (booking.status === "Pending") newBookingStatus = "Confirmed";
    }

    booking.paymentStatus = newPaymentStatus;
    booking.paymentMethod = paymentMethod || booking.paymentMethod;
    booking.status = newBookingStatus;
    await booking.save();

    // Send notifications (non-blocking)
    try {
      const vendorUserIds = booking.bookingDetails
        .map((d) => d.business?.userId)
        .filter(Boolean);

      const typeLabel =
        paymentType === "down_payment"
          ? "down payment"
          : paymentType === "full_payment"
          ? "full payment"
          : "remaining payment";

      // Notify the vendor who recorded it (system confirmation)
      NotificationService.send({
        userId: req.user.id,
        type: "payment_received",
        title: "Payment Recorded",
        message: `You recorded a ${typeLabel} (${paymentMethod}) for booking #${booking.id}. Status: ${newPaymentStatus}.`,
        data: { bookingId: booking.id, paymentType, paymentMethod },
      }).catch((err) =>
        console.error("[RecordPayment] Vendor notification failed:", err.message)
      );

      // Notify other vendors involved in this booking (if multi-vendor)
      const otherVendors = vendorUserIds.filter((uid) => uid !== req.user.id);
      if (otherVendors.length > 0) {
        NotificationService.sendToMany({
          userIds: otherVendors,
          type: "payment_received",
          title: "Payment Recorded",
          message: `A ${typeLabel} was recorded for booking #${booking.id} by ${booking.customerName}. Payment status: ${newPaymentStatus}.`,
          data: { bookingId: booking.id, paymentType },
        }).catch((err) =>
          console.error("[RecordPayment] Multi-vendor notification failed:", err.message)
        );
      }
    } catch (notifErr) {
      console.error("[RecordPayment] Notification error:", notifErr.message);
    }

    return apiResponse(res, 200, true, "Payment recorded successfully", {
      id: booking.id,
      paymentStatus: booking.paymentStatus,
      paymentMethod: booking.paymentMethod,
      status: booking.status,
    });
  } catch (error) {
    console.error("Error recording payment:", error);
    return apiResponse(res, 500, false, "Error recording payment");
  }
};

module.exports = {
  createBooking,
  updateBooking,
  approveBooking,
  confirmPayment,
  recordPayment,
  cancelBooking,
  getVendorBookings,
  getSimpleUserBookings,
  getBookingWithAvailability,
  getAllBookingsForSuperAdmin,
  getVendorBookingsBySuperAdmin,
  checkAvailability,
  getBusinessAvailabilityBulk,
  createDateHold,
  releaseDateHold,
};
