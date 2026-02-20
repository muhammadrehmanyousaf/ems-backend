// middlewares/optionalAuthMiddleware.js
const jwt = require("jsonwebtoken");
const { User } = require("../models");

const optionalAuth = () => {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;

      // If no auth header, continue without user
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        req.user = null;
        return next();
      }

      const token = authHeader.substring(7); // Remove 'Bearer ' prefix

      if (!token) {
        req.user = null;
        return next();
      }

      try {
        // Verify the token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Find the user
        const user = await User.findByPk(decoded.userId);

        if (user) {
          req.user = user;
        } else {
          req.user = null;
        }

        next();
      } catch (jwtError) {
        // Invalid token, but don't fail - just continue without user
        req.user = null;
        next();
      }
    } catch (error) {
      // Any other error, continue without user
      req.user = null;
      next();
    }
  };
};

module.exports = optionalAuth;
