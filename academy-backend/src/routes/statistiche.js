const router = require('express').Router();
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { sincronizzaScadenze } = require('../services/scadenze');
const { statisticheQuery } = require('../schemas');

// GET /api/statistiche/academy?mese=2026-05&dal=&al=&categoria=&dipendenteId=
// Raggruppa per mese di assegnazione e categoria. Le assegnazioni annullate sono escluse.
router.get('/academy', authenticate, requireRole('REFERENTE'), sincronizzaScadenze,
  validate(statisticheQuery, 'query'), asyncHandler(async (req, res) => {
    const f = req.query;
    const params = [];
    const where = [`a.stato <> 'Annullato'`];
    const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };

    if (f.mese) add(`to_char(a.data_assegnazione, 'YYYY-MM') = ?`, f.mese);
    if (f.dal) add('a.data_assegnazione >= ?', f.dal);
    if (f.al) add('a.data_assegnazione <= ?', f.al);
    if (f.categoria) add('lower(c.categoria) = ?', f.categoria.toLowerCase());
    if (f.dipendenteId) add('a.dipendente_id = ?', f.dipendenteId);

    const { rows } = await db.query(
      `SELECT to_char(a.data_assegnazione, 'YYYY-MM') AS mese,
              c.categoria,
              COUNT(*) AS "numeroAssegnazioni",
              COUNT(*) FILTER (WHERE a.stato = 'Completato') AS "numeroCompletamenti",
              ROUND(100.0 * COUNT(*) FILTER (WHERE a.stato = 'Completato') / COUNT(*), 2) AS "percentualeCompletamento"
       FROM assegnazioni a JOIN corsi c ON c.id = a.corso_id
       WHERE ${where.join(' AND ')}
       GROUP BY 1, 2 ORDER BY 1, 2`, params);
    res.json(rows);
  }));

module.exports = router;
