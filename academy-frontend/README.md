# Academy aziendale - Frontend (React + Vite, CSR)

1. Avvia il backend (`academy-backend`, porta 3000) con `npm start`.
2. Qui: `npm install` e poi `npm run dev` → http://localhost:5173
   (le chiamate `/api` passano dal proxy di Vite verso `http://localhost:3000`, senza problemi di CORS).

Utenti di test (password `Password123!`): `academy@azienda.it` (referente), `mario.rossi@azienda.it` (dipendente).

## Pagine
- **Login** con errori chiari
- **Dashboard** diversa per ruolo
- **I miei corsi** (dipendente): elenco, filtri per stato/categoria/scadenza, dettaglio, "Segna completato"
- **Catalogo corsi** (referente): crea, modifica, attiva/disattiva, elimina (con messaggio se ha assegnazioni)
- **Assegnazioni** (referente): filtri per dipendente/corso/categoria/stato/scadenza, assegna, modifica, annulla
- **Statistiche** (referente): tabella per mese e categoria con barra di completamento

Il menu mostra solo le voci del proprio ruolo; le autorizzazioni sono comunque verificate dal backend.
Se il token scade si torna al login automaticamente.

## Deploy
`npm run build` genera `dist/`. In produzione imposta `VITE_API_URL` (vedi `.env.example`) con l'URL del backend
e aggiungi l'indirizzo del frontend a `CORS_ORIGIN` nel backend.
