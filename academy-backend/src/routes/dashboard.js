const router = require('express').Router();
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');
const { sincronizzaScadenze } = require('../services/scadenze');
const { STATI } = require('../schemas');

const conteggi = (rows) => Object.fromEntries(STATI.map((s) => [s, rows.find((r) => r.stato === s)?.n ?? 0]));

// GET /api/dashboard -> contenuto diverso a seconda del ruolo
router.get('/', authenticate, sincronizzaScadenze, asyncHandler(async (req, res) => {
  if (req.user.ruolo === 'DIPENDENTE') {
    const [per, prox] = await Promise.all([
      db.query('SELECT stato, COUNT(*) AS n FROM assegnazioni WHERE dipendente_id = $1 GROUP BY stato', [req.user.id]),
      db.query(
        `SELECT a.id, c.titolo, c.categoria, a.data_scadenza AS "dataScadenza"
         FROM assegnazioni a JOIN corsi c ON c.id = a.corso_id
         WHERE a.dipendente_id = $1 AND a.stato = 'Assegnato'
         ORDER BY a.data_scadenza LIMIT 5`, [req.user.id]),
    ]);
    return res.json({ ruolo: 'DIPENDENTE', assegnazioniPerStato: conteggi(per.rows), prossimeScadenze: prox.rows });
  }

  const [per, corsi, dip, inScadenza] = await Promise.all([
    db.query('SELECT stato, COUNT(*) AS n FROM assegnazioni GROUP BY stato'),
    db.query('SELECT COUNT(*) AS n FROM corsi WHERE attivo'),
    db.query(`SELECT COUNT(*) AS n FROM utenti WHERE ruolo = 'DIPENDENTE'`),
    db.query(`SELECT COUNT(*) AS n FROM assegnazioni
              WHERE stato = 'Assegnato' AND data_scadenza BETWEEN CURRENT_DATE AND CURRENT_DATE + 7`),
  ]);
  const c = conteggi(per.rows);
  const validi = c.Assegnato + c.Completato + c.Scaduto;
  res.json({
    ruolo: 'REFERENTE',
    assegnazioniPerStato: c,
    corsiAttivi: corsi.rows[0].n,
    dipendenti: dip.rows[0].n,
    assegnazioniInScadenza7Giorni: inScadenza.rows[0].n,
    percentualeCompletamentoGlobale: validi ? Math.round((c.Completato / validi) * 10000) / 100 : 0,
  });
}));

module.exports = router;
