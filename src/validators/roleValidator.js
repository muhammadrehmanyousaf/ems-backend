const { body, query, param } = require("express-validator");

const createRoleValidations = () => {
  return [body("name", "name is required").notEmpty()];
};

const updateRoleValidations = () => {
  return [
    body("name", "name is required").notEmpty(),
    query("id", "role id is required").notEmpty(),
  ];
};

const getRoleDetailsValidations = () => {
  return [param("id", "id is required").notEmpty()];
};

const userToRolesValidations = () => {
  return [
    body("data", "data is required, it must be array of objects")
      .notEmpty()
      .isArray(),
  ];
};

const roleIdRequiredValidations = () => {
  return [query("roleId", "roleId is required").notEmpty()];
};

const getUsersWithRolesValidations = () => {
  return [
    query(
      "userIds",
      "userIds required, it must comma separated string of ids"
    ).notEmpty(),
  ];
};

module.exports = {
  createRoleValidations,
  updateRoleValidations,
  userToRolesValidations,
  getRoleDetailsValidations,
  roleIdRequiredValidations,
  getUsersWithRolesValidations,
};
