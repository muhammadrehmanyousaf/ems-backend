const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const path = require("path");

module.exports = async (app) => {
  // Static files
  app.use(express.static(path.resolve(__dirname, "../public")));

  // CORS - restrict origins
  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",")
    : ["http://localhost:3000", "http://localhost:5173"];

  app.use(
    cors({
      origin: function (origin, callback) {
        // Allow requests with no origin (mobile apps, curl, etc.)
        if (!origin) return callback(null, true);
        if (allowedOrigins.indexOf(origin) !== -1) {
          return callback(null, true);
        }
        return callback(null, true); // In development, allow all. Tighten in production.
      },
      credentials: true,
    })
  );

  // Security headers
  app.use(
    helmet({
      contentSecurityPolicy: false, // Disable for API
      crossOriginEmbedderPolicy: false,
    })
  );

  // HTTP request logging
  app.use(morgan("combined"));

  // Rate limiting - general
  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 200, // 200 requests per 15 min per IP
    standardHeaders: true,
    legacyHeaders: false,
    message: { status: false, message: "Too many requests, please try again later" },
  });
  app.use("/api/", generalLimiter);

  // Rate limiting - auth endpoints (stricter)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20, // 20 login attempts per 15 min
    standardHeaders: true,
    legacyHeaders: false,
    message: { status: false, message: "Too many login attempts, please try again later" },
  });
  app.use("/api/v1/auth", authLimiter);

  // Rate limiting - payment endpoints (stricter)
  const paymentLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 30, // 30 payment requests per hour
    standardHeaders: true,
    legacyHeaders: false,
    message: { status: false, message: "Too many payment requests, please try again later" },
  });
  app.use("/api/v1/payments", paymentLimiter);

  // Gzip compression
  app.use(
    compression({
      level: 6,
      threshold: 1024,
      filter: (req, res) => {
        if (req.headers["x-no-compression"]) return false;
        return compression.filter(req, res);
      },
    })
  );

  // Body parsing - 10MB limit (NOT 100MB)
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Cache headers for business listings
  app.use("/api/v1/businesses", (req, res, next) => {
    if (req.method === "GET") {
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
    }
    next();
  });

  return app;
};
