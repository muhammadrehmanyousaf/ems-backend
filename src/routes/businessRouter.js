const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { businessController } = require("../controllers");
const auth = require("../middlewares/authMiddleware");

const { vendorValidator, validations } = require("../validators");
const {
  uploadProfilePictureMiddleware,
  isUserExists,
} = require("../middlewares/uploadMedia");
const { createBusinessValidator } = require("../validators/businessValidator");
const optionalAuth = require("../middlewares/optionalAuthMiddleware");
const businessRouter = express.Router();

// Multer config for business image uploads
const businessImageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dest = path.resolve(__dirname, "../../public/uploads/businesses");
    fs.mkdirSync(dest, { recursive: true });
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    const name = `biz-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, name);
  },
});
const uploadBusinessImages = multer({
  storage: businessImageStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed"), false);
  },
}).array("images", 20);

businessRouter.post(
  "/",
  auth(),
  createBusinessValidator(),
  validations,
  businessController.createBusiness
);
businessRouter.post(
  "/upload-images",
  uploadBusinessImages,
  businessController.uploadBusinessImages
);
businessRouter.post(
  "/create-business-with-vendor",
  // vendorValidator.createUserBusinessValidations(),
  // validations,
  businessController.createBusinessWithVendor
);
businessRouter.get("/", optionalAuth(), businessController.getBusinesses);
businessRouter.get(
  "/user-business",
  auth(),
  businessController.getUserBusinesses
);

// Define the static route for vendor type filtering before the parameterized route
businessRouter.get(
  "/businesses-by-vendor",
  optionalAuth(),
  businessController.getBusinessesByVendorType
);

// Now define the parameterized route; this will only match if the URL doesn't match any of the above
businessRouter.get(
  "/:id",
  optionalAuth(),
  businessController.getUserBusinessesById
);

businessRouter.patch(
  "/user-business/:id",
  auth(),
  // vendorValidator.updateBusinessValidations(),
  businessController.updateBusiness
);

businessRouter.delete("/:id", auth(), businessController.deleteBusiness);

module.exports = businessRouter;
