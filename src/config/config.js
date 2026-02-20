const dotenv = require("dotenv");

dotenv.config();

const localDevelopment = {
  use_env_variable: "DATABASE_URL",
  dialect: "postgres",
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false, // Required for Neon PostgreSQL pooled connections
    },
  },
  pool: {
    max: 10,
    min: 2,
    acquire: 30000,
    idle: 10000,
  },
  logging: false,
};

module.exports = {
  localDevelopment,
};
