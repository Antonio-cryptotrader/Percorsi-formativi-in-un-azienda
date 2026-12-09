const BASE = import.meta.env.VITE_API_URL || '/api';
let token = localStorage.getItem('token');
let onExpired = () => {};

export const setToken = (t) => {
  token = t;
  t ? localStorage.setItem('token', t) : localStorage.removeItem('token');
};
export const onUnauthorized = (fn) => { onExpired = fn; };

export async function api(path, { method = 'GET', body, params } = {}) {
  const qs = new URLSearchParams(
    Object.entries(params || {}).filter(([, v]) => v !== '' && v != null)
  ).toString();
  let res;
  try {
    res = await fetch(`${BASE}${path}${qs ? '?' + qs : ''}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Server non raggiungibile. Controlla che il backend sia avviato.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) { onExpired(); }
    const dett = data.dettagli?.map((d) => d.messaggio).join('; ');
    throw new Error([data.errore || 'Errore imprevisto', dett].filter(Boolean).join(': '));
  }
  return data;
}
