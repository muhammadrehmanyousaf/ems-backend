const { Op, fn, col, literal, cast } = require("sequelize");
const {
  Booking,
  BookingDetails,
  Business,
  PaymentTransaction,
  Review,
  User,
  offlineCustomer,
  sequelize,
} = require("../models");
const { apiResponse } = require("../utils");

// ─── helpers ───────────────────────────────────────────────────
function parseDateRange(query) {
  const { range, startDate, endDate } = query;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let from, to;

  switch (range) {
    case "today":
      from = today;
      to = new Date(today.getTime() + 86400000);
      break;
    case "yesterday": {
      const y = new Date(today.getTime() - 86400000);
      from = y;
      to = today;
      break;
    }
    case "this_week": {
      const day = today.getDay();
      from = new Date(today.getTime() - day * 86400000);
      to = new Date(today.getTime() + 86400000);
      break;
    }
    case "last_7_days":
      from = new Date(today.getTime() - 7 * 86400000);
      to = new Date(today.getTime() + 86400000);
      break;
    case "this_month":
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = new Date(today.getTime() + 86400000);
      break;
    case "last_month": {
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      from = lm;
      to = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    }
    case "last_30_days":
      from = new Date(today.getTime() - 30 * 86400000);
      to = new Date(today.getTime() + 86400000);
      break;
    case "this_year":
      from = new Date(now.getFullYear(), 0, 1);
      to = new Date(today.getTime() + 86400000);
      break;
    case "custom":
      if (startDate) from = new Date(startDate);
      if (endDate) to = new Date(new Date(endDate).getTime() + 86400000);
      break;
    default:
      // Default: this month
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = new Date(today.getTime() + 86400000);
  }

  return { from, to };
}

// Build vendor scope: restrict to bookings that include the vendor
function vendorBookingWhere(user) {
  if (user.isSuperAdmin) {
    return {};
  }
  // Always scope to vendor's own bookings (works whether isVendor flag is true or false)
  return { vendorIds: { [Op.contains]: [user.id] } };
}

// Previous period for delta comparison
function getPreviousPeriod(from, to) {
  const duration = to.getTime() - from.getTime();
  return {
    from: new Date(from.getTime() - duration),
    to: from,
  };
}

