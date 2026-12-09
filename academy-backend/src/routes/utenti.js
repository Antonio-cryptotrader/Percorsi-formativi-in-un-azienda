const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { jwtSecret, jwtExpiresIn } = require('../config/env');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { loginSchema, registerSchema, utentiQuery } = require('../schemas');

const pubblico = (u) => ({ id: u.id, nome: u.nome, cognome: u.cognome, email: u.email, ruolo: u.ruolo });

// POST /api/utenti/login  (unico endpoint pubblico)
router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await db.query('SELECT * FROM utenti WHERE lower(email) = $1', [email]);
  const utente = rows[0];
  const ok = utente && (await bcrypt.compare(password, utente.password_hash));
  if (!ok) throw new HttpError(401, 'Credenziali non valide');

  const token = jwt.sign({ sub: utente.id, ruolo: utente.ruolo }, jwtSecret, { expiresIn: jwtExpiresIn });
  res.json({ token, utente: pubblico(utente) });
}));

// POST /api/utenti/register  (solo referente: nessuna API pubblica oltre al login)
router.post('/register', authenticate, requireRole('REFERENTE'), validate(registerSchema), asyncHandler(async (req, res) => {
  const { nome, cognome, email, password, ruolo } = req.body;
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await db.query(
    `INSERT INTO utenti (nome, cognome, email, password_hash, ruolo)
     VALUES ($1,$2,$3,$4,$5) RETURNING id, nome, cognome, email, ruolo`,
    [nome, cognome, email, hash, ruolo]
  );
  res.status(201).json(rows[0]);
}));

// GET /api/utenti/me
router.get('/me', authenticate, (req, res) => res.json(pubblico(req.user)));

// GET /api/utenti?ruolo=DIPENDENTE&q=rossi  (solo referente)
router.get('/', authenticate, requireRole('REFERENTE'), validate(utentiQuery, 'query'), asyncHandler(async (req, res) => {
  const params = [];
  const where = [];
  if (req.query.ruolo) { params.push(req.query.ruolo); where.push(`ruolo = $${params.length}`); }
  if (req.query.q) {
    params.push(`%${req.query.q}%`);
    where.push(`(nome ILIKE $${params.length} OR cognome ILIKE $${params.length} OR email ILIKE $${params.length})`);
  }
  const { rows } = await db.query(
    `SELECT id, nome, cognome, email, ruolo FROM utenti
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY cognome, nome`, params);
  res.json(rows);
}));

module.exports = router;
