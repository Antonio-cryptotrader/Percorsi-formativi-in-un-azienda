const app = require('./app');
const { port } = require('./config/env');
const { aggiornaScadute } = require('./services/scadenze');

app.listen(port, () => {
  console.log(`Academy API su http://localhost:${port}  |  Swagger: http://localhost:${port}/api/docs`);
});

// Allinea gli stati "Scaduto" all'avvio e ogni ora.
aggiornaScadute().catch((e) => console.error('Aggiornamento scadenze fallito:', e.message));
setInterval(() => aggiornaScadute().catch(() => {}), 60 * 60 * 1000).unref();
