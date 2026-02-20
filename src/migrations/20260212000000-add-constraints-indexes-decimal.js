'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // =========================================================================
    // 1. FOREIGN KEY CONSTRAINTS
    // =========================================================================
    const foreignKeys = [
      {
        table: 'Packages',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_packages_businessId',
      },
      {
        table: 'Menus',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_menus_businessId',
      },
      {
        table: 'Favorites',
        column: 'userId',
        refTable: 'Users',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_favorites_userId',
      },
      {
        table: 'Favorites',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_favorites_businessId',
      },
      {
        table: 'Reviews',
        column: 'userId',
        refTable: 'Users',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_reviews_userId',
      },
      {
        table: 'Reviews',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_reviews_businessId',
      },
      {
        table: 'Reviews',
        column: 'bookingId',
        refTable: 'Bookings',
        refColumn: 'id',
        onDelete: 'SET NULL',
        name: 'fk_reviews_bookingId',
      },
      {
        table: 'BookingBusinesses',
        column: 'bookingId',
        refTable: 'Bookings',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_bookingbusinesses_bookingId',
      },
      {
        table: 'BookingBusinesses',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_bookingbusinesses_businessId',
      },
      {
        table: 'BookingDetails',
        column: 'bookingId',
        refTable: 'Bookings',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_bookingdetails_bookingId',
      },
      {
        table: 'BookingDetails',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_bookingdetails_businessId',
      },
      {
        table: 'VendorBankDetails',
        column: 'userId',
        refTable: 'Users',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_vendorbankdetails_userId',
      },
      {
        table: 'VendorPayouts',
        column: 'vendorId',
        refTable: 'Users',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_vendorpayouts_vendorId',
      },
      {
        table: 'VendorPayouts',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_vendorpayouts_businessId',
      },
      {
        table: 'VendorPayouts',
        column: 'bookingId',
        refTable: 'Bookings',
        refColumn: 'id',
        onDelete: 'SET NULL',
        name: 'fk_vendorpayouts_bookingId',
      },
      {
        table: 'UserBusinessMaps',
        column: 'userId',
        refTable: 'Users',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_userbusinessmaps_userId',
      },
      {
        table: 'UserBusinessMaps',
        column: 'businessId',
        refTable: 'Businesses',
        refColumn: 'id',
        onDelete: 'CASCADE',
        name: 'fk_userbusinessmaps_businessId',
      },
    ];

    for (const fk of foreignKeys) {
      try {
        await queryInterface.sequelize.query(`
          ALTER TABLE "${fk.table}"
          ADD CONSTRAINT "${fk.name}"
          FOREIGN KEY ("${fk.column}")
          REFERENCES "${fk.refTable}" ("${fk.refColumn}")
          ON UPDATE CASCADE
          ON DELETE ${fk.onDelete};
        `);
        console.log(`  + FK ${fk.name} added`);
      } catch (err) {
        console.log(`  ~ FK ${fk.name} skipped (already exists or error): ${err.message}`);
      }
    }

    // =========================================================================
    // 2. MISSING INDEXES
    // =========================================================================
    const indexes = [
      {
        table: 'Menus',
        columns: ['businessId'],
        name: 'idx_menus_businessId',
      },
      {
        table: 'VendorBankDetails',
        columns: ['userId'],
        name: 'idx_vendorbankdetails_userId',
      },
      {
        table: 'offlineCustomers',
        columns: ['createdByUserId'],
        name: 'idx_offlinecustomers_createdByUserId',
      },
      {
        table: 'offlineCustomers',
        columns: ['email'],
        name: 'idx_offlinecustomers_email',
      },
      {
        table: 'Bookings',
        columns: ['paymentStatus'],
        name: 'idx_bookings_paymentStatus',
      },
      {
        table: 'Businesses',
        columns: ['city', 'subArea'],
        name: 'idx_businesses_city_subArea',
      },
    ];

    for (const idx of indexes) {
      try {
        const cols = idx.columns.map(c => `"${c}"`).join(', ');
        await queryInterface.sequelize.query(`
          CREATE INDEX IF NOT EXISTS "${idx.name}"
          ON "${idx.table}" (${cols});
        `);
        console.log(`  + Index ${idx.name} added`);
      } catch (err) {
        console.log(`  ~ Index ${idx.name} skipped (already exists or error): ${err.message}`);
      }
    }

    // =========================================================================
    // 3. MONEY COLUMNS: FLOAT -> DECIMAL(12,2)
    // =========================================================================
    const decimalColumns = [
      { table: 'Businesses', column: 'minimumPrice' },
      { table: 'Businesses', column: 'starterPrice' },
      { table: 'Businesses', column: 'downPayment' },
      { table: 'Packages', column: 'price' },
      { table: 'Menus', column: 'price' },
      { table: 'Bookings', column: 'totalAmount' },
      { table: 'Bookings', column: 'downPayment' },
      { table: 'BookingBusinesses', column: 'amount' },
      { table: 'BookingDetails', column: 'packagePrice' },
      { table: 'BookingDetails', column: 'menuPrice' },
      { table: 'BookingDetails', column: 'totalAmount' },
      { table: 'VendorPayouts', column: 'originalAmount' },
      { table: 'VendorPayouts', column: 'platformFee' },
      { table: 'VendorPayouts', column: 'vendorAmount' },
      { table: 'Users', column: 'balance' },
    ];

    for (const col of decimalColumns) {
      try {
        await queryInterface.sequelize.query(`
          ALTER TABLE "${col.table}"
          ALTER COLUMN "${col.column}"
          TYPE DECIMAL(12,2)
          USING "${col.column}"::DECIMAL(12,2);
        `);
        console.log(`  + ${col.table}.${col.column} changed to DECIMAL(12,2)`);
      } catch (err) {
        console.log(`  ~ ${col.table}.${col.column} skipped (error): ${err.message}`);
      }
    }
  },

  async down(queryInterface, Sequelize) {
    // =========================================================================
    // 1. DROP FOREIGN KEY CONSTRAINTS
    // =========================================================================
    const foreignKeyNames = [
      { table: 'Packages', name: 'fk_packages_businessId' },
      { table: 'Menus', name: 'fk_menus_businessId' },
      { table: 'Favorites', name: 'fk_favorites_userId' },
      { table: 'Favorites', name: 'fk_favorites_businessId' },
      { table: 'Reviews', name: 'fk_reviews_userId' },
      { table: 'Reviews', name: 'fk_reviews_businessId' },
      { table: 'Reviews', name: 'fk_reviews_bookingId' },
      { table: 'BookingBusinesses', name: 'fk_bookingbusinesses_bookingId' },
      { table: 'BookingBusinesses', name: 'fk_bookingbusinesses_businessId' },
      { table: 'BookingDetails', name: 'fk_bookingdetails_bookingId' },
      { table: 'BookingDetails', name: 'fk_bookingdetails_businessId' },
      { table: 'VendorBankDetails', name: 'fk_vendorbankdetails_userId' },
      { table: 'VendorPayouts', name: 'fk_vendorpayouts_vendorId' },
      { table: 'VendorPayouts', name: 'fk_vendorpayouts_businessId' },
      { table: 'VendorPayouts', name: 'fk_vendorpayouts_bookingId' },
      { table: 'UserBusinessMaps', name: 'fk_userbusinessmaps_userId' },
      { table: 'UserBusinessMaps', name: 'fk_userbusinessmaps_businessId' },
    ];

    for (const fk of foreignKeyNames) {
      try {
        await queryInterface.sequelize.query(`
          ALTER TABLE "${fk.table}"
          DROP CONSTRAINT IF EXISTS "${fk.name}";
        `);
        console.log(`  - FK ${fk.name} dropped`);
      } catch (err) {
        console.log(`  ~ FK ${fk.name} drop skipped: ${err.message}`);
      }
    }

    // =========================================================================
    // 2. DROP INDEXES
    // =========================================================================
    const indexNames = [
      'idx_menus_businessId',
      'idx_vendorbankdetails_userId',
      'idx_offlinecustomers_createdByUserId',
      'idx_offlinecustomers_email',
      'idx_bookings_paymentStatus',
      'idx_businesses_city_subArea',
    ];

    for (const idxName of indexNames) {
      try {
        await queryInterface.sequelize.query(`
          DROP INDEX IF EXISTS "${idxName}";
        `);
        console.log(`  - Index ${idxName} dropped`);
      } catch (err) {
        console.log(`  ~ Index ${idxName} drop skipped: ${err.message}`);
      }
    }

    // =========================================================================
    // 3. MONEY COLUMNS: DECIMAL(12,2) -> FLOAT (revert)
    // =========================================================================
    const floatColumns = [
      { table: 'Businesses', column: 'minimumPrice' },
      { table: 'Businesses', column: 'starterPrice' },
      { table: 'Businesses', column: 'downPayment' },
      { table: 'Packages', column: 'price' },
      { table: 'Menus', column: 'price' },
      { table: 'Bookings', column: 'totalAmount' },
      { table: 'Bookings', column: 'downPayment' },
      { table: 'BookingBusinesses', column: 'amount' },
      { table: 'BookingDetails', column: 'packagePrice' },
      { table: 'BookingDetails', column: 'menuPrice' },
      { table: 'BookingDetails', column: 'totalAmount' },
      { table: 'VendorPayouts', column: 'originalAmount' },
      { table: 'VendorPayouts', column: 'platformFee' },
      { table: 'VendorPayouts', column: 'vendorAmount' },
      { table: 'Users', column: 'balance' },
    ];

    for (const col of floatColumns) {
      try {
        await queryInterface.sequelize.query(`
          ALTER TABLE "${col.table}"
          ALTER COLUMN "${col.column}"
          TYPE DOUBLE PRECISION
          USING "${col.column}"::DOUBLE PRECISION;
        `);
        console.log(`  - ${col.table}.${col.column} reverted to FLOAT`);
      } catch (err) {
        console.log(`  ~ ${col.table}.${col.column} revert skipped: ${err.message}`);
      }
    }
  },
};
