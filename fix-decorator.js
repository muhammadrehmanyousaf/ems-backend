const { Client } = require('pg');

async function main() {
  const c = new Client({
    connectionString: 'postgresql://neondb_owner:npg_pFiqM7I2xZSL@ep-misty-bush-a4a9pczx-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require',
  });
  await c.connect();

  // Update Jasmine Events Decor with proper wedding decoration images
  const images = [
    'https://images.pexels.com/photos/1114425/pexels-photo-1114425.jpeg?auto=compress&cs=tinysrgb&w=800',
    'https://images.pexels.com/photos/169190/pexels-photo-169190.jpeg?auto=compress&cs=tinysrgb&w=800',
    'https://images.pexels.com/photos/1045541/pexels-photo-1045541.jpeg?auto=compress&cs=tinysrgb&w=800',
    'https://images.pexels.com/photos/2306281/pexels-photo-2306281.jpeg?auto=compress&cs=tinysrgb&w=800',
  ];

  const result = await c.query(
    'UPDATE "Businesses" SET images = $1::text[] WHERE name = $2 RETURNING id, name',
    [images, 'Jasmine Events Decor']
  );

  console.log('Updated:', result.rows);
  await c.end();
}

main().catch(console.error);
