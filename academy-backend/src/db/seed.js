const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const db = require("../config/db");

const PASSWORD = process.env.SEED_PASSWORD || "Password123!";

const UTENTI = [
  ["Giulia", "Ferrari", "academy@azienda.it", "REFERENTE"],
  ["Marco", "Galli", "hr@azienda.it", "REFERENTE"],
  ["Mario", "Rossi", "mario.rossi@azienda.it", "DIPENDENTE"],
  ["Laura", "Bianchi", "laura.bianchi@azienda.it", "DIPENDENTE"],
  ["Luca", "Verdi", "luca.verdi@azienda.it", "DIPENDENTE"],
  ["Sara", "Neri", "sara.neri@azienda.it", "DIPENDENTE"],
  ["Paolo", "Russo", "paolo.russo@azienda.it", "DIPENDENTE"],
  ["Elena", "Conti", "elena.conti@azienda.it", "DIPENDENTE"],
];

// [titolo, descrizione, categoria, ore, obbligatorio, attivo]
const CORSI = [
  [
    "Sicurezza sul lavoro - Formazione generale",
    "Corso base obbligatorio D.Lgs. 81/08.",
    "Sicurezza",
    4,
    true,
    true,
  ],
  [
    "Primo soccorso aziendale",
    "Interventi di primo soccorso e uso del defibrillatore.",
    "Sicurezza",
    12,
    false,
    true,
  ],
  [
    "Antincendio livello base",
    "Prevenzione incendi e gestione delle emergenze.",
    "Sicurezza",
    8,
    true,
    true,
  ],
  [
    "GDPR e protezione dei dati",
    "Principi del GDPR e trattamento dei dati personali.",
    "Compliance",
    3,
    true,
    true,
  ],
  [
    "Codice etico e anticorruzione",
    "Modello 231, codice etico e segnalazioni.",
    "Compliance",
    2,
    true,
    true,
  ],
  [
    "Excel avanzato",
    "Tabelle pivot, formule avanzate e analisi dati.",
    "Informatica",
    10,
    false,
    true,
  ],
  [
    "Cybersecurity awareness",
    "Phishing, password e buone pratiche digitali.",
    "Informatica",
    2.5,
    true,
    true,
  ],
  [
    "Comunicazione efficace",
    "Tecniche di comunicazione e ascolto attivo.",
    "Soft Skills",
    6,
    false,
    true,
  ],
  [
    "Gestione del tempo",
    "Priorità, pianificazione e produttività.",
    "Soft Skills",
    4,
    false,
    true,
  ],
  [
    "Inglese business B1",
    "Inglese professionale livello intermedio.",
    "Lingue",
    30,
    false,
    true,
  ],
  [
    "Office 2013 (obsoleto)",
    "Corso non più erogato, mantenuto per storico.",
    "Informatica",
    8,
    false,
    false,
  ],
];

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const minDate = (a, b) => (a < b ? a : b);

(async () => {
  try {
    const {
      rows: [{ d: oggi }],
    } = await db.query("SELECT CURRENT_DATE AS d");
    await db.query(
      "TRUNCATE assegnazioni, corsi, utenti RESTART IDENTITY CASCADE",
    );

    const hash = await bcrypt.hash(PASSWORD, 10);
    const utenti = [];
    for (const [nome, cognome, email, ruolo] of UTENTI) {
      const { rows } = await db.query(
        "INSERT INTO utenti (nome, cognome, email, password_hash, ruolo) VALUES ($1,$2,$3,$4,$5) RETURNING id, ruolo",
        [nome, cognome, email, hash, ruolo],
      );
      utenti.push(rows[0]);
    }
    const dipendenti = utenti.filter((u) => u.ruolo === "DIPENDENTE");

    const corsi = [];
    for (const c of CORSI) {
      const { rows } = await db.query(
        `INSERT INTO corsi (titolo, descrizione, categoria, durata_ore, obbligatorio, attivo)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        c,
      );
      corsi.push(rows[0].id);
    }

    // Assegnazioni distribuite sugli ultimi 5 mesi, con stati misti (deterministico).
    const [y, m] = oggi.split("-").map(Number);
    let n = 0;
    for (let i = 0; i < dipendenti.length; i++) {
      for (let j = 0; j < corsi.length; j++) {
        if ((i + 2 * j) % 3 === 2) continue;
        const offset = -((i + j) % 5);
        const inizioMese = new Date(Date.UTC(y, m - 1 + offset, 1))
          .toISOString()
          .slice(0, 10);
        const dataAss = minDate(
          addDays(inizioMese, (i * 3 + j * 2) % 25),
          oggi,
        );
        const scadenza = addDays(dataAss, j % 2 ? 45 : 30);
        const r = (i * 7 + j * 13 + -offset * 5) % 10;
        const inattivo = j === 10;

        let stato = "Assegnato";
        let compl = null;
        if (r < 5 || inattivo) {
          stato = "Completato";
          compl = minDate(addDays(dataAss, r * 4 + 3), oggi);
        } else if (r === 5) stato = "Annullato";

        await db.query(
          `INSERT INTO assegnazioni (corso_id, dipendente_id, data_assegnazione, data_scadenza, stato, data_completamento)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [corsi[j], dipendenti[i].id, dataAss, scadenza, stato, compl],
        );
        n++;
      }
    }

    // Corsi in corso con scadenza futura per ogni dipendente (utili per provare completamento e scadenze).
    for (let i = 0; i < dipendenti.length; i++) {
      let aggiunti = 0;
      for (let j = 0; j < 10 && aggiunti < 2; j++) {
        if ((i + 2 * j) % 3 !== 2) continue; // coppie non ancora assegnate
        await db.query(
          `INSERT INTO assegnazioni (corso_id, dipendente_id, data_assegnazione, data_scadenza, stato)
           VALUES ($1,$2,$3,$4,'Assegnato')`,
          [
            corsi[j],
            dipendenti[i].id,
            addDays(oggi, -2),
            addDays(oggi, 5 + i * 6 + aggiunti * 20),
          ],
        );
        aggiunti++;
        n++;
      }
    }

    // Allinea "Scaduto" alle scadenze passate
    await db.query(
      `UPDATE assegnazioni SET stato='Scaduto' WHERE stato='Assegnato' AND data_scadenza < CURRENT_DATE`,
    );

    console.log(
      `Seed completato: ${utenti.length} utenti, ${corsi.length} corsi, ${n} assegnazioni.`,
    );
  } catch (err) {
    console.error("Seed fallito:", err);
    process.exitCode = 1;
  } finally {
    await db.pool.end();
  }
})();
