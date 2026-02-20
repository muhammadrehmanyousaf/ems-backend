const express = require("express");
const loaders = require("./src/loaders");
const dotenv = require("dotenv");
const os = require("os");

dotenv.config();

// Validate required environment variables
const requiredEnvVars = ["PORT", "DATABASE_URL", "JWT_SECRET"];
for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    console.error(`FATAL: Missing required environment variable: ${envVar}`);
    process.exit(1);
  }
}

const app = express();

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const key in interfaces) {
    for (const iface of interfaces[key]) {
      if (!iface.internal && iface.family === "IPv4") {
        return iface.address;
      }
    }
  }
  return "localhost";
}

loaders(app);

// Global error handler - must be after all routes
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);
  console.error(err.stack);
  res.status(err.status || 500).json({
    status: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : err.message || "Internal server error",
    data: null,
  });
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
  const ip = getLocalIP();
  console.log(`Server is running at http://${ip}:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
});

// Initialize Socket.io on the same HTTP server
const { initSocket } = require("./src/socket");
initSocket(server);

// Cleanup expired date holds every 2 minutes
const { DateHold } = require("./src/models");
const { Op } = require("sequelize");
setInterval(async () => {
  try {
    await DateHold.update(
      { status: "expired" },
      { where: { expiresAt: { [Op.lt]: new Date() }, status: "active" } }
    );
  } catch (err) {
    // silently ignore cleanup errors
  }
}, 2 * 60 * 1000);

server.setTimeout(30000);

// Graceful shutdown
const gracefulShutdown = (signal) => {
  console.log(`\n${signal} received. Starting graceful shutdown...`);
  server.close(() => {
    console.log("HTTP server closed");
    const db = require("./src/models");
    db.sequelize
      .close()
      .then(() => {
        console.log("Database connection closed");
        process.exit(0);
      })
      .catch((err) => {
        console.error("Error closing database:", err);
        process.exit(1);
      });
  });

  // Force shutdown after 10 seconds
  setTimeout(() => {
    console.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10000);
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Catch unhandled rejections and exceptions
process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
  gracefulShutdown("uncaughtException");
});
