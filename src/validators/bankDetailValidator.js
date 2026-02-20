const { body, param } = require("express-validator");

const addBankDetailsValidations = () => [
  body("bankName")
    .notEmpty()
    .withMessage("Bank name is required")
    .isString()
    .withMessage("Bank name must be a string")
    .trim(),
  body("accountNumber")
    .notEmpty()
    .withMessage("Account number is required")
    .isString()
    .withMessage("Account number must be a string")
    .isLength({ min: 8, max: 30 })
    .withMessage("Account number must be between 8 and 30 characters")
    .trim(),
  body("accountHolderName")
    .notEmpty()
    .withMessage("Account holder name is required")
    .isString()
    .withMessage("Account holder name must be a string")
    .trim(),
];

const updateBankDetailsValidations = () => [
  param("id")
    .notEmpty()
    .withMessage("Bank detail ID is required")
    .isInt()
    .withMessage("Bank detail ID must be an integer"),
  body("bankName")
    .optional()
    .isString()
    .withMessage("Bank name must be a string")
    .trim(),
  body("accountNumber")
    .optional()
    .isString()
    .withMessage("Account number must be a string")
    .isLength({ min: 8, max: 30 })
    .withMessage("Account number must be between 8 and 30 characters")
    .trim(),
  body("accountHolderName")
    .optional()
    .isString()
    .withMessage("Account holder name must be a string")
    .trim(),
];

module.exports = {
  addBankDetailsValidations,
  updateBankDetailsValidations,
};
