const { body } = require("express-validator");

const loginValidations = () => {
  return [
        body('email')
      .notEmpty()
      .withMessage('Email is required')
      .isEmail()
      .withMessage('Invalid email format'),
    
    body("password", "Minimum 8 characters password is required").isLength({
      min: 8,
    }),
  ];
};

const createUserValidations = () => {
  return [
    body("fullName", "fullName is required").notEmpty(),
    body("email", "email is required").notEmpty(),
    body("password", "password is required").notEmpty(),
    body("password", "Minimum 8 characters password is required").isLength({
      min: 8,
    }),
    body("isVendor").custom((value, { req }) => {
      if (value) {
        if (!req.body.vendorType) {
          throw new Error("Vendor Type is required");
        }
        if (typeof req.body.vendorType !== "string") {
          throw new Error("Vendor Type must be a string");
        }
      }
      return true;
    }),
    body("phoneNumber", "phoneNumber is required").notEmpty(),
  ];
};

module.exports = {
  loginValidations,
  createUserValidations,
};
