const router = require('express').Router();
const db = require('../config/db');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { idParams, corsoCreate, corsoUpdate, corsiQuery } = require('../schemas');

const COLS = `id, titolo, descrizione, categoria, durata_ore AS "durataOre", obbligatorio, attivo`;

// Il catalogo è gestito e consultabile solo dal referente Academy.
router.use(authenticate, requireRole('REFERENTE'));

async function trovaCorso(id) {
  const { rows } = await db.query(`SELECT ${COLS} FROM corsi WHERE id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'Corso non trovato');
  return rows[0];
}

// GET /api/corsi?categoria=&attivo=&q=
router.get('/', validate(corsiQuery, 'query'), asyncHandler(async (req, res) => {
  const { categoria, attivo, q } = req.query;
  const params = [];
  const where = [];
  if (categoria) { params.push(categoria.toLowerCase()); where.push(`lower(categoria) = $${params.length}`); }
  if (attivo !== undefined) { params.push(attivo); where.push(`attivo = $${params.length}`); }
  if (q) { params.push(`%${q}%`); where.push(`(titolo ILIKE $${params.length} OR descrizione ILIKE $${params.length})`); }
  const { rows } = await db.query(
    `SELECT ${COLS} FROM corsi ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY categoria, titolo`, params);
  res.json(rows);
}));

// GET /api/corsi/:id
router.get('/:id', validate(idParams, 'params'), asyncHandler(async (req, res) => {
  res.json(await trovaCorso(req.params.id));
}));

// POST /api/corsi
router.post('/', validate(corsoCreate), asyncHandler(async (req, res) => {
  const c = req.body;
  const { rows } = await db.query(
    `INSERT INTO corsi (titolo, descrizione, categoria, durata_ore, obbligatorio, attivo)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${COLS}`,
    [c.titolo, c.descrizione, c.categoria, c.durataOre, c.obbligatorio, c.attivo]
  );
  res.status(201).json(rows[0]);
}));

// PUT /api/corsi/:id  (aggiornamento anche parziale)
router.put('/:id', validate(idParams, 'params'), validate(corsoUpdate), asyncHandler(async (req, res) => {
  const attuale = await trovaCorso(req.params.id);
  const m = { ...attuale, ...req.body };
  const { rows } = await db.query(
    `UPDATE corsi SET titolo=$1, descrizione=$2, categoria=$3, durata_ore=$4, obbligatorio=$5, attivo=$6
     WHERE id=$7 RETURNING ${COLS}`,
    [m.titolo, m.descrizione, m.categoria, m.durataOre, m.obbligatorio, m.attivo, req.params.id]
  );
  res.json(rows[0]);
}));

// PUT /api/corsi/:id/disattiva  e  /attiva
for (const [azione, valore] of [['disattiva', false], ['attiva', true]]) {
  router.put(`/:id/${azione}`, validate(idParams, 'params'), asyncHandler(async (req, res) => {
    await trovaCorso(req.params.id);
    const { rows } = await db.query(`UPDATE corsi SET attivo=$1 WHERE id=$2 RETURNING ${COLS}`, [valore, req.params.id]);
    res.json(rows[0]);
  }));
}

// DELETE /api/corsi/:id  (vietato se esistono assegnazioni collegate)
router.delete('/:id', validate(idParams, 'params'), asyncHandler(async (req, res) => {
  await trovaCorso(req.params.id);
  const { rows } = await db.query('SELECT COUNT(*) AS n FROM assegnazioni WHERE corso_id = $1', [req.params.id]);
  if (rows[0].n > 0) {
    throw new HttpError(409, 'Il corso ha assegnazioni collegate e non può essere eliminato: puoi disattivarlo');
  }
  await db.query('DELETE FROM corsi WHERE id = $1', [req.params.id]);
  res.status(204).end();
}));

module.exports = router;
