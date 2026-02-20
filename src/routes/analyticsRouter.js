const express = require("express");
const analyticsController = require("../controllers/analyticsController");
const auth = require("../middlewares/authMiddleware");
const superAdminMiddleware = require("../middlewares/superAdminMiddleware");
const analyticsRouter = express.Router();

// All endpoints require authentication
analyticsRouter.get("/kpis", auth(), analyticsController.getDashboardKpis);
analyticsRouter.get("/booking-trends", auth(), analyticsController.getBookingTrends);
analyticsRouter.get("/booking-status", auth(), analyticsController.getBookingStatusDistribution);
analyticsRouter.get("/revenue-trends", auth(), analyticsController.getRevenueTrends);
analyticsRouter.get("/recent-bookings", auth(), analyticsController.getRecentBookings);
analyticsRouter.get("/review-summary", auth(), analyticsController.getReviewSummary);
analyticsRouter.get("/todays-bookings", auth(), analyticsController.getTodaysBookings);
analyticsRouter.get("/customers", auth(), analyticsController.getCustomersList);
analyticsRouter.get("/reviews", auth(), analyticsController.getAllReviewsList);

// Super admin analytics
analyticsRouter.get("/platform-revenue", auth(), superAdminMiddleware(), analyticsController.getPlatformRevenue);
analyticsRouter.get("/vendor-performance", auth(), superAdminMiddleware(), analyticsController.getVendorPerformance);
analyticsRouter.get("/platform-overview", auth(), superAdminMiddleware(), analyticsController.getPlatformOverview);

module.exports = analyticsRouter;
