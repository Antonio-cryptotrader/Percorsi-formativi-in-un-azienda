const { Pool, types } = require('pg');
const { databaseUrl } = require('./env');

// DATE come stringa 'YYYY-MM-DD' (niente problemi di fuso orario), NUMERIC e BIGINT come numeri.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

const pool = new Pool({ connectionString: databaseUrl });

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
