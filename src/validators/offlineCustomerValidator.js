// const { body, validationResult } = require('express-validator');

// // 👉 Validator array
// exports.createOfflineCustomerValidator = [
//   body('name')
//     .notEmpty()
//     .withMessage('Name is required'),

//   body('phoneno')
//     .notEmpty()
//     .withMessage('Phone number is required')
//     .isMobilePhone()
//     .withMessage('Phone number must be valid'),

//   body('email')
//     .optional()
//     .isEmail()
//     .withMessage('Email must be valid'),

//   body('adress')
//     .notEmpty()
//     .withMessage('Address is required'),
// ];

// // 👉 Reusable middleware for handling validation result
// exports.validate = (req, res, next) => {
//   const errors = validationResult(req);
//   if (!errors.isEmpty()) {
//     return res.status(400).json({ errors: errors.array() });
//   }
//   next();
// };

const { body } = require('express-validator');
const { offlineCustomer } = require('../models');

// 👉 Validator array
const createOfflineCustomerValidator = () => {
  return [
    body('name')
      .notEmpty()
      .withMessage('Name is required'),

    body('phoneno')
      .notEmpty()
      .withMessage('Phone number is required')
      .isMobilePhone()
      .withMessage('Invalid phone number')
      .custom(async (value) => {
        const existing = await offlineCustomer.findOne({ where: { phoneno: value } });
        if (existing) {
          throw new Error("Phone number already exists");
        }
        return true;
      }),

    body('email')
      .optional()
      .isEmail()
      .withMessage('Invalid email')
      .custom(async (value) => {
        const existing = await offlineCustomer.findOne({ where: { email: value } });
        if (existing) {
          throw new Error("Email already exists");
        }
        return true;
      }),

    body('address')
      .notEmpty()
      .withMessage('Address is required')
  ];
}

module.exports = {
  createOfflineCustomerValidator,
};