const authRouter = require("./authRouter");
const bookingRouter = require("./bookingRouter");
const businessRouter = require("./businessRouter");
const permissionRouter = require("./permissionRouter");
const roleRouter = require("./roleRouter");
const userRouter = require("./userRouter");
const vendorRouter = require("./vendorRouter");
const packageRouter = require("./packageRouter");
const menuRouter = require("./menuRouter");
const offlinecustomerRouter = require("./offlinecustomerRouter");
const paymentRouter = require("./paymentRouter");
const favoriteRoutes = require("./favoriteRoutes");
const reviewRouter = require("./reviewRouter");
const bankDetailRouter = require("./bankDetailRouter");
const notificationRouter = require("./notificationRouter");
const chatRouter = require("./chatRouter");
const analyticsRouter = require("./analyticsRouter");

module.exports = {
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
};
