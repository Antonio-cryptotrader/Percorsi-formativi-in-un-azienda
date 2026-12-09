import { useState, useEffect } from 'react';
import { setToken, onUnauthorized } from './api';
import { Login, Dashboard, Assegnazioni, Catalogo, Statistiche } from './pages.jsx';

// Ogni ruolo vede solo le voci di menu a lui riservate.
const MENU = {
  DIPENDENTE: [['dash', 'Dashboard'], ['corsi', 'I miei corsi']],
  REFERENTE: [['dash', 'Dashboard'], ['catalogo', 'Catalogo corsi'], ['assegn', 'Assegnazioni'], ['stat', 'Statistiche']],
};

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const [page, setPage] = useState('dash');

  const logout = () => {
    setToken(null);
    localStorage.removeItem('user');
    setUser(null);
    setPage('dash');
  };
  useEffect(() => onUnauthorized(logout), []);

  if (!user) {
    return <Login onLogin={(u) => { localStorage.setItem('user', JSON.stringify(u)); setUser(u); }} />;
  }

  const voci = MENU[user.ruolo];
  const current = voci.some(([k]) => k === page) ? page : 'dash';
  const ref = user.ruolo === 'REFERENTE';

  return (
    <div className="app">
      <aside>
        <h1>Academy</h1>
        <nav>
          {voci.map(([k, label]) => (
            <button key={k} className={k === current ? 'on' : ''} onClick={() => setPage(k)}>{label}</button>
          ))}
        </nav>
        <div className="who">
          <strong>{user.nome} {user.cognome}</strong>
          <span>{ref ? 'Referente Academy' : 'Dipendente'}</span>
          <button className="link" onClick={logout}>Esci</button>
        </div>
      </aside>
      <main>
        {current === 'dash' && <Dashboard user={user} />}
        {current === 'corsi' && <Assegnazioni isRef={false} />}
        {current === 'catalogo' && <Catalogo />}
        {current === 'assegn' && <Assegnazioni isRef />}
        {current === 'stat' && <Statistiche />}
      </main>
    </div>
  );
}
