const router = require('express').Router();
const db = require('../config/db');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { sincronizzaScadenze, oggi } = require('../services/scadenze');
const { idParams, assegnazioneCreate, assegnazioneUpdate, assegnazioniQuery } = require('../schemas');

router.use(authenticate, sincronizzaScadenze);

const BASE = `
  SELECT a.id, a.corso_id, a.dipendente_id, a.data_assegnazione, a.data_scadenza, a.stato, a.data_completamento,
         c.titolo, c.descrizione, c.categoria, c.durata_ore, c.obbligatorio, c.attivo AS corso_attivo,
         u.nome AS dip_nome, u.cognome AS dip_cognome, u.email AS dip_email
  FROM assegnazioni a
  JOIN corsi c ON c.id = a.corso_id
  JOIN utenti u ON u.id = a.dipendente_id`;

const mappa = (r) => ({
  id: r.id,
  corsoId: r.corso_id,
  dipendenteId: r.dipendente_id,
  dataAssegnazione: r.data_assegnazione,
  dataScadenza: r.data_scadenza,
  stato: r.stato,
  dataCompletamento: r.data_completamento,
  corso: {
    id: r.corso_id, titolo: r.titolo, descrizione: r.descrizione, categoria: r.categoria,
    durataOre: r.durata_ore, obbligatorio: r.obbligatorio, attivo: r.corso_attivo,
  },
  dipendente: { id: r.dipendente_id, nome: r.dip_nome, cognome: r.dip_cognome, email: r.dip_email },
});

async function carica(id) {
  const { rows } = await db.query(`${BASE} WHERE a.id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'Assegnazione non trovata');
  return rows[0];
}

// Un dipendente può toccare solo le proprie assegnazioni (controllo lato backend).
function verificaAccesso(user, riga) {
  if (user.ruolo === 'DIPENDENTE' && riga.dipendente_id !== user.id) {
    throw new HttpError(403, "Non puoi accedere alle assegnazioni di altri dipendenti");
  }
}

async function verificaCorsoAssegnabile(corsoId) {
  const { rows } = await db.query('SELECT attivo FROM corsi WHERE id = $1', [corsoId]);
  if (!rows[0]) throw new HttpError(404, 'Corso non trovato');
  if (!rows[0].attivo) throw new HttpError(409, 'Il corso non è attivo e non può essere assegnato');
}

async function verificaDipendente(id) {
  const { rows } = await db.query('SELECT ruolo FROM utenti WHERE id = $1', [id]);
  if (!rows[0]) throw new HttpError(404, 'Dipendente non trovato');
  if (rows[0].ruolo !== 'DIPENDENTE') {
    throw new HttpError(400, 'Dati non validi', [{ campo: 'dipendenteId', messaggio: "L'utente indicato non è un dipendente" }]);
  }
}

// Regole incrociate su date e stato; restituisce i valori normalizzati.
function finalizza(m, dataOggi) {
  const errori = [];
  if (m.dataScadenza < m.dataAssegnazione) {
    errori.push({ campo: 'dataScadenza', messaggio: 'La data di scadenza non può essere precedente alla data di assegnazione' });
  }
  if (m.dataCompletamento && m.dataCompletamento < m.dataAssegnazione) {
    errori.push({ campo: 'dataCompletamento', messaggio: 'La data di completamento non può essere precedente alla data di assegnazione' });
  }
  if (m.stato === 'Completato') {
    if (!m.dataCompletamento) m.dataCompletamento = dataOggi;
  } else if (m.dataCompletamento) {
    errori.push({ campo: 'dataCompletamento', messaggio: 'La data di completamento è ammessa solo per assegnazioni completate' });
  }
  if (errori.length) throw new HttpError(400, 'Dati non validi', errori);
  return m;
}

// GET /api/assegnazioni-corsi?stato=&categoria=&corsoId=&dipendenteId=&scadenzaDa=&scadenzaA=
router.get('/', validate(assegnazioniQuery, 'query'), asyncHandler(async (req, res) => {
  const f = req.query;
  const params = [];
  const where = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };

  if (req.user.ruolo === 'DIPENDENTE') add('a.dipendente_id = ?', req.user.id); // ignora il filtro dipendente
  else if (f.dipendenteId) add('a.dipendente_id = ?', f.dipendenteId);
  if (f.stato) add('a.stato = ?', f.stato);
  if (f.categoria) add('lower(c.categoria) = ?', f.categoria.toLowerCase());
  if (f.corsoId) add('a.corso_id = ?', f.corsoId);
  if (f.scadenzaDa) add('a.data_scadenza >= ?', f.scadenzaDa);
  if (f.scadenzaA) add('a.data_scadenza <= ?', f.scadenzaA);

  const { rows } = await db.query(
    `${BASE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.data_scadenza, a.id`, params);
  res.json(rows.map(mappa));
}));

// GET /api/assegnazioni-corsi/:id
router.get('/:id', validate(idParams, 'params'), asyncHandler(async (req, res) => {
  const riga = await carica(req.params.id);
  verificaAccesso(req.user, riga);
  res.json(mappa(riga));
}));

// POST /api/assegnazioni-corsi  (solo referente)
router.post('/', requireRole('REFERENTE'), validate(assegnazioneCreate), asyncHandler(async (req, res) => {
  const b = req.body;
  const dataOggi = await oggi();
  await verificaCorsoAssegnabile(b.corsoId);
  await verificaDipendente(b.dipendenteId);

  const m = finalizza({
    dataAssegnazione: b.dataAssegnazione || dataOggi,
    dataScadenza: b.dataScadenza,
    stato: b.stato || 'Assegnato',
    dataCompletamento: b.dataCompletamento || null,
  }, dataOggi);

  const { rows } = await db.query(
    `INSERT INTO assegnazioni (corso_id, dipendente_id, data_assegnazione, data_scadenza, stato, data_completamento)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [b.corsoId, b.dipendenteId, m.dataAssegnazione, m.dataScadenza, m.stato, m.dataCompletamento]
  );
  res.status(201).json(mappa(await carica(rows[0].id)));
}));

