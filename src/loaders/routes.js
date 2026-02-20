const {
  authRouter,
  permissionRouter,
  roleRouter,
  userRouter,
  vendorRouter,
  businessRouter,
  bookingRouter,
  packageRouter,
  menuRouter,
  offlinecustomerRouter,
  paymentRouter,
  favoriteRoutes,
  reviewRouter,
  bankDetailRouter,
  notificationRouter,
  chatRouter,
  analyticsRouter,
} = require("../routes");

module.exports = async (app) => {
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/permissions", permissionRouter);
  app.use("/api/v1/roles", roleRouter);
  app.use("/api/v1/users", userRouter);
  app.use("/api/v1/vendors", vendorRouter);
  app.use("/api/v1/businesses", businessRouter);
  app.use("/api/v1/bookings", bookingRouter);
  app.use("/api/v1/packages", packageRouter);
  app.use("/api/v1/menus", menuRouter);
  app.use("/api/v1/offlineCustomers", offlinecustomerRouter);
  app.use("/api/v1/payments", paymentRouter);
  app.use("/api/v1/favorites", favoriteRoutes);
  app.use("/api/v1/reviews", reviewRouter);
  app.use("/api/v1/banks", bankDetailRouter);
  app.use("/api/v1/notifications", notificationRouter);
  app.use("/api/v1/chat", chatRouter);
  app.use("/api/v1/analytics", analyticsRouter);
  app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.use("/", (req, res) => {
    res.status(200).json({ message: "Event Planner API is running" });
  });

  return app;
};
