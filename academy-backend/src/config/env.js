require('dotenv').config();

const isProd = process.env.NODE_ENV === 'production';

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET obbligatorio in produzione');
}

module.exports = {
  isProd,
  port: parseInt(process.env.PORT || '3000', 10),
  databaseUrl: process.env.DATABASE_URL || 'postgres://academy:academy@localhost:5432/academy',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-non-usare-in-produzione',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  corsOrigin: process.env.CORS_ORIGIN || '*',
};