// ─── 1. Dashboard KPIs ─────────────────────────────────────────
const getDashboardKpis = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req.query);
    const prev = getPreviousPeriod(from, to);
    const vendorWhere = vendorBookingWhere(req.user);

    // Current period
    const [
      totalBookings,
      totalRevenue,
      uniqueCustomers,
      upcomingBookings,
    ] = await Promise.all([
      // Total bookings
      Booking.count({
        where: { ...vendorWhere, createdAt: { [Op.gte]: from, [Op.lt]: to } },
      }),
      // Total revenue (from completed payment transactions)
      PaymentTransaction.sum("amount", {
        where: {
          status: "completed",
          createdAt: { [Op.gte]: from, [Op.lt]: to },
        },
        include: !req.user.isSuperAdmin
          ? [{
              model: Booking,
              as: "booking",
              where: vendorWhere,
              attributes: [],
            }]
          : [],
      }),
      // Unique customers
      Booking.count({
        where: { ...vendorWhere, createdAt: { [Op.gte]: from, [Op.lt]: to } },
        distinct: true,
        col: "customerEmail",
      }),
      // Upcoming bookings (future dates)
      Booking.count({
        where: {
          ...vendorWhere,
          bookingDate: { [Op.gte]: new Date() },
          status: { [Op.in]: ["Pending", "Confirmed"] },
        },
      }),
    ]);

    // Previous period (for delta calculation)
    const [prevBookings, prevRevenue, prevCustomers, prevUpcoming] =
      await Promise.all([
        Booking.count({
          where: {
            ...vendorWhere,
            createdAt: { [Op.gte]: prev.from, [Op.lt]: prev.to },
          },
        }),
        PaymentTransaction.sum("amount", {
          where: {
            status: "completed",
            createdAt: { [Op.gte]: prev.from, [Op.lt]: prev.to },
          },
          include: !req.user.isSuperAdmin
            ? [{
                model: Booking,
                as: "booking",
                where: vendorWhere,
                attributes: [],
              }]
            : [],
        }),
        Booking.count({
          where: {
            ...vendorWhere,
            createdAt: { [Op.gte]: prev.from, [Op.lt]: prev.to },
          },
          distinct: true,
          col: "customerEmail",
        }),
        // Upcoming is an absolute count — compare to same period last cycle
        Booking.count({
          where: {
            ...vendorWhere,
            bookingDate: {
              [Op.gte]: new Date(
                new Date().getTime() - (to.getTime() - from.getTime())
              ),
              [Op.lt]: new Date(),
            },
            status: { [Op.in]: ["Pending", "Confirmed"] },
          },
        }),
      ]);

    function calcDelta(current, previous) {
      if (!previous || previous === 0) return current > 0 ? 100 : 0;
      return parseFloat(
        (((current - previous) / previous) * 100).toFixed(1)
      );
    }

    return apiResponse(res, 200, true, "Dashboard KPIs", {
      totalBookings: {
        value: totalBookings || 0,
        delta: calcDelta(totalBookings || 0, prevBookings || 0),
      },
      totalRevenue: {
        value: totalRevenue || 0,
        delta: calcDelta(totalRevenue || 0, prevRevenue || 0),
      },
      totalCustomers: {
        value: uniqueCustomers || 0,
        delta: calcDelta(uniqueCustomers || 0, prevCustomers || 0),
      },
      upcomingBookings: {
        value: upcomingBookings || 0,
        delta: calcDelta(upcomingBookings || 0, prevUpcoming || 0),
      },
    });
  } catch (error) {
    console.error("[Analytics] KPIs error:", error);
    return apiResponse(res, 500, false, "Failed to fetch KPIs", null);
  }
};

// ─── 2. Booking Trends (area chart) ────────────────────────────
const getBookingTrends = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req.query);
    const vendorWhere = vendorBookingWhere(req.user);

    const results = await Booking.findAll({
      where: {
        ...vendorWhere,
        createdAt: { [Op.gte]: from, [Op.lt]: to },
      },
      attributes: [
        [fn("date_trunc", "month", col("createdAt")), "month"],
        [fn("COUNT", col("id")), "count"],
      ],
      group: [fn("date_trunc", "month", col("createdAt"))],
      order: [[fn("date_trunc", "month", col("createdAt")), "ASC"]],
      raw: true,
    });

    const data = results.map((r) => ({
      month: new Date(r.month).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
      bookings: parseInt(r.count, 10),
    }));

    // Calculate trend
    let trendPercent = 0;
    if (data.length >= 2) {
      const last = data[data.length - 1].bookings;
      const prev = data[data.length - 2].bookings;
      if (prev > 0) trendPercent = parseFloat((((last - prev) / prev) * 100).toFixed(1));
    }

    return apiResponse(res, 200, true, "Booking trends", {
      data,
      trendPercent,
      period: `${from.toLocaleDateString("en-US", { month: "short", year: "numeric" })} – ${new Date(to.getTime() - 86400000).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`,
    });
  } catch (error) {
    console.error("[Analytics] Booking trends error:", error);
    return apiResponse(res, 500, false, "Failed to fetch booking trends", null);
  }
};

// ─── 3. Booking Status Distribution (pie chart) ────────────────
const getBookingStatusDistribution = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req.query);
    const vendorWhere = vendorBookingWhere(req.user);

    const results = await Booking.findAll({
      where: {
        ...vendorWhere,
        createdAt: { [Op.gte]: from, [Op.lt]: to },
      },
      attributes: [
        "status",
        [fn("COUNT", col("id")), "count"],
      ],
      group: ["status"],
      raw: true,
    });

    const statusColors = {
      Pending: "var(--chart-4)",
      Confirmed: "var(--chart-1)",
      Cancelled: "var(--chart-3)",
      Completed: "var(--chart-2)",
    };

    const data = results.map((r) => ({
      status: r.status,
      count: parseInt(r.count, 10),
      fill: statusColors[r.status] || "var(--chart-5)",
    }));

    const total = data.reduce((sum, d) => sum + d.count, 0);

    return apiResponse(res, 200, true, "Booking status distribution", {
      data,
      total,
    });
  } catch (error) {
    console.error("[Analytics] Status distribution error:", error);
    return apiResponse(res, 500, false, "Failed to fetch status distribution", null);
  }
};

