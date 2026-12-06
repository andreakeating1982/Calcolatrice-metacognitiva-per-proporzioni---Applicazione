/* Solo la build Render: non attribuire attendibilità a un'intestazione che
 * su un servizio Node potrebbe essere inviata o falsificata dal client.
 * Su Cloudflare resta invariato l'uso di cf-connecting-ip del Worker. */
export function sanitizeRenderRequest(request: Request): Request {
  // Nitro/srvx fornisce una richiesta Node «Request-like» che non può essere
  // passata al costruttore Request nativo. Modificare solo l'header sulla
  // richiesta originale preserva il flusso del corpo, il segnale e il runtime.
  // Se per qualche motivo non è modificabile, l'errore blocca la richiesta:
  // non deve mai passare al server un IP fornito dal client come attendibile.
  request.headers.delete('cf-connecting-ip');
  if (request.headers.has('cf-connecting-ip')) {
    throw new Error('Intestazione IP non attendibile non rimossa.');
  }
  return request;
}

