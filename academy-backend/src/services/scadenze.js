const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

// Lo stato "Scaduto" è derivato: ogni assegnazione ancora "Assegnato" con scadenza passata diventa "Scaduto".
async function aggiornaScadute() {
  const { rowCount } = await db.query(
    `UPDATE assegnazioni SET stato = 'Scaduto'
     WHERE stato = 'Assegnato' AND data_scadenza < CURRENT_DATE`
  );
  return rowCount;
}

async function oggi() {
  const { rows } = await db.query('SELECT CURRENT_DATE AS d');
  return rows[0].d;
}

// Middleware: garantisce stati coerenti prima di ogni lettura.
const sincronizzaScadenze = asyncHandler(async (req, res, next) => {
  await aggiornaScadute();
  next();
});

module.exports = { aggiornaScadute, oggi, sincronizzaScadenze };
