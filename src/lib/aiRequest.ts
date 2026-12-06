/* Autenticazione tecnica trasparente e separata per l'IA. Le credenziali
 * della piattaforma restano sul server; il token di sessione non finisce in URL. */
let tokenInMemory = '';
let pending: Promise<string> | null = null;

function storageKey(): string {
  if (typeof window === 'undefined') return 'widget-proporzioni-ia';
  const frame = new URLSearchParams(window.location.search).get('cornice');
  return frame && /^[\w-]{1,80}$/.test(frame) ? `widget-proporzioni-ia:${frame}` : 'widget-proporzioni-ia';
}
function readStored(): string {
  try { return sessionStorage.getItem(storageKey()) || tokenInMemory; } catch { return tokenInMemory; }
}
function saveToken(value: string): void {
  tokenInMemory = value;
  try { if (value) sessionStorage.setItem(storageKey(), value); else sessionStorage.removeItem(storageKey()); } catch { /* resta solo in memoria */ }
}
async function sessionToken(): Promise<string> {
  const existing = readStored();
  if (existing) return existing;
  if (!pending) pending = (async () => {
    // Nessun cookie mandato o accettato: non sostituisce l'eventuale login
    // personale e funziona anche nel blog con cookie di terze parti bloccati.
    const response = await fetch('/api/auth/sign-in/anonymous', {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    if (!response.ok) throw new Error(response.status === 429 ? 'Troppe richieste. Attendi un momento e riprova.' : 'Il servizio IA non è disponibile. Riprova.');
    const signed = response.headers.get('set-auth-token');
    if (!signed) throw new Error('Non riesco ad avviare la sessione IA. Riprova.');
    saveToken(signed);
    return signed;
  })().finally(() => { pending = null; });
  return pending;
}

/** Pre-riscalda silenziosamente il token anonimo di sessione IA prima che
 * l'utente prema RICONOSCI o il microfono, eliminando un round-trip di rete. */
export function warmAiSession(): void {
  if (typeof window === 'undefined') return;
  if (readStored() || pending) return;
  void sessionToken().catch(() => {});
}

/** POST autenticato: se la sessione è scaduta si richiede un solo token nuovo. */
export async function aiRequest(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  async function send(): Promise<Response> {
    const token = await sessionToken();
    return fetch(path, {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body), signal,
    });
  }
  let response = await send();
  if (response.status === 401) { saveToken(''); response = await send(); }
  return response;
}
