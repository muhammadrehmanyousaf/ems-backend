const { Client } = require('pg');

async function main() {
  const c = new Client({
    connectionString: 'postgresql://neondb_owner:npg_pFiqM7I2xZSL@ep-misty-bush-a4a9pczx-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require',
  });

  await c.connect();

  const result = await c.query(
    'UPDATE "Users" SET "reviewProfile" = true WHERE "isVendor" = true AND "reviewProfile" = false'
  );

  console.log('Updated', result.rowCount, 'users to reviewProfile=true');

  // Verify
  const check = await c.query(
    'SELECT COUNT(*) as total FROM "Users" WHERE "isVendor" = true AND "reviewProfile" = true'
  );
  console.log('Total active vendors:', check.rows[0].total);

  const bizCount = await c.query('SELECT COUNT(*) as total FROM "Businesses"');
  console.log('Total businesses:', bizCount.rows[0].total);

  await c.end();
}

main().catch(console.error);
