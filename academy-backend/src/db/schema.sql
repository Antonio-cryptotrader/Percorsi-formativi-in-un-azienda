CREATE TABLE IF NOT EXISTS utenti (
  id            SERIAL PRIMARY KEY,
  nome          VARCHAR(100) NOT NULL,
  cognome       VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  ruolo         VARCHAR(20)  NOT NULL CHECK (ruolo IN ('DIPENDENTE', 'REFERENTE'))
);
CREATE UNIQUE INDEX IF NOT EXISTS utenti_email_lower_idx ON utenti (lower(email));

CREATE TABLE IF NOT EXISTS corsi (
  id           SERIAL PRIMARY KEY,
  titolo       VARCHAR(200) NOT NULL CHECK (length(trim(titolo)) > 0),
  descrizione  TEXT NOT NULL DEFAULT '',
  categoria    VARCHAR(100) NOT NULL CHECK (length(trim(categoria)) > 0),
  durata_ore   NUMERIC(6,2) NOT NULL CHECK (durata_ore > 0),
  obbligatorio BOOLEAN NOT NULL DEFAULT FALSE,
  attivo       BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS corsi_categoria_idx ON corsi (lower(categoria));

CREATE TABLE IF NOT EXISTS assegnazioni (
  id                SERIAL PRIMARY KEY,
  corso_id          INTEGER NOT NULL REFERENCES corsi(id) ON DELETE RESTRICT,
  dipendente_id     INTEGER NOT NULL REFERENCES utenti(id) ON DELETE RESTRICT,
  data_assegnazione DATE NOT NULL DEFAULT CURRENT_DATE,
  data_scadenza     DATE NOT NULL,
  stato             VARCHAR(20) NOT NULL DEFAULT 'Assegnato'
                    CHECK (stato IN ('Assegnato', 'Completato', 'Scaduto', 'Annullato')),
  data_completamento DATE,
  CONSTRAINT assegnazioni_scadenza_chk CHECK (data_scadenza >= data_assegnazione),
  CONSTRAINT assegnazioni_completamento_chk
    CHECK (data_completamento IS NULL OR data_completamento >= data_assegnazione)
);
CREATE INDEX IF NOT EXISTS assegnazioni_dipendente_idx ON assegnazioni (dipendente_id);
CREATE INDEX IF NOT EXISTS assegnazioni_corso_idx ON assegnazioni (corso_id);
CREATE INDEX IF NOT EXISTS assegnazioni_stato_idx ON assegnazioni (stato);

-- Un dipendente non può avere due assegnazioni "aperte" dello stesso corso.
CREATE UNIQUE INDEX IF NOT EXISTS assegnazioni_aperta_unica
  ON assegnazioni (corso_id, dipendente_id) WHERE stato IN ('Assegnato', 'Scaduto');
