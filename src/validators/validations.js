const { validationResult } = require("express-validator");
const { apiResponse } = require("../utils");

const validationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }
  const extractedErrors = [];
  errors.array().map((err) => extractedErrors.push(err.msg));

  return apiResponse(res, 400, false, extractedErrors[0], null);
};

module.exports = validationErrors;
