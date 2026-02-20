"use strict";
let rolePermissions = [];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      // ✅ First, create RolePermissionMaps table
      await queryInterface.createTable(
        "RolePermissionMaps",
        {
          id: {
            allowNull: false,
            autoIncrement: true,
            primaryKey: true,
            type: Sequelize.INTEGER,
          },
          permissionId: {
            type: Sequelize.INTEGER,
            onDelete: "CASCADE",
            references: {
              model: "Permissions",
              key: "id",
              as: "permissionId",
            },
          },
          roleId: {
            type: Sequelize.INTEGER,
            onDelete: "CASCADE",
            references: {
              model: "Roles",
              key: "id",
              as: "roleId",
            },
          },
          createdAt: {
            allowNull: false,
            type: Sequelize.DATE,
          },
          updatedAt: {
            allowNull: false,
            type: Sequelize.DATE,
          },
        },
        { transaction }
      );

      // ✅ Now, fetch permissions
      const permissions = await queryInterface.sequelize.query(
        'SELECT id, name FROM "Permissions"', // Ensure correct table name
        { type: queryInterface.sequelize.QueryTypes.SELECT }
      );

      // ✅ Process permissions
      for (let i = 0; i < permissions.length; i++) {
        rolePermissions.push({
          roleId: 1,
          permissionId: permissions[i].id, // Use actual permission ID
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        if (permissions[i].name.includes("show")) {
          rolePermissions.push({
            roleId: 3,
            permissionId: permissions[i].id, // Use actual permission ID
            createdAt: new Date(),
            updatedAt: new Date(),
          });

          rolePermissions.push({
            roleId: 2,
            permissionId: permissions[i].id, // Use actual permission ID
            createdAt: new Date(),
            updatedAt: new Date(),
          });

        }

      }

      // ✅ Insert role-permission mappings
      if (rolePermissions.length > 0) {
        await queryInterface.bulkInsert("RolePermissionMaps", rolePermissions, {
          transaction,
        });
      }

      await transaction.commit();
      return Promise.resolve();
    } catch (e) {
      await transaction.rollback();
      return Promise.reject(e);
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("RolePermissionMaps");
  },
};
