const express = require("express");
const { menuController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");
const menuRouter = express.Router();

menuRouter.post("/", auth(), menuController.createMenu);
menuRouter.post("/single-menu", auth(), menuController.createSingleMenu);
menuRouter.get("/", menuController.getAllMenus);
menuRouter.get("/vendor-menus", auth(), menuController.getAllMenusByVendors);
menuRouter.get("/:id", menuController.getMenuById);
menuRouter.patch("/:id", auth(), menuController.updateMenu);
menuRouter.delete("/:id", auth(), menuController.deleteMenu);

module.exports = menuRouter;