// ─── 4. Revenue Trends (bar chart) ─────────────────────────────
const getRevenueTrends = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req.query);
    const vendorWhere = vendorBookingWhere(req.user);

    const includeOpts = !req.user.isSuperAdmin
      ? [{
          model: Booking,
          as: "booking",
          where: vendorWhere,
          attributes: [],
        }]
      : [];

    const results = await PaymentTransaction.findAll({
      where: {
        status: "completed",
        createdAt: { [Op.gte]: from, [Op.lt]: to },
      },
      include: includeOpts,
      attributes: [
        [fn("date_trunc", "month", col("PaymentTransaction.createdAt")), "month"],
        [fn("SUM", col("PaymentTransaction.amount")), "revenue"],
      ],
      group: [fn("date_trunc", "month", col("PaymentTransaction.createdAt"))],
      order: [[fn("date_trunc", "month", col("PaymentTransaction.createdAt")), "ASC"]],
      raw: true,
    });

    const data = results.map((r) => ({
      month: new Date(r.month).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
      revenue: parseFloat(r.revenue) || 0,
    }));

    return apiResponse(res, 200, true, "Revenue trends", {
      data,
      period: `${from.toLocaleDateString("en-US", { month: "short", year: "numeric" })} – ${new Date(to.getTime() - 86400000).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`,
    });
  } catch (error) {
    console.error("[Analytics] Revenue trends error:", error);
    return apiResponse(res, 500, false, "Failed to fetch revenue trends", null);
  }
};

// ─── 5. Recent Bookings (real data) ────────────────────────────
const getRecentBookings = async (req, res) => {
  try {
    const vendorWhere = vendorBookingWhere(req.user);
    const limit = parseInt(req.query.limit) || 10;

    const bookings = await Booking.findAll({
      where: vendorWhere,
      order: [["createdAt", "DESC"]],
      limit,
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
        "createdAt",
      ],
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: ["id", "businessId", "totalAmount"],
          include: [
            {
              model: Business,
              as: "business",
              attributes: ["id", "name"],
            },
          ],
        },
      ],
    });

    // Status counts for the mini KPI bars
    const statusCounts = await Booking.findAll({
      where: vendorWhere,
      attributes: [
        "status",
        [fn("COUNT", col("id")), "count"],
      ],
      group: ["status"],
      raw: true,
    });

    const stats = {
      newCount: 0,
      pendingCount: 0,
      confirmedCount: 0,
      cancelledCount: 0,
      completedCount: 0,
      total: 0,
    };

    statusCounts.forEach((s) => {
      const count = parseInt(s.count, 10);
      stats.total += count;
      switch (s.status) {
        case "Pending":
          stats.pendingCount = count;
          break;
        case "Confirmed":
          stats.confirmedCount = count;
          break;
        case "Cancelled":
          stats.cancelledCount = count;
          break;
        case "Completed":
          stats.completedCount = count;
          break;
        default:
          stats.newCount += count;
      }
    });

    return apiResponse(res, 200, true, "Recent bookings", {
      bookings: bookings.map((b) => ({
        id: b.id,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        eventType: b.bookingDetails?.[0]?.business?.name || "N/A",
        status: b.status,
        bookingDate: b.bookingDate,
        totalAmount: b.totalAmount,
        paymentStatus: b.paymentStatus,
        createdAt: b.createdAt,
      })),
      stats,
    });
  } catch (error) {
    console.error("[Analytics] Recent bookings error:", error);
    return apiResponse(res, 500, false, "Failed to fetch recent bookings", null);
  }
};

