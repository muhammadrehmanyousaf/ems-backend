const { sequelize } = require('./src/models');

async function test() {
  try {
    // Check PaymentTransaction table
    const [txns] = await sequelize.query(`SELECT id, "bookingId", amount, status, "customerEmail", "createdAt" FROM "PaymentTransactions" LIMIT 10`);
    console.log('ALL PaymentTransactions:', JSON.stringify(txns, null, 2));

    // Check VendorPayouts for user 61
    const [payouts] = await sequelize.query(`SELECT id, "bookingId", "vendorId", "businessId", "payoutAmount", status FROM "VendorPayouts" WHERE "vendorId" = 61`);
    console.log('\nVendorPayouts for user 61:', JSON.stringify(payouts, null, 2));

    // Check BookingDetails for business 47
    const [details] = await sequelize.query(`SELECT id, "bookingId", "businessId" FROM "BookingDetails" WHERE "businessId" = 47`);
    console.log('\nBookingDetails for business 47:', JSON.stringify(details, null, 2));

    // Check if PaymentTransactions exist for bookings that have business 47
    const [joined] = await sequelize.query(`
      SELECT pt.id, pt."bookingId", pt.amount, pt.status, bd."businessId"
      FROM "PaymentTransactions" pt
      JOIN "BookingDetails" bd ON bd."bookingId" = pt."bookingId"
      WHERE bd."businessId" = 47
    `);
    console.log('\nPaymentTransactions for business 47:', JSON.stringify(joined, null, 2));

    await sequelize.close();
  } catch(e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
}
test();
