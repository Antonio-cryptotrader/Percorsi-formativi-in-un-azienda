const { z } = require('zod');

const STATI = ['Assegnato', 'Completato', 'Scaduto', 'Annullato'];

const isoDate = z
  .string({ invalid_type_error: 'Data non valida (formato YYYY-MM-DD)' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data non valida (formato YYYY-MM-DD)')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'Data non valida');

const posInt = z.coerce.number({ invalid_type_error: 'Numero non valido' }).int('Deve essere intero').positive('Deve essere positivo');
const boolQuery = z.enum(['true', 'false']).transform((v) => v === 'true');
const stato = z.enum(STATI, { errorMap: () => ({ message: `Stato non valido (ammessi: ${STATI.join(', ')})` }) });

const idParams = z.object({ id: posInt });

// ---- Utenti
const loginSchema = z.object({
  email: z.string({ required_error: 'Email obbligatoria' }).trim().toLowerCase().min(1, 'Email obbligatoria'),
  password: z.string({ required_error: 'Password obbligatoria' }).min(1, 'La password non può essere vuota'),
});

const registerSchema = z.object({
  nome: z.string().trim().min(1, 'Nome obbligatorio').max(100),
  cognome: z.string().trim().min(1, 'Cognome obbligatorio').max(100),
  email: z.string({ required_error: 'Email obbligatoria' }).trim().toLowerCase().email('Email non valida').max(255),
  password: z.string({ required_error: 'Password obbligatoria' }).min(8, 'La password deve avere almeno 8 caratteri').max(128),
  ruolo: z.enum(['DIPENDENTE', 'REFERENTE'], { errorMap: () => ({ message: 'Ruolo non valido' }) }).default('DIPENDENTE'),
});

const utentiQuery = z.object({
  ruolo: z.enum(['DIPENDENTE', 'REFERENTE']).optional(),
  q: z.string().trim().min(1).optional(),
});

// ---- Corsi
const corsoBase = {
  titolo: z.string({ required_error: 'Titolo obbligatorio' }).trim().min(1, 'Titolo obbligatorio').max(200),
  descrizione: z.string().trim().max(5000).default(''),
  categoria: z.string({ required_error: 'Categoria obbligatoria' }).trim().min(1, 'Categoria obbligatoria').max(100),
  durataOre: z.coerce.number({ required_error: 'Durata obbligatoria', invalid_type_error: 'Durata non valida' }).gt(0, 'La durata deve essere maggiore di zero').max(10000),
  obbligatorio: z.boolean().default(false),
  attivo: z.boolean().default(true),
};
const corsoCreate = z.object(corsoBase);
const corsoUpdate = z
  .object({
    titolo: corsoBase.titolo,
    descrizione: z.string().trim().max(5000),
    categoria: corsoBase.categoria,
    durataOre: corsoBase.durataOre,
    obbligatorio: z.boolean(),
    attivo: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Nessun campo da aggiornare');

const corsiQuery = z.object({
  categoria: z.string().trim().min(1).optional(),
  attivo: boolEnum().optional(),
  q: z.string().trim().min(1).optional(),
});
function boolEnum() { return boolQuery; }

// ---- Assegnazioni
const assegnazioneCreate = z.object({
  corsoId: posInt,
  dipendenteId: posInt,
  dataAssegnazione: isoDate.optional(),
  dataScadenza: isoDate,
  stato: stato.optional(),
  dataCompletamento: isoDate.nullable().optional(),
});

const assegnazioneUpdate = z
  .object({
    corsoId: posInt,
    dipendenteId: posInt,
    dataAssegnazione: isoDate,
    dataScadenza: isoDate,
    stato,
    dataCompletamento: isoDate.nullable(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Nessun campo da aggiornare');

const assegnazioniQuery = z.object({
  stato: stato.optional(),
  categoria: z.string().trim().min(1).optional(),
  corsoId: posInt.optional(),
  dipendenteId: posInt.optional(),
  scadenzaDa: isoDate.optional(),
  scadenzaA: isoDate.optional(),
});

// ---- Statistiche
const statisticheQuery = z.object({
  mese: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mese non valido (formato YYYY-MM)').optional(),
  dal: isoDate.optional(),
  al: isoDate.optional(),
  categoria: z.string().trim().min(1).optional(),
  dipendenteId: posInt.optional(),
});

module.exports = {
  STATI, idParams, loginSchema, registerSchema, utentiQuery,
  corsoCreate, corsoUpdate, corsiQuery,
  assegnazioneCreate, assegnazioneUpdate, assegnazioniQuery, statisticheQuery,
};
