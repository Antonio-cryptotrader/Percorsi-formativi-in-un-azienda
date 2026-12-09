const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');
const { corsOrigin } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: corsOrigin === '*' ? true : corsOrigin.split(',') }));
app.use(express.json({ limit: '100kb' }));

// Documentazione e test delle API (Swagger UI)
const openapi = YAML.parse(fs.readFileSync(path.join(__dirname, 'docs', 'openapi.yaml'), 'utf8'));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.get('/api/docs.json', (req, res) => res.json(openapi));

app.get('/api/health', (req, res) => res.json({ stato: 'ok' }));

// Limita i tentativi di login (anti brute-force)
app.use('/api/utenti/login', rateLimit({
  windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false,
  message: { errore: 'Troppi tentativi di accesso, riprova più tardi' },
}));

app.use('/api/utenti', require('./routes/utenti'));
app.use('/api/corsi', require('./routes/corsi'));
app.use('/api/categorie', require('./routes/categorie'));
app.use('/api/assegnazioni-corsi', require('./routes/assegnazioni'));
app.use('/api/statistiche', require('./routes/statistiche'));
app.use('/api/dashboard', require('./routes/dashboard'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
