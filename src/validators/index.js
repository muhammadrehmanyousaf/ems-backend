const authValidator = require("./authValidator");
const roleValidator = require("./roleValidator");
const permissionValidator = require("./permissionValidator");
const vendorValidator = require("./vendorValidator");
const bookingValidator = require("./bookingValidator");
const reviewValidator = require("./reviewValidator");
const offlineCustomerValidator = require("./offlineCustomerValidator");
const businessValidator = require("./businessValidator");
const bankDetailValidator = require("./bankDetailValidator");
const validations = require("./validations");

module.exports = {
  authValidator,
  roleValidator,
  permissionValidator,
  vendorValidator,
  bookingValidator,
  reviewValidator,
  offlineCustomerValidator,
  businessValidator,
  bankDetailValidator,
  validations,
};