// ─── 6. Review Summary ─────────────────────────────────────────
const getReviewSummary = async (req, res) => {
  try {
    let businessWhere = {};

    // Vendor: restrict to their businesses
    if (!req.user.isSuperAdmin) {
      const businesses = await Business.findAll({
        where: { userId: req.user.id },
        attributes: ["id"],
        raw: true,
      });
      const bizIds = businesses.map((b) => b.id);
      if (bizIds.length === 0) {
        return apiResponse(res, 200, true, "Review summary", {
          average: 0,
          total: 0,
          distribution: [
            { stars: 5, count: 0 },
            { stars: 4, count: 0 },
            { stars: 3, count: 0 },
            { stars: 2, count: 0 },
            { stars: 1, count: 0 },
          ],
        });
      }
      businessWhere = { businessId: { [Op.in]: bizIds } };
    }

    const [avgResult, distribution, total] = await Promise.all([
      // Average rating
      Review.findOne({
        where: businessWhere,
        attributes: [[fn("AVG", col("rating")), "avgRating"]],
        raw: true,
      }),
      // Distribution by star
      Review.findAll({
        where: businessWhere,
        attributes: [
          "rating",
          [fn("COUNT", col("id")), "count"],
        ],
        group: ["rating"],
        order: [["rating", "DESC"]],
        raw: true,
      }),
      // Total reviews
      Review.count({ where: businessWhere }),
    ]);

    const average = avgResult?.avgRating
      ? parseFloat(parseFloat(avgResult.avgRating).toFixed(1))
      : 0;

    // Fill all star ratings 1-5
    const distMap = {};
    distribution.forEach((d) => {
      distMap[d.rating] = parseInt(d.count, 10);
    });

    const fullDistribution = [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: distMap[stars] || 0,
    }));

    return apiResponse(res, 200, true, "Review summary", {
      average,
      total,
      distribution: fullDistribution,
    });
  } catch (error) {
    console.error("[Analytics] Review summary error:", error);
    return apiResponse(res, 500, false, "Failed to fetch review summary", null);
  }
};

// ─── 7. Today's Bookings ───────────────────────────────────────
const getTodaysBookings = async (req, res) => {
  try {
    const vendorWhere = vendorBookingWhere(req.user);
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endOfDay = new Date(startOfDay.getTime() + 86400000);

    const bookings = await Booking.findAll({
      where: {
        ...vendorWhere,
        bookingDate: { [Op.gte]: startOfDay, [Op.lt]: endOfDay },
      },
      order: [["bookingTime", "ASC"]],
      attributes: [
        "id",
        "customerName",
        "customerPhone",
        "bookingDate",
        "bookingTime",
        "status",
        "totalAmount",
      ],
      include: [
        {
          model: BookingDetails,
          as: "bookingDetails",
          attributes: ["id", "businessId"],
          include: [
            {
              model: Business,
              as: "business",
              attributes: ["id", "name"],
            },
          ],
        },
      ],
    });

    return apiResponse(res, 200, true, "Today's bookings", {
      count: bookings.length,
      bookings: bookings.map((b) => ({
        id: b.id,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        time: b.bookingTime,
        status: b.status,
        business: b.bookingDetails?.[0]?.business?.name || "N/A",
        totalAmount: b.totalAmount,
      })),
    });
  } catch (error) {
    console.error("[Analytics] Today's bookings error:", error);
    return apiResponse(res, 500, false, "Failed to fetch today's bookings", null);
  }
};

