const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { jwtSecret } = require('../config/env');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

// Verifica il token Bearer e ricarica l'utente dal DB (un utente rimosso perde subito l'accesso).
const authenticate = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Autenticazione richiesta');

  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    throw new HttpError(401, 'Token non valido o scaduto');
  }

  const { rows } = await db.query(
    'SELECT id, nome, cognome, email, ruolo FROM utenti WHERE id = $1',
    [payload.sub]
  );
  if (!rows[0]) throw new HttpError(401, 'Utente non più valido');
  req.user = rows[0];
  next();
});

const requireRole = (...ruoli) => (req, res, next) =>
  ruoli.includes(req.user.ruolo)
    ? next()
    : next(new HttpError(403, 'Operazione non consentita per il tuo ruolo'));

module.exports = { authenticate, requireRole };