// PUT /api/assegnazioni-corsi/:id  (solo referente, aggiornamento anche parziale)
router.put('/:id', requireRole('REFERENTE'), validate(idParams, 'params'), validate(assegnazioneUpdate), asyncHandler(async (req, res) => {
  const ex = await carica(req.params.id);
  const b = req.body;
  const dataOggi = await oggi();

  if (b.corsoId && b.corsoId !== ex.corso_id) await verificaCorsoAssegnabile(b.corsoId);
  if (b.dipendenteId && b.dipendenteId !== ex.dipendente_id) await verificaDipendente(b.dipendenteId);

  const m = {
    corsoId: b.corsoId ?? ex.corso_id,
    dipendenteId: b.dipendenteId ?? ex.dipendente_id,
    dataAssegnazione: b.dataAssegnazione ?? ex.data_assegnazione,
    dataScadenza: b.dataScadenza ?? ex.data_scadenza,
    stato: b.stato ?? ex.stato,
    dataCompletamento: b.dataCompletamento !== undefined ? b.dataCompletamento : ex.data_completamento,
  };
  // Stato non indicato: una scadenza spostata nel futuro riporta "Scaduto" ad "Assegnato";
  // se si esce da "Completato" la data di completamento viene azzerata.
  if (b.stato === undefined && ex.stato === 'Scaduto' && m.dataScadenza >= dataOggi) m.stato = 'Assegnato';
  if (m.stato !== 'Completato' && b.dataCompletamento === undefined) m.dataCompletamento = null;

  finalizza(m, dataOggi);

  await db.query(
    `UPDATE assegnazioni SET corso_id=$1, dipendente_id=$2, data_assegnazione=$3, data_scadenza=$4,
            stato=$5, data_completamento=$6 WHERE id=$7`,
    [m.corsoId, m.dipendenteId, m.dataAssegnazione, m.dataScadenza, m.stato, m.dataCompletamento, req.params.id]
  );
  res.json(mappa(await carica(req.params.id)));
}));

// PUT /api/assegnazioni-corsi/:id/completa  (solo il dipendente titolare)
router.put('/:id/completa', requireRole('DIPENDENTE'), validate(idParams, 'params'), asyncHandler(async (req, res) => {
  const ex = await carica(req.params.id);
  verificaAccesso(req.user, ex);
  if (ex.stato === 'Completato') throw new HttpError(409, 'Il corso risulta già completato');
  if (ex.stato === 'Annullato') throw new HttpError(409, "L'assegnazione è stata annullata e non può essere completata");
  // Si può completare anche un corso "Scaduto" (completamento in ritardo).
  await db.query(
    `UPDATE assegnazioni SET stato='Completato', data_completamento=CURRENT_DATE WHERE id=$1`, [req.params.id]);
  res.json(mappa(await carica(req.params.id)));
}));

async function annulla(req, res) {
  const ex = await carica(req.params.id);
  if (ex.stato === 'Completato') throw new HttpError(409, 'Un corso già completato non può essere annullato');
  if (ex.stato === 'Annullato') throw new HttpError(409, "L'assegnazione è già annullata");
  await db.query(`UPDATE assegnazioni SET stato='Annullato', data_completamento=NULL WHERE id=$1`, [req.params.id]);
  res.json(mappa(await carica(req.params.id)));
}

// PUT /api/assegnazioni-corsi/:id/annulla  e  DELETE /api/assegnazioni-corsi/:id  (annullamento logico)
router.put('/:id/annulla', requireRole('REFERENTE'), validate(idParams, 'params'), asyncHandler(annulla));
router.delete('/:id', requireRole('REFERENTE'), validate(idParams, 'params'), asyncHandler(annulla));

module.exports = router;
