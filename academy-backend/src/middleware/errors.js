const HttpError = require('../utils/HttpError');

const CONSTRAINT_MESSAGES = {
  utenti_email_lower_idx: [409, 'Email già registrata'],
  assegnazioni_aperta_unica: [409, 'Il dipendente ha già questo corso assegnato e non ancora concluso'],
  assegnazioni_scadenza_chk: [400, 'La data di scadenza non può essere precedente alla data di assegnazione'],
  assegnazioni_completamento_chk: [400, 'La data di completamento non può essere precedente alla data di assegnazione'],
};

function notFound(req, res, next) {
  next(new HttpError(404, `Risorsa non trovata: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ errore: err.message, dettagli: err.details });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ errore: 'JSON non valido' });
  }
  // Errori di vincolo PostgreSQL
  if (err.code === '23505' || err.code === '23514') {
    const [status, msg] = CONSTRAINT_MESSAGES[err.constraint] || [409, 'Vincolo di integrità violato'];
    return res.status(status).json({ errore: msg });
  }
  if (err.code === '23503') {
    return res.status(409).json({ errore: 'Operazione non consentita: esistono dati collegati' });
  }
  console.error(err);
  res.status(500).json({ errore: 'Errore interno del server' });
}

module.exports = { notFound, errorHandler };
