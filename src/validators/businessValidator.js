const { body } = require('express-validator');
const { Business } = require('../models');

// 👉 Validator array
const createBusinessValidator = () => {
  return [
    body('name')
      .notEmpty()
      .withMessage('Business name is required')
      .custom(async (value) => {
        const existing = await Business.findOne({ where: { name: value } });
        if (existing) {
          throw new Error("Business name already exists");
        }
        return true;
      }),

    body('city')
      .notEmpty()
      .withMessage('City is required'),

    body('minimumPrice')
      .optional()
      .isFloat({ min: 1 })
      .withMessage('Minimum price must be a positive number'),

    body('downPaymentType')
      .optional()
      .isIn(['Percentage', 'Fixed Amount'])
      .withMessage('Invalid down payment type'),

    body('downPayment')
      .optional()
      .isFloat({ min: 1 })
      .withMessage('Down payment must be a positive number'),

    body('starterPrice')
      .optional()
      .isFloat({ min: 1 })
      .withMessage('Starter price must be a positive number'),

    body('images')
      .optional()
      .isArray()
      .withMessage('Images must be an array')
      .custom((value) => {
        if (!value.every(url => /^https?:\/\/.+/.test(url))) {
          throw new Error('All image URLs must be valid');
        }
        return true;
      }),

    body('maxCapacity')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Max capacity must be at least 1'),

    body('minCapacity')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Min capacity must be at least 1'),
  ];
};

module.exports = {
  createBusinessValidator,
};
