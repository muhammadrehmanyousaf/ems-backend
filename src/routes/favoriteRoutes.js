// routes/favoriteRoutes.js
const express = require("express");
const router = express.Router();
const { favoriteController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");

router.get("/", auth(), favoriteController.getAllFavorites);
router.post("/", auth(), favoriteController.createFavorite);
router.delete("/:id", auth(), favoriteController.deleteFavorite);

module.exports = router;
