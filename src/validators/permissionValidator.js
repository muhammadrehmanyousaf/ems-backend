const { body, param } = require('express-validator');


const getPermissionDetailsValidations = () => {
  return [
    param('id', 'id is required').notEmpty(),
  ];
};

const permissionToRoleValidations = () => {
  return [
    body('data', 'data is required, it must be array of objects').notEmpty().isArray(),
  ];
};

module.exports = {
  permissionToRoleValidations,
  getPermissionDetailsValidations
};
