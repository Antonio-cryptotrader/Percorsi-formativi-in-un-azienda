const router = require('express').Router();
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');

// GET /api/categorie -> elenco categorie per i filtri.
// Referente: tutte le categorie del catalogo. Dipendente: solo quelle dei propri corsi.
router.get('/', authenticate, asyncHandler(async (req, res) => {
  const { rows } = req.user.ruolo === 'REFERENTE'
    ? await db.query('SELECT DISTINCT categoria FROM corsi ORDER BY categoria')
    : await db.query(
        `SELECT DISTINCT c.categoria FROM assegnazioni a JOIN corsi c ON c.id = a.corso_id
         WHERE a.dipendente_id = $1 ORDER BY c.categoria`, [req.user.id]);
  res.json(rows.map((r) => r.categoria));
}));

module.exports = router;