// ─── 8. Customers List (aggregated from bookings + offline customers) ─────
const getCustomersList = async (req, res) => {
  try {
    const vendorWhere = vendorBookingWhere(req.user);
    const search = req.query.search || "";

    // 1. Aggregate customers from bookings
    const searchWhere = search
      ? {
          [Op.or]: [
            { customerName: { [Op.iLike]: `%${search}%` } },
            { customerEmail: { [Op.iLike]: `%${search}%` } },
            { customerPhone: { [Op.iLike]: `%${search}%` } },
          ],
        }
      : {};

    const bookingCustomers = await Booking.findAll({
      where: { ...vendorWhere, ...searchWhere },
      attributes: [
        "customerEmail",
        [fn("MAX", col("customerName")), "name"],
        [fn("MAX", col("customerPhone")), "phone"],
        [fn("COUNT", col("id")), "total_booking"],
        [fn("MAX", col("bookingDate")), "last_booking"],
        [fn("MIN", col("createdAt")), "first_booking"],
      ],
      group: ["customerEmail"],
      order: [[fn("COUNT", col("id")), "DESC"]],
      raw: true,
    });

    // 2. Get offline customers created by this vendor
    const offlineWhere = { createdByUserId: req.user.id };
    if (search) {
      offlineWhere[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { phoneno: { [Op.iLike]: `%${search}%` } },
      ];
    }
    const offlineCustomers = await offlineCustomer.findAll({
      where: offlineWhere,
      raw: true,
    });

    // 3. Merge: build map keyed by email (or phone for those without email)
    const customerMap = new Map();

    bookingCustomers.forEach((c) => {
      const key = (c.customerEmail || "").toLowerCase().trim();
      customerMap.set(key, {
        _id: c.customerEmail,
        name: c.name,
        email: c.customerEmail,
        phone: c.phone,
        address: "",
        total_booking: parseInt(c.total_booking, 10),
        last_booking: c.last_booking,
        first_booking: c.first_booking,
      });
    });

    offlineCustomers.forEach((oc) => {
      const key = (oc.email || "").toLowerCase().trim();
      if (key && customerMap.has(key)) {
        // Merge: add address from offline record
        const existing = customerMap.get(key);
        existing.address = oc.address || existing.address;
        if (!existing.phone && oc.phoneno) existing.phone = oc.phoneno;
      } else {
        // New offline-only customer
        const uniqueKey = key || `offline_${oc.id}`;
        customerMap.set(uniqueKey, {
          _id: `offline_${oc.id}`,
          name: oc.name,
          email: oc.email || "",
          phone: oc.phoneno || "",
          address: oc.address || "",
          total_booking: 0,
          last_booking: null,
          first_booking: oc.createdAt,
        });
      }
    });

    // 4. Sort and paginate
    const allCustomers = Array.from(customerMap.values()).sort(
      (a, b) => b.total_booking - a.total_booking
    );

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;
    const total = allCustomers.length;
    const paginated = allCustomers.slice(offset, offset + limit);

    return apiResponse(res, 200, true, `${paginated.length} customers found`, {
      customers: paginated,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("[Analytics] Customers list error:", error);
    return apiResponse(res, 500, false, "Failed to fetch customers", null);
  }
};

// ─── 9. All Reviews (for dashboard listing) ──────────────────
const getAllReviewsList = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    // Vendor scope: only their businesses
    let businessWhere = {};
    if (!req.user.isSuperAdmin) {
      const businesses = await Business.findAll({
        where: { userId: req.user.id },
        attributes: ["id"],
        raw: true,
      });
      const bizIds = businesses.map((b) => b.id);
      if (bizIds.length === 0) {
        return apiResponse(res, 200, true, "0 reviews found", {
          reviews: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        });
      }
      businessWhere = { businessId: { [Op.in]: bizIds } };
    }

    const { count, rows } = await Review.findAndCountAll({
      where: businessWhere,
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "fullName", "email", "phoneNumber"],
        },
        {
          model: Business,
          as: "business",
          attributes: ["id", "name"],
        },
        {
          model: Booking,
          as: "booking",
          attributes: ["id", "bookingDate"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    });

    return apiResponse(res, 200, true, `${count} reviews found`, {
      reviews: rows.map((r) => ({
        id: r.id,
        reviewerName: r.user?.fullName || "Unknown",
        email: r.user?.email || "",
        phone: r.user?.phoneNumber || "",
        bookingId: `#${r.bookingId}`,
        rating: r.rating,
        reviewText: r.comment || "",
        businessName: r.business?.name || "",
        status: "Published",
        createdAt: r.createdAt,
      })),
      pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
    });
  } catch (error) {
    console.error("[Analytics] All reviews error:", error);
    return apiResponse(res, 500, false, "Failed to fetch reviews", null);
  }
};

