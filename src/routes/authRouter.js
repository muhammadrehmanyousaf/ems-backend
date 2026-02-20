const express = require("express");
const { authController } = require("../controllers");
const { authValidator, validations } = require("../validators");
const authRouter = express.Router();

authRouter.post(
  "/login",
  authValidator.loginValidations(),
  validations,
  authController.login
);

authRouter.post(
  "/signup",
  authValidator.createUserValidations(),
  validations,
  authController.createEmployee
);

// Password reset routes (no auth required)
authRouter.post("/forgot-password", authController.forgotPassword);
authRouter.post("/reset-password", authController.resetPassword);

module.exports = authRouter;
