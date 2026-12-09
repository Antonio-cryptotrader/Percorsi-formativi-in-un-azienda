import { useState, useEffect } from 'react';
import { api, setToken } from './api';

const STATI = ['Assegnato', 'Completato', 'Scaduto', 'Annullato'];
const fd = (s) => (s ? s.split('-').reverse().join('/') : '—');

/* ---------- utilità UI ---------- */
function useFetch(path, params = {}, enabled = true) {
  const [st, setSt] = useState({ loading: true });
  const [n, setN] = useState(0);
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!enabled) { setSt({ loading: false }); return undefined; }
    let ok = true;
    setSt((s) => ({ ...s, loading: true, error: null }));
    api(path, { params })
      .then((data) => ok && setSt({ data, loading: false }))
      .catch((e) => ok && setSt({ error: e.message, loading: false }));
    return () => { ok = false; };
  }, [path, key, n, enabled]);
  return { ...st, reload: () => setN((x) => x + 1) };
}

const Badge = ({ s }) => <span className={`badge ${s}`}>{s}</span>;
const Err = ({ e }) => (e ? <div className="alert" role="alert">{e}</div> : null);
const Loading = () => <p className="muted">Caricamento…</p>;
const F = ({ l, children }) => <label className="f"><span>{l}</span>{children}</label>;
const Sel = ({ value, onChange, opts, ph }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{ph}</option>
    {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>
);

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

// Esegue un'azione asincrona gestendo caricamento ed errore.
function useAction() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn) => {
    setBusy(true); setErr('');
    try { await fn(); return true; } catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
  };
  return { busy, err, run, setErr };
}

/* ---------- Login ---------- */
export function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const { busy, err, run } = useAction();
  const go = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/utenti/login', { method: 'POST', body: { email, password: pw } });
      setToken(r.token);
      onLogin(r.utente);
    });
  };
  return (
    <div className="login">
      <form onSubmit={go}>
        <h1>Academy aziendale</h1>
        <p className="muted">Accedi per vedere i tuoi percorsi formativi.</p>
        <Err e={err} />
        <F l="Email"><input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></F>
        <F l="Password"><input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} /></F>
        <button className="primary" disabled={busy}>{busy ? 'Accesso in corso…' : 'Accedi'}</button>
        <p className="hint">Prova: <code>academy@azienda.it</code> (referente) o <code>mario.rossi@azienda.it</code> (dipendente), password <code>Password123!</code></p>
      </form>
    </div>
  );
}