// ─── 10. Platform Revenue (Super Admin) ───────────────────────
const getPlatformRevenue = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req.query);
    const { VendorPayouts } = require("../models");

    const [totalRevenue, totalFees, totalPayouts, pendingPayouts, byVendor] =
      await Promise.all([
        // Total revenue from completed payments
        PaymentTransaction.sum("amount", {
          where: {
            status: "completed",
            createdAt: { [Op.gte]: from, [Op.lt]: to },
          },
        }),
        // Total platform fees collected
        VendorPayouts.sum("platformFee", {
          where: { createdAt: { [Op.gte]: from, [Op.lt]: to } },
        }),
        // Total payouts to vendors
        VendorPayouts.sum("payoutAmount", {
          where: {
            status: "completed",
            createdAt: { [Op.gte]: from, [Op.lt]: to },
          },
        }),
        // Pending payouts
        VendorPayouts.sum("payoutAmount", {
          where: {
            status: { [Op.in]: ["scheduled", "hold"] },
          },
        }),
        // Revenue by vendor (top 10)
        VendorPayouts.findAll({
          where: { createdAt: { [Op.gte]: from, [Op.lt]: to } },
          attributes: [
            "vendorId",
            [fn("SUM", col("originalAmount")), "revenue"],
            [fn("SUM", col("platformFee")), "fees"],
            [fn("SUM", col("payoutAmount")), "payout"],
            [fn("COUNT", col("VendorPayouts.id")), "transactions"],
          ],
          include: [
            {
              model: User,
              as: "vendor",
              attributes: ["id", "fullName", "email", "vendorType"],
            },
          ],
          group: ["vendorId", "vendor.id"],
          order: [[fn("SUM", col("originalAmount")), "DESC"]],
          limit: 10,
          raw: false,
        }),
      ]);

    return apiResponse(res, 200, true, "Platform revenue", {
      totalRevenue: Number(totalRevenue) || 0,
      totalFees: Number(totalFees) || 0,
      totalPayouts: Number(totalPayouts) || 0,
      pendingPayouts: Number(pendingPayouts) || 0,
      byVendor: byVendor.map((v) => ({
        vendorId: v.vendorId,
        vendorName: v.vendor?.fullName || "Unknown",
        vendorEmail: v.vendor?.email || "",
        vendorType: v.vendor?.vendorType || "",
        revenue: Number(v.dataValues.revenue) || 0,
        fees: Number(v.dataValues.fees) || 0,
        payout: Number(v.dataValues.payout) || 0,
        transactions: parseInt(v.dataValues.transactions, 10) || 0,
      })),
    });
  } catch (error) {
    console.error("[Analytics] Platform revenue error:", error);
    return apiResponse(res, 500, false, "Failed to fetch platform revenue", null);
  }
};

