/* Solo build Render. Sostituisce cloudflare:workers tramite alias Vite;
 * i valori rimangono sul server e sono letti dal processo in fase runtime.
 * Nessuna variabile, credenziale o database è inclusa nello ZIP.
 * R2 è un binding Cloudflare, non una stringa d'ambiente: su Render si
 * usa eventualmente il ramo S3 compatibile di storage.server.ts. */
export const env = new Proxy({} as Cloudflare.Env, {
  get(_target, key) {
    if (key === 'STORAGE') return undefined;
    return typeof key === 'string' ? process.env[key] : undefined;
  },
});