/* ---------- Dashboard ---------- */
export function Dashboard({ user }) {
  const { data, error, loading } = useFetch('/dashboard');
  if (loading) return <Loading />;
  if (error) return <Err e={error} />;
  const ref = user.ruolo === 'REFERENTE';
  const extra = ref ? [
    ['Corsi attivi', data.corsiAttivi],
    ['Dipendenti', data.dipendenti],
    ['In scadenza entro 7 giorni', data.assegnazioniInScadenza7Giorni],
    ['Completamento globale', `${data.percentualeCompletamentoGlobale}%`],
  ] : [];
  return (
    <>
      <h2>Ciao {user.nome}</h2>
      <div className="cards">
        {STATI.map((s) => (
          <div key={s} className={`card ${s}`}><b>{data.assegnazioniPerStato[s]}</b><span>{s}</span></div>
        ))}
      </div>
      {ref ? (
        <div className="cards">
          {extra.map(([l, v]) => <div key={l} className="card"><b>{v}</b><span>{l}</span></div>)}
        </div>
      ) : (
        <>
          <h3>Prossime scadenze</h3>
          {data.prossimeScadenze.length === 0 ? (
            <p className="muted">Nessun corso in scadenza: sei in regola.</p>
          ) : (
            <ul className="list">
              {data.prossimeScadenze.map((p) => (
                <li key={p.id}><span>{p.titolo} <small>{p.categoria}</small></span><strong>{fd(p.dataScadenza)}</strong></li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/* ---------- Assegnazioni (dipendente: "I miei corsi" / referente: gestione) ---------- */
export function Assegnazioni({ isRef }) {
  const ref = isRef;
  const [f, setF] = useState({ stato: '', categoria: '', corsoId: '', dipendenteId: '', scadenzaDa: '', scadenzaA: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const lista = useFetch('/assegnazioni-corsi', f);
  const cat = useFetch('/categorie');
  const corsi = useFetch('/corsi', {}, ref); // solo referente: filtro e form
  const dip = useFetch('/utenti', { ruolo: 'DIPENDENTE' }, ref);
  const [sel, setSel] = useState(null);      // assegnazione aperta (dettaglio / modifica)
  const [nuovo, setNuovo] = useState(false);
  const act = useAction();

  const conferma = (msg, fn) => window.confirm(msg) && act.run(async () => { await fn(); lista.reload(); setSel(null); });

  return (
    <>
      <div className="head">
        <h2>{ref ? 'Assegnazioni' : 'I miei corsi'}</h2>
        {ref && <button className="primary" onClick={() => setNuovo(true)}>Assegna un corso</button>}
      </div>
      <div className="filters">
        <Sel value={f.stato} onChange={set('stato')} ph="Tutti gli stati" opts={STATI.map((s) => [s, s])} />
        <Sel value={f.categoria} onChange={set('categoria')} ph="Tutte le categorie" opts={(cat.data || []).map((c) => [c, c])} />
        {ref && <Sel value={f.corsoId} onChange={set('corsoId')} ph="Tutti i corsi" opts={(corsi.data || []).map((c) => [c.id, c.titolo])} />}
        {ref && <Sel value={f.dipendenteId} onChange={set('dipendenteId')} ph="Tutti i dipendenti" opts={(dip.data || []).map((d) => [d.id, `${d.cognome} ${d.nome}`])} />}
        <label className="f inline"><span>Scade dal</span><input type="date" value={f.scadenzaDa} onChange={(e) => set('scadenzaDa')(e.target.value)} /></label>
        <label className="f inline"><span>al</span><input type="date" value={f.scadenzaA} onChange={(e) => set('scadenzaA')(e.target.value)} /></label>
      </div>
      <Err e={act.err || lista.error} />
      {lista.loading && !lista.data ? <Loading /> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Corso</th>{ref && <th>Dipendente</th>}<th>Categoria</th><th>Assegnato</th><th>Scadenza</th><th>Stato</th><th></th></tr></thead>
            <tbody>
              {(lista.data || []).map((a) => (
                <tr key={a.id}>
                  <td>{a.corso.titolo}{a.corso.obbligatorio && <small className="tag">Obbligatorio</small>}</td>
                  {ref && <td>{a.dipendente.cognome} {a.dipendente.nome}</td>}
                  <td>{a.corso.categoria}</td>
                  <td>{fd(a.dataAssegnazione)}</td>
                  <td>{fd(a.dataScadenza)}</td>
                  <td><Badge s={a.stato} /></td>
                  <td className="actions">
                    <button className="link" onClick={() => { act.setErr(''); setSel(a); }}>{ref ? 'Modifica' : 'Dettaglio'}</button>
                    {!ref && ['Assegnato', 'Scaduto'].includes(a.stato) && (
                      <button className="primary small" onClick={() => conferma(`Segnare "${a.corso.titolo}" come completato?`, () => api(`/assegnazioni-corsi/${a.id}/completa`, { method: 'PUT' }))}>Segna completato</button>
                    )}
                    {ref && ['Assegnato', 'Scaduto'].includes(a.stato) && (
                      <button className="link danger" onClick={() => conferma(`Annullare l'assegnazione di "${a.corso.titolo}" a ${a.dipendente.nome} ${a.dipendente.cognome}?`, () => api(`/assegnazioni-corsi/${a.id}/annulla`, { method: 'PUT' }))}>Annulla</button>
                    )}
                  </td>
                </tr>
              ))}
              {lista.data?.length === 0 && <tr><td colSpan="7" className="muted">Nessuna assegnazione con questi filtri.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {sel && !ref && <Dettaglio a={sel} onClose={() => setSel(null)} />}
      {sel && ref && <ModificaAssegnazione a={sel} onClose={() => setSel(null)} onDone={() => { setSel(null); lista.reload(); }} />}
      {nuovo && <NuovaAssegnazione corsi={(corsi.data || []).filter((c) => c.attivo)} dip={dip.data || []} onClose={() => setNuovo(false)} onDone={() => { setNuovo(false); lista.reload(); }} />}
    </>
  );
}

function Dettaglio({ a, onClose }) {
  const c = a.corso;
  return (
    <Modal title={c.titolo} onClose={onClose}>
      <p>{c.descrizione || 'Nessuna descrizione.'}</p>
      <dl>
        <dt>Categoria</dt><dd>{c.categoria}</dd>
        <dt>Durata</dt><dd>{c.durataOre} ore</dd>
        <dt>Tipo</dt><dd>{c.obbligatorio ? 'Obbligatorio' : 'Facoltativo'}</dd>
        <dt>Assegnato il</dt><dd>{fd(a.dataAssegnazione)}</dd>
        <dt>Scadenza</dt><dd>{fd(a.dataScadenza)}</dd>
        <dt>Stato</dt><dd><Badge s={a.stato} /></dd>
        {a.dataCompletamento && <><dt>Completato il</dt><dd>{fd(a.dataCompletamento)}</dd></>}
      </dl>
      <div className="row"><button onClick={onClose}>Chiudi</button></div>
    </Modal>
  );
}

function ModificaAssegnazione({ a, onClose, onDone }) {
  const [scad, setScad] = useState(a.dataScadenza);
  const [stato, setStato] = useState(a.stato);
  const { busy, err, run } = useAction();
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const body = { dataScadenza: scad };
      if (stato !== a.stato) body.stato = stato;
      await api(`/assegnazioni-corsi/${a.id}`, { method: 'PUT', body });
      onDone();
    });
  };
  return (
    <Modal title="Modifica assegnazione" onClose={onClose}>
      <p><strong>{a.corso.titolo}</strong> · {a.dipendente.nome} {a.dipendente.cognome}</p>
      <form onSubmit={save}>
        <Err e={err} />
        <F l="Data di scadenza"><input type="date" required value={scad} onChange={(e) => setScad(e.target.value)} /></F>
        <F l="Stato"><Sel value={stato} onChange={setStato} ph="" opts={STATI.map((s) => [s, s])} /></F>
        <div className="row"><button type="button" onClick={onClose}>Chiudi</button><button className="primary" disabled={busy}>{busy ? 'Salvataggio…' : 'Salva modifiche'}</button></div>
      </form>
    </Modal>
  );
}

function NuovaAssegnazione({ corsi, dip, onClose, onDone }) {
  const [v, setV] = useState({ corsoId: '', dipendenteId: '', dataScadenza: '' });
  const { busy, err, run } = useAction();
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/assegnazioni-corsi', { method: 'POST', body: { corsoId: +v.corsoId, dipendenteId: +v.dipendenteId, dataScadenza: v.dataScadenza } });
      onDone();
    });
  };
  return (
    <Modal title="Assegna un corso" onClose={onClose}>
      <form onSubmit={save}>
        <Err e={err} />
        <F l="Corso (solo attivi)"><select required value={v.corsoId} onChange={(e) => setV({ ...v, corsoId: e.target.value })}><option value="">Scegli…</option>{corsi.map((c) => <option key={c.id} value={c.id}>{c.titolo}</option>)}</select></F>
        <F l="Dipendente"><select required value={v.dipendenteId} onChange={(e) => setV({ ...v, dipendenteId: e.target.value })}><option value="">Scegli…</option>{dip.map((d) => <option key={d.id} value={d.id}>{d.cognome} {d.nome}</option>)}</select></F>
        <F l="Data di scadenza"><input type="date" required value={v.dataScadenza} onChange={(e) => setV({ ...v, dataScadenza: e.target.value })} /></F>
        <div className="row"><button type="button" onClick={onClose}>Annulla</button><button className="primary" disabled={busy}>{busy ? 'Salvataggio…' : 'Assegna corso'}</button></div>
      </form>
    </Modal>
  );
}

/* ---------- Catalogo corsi (referente) ---------- */
export function Catalogo() {
  const [f, setF] = useState({ categoria: '', attivo: '' });
  const lista = useFetch('/corsi', f);
  const cat = useFetch('/categorie');
  const [edit, setEdit] = useState(null); // null | {} (nuovo) | corso
  const act = useAction();
  const agisci = (fn) => act.run(async () => { await fn(); lista.reload(); cat.reload(); });

  return (
    <>
      <div className="head"><h2>Catalogo corsi</h2><button className="primary" onClick={() => { act.setErr(''); setEdit({}); }}>Nuovo corso</button></div>
      <div className="filters">
        <Sel value={f.categoria} onChange={(v) => setF({ ...f, categoria: v })} ph="Tutte le categorie" opts={(cat.data || []).map((c) => [c, c])} />
        <Sel value={f.attivo} onChange={(v) => setF({ ...f, attivo: v })} ph="Attivi e non attivi" opts={[['true', 'Solo attivi'], ['false', 'Solo non attivi']]} />
      </div>
      <Err e={act.err || lista.error} />
      {lista.loading && !lista.data ? <Loading /> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Titolo</th><th>Categoria</th><th>Ore</th><th>Tipo</th><th>Stato</th><th></th></tr></thead>
            <tbody>
              {(lista.data || []).map((c) => (
                <tr key={c.id} className={c.attivo ? '' : 'off'}>
                  <td>{c.titolo}</td><td>{c.categoria}</td><td>{c.durataOre}</td>
                  <td>{c.obbligatorio ? 'Obbligatorio' : 'Facoltativo'}</td>
                  <td>{c.attivo ? 'Attivo' : 'Non attivo'}</td>
                  <td className="actions">
                    <button className="link" onClick={() => { act.setErr(''); setEdit(c); }}>Modifica</button>
                    <button className="link" onClick={() => agisci(() => api(`/corsi/${c.id}/${c.attivo ? 'disattiva' : 'attiva'}`, { method: 'PUT' }))}>{c.attivo ? 'Disattiva' : 'Riattiva'}</button>
                    <button className="link danger" onClick={() => window.confirm(`Eliminare "${c.titolo}"?`) && agisci(() => api(`/corsi/${c.id}`, { method: 'DELETE' }))}>Elimina</button>
                  </td>
                </tr>
              ))}
              {lista.data?.length === 0 && <tr><td colSpan="6" className="muted">Nessun corso trovato.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {edit && <FormCorso corso={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); lista.reload(); cat.reload(); }} />}
    </>
  );
}

function FormCorso({ corso, onClose, onDone }) {
  const nuovo = !corso.id;
  const [v, setV] = useState({ titolo: '', descrizione: '', categoria: '', durataOre: '', obbligatorio: false, attivo: true, ...corso });
  const { busy, err, run } = useAction();
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const body = { titolo: v.titolo, descrizione: v.descrizione, categoria: v.categoria, durataOre: Number(v.durataOre), obbligatorio: v.obbligatorio, attivo: v.attivo };
      await api(nuovo ? '/corsi' : `/corsi/${corso.id}`, { method: nuovo ? 'POST' : 'PUT', body });
      onDone();
    });
  };
  const s = (k) => (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <Modal title={nuovo ? 'Nuovo corso' : 'Modifica corso'} onClose={onClose}>
      <form onSubmit={save}>
        <Err e={err} />
        <F l="Titolo"><input required value={v.titolo} onChange={s('titolo')} /></F>
        <F l="Descrizione"><textarea rows="3" value={v.descrizione} onChange={s('descrizione')} /></F>
        <div className="two">
          <F l="Categoria"><input required value={v.categoria} onChange={s('categoria')} /></F>
          <F l="Durata (ore)"><input required type="number" min="0.5" step="0.5" value={v.durataOre} onChange={s('durataOre')} /></F>
        </div>
        <label className="check"><input type="checkbox" checked={v.obbligatorio} onChange={s('obbligatorio')} /> Corso obbligatorio</label>
        <label className="check"><input type="checkbox" checked={v.attivo} onChange={s('attivo')} /> Corso attivo (assegnabile)</label>
        <div className="row"><button type="button" onClick={onClose}>Annulla</button><button className="primary" disabled={busy}>{busy ? 'Salvataggio…' : 'Salva corso'}</button></div>
      </form>
    </Modal>
  );
}

/* ---------- Statistiche (referente) ---------- */
export function Statistiche() {
  const [f, setF] = useState({ mese: '', categoria: '' });
  const st = useFetch('/statistiche/academy', f);
  const cat = useFetch('/categorie');
  const rows = st.data || [];
  const tot = rows.reduce((t, r) => ({ a: t.a + r.numeroAssegnazioni, c: t.c + r.numeroCompletamenti }), { a: 0, c: 0 });
  return (
    <>
      <h2>Statistiche</h2>
      <div className="filters">
        <label className="f inline"><span>Mese</span><input type="month" value={f.mese} onChange={(e) => setF({ ...f, mese: e.target.value })} /></label>
        <Sel value={f.categoria} onChange={(v) => setF({ ...f, categoria: v })} ph="Tutte le categorie" opts={(cat.data || []).map((c) => [c, c])} />
        {f.mese && <button className="link" onClick={() => setF({ ...f, mese: '' })}>Tutti i mesi</button>}
      </div>
      <Err e={st.error} />
      {st.loading && !st.data ? <Loading /> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Mese</th><th>Categoria</th><th>Assegnazioni</th><th>Completamenti</th><th className="wide">Completamento</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.mese + r.categoria}>
                  <td>{r.mese}</td><td>{r.categoria}</td><td>{r.numeroAssegnazioni}</td><td>{r.numeroCompletamenti}</td>
                  <td><div className="bar"><i style={{ width: `${r.percentualeCompletamento}%` }} /><span>{r.percentualeCompletamento}%</span></div></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan="5" className="muted">Nessun dato per questi filtri.</td></tr>}
            </tbody>
            {rows.length > 0 && <tfoot><tr><td colSpan="2">Totale</td><td>{tot.a}</td><td>{tot.c}</td><td>{tot.a ? Math.round((tot.c / tot.a) * 1000) / 10 : 0}%</td></tr></tfoot>}
          </table>
        </div>
      )}
      <p className="muted">Le assegnazioni annullate non sono conteggiate. Il mese è quello di assegnazione.</p>
    </>
  );
}