// ─── 11. Vendor Performance (Super Admin) ─────────────────────
const getVendorPerformance = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req.query);

    // Get vendors with their booking and revenue stats
    const vendors = await User.findAll({
      where: { isVendor: true },
      attributes: ["id", "fullName", "email", "vendorType", "active", "createdAt"],
      include: [
        {
          model: Business,
          as: "businesses",
          attributes: ["id", "name"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    // Get booking counts per vendor
    const bookingCounts = await Booking.findAll({
      where: { createdAt: { [Op.gte]: from, [Op.lt]: to } },
      attributes: [
        [literal("unnest(\"vendorIds\")"), "vendorId"],
        [fn("COUNT", col("id")), "bookingCount"],
      ],
      group: [literal("unnest(\"vendorIds\")")],
      raw: true,
    });

    const bookingMap = {};
    bookingCounts.forEach((b) => {
      bookingMap[b.vendorId] = parseInt(b.bookingCount, 10);
    });

    // Get review averages per vendor's businesses
    const reviewAvgs = await Review.findAll({
      attributes: [
        [col("business.userId"), "vendorId"],
        [fn("AVG", col("rating")), "avgRating"],
        [fn("COUNT", col("Review.id")), "reviewCount"],
      ],
      include: [
        {
          model: Business,
          as: "business",
          attributes: [],
        },
      ],
      group: [col("business.userId")],
      raw: true,
    });

    const reviewMap = {};
    reviewAvgs.forEach((r) => {
      reviewMap[r.vendorId] = {
        avgRating: parseFloat(parseFloat(r.avgRating).toFixed(1)) || 0,
        reviewCount: parseInt(r.reviewCount, 10) || 0,
      };
    });

    const performance = vendors.map((v) => ({
      id: v.id,
      name: v.fullName,
      email: v.email,
      vendorType: v.vendorType,
      active: v.active,
      businessCount: v.businesses?.length || 0,
      bookingCount: bookingMap[v.id] || 0,
      avgRating: reviewMap[v.id]?.avgRating || 0,
      reviewCount: reviewMap[v.id]?.reviewCount || 0,
      joinedAt: v.createdAt,
    }));

    // Sort by booking count descending
    performance.sort((a, b) => b.bookingCount - a.bookingCount);

    return apiResponse(res, 200, true, "Vendor performance", {
      vendors: performance.slice(0, 20),
      total: vendors.length,
    });
  } catch (error) {
    console.error("[Analytics] Vendor performance error:", error);
    return apiResponse(res, 500, false, "Failed to fetch vendor performance", null);
  }
};

// ─── 12. Platform Overview (Super Admin) ──────────────────────
const getPlatformOverview = async (req, res) => {
  try {
    const { from, to } = parseDateRange(req.query);
    const prev = getPreviousPeriod(from, to);

    const [
      totalVendors,
      activeVendors,
      totalBusinesses,
      totalCustomers,
      totalBookings,
      prevVendors,
      prevBusinesses,
      prevCustomers,
      prevBookings,
    ] = await Promise.all([
      User.count({ where: { isVendor: true } }),
      User.count({ where: { isVendor: true, active: true } }),
      Business.count(),
      Booking.count({
        where: { createdAt: { [Op.gte]: from, [Op.lt]: to } },
        distinct: true,
        col: "customerEmail",
      }),
      Booking.count({
        where: { createdAt: { [Op.gte]: from, [Op.lt]: to } },
      }),
      // Previous period
      User.count({
        where: { isVendor: true, createdAt: { [Op.lt]: from } },
      }),
      Business.count({
        where: { createdAt: { [Op.lt]: from } },
      }),
      Booking.count({
        where: { createdAt: { [Op.gte]: prev.from, [Op.lt]: prev.to } },
        distinct: true,
        col: "customerEmail",
      }),
      Booking.count({
        where: { createdAt: { [Op.gte]: prev.from, [Op.lt]: prev.to } },
      }),
    ]);

    function calcDelta(current, previous) {
      if (!previous || previous === 0) return current > 0 ? 100 : 0;
      return parseFloat((((current - previous) / previous) * 100).toFixed(1));
    }

    return apiResponse(res, 200, true, "Platform overview", {
      totalVendors: { value: totalVendors, delta: calcDelta(totalVendors, prevVendors) },
      activeVendors: { value: activeVendors },
      totalBusinesses: { value: totalBusinesses, delta: calcDelta(totalBusinesses, prevBusinesses) },
      totalCustomers: { value: totalCustomers, delta: calcDelta(totalCustomers, prevCustomers) },
      totalBookings: { value: totalBookings, delta: calcDelta(totalBookings, prevBookings) },
    });
  } catch (error) {
    console.error("[Analytics] Platform overview error:", error);
    return apiResponse(res, 500, false, "Failed to fetch platform overview", null);
  }
};

module.exports = {
  getDashboardKpis,
  getBookingTrends,
  getBookingStatusDistribution,
  getRevenueTrends,
  getRecentBookings,
  getReviewSummary,
  getTodaysBookings,
  getCustomersList,
  getAllReviewsList,
  getPlatformRevenue,
  getVendorPerformance,
  getPlatformOverview,
};
