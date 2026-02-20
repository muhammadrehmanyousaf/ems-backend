module.exports = (req, res, next) => {
  if (!req.user?.isVendor) {
    return res.status(403).json({
      status: false,
      message: "Access denied. Only vendors can access this route.",
    });
  }
  next();
};