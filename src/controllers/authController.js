const { apiResponse, sendEmail } = require("../utils");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const { User, UserRoleMap, Role, RolePermissionMap } = require("../models");
const { welcomeEmail, vendorWelcomeEmail, passwordResetEmail } = require("../templates/emailTemplates");
const NotificationService = require("../services/notificationService");

const db = require("../models");
const { Op } = require("sequelize");
const sequelize = db.sequelize;

// Login controller
const login = async (req, res) => {
  try {
    let { email, password } = req.body;
    const authenticateRes = await User.authenticate(email, password);

    if (!authenticateRes.status) {
      return apiResponse(res, 404, false, authenticateRes.message, null);
    }
    let user = authenticateRes.data;

    if (user.active != true) {
      return apiResponse(res, 400, false, `Please get your account activated`, null);
    }
    // TODO: Re-enable approval check later
    // if (user.isVendor && user.reviewProfile != true) {
    //   return apiResponse(
    //     res, 400, false,
    //     `Your profile is under reviewed and It will be activated after admin approval.Thank you for your patience`,
    //     null
    //   );
    // }

    let userRoleMap = await UserRoleMap.findAll({
      where: { userId: user.id },
      attributes: ["roleId"],
      raw: true,
    });

    let roleIds = userRoleMap.map((el) => el.roleId);

    let roles = await Role.findAll({
      where: { id: roleIds },
    });

    if (roles.length < 1) {
      return apiResponse(res, 404, false, "You don't have any role associated with your account", null);
    }
    if (roles.find((el) => el.name == "super admin")) {
      user.dataValues.isSuperAdmin = true;
    }

    user.dataValues.roles = roles;

    const rolePermissionMap = await RolePermissionMap.findOne({
      where: { roleId: roleIds },
      attributes: ["id"],
    });

    if (!rolePermissionMap) {
      return apiResponse(res, 401, false, "This user does not have permissions to login", null);
    }

    const token = user.generateToken();
    user.password = undefined;

    return apiResponse(res, 200, true, "Login successful", { user, token });
  } catch (error) {
    return apiResponse(res, 400, false, error.message ? error.message : `Something went wrong`, null);
  }
};

const createEmployee = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    let {
      fullName,
      email,
      phoneNumber,
      password,
      isVendor,
      vendorType,
      roleIds = [],
    } = req.body;

    let user = await User.findOne({
      where: { email },
      attributes: ["id"],
    });

    if (user) {
      await transaction.rollback();
      return apiResponse(res, 400, false, `User Already exists with Same email`, null);
    }

    password = await bcrypt.hash(password, 10);

    user = await User.create(
      {
        fullName,
        email,
        phoneNumber,
        password,
        active: true,
        isVendor,
        vendorType,
      },
      { transaction }
    );
    for (let i = 0; i < roleIds?.length; i++) {
      let roleId = roleIds[i];

      let role = await Role.findOne({
        where: {
          id: roleId,
          name: { [Op.ne]: "super admin" },
        },
      });

      if (!role) {
        await transaction.rollback();
        return apiResponse(res, 400, false, `Invalid group id`, null);
      }

      await UserRoleMap.create(
        {
          userId: user.id,
          roleId,
          type: user.isVendor === true ? "vendor" : "user",
        },
        { transaction }
      );
    }

    await transaction.commit();

    // Send welcome email (non-blocking)
    try {
      const emailData = isVendor
        ? vendorWelcomeEmail({ fullName, vendorType })
        : welcomeEmail({ fullName });
      await sendEmail({ email, ...emailData });
    } catch (emailErr) {
      console.error("[Auth] Welcome email failed:", emailErr.message);
    }

    // Welcome notification (non-blocking)
    NotificationService.system
      .welcome({ userId: user.id, userName: fullName })
      .catch(() => {});

    return apiResponse(res, 200, true, `User Created Successfully`, user);
  } catch (error) {
    await transaction.rollback();
    return apiResponse(res, 400, false, error.message ? error.message : `Something went wrong`, null);
  }
};

// Forgot Password — sends a reset link via email
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return apiResponse(res, 400, false, "Email is required", null);
    }

    const user = await User.scope("withSecretColumns").findOne({
      where: { email: email.trim().toLowerCase() },
    });

    // Always return success to prevent email enumeration
    if (!user) {
      return apiResponse(res, 200, true, "If an account exists with this email, a reset link has been sent", null);
    }

    // Generate random reset token
    const resetToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto.createHash("sha256").update(resetToken).digest("hex");

    // Save hashed token and expiry (15 minutes)
    user.passwordResetToken = hashedToken;
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    // Send password reset email
    const emailData = passwordResetEmail({
      fullName: user.fullName,
      resetToken: resetToken, // Send unhashed token in URL
    });
    await sendEmail({ email: user.email, ...emailData });

    return apiResponse(res, 200, true, "If an account exists with this email, a reset link has been sent", null);
  } catch (error) {
    console.error("[Auth] Forgot password error:", error);
    return apiResponse(res, 500, false, "Something went wrong. Please try again later.", null);
  }
};

// Reset Password — validates token and sets new password
const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return apiResponse(res, 400, false, "Token and new password are required", null);
    }

    if (password.length < 8) {
      return apiResponse(res, 400, false, "Password must be at least 8 characters", null);
    }

    // Hash the provided token to compare with stored hash
    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.scope("withSecretColumns").findOne({
      where: {
        passwordResetToken: hashedToken,
        passwordResetExpires: { [Op.gt]: new Date() }, // Token must not be expired
      },
    });

    if (!user) {
      return apiResponse(res, 400, false, "Invalid or expired reset token. Please request a new one.", null);
    }

    // Update password and clear reset fields
    user.password = await bcrypt.hash(password, 10);
    user.passwordResetToken = null;
    user.passwordResetExpires = null;
    await user.save();

    return apiResponse(res, 200, true, "Password reset successful. You can now login with your new password.", null);
  } catch (error) {
    console.error("[Auth] Reset password error:", error);
    return apiResponse(res, 500, false, "Something went wrong. Please try again later.", null);
  }
};

module.exports = {
  login,
  createEmployee,
  forgotPassword,
  resetPassword,
};
