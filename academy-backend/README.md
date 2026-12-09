# Academy aziendale - Backend

API REST in **Node.js + Express + PostgreSQL** per la gestione dei percorsi formativi interni.
Autenticazione JWT, autorizzazione per ruolo, validazione lato server (zod), seed realistico e documentazione Swagger.

## Avvio rapido

```bash
cp .env.example .env          # già pronto per lo sviluppo
docker compose up -d          # PostgreSQL (oppure usa un tuo Postgres e cambia DATABASE_URL)
npm install
npm run setup                 # crea le tabelle + carica i dati di esempio (rilanciabile: riparte da zero)
npm start                     # http://localhost:3000
```

- Swagger UI (per testare le API): **http://localhost:3000/api/docs**
- Health check: `GET /api/health`
- Sviluppo con ricarica automatica: `npm run dev`

## Credenziali di test (password per tutti: `Password123!`)

| Ruolo | Email |
|---|---|
| REFERENTE | `academy@azienda.it`, `hr@azienda.it` |
| DIPENDENTE | `mario.rossi@azienda.it`, `laura.bianchi@azienda.it`, `luca.verdi@azienda.it`, `sara.neri@azienda.it`, `paolo.russo@azienda.it`, `elena.conti@azienda.it` |

Il seed contiene 11 corsi (uno disattivato) e circa 56 assegnazioni sugli ultimi 5 mesi con tutti gli stati
(Assegnato, Completato, Scaduto, Annullato), più scadenze future per ogni dipendente.

## Autenticazione

`POST /api/utenti/login` restituisce `{ token, utente }`. Invia il token in ogni richiesta:
`Authorization: Bearer <token>`. Il token dura 8h (`JWT_EXPIRES_IN`). Non c'è logout lato server: il frontend elimina il token.

## Endpoint

| Metodo | Percorso | Chi | Note |
|---|---|---|---|
| POST | `/api/utenti/login` | pubblico | |
| POST | `/api/utenti/register` | REFERENTE | crea utenti (nessuna registrazione pubblica) |
| GET | `/api/utenti/me` | autenticato | |
| GET | `/api/utenti` | REFERENTE | filtri `ruolo`, `q` (per scegliere i dipendenti) |
| GET | `/api/categorie` | autenticato | referente: tutte; dipendente: le proprie |
| GET/POST | `/api/corsi` | REFERENTE | filtri `categoria`, `attivo`, `q` |
| GET/PUT/DELETE | `/api/corsi/{id}` | REFERENTE | DELETE → 409 se ha assegnazioni |
| PUT | `/api/corsi/{id}/disattiva` · `/attiva` | REFERENTE | |
| GET | `/api/assegnazioni-corsi` | autenticato | filtri `stato`, `categoria`, `corsoId`, `dipendenteId`*, `scadenzaDa`, `scadenzaA` |
| GET | `/api/assegnazioni-corsi/{id}` | autenticato | dipendente: solo le proprie (403) |
| POST | `/api/assegnazioni-corsi` | REFERENTE | corso attivo obbligatorio |
| PUT | `/api/assegnazioni-corsi/{id}` | REFERENTE | modifica anche parziale |
| PUT | `/api/assegnazioni-corsi/{id}/completa` | DIPENDENTE titolare | |
| PUT / DELETE | `/api/assegnazioni-corsi/{id}/annulla` · `/{id}` | REFERENTE | annullamento logico (stato `Annullato`) |
| GET | `/api/statistiche/academy` | REFERENTE | `mese=YYYY-MM`, `dal`, `al`, `categoria`, `dipendenteId` |
| GET | `/api/dashboard` | autenticato | contenuto diverso per ruolo |

\* `dipendenteId` è ignorato per i dipendenti: vedono sempre solo le proprie assegnazioni.

### Statistiche
`GET /api/statistiche/academy?mese=2026-05&categoria=Sicurezza` →
```json
[{ "mese": "2026-05", "categoria": "Sicurezza", "numeroAssegnazioni": 18,
   "numeroCompletamenti": 12, "percentualeCompletamento": 66.67 }]
```
Raggruppa per mese di assegnazione e categoria; le assegnazioni annullate non sono conteggiate.

### Errori
Formato uniforme: `{ "errore": "messaggio", "dettagli": [{ "campo": "...", "messaggio": "..." }] }`
con codici 400 (validazione), 401 (non autenticato), 403 (ruolo/proprietà), 404, 409 (conflitto di regole).

## Regole di business (tutte applicate lato backend)

- Un dipendente vede e completa solo le proprie assegnazioni; non accede a catalogo, statistiche o operazioni del referente.
- Un corso con assegnazioni collegate non si elimina (409): si può disattivare.
- Un corso non attivo non si può assegnare (409).
- Email univoca (case-insensitive), password obbligatoria (min. 8 caratteri alla creazione utente).
- Corso: titolo e categoria obbligatori, durata > 0.
- Scadenza ≥ data di assegnazione; completamento ≥ data di assegnazione, ammesso solo per lo stato `Completato`.
- Stato ∈ {Assegnato, Completato, Scaduto, Annullato}. Un dipendente non può avere due assegnazioni aperte dello stesso corso.

## Scelte di progetto

- **Stato "Scaduto"**: le assegnazioni `Assegnato` con scadenza passata diventano `Scaduto` all'avvio, ogni ora e prima di ogni lettura (assegnazioni, dashboard, statistiche). Un corso scaduto può comunque essere completato (in ritardo); se il referente sposta la scadenza nel futuro torna `Assegnato`.
- **Completamento**: lo fa il dipendente titolare con `/completa` (data = oggi); il referente può correggere gli stati con `PUT`. Un corso completato non si annulla.
- **Catalogo corsi**: i dipendenti non lo consultano direttamente; i dati del corso sono incorporati in ogni assegnazione.
- **Sicurezza**: password con bcrypt, helmet, CORS configurabile, rate limit sul login, utente ricontrollato nel DB a ogni richiesta, query parametrizzate, vincoli anche a livello DB.

## Struttura

```
src/
  server.js, app.js          avvio e configurazione Express
  config/                    env e connessione al DB
  db/                        schema.sql, migrate.js, seed.js
  middleware/                auth/ruoli, validazione, errori
  routes/                    utenti, corsi, categorie, assegnazioni, statistiche, dashboard
  services/scadenze.js       aggiornamento stato "Scaduto"
  schemas.js                 validazioni zod
  docs/openapi.yaml          documentazione Swagger
```

## Frontend (CSR)
Il CORS usa `CORS_ORIGIN` (default `http://localhost:5173`, la porta di Vite). Per più origini separale con virgola.
