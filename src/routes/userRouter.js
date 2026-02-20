const express = require("express");
const { userController } = require("../controllers");
const { vendorValidator, validations } = require("../validators");
const auth = require("../middlewares/authMiddleware");
const userRouter = express.Router();

userRouter.get("/", auth(), userController.getUsers);
userRouter.get("/:id", auth(), userController.getUserById);
userRouter.patch("/", auth(), userController.updateUser);
userRouter.patch(
  "/vendor-profile-update",
  auth(),
  userController.changeVendorProfileStatus
);

userRouter.post("/", auth(), userController.createUser);
userRouter.patch("/change-status", auth(), userController.changeUserStatus);
userRouter.delete("/", auth(), userController.deleteUser);

module.exports = userRouter;
