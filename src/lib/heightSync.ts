/** Sincronizzazione con una cornice esterna: nessun accesso al DOM del blog.
 * Misura il contenuto in flusso, non l'altezza del viewport dell'iframe,
 * evitando così la crescita progressiva e permettendo anche di restringerlo.
 */
export function initHeightSync(): () => void {
  if (window.self === window.top) return () => {};
  const html = document.documentElement;
  const body = document.body;
  const token = new URLSearchParams(window.location.search).get('cornice');
  html.classList.add('lf-embedded');
  let lastHeight = 0;
  let lastTime = 0;
  let frame = 0;
  let disposed = false;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const timers: ReturnType<typeof setTimeout>[] = [];

  function measure(): number {
    // Il body è a dimensione naturale: non usare scrollHeight del documento,
    // che non scende sotto l'altezza corrente del viewport dell'iframe.
    const bodyRect = body.getBoundingClientRect();
    let bottom = bodyRect.bottom + window.scrollY;
    for (const el of Array.from(body.children)) {
      if (!(el instanceof HTMLElement)) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.position === 'fixed' || style.position === 'absolute') continue;
      const rect = el.getBoundingClientRect();
      if (!rect.height) continue;
      bottom = Math.max(bottom, rect.bottom + window.scrollY + (parseFloat(style.marginBottom) || 0));
    }
    return Math.ceil(bottom + 2);
  }
  function send(force = false) {
    // Il cropper fissa il body al viewport: la sua altezza non è quella della pagina.
    if (html.hasAttribute('data-lf-crop-open')) return;
    const height = measure();
    if (!Number.isFinite(height) || height < 100 || height > 15000) return;
    const now = Date.now();
    if (!force && Math.abs(height-lastHeight) < 3) return;
    if (!force && now-lastTime < 400 && Math.abs(height-lastHeight) < 30) return;
    lastHeight=height; lastTime=now;
    window.parent.postMessage({type:'labvisivo:height', height, ...(token ? {cornice:token} : {})}, '*');
  }
  function schedule() {
    if (disposed) return;
    if (!frame) frame=requestAnimationFrame(() => {frame=0;send();});
    clearTimeout(settle);
    settle=setTimeout(() => send(), 460);
  }
  function ping(event: MessageEvent) {
    if (event.source !== window.parent || !event.data || event.data.type !== 'labvisivo:ping') return;
    if (token && event.data.cornice !== token) return;
    send(true);
  }
  // Schermo intero attivato dalla cornice (labvisivo:fullscreen): l'app
  // non può vedere :fullscreen del documento esterno, quindi la cornice
  // glielo segnala. Con la classe lf-fullscreen il CSS libera le aree di
  // lavoro dal limite di 640 px e la zona di scrittura resta interamente
  // visibile. Stessa validazione del ping: solo dal nostro parent e, se
  // presente, con il nostro token.
  function fullscreenMessage(event: MessageEvent) {
    if (event.source !== window.parent || !event.data || event.data.type !== 'labvisivo:fullscreen') return;
    if (token && event.data.cornice !== token) return;
    html.classList.toggle('lf-fullscreen', event.data.active === true);
    schedule();
  }
  const resizeObserver = new ResizeObserver(schedule);
  resizeObserver.observe(body);
  const mutationObserver = new MutationObserver(schedule);
  mutationObserver.observe(body, {subtree:true, childList:true, attributes:true, characterData:true});
  window.addEventListener('message', ping);
  window.addEventListener('message', fullscreenMessage);
  window.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);
  window.addEventListener('lf:crop-closed', schedule);
  document.fonts?.ready.then(schedule).catch(() => {});
  schedule();
  for (const delay of [250, 800, 1500, 3000]) timers.push(setTimeout(schedule,delay));
  return () => {
    disposed = true;
    resizeObserver.disconnect(); mutationObserver.disconnect();
    window.removeEventListener('message',ping);
    window.removeEventListener('message',fullscreenMessage);
    html.classList.remove('lf-fullscreen');
    window.removeEventListener('resize',schedule);
    window.removeEventListener('load',schedule);
    window.removeEventListener('lf:crop-closed',schedule);
    cancelAnimationFrame(frame); clearTimeout(settle); timers.forEach(clearTimeout);
    html.classList.remove('lf-embedded');
  };
}

