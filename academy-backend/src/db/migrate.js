const fs = require('fs');
const path = require('path');
const db = require('../config/db');

(async () => {
  try {
    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await db.query(sql);
    console.log('Schema creato/aggiornato.');
  } catch (err) {
    console.error('Migrazione fallita:', err.message);
    process.exitCode = 1;
  } finally {
    await db.pool.end();
  }
})();
