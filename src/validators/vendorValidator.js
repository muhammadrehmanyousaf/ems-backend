const { body, query } = require("express-validator");

const vendorTypes = [
  "Photographer",
  "Decorator",
  "Henna artist",
  "Makeup artist",
  "Wedding venue",
  "Car rental",
  "Catering",
  "Bridal wearing",
  "Wedding Invitations and Stationery",
];

// create business with vendor validation
const createUserBusinessValidations = () => {
  return [
    // General Validations
    body("fullName").notEmpty().withMessage("Full name is required"),
    body("email").notEmpty().isEmail().withMessage("Invalid email format"),
    body("phoneNumber").notEmpty().withMessage("Phone number is required"),
    body("password")
      .notEmpty()
      .withMessage("Password is required")
      .isLength({ min: 8 })
      .withMessage("Minimum 8 characters password is required"),
    body("isVendor").isBoolean().withMessage("isVendor must be a boolean"),
    body("vendorType")
      .if(body("isVendor").equals("true"))
      .notEmpty()
      .withMessage("vendorType is required")
      .isIn(vendorTypes)
      .withMessage("Invalid vendorType"),

    // Business Validations for Vendors
    body("business").custom((value, { req }) => {
      if (req.body.isVendor) {
        const errors = [];

        switch (req.body.vendorType) {
          case "Photographer":
            if (!req.body.images || req.body.images.length === 0) {
              errors.push("Photographers must upload at least one image");
            }
            if (!req.body.expertise || req.body.expertise.length === 0) {
              errors.push("Expertise is required for photographers");
            }
            break;

          case "Decorator":
            if (!req.body.amenities || req.body.amenities.length === 0) {
              errors.push("Amenities are required for decorators");
            }
            break;

          case "Wedding venue":
            if (!req.body.maxCapacity || req.body.maxCapacity < 10) {
              errors.push(
                "Max capacity must be at least 10 for wedding venues"
              );
            }
            if (!req.body.minCapacity || req.body.minCapacity < 1) {
              errors.push("Min capacity must be at least 1 for wedding venues");
            }
            if (typeof req.body.parking !== "boolean") {
              errors.push("Parking information is required for wedding venues");
            }
            break;

          case "Car rental":
            if (
              !req.body.carParkingCapacity ||
              req.body.carParkingCapacity < 1
            ) {
              errors.push("Car rental must specify parking capacity");
            }
            break;

          case "Catering":
            if (typeof req.body.provideFoodTesting !== "boolean") {
              errors.push(
                "Food testing information must be provided for catering services"
              );
            }
            break;

          default:
            break;
        }

        if (errors.length > 0) {
          throw new Error(errors.join(", "));
        }
      }
      return true;
    }),

    // Optional Fields Validation
    body("name").notEmpty().optional().withMessage("name is required"),
    body("bookingEmail")
      .optional()
      .isEmail()
      .withMessage("Invalid booking email"),
    body("website").optional().isURL().withMessage("Invalid website URL"),
    body("officeGoogleLink")
      .optional()
      .isURL()
      .withMessage("Invalid Google Maps link"),
    body("brandLogo").optional().isURL().withMessage("Invalid brand logo URL"),
    body("socialLinks.facebook")
      .optional()
      .isURL()
      .withMessage("Invalid Facebook URL"),
    body("socialLinks.instagram")
      .optional()
      .isURL()
      .withMessage("Invalid Instagram URL"),
    body("primaryContactNumber")
      .optional()
      .notEmpty()
      .withMessage("Primary contact number is required"),
    body("secondaryContactNumber")
      .optional()
      .notEmpty()
      .withMessage("Secondary contact number is required"),
    body("roleIds").isArray().withMessage("RoleIds must be an array"),
    body("staff").isArray().withMessage("Staff must be an array"),
    body("minimumPrice")
      .isFloat({ min: 0 })
      .withMessage("Minimum price must be a positive number"),
    body("starterPrice")
      .isFloat({ min: 0 })
      .withMessage("Starter price must be a positive number"),
    body("downPayment")
      .optional()
      .isFloat({ min: 0, max: 100 })
      .withMessage("Down payment must be between 0 and 100"),
    body("services")
      .optional()
      .notEmpty()
      .withMessage("Services cannot be empty"),
    body("subBusinessType")
      .optional()
      .notEmpty()
      .withMessage("Sub-business type cannot be empty"),
    body("cityCovered").isArray().withMessage("City covered must be an array"),
    body("travelToClientHome")
      .isBoolean()
      .withMessage("Travel to client home must be a boolean"),
    body("serviceProvided")
      .isArray()
      .withMessage("Service provided must be an array"),
    body("packages").isArray().withMessage("Packages must be an array"),
    body("provideDecorationItem")
      .isBoolean()
      .withMessage("Provide Decoration Item must be a boolean"),
    body("provideFoodTesting")
      .isBoolean()
      .withMessage("Provide Food Testing must be a boolean"),
    body("provideSoundSystem")
      .isBoolean()
      .withMessage("Provide Sound System must be a boolean"),
    body("provideSeatingArrangement")
      .isBoolean()
      .withMessage("Provide Seating Arrangement must be a boolean"),
    body("provideWaiter")
      .isBoolean()
      .withMessage("Provide Waiter must be a boolean"),
    body("providePlate")
      .isBoolean()
      .withMessage("Provide Plate must be a boolean"),
  ];
};

// update business validation
const updateBusinessValidations = () => {
  return [
    query("id").notEmpty().withMessage("Business ID is required"),
    body("city").optional().notEmpty().withMessage("City cannot be empty"),
    body("subArea")
      .optional()
      .notEmpty()
      .withMessage("Sub Area cannot be empty"),
    body("staff").optional().isArray().withMessage("Staff must be an array"),
    body("minimumPrice")
      .optional()
      .isFloat({ min: 0 })
      .withMessage("Minimum price must be a positive number"),
    body("starterPrice")
      .optional()
      .isFloat({ min: 0 })
      .withMessage("Starter price must be a positive number"),
    body("downPayment")
      .optional()
      .isFloat({ min: 0, max: 100 })
      .withMessage("Down payment must be between 0 and 100"),
    body("services")
      .optional()
      .isArray()
      .withMessage("Services must be an array"),
    body("subBusinessType")
      .optional()
      .notEmpty()
      .withMessage("Sub-business type cannot be empty"),
    body("cityCovered")
      .optional()
      .isArray()
      .withMessage("City covered must be an array"),
    body("travelToClientHome")
      .optional()
      .isBoolean()
      .withMessage("Travel to client home must be a boolean"),
    body("serviceProvided")
      .optional()
      .isArray()
      .withMessage("Service provided must be an array"),
    body("packages")
      .optional()
      .isArray()
      .withMessage("Packages must be an array"),
    body("provideDecorationItem")
      .optional()
      .isBoolean()
      .withMessage("Provide Decoration Item must be a boolean"),
    body("provideFoodTesting")
      .optional()
      .isBoolean()
      .withMessage("Provide Food Testing must be a boolean"),
    body("provideSoundSystem")
      .optional()
      .isBoolean()
      .withMessage("Provide Sound System must be a boolean"),
    body("provideSeatingArrangement")
      .optional()
      .isBoolean()
      .withMessage("Provide Seating Arrangement must be a boolean"),
    body("provideWaiter")
      .optional()
      .isBoolean()
      .withMessage("Provide Waiter must be a boolean"),
    body("providePlate")
      .optional()
      .isBoolean()
      .withMessage("Provide Plate must be a boolean"),
  ];
};

module.exports = {
  createUserBusinessValidations,
  updateBusinessValidations,
};
