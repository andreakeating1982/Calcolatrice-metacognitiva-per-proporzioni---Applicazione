import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { Calculator, Check, Copy, Mail } from 'lucide-react';

export const DESMOS_URL = 'https://www.desmos.com/scientific?lang=it';

/** Indirizzo email predefinito per l'invio diretto del PDF (modificabile dall'utente). */
export const DEFAULT_SHARE_EMAIL = 'andrea.centinaro@gmail.com';

/** Verifica che il destinatario inserito sia un indirizzo email valido. */
export function isEmailDestination(raw: string): boolean {
  const s = raw.trim().replace(/^mailto:/i, '').trim();
  if (!s || /^https?:\/\//i.test(s) || s.includes('/')) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.split(/[;,]/)[0]?.trim() || '');
}

/**
 * In un iframe auto-alto (Blogger) misura la porzione visibile del viewport
 * senza alterare `body.style.position`, evitando salti di scroll.
 */
function useEmbeddedVisibleRect(open: boolean) {
  const [rect, setRect] = useState<{ top: number; height: number } | null>(null);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || window.self === window.top) {
      setRect(null);
      return;
    }
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;inset:0;pointer-events:none;visibility:hidden;z-index:-1;';
    document.documentElement.appendChild(probe);

    const io = new IntersectionObserver(
      entries => {
        const entry = entries[0];
        if (!entry) return;
        const ir = entry.intersectionRect;
        const br = entry.boundingClientRect;
        if (ir.height >= 120) {
          setRect({ top: Math.max(0, ir.top - br.top), height: ir.height });
        }
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    io.observe(probe);
    const interval = window.setInterval(() => {
      io.unobserve(probe);
      io.observe(probe);
    }, 350);

    return () => {
      window.clearInterval(interval);
      io.disconnect();
      probe.remove();
    };
  }, [open]);

  return rect;
}

/**
 * Finestra modale accessibile condivisa (stesso modello di Mappe Matematica e Fisica):
 * sfondo scuro solido, card `#faf8f5` opaca e ben contrastata, trap focus Tab,
 * chiusura ESC / clic esterno / pulsante principale `← TORNA ALL'ESERCIZIO`.
 */
export function ReturnModalFrame({
  open,
  titleId,
  descId,
  ariaLabel,
  testId,
  onClose,
  children,
}: {
  open: boolean;
  titleId: string;
  descId: string;
  ariaLabel?: string;
  testId?: string;
  onClose: () => void;
  children: (returnBtnRef: React.RefObject<HTMLButtonElement | null>) => ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnBtnRef = useRef<HTMLButtonElement | null>(null);
  const visibleRect = useEmbeddedVisibleRect(open);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (!active || !dialogRef.current.contains(active) || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || !dialogRef.current.contains(active) || active === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    window.addEventListener('keydown', handleKeyDown);
    const t = window.setTimeout(() => {
      returnBtnRef.current?.focus({ preventScroll: true });
    }, 40);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(t);
      if (previous && document.contains(previous)) previous.focus();
    };
  }, [open, handleKeyDown]);

  if (!open) return null;

  const containerStyle: CSSProperties = visibleRect
    ? {
        top: `${Math.round(visibleRect.top)}px`,
        height: `${Math.round(visibleRect.height)}px`,
        bottom: 'auto',
      }
    : {};

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      style={{
        backgroundColor: 'rgba(30, 22, 16, 0.58)',
        ...containerStyle,
      }}
      data-testid={testId}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        aria-label={ariaLabel}
        onClick={e => e.stopPropagation()}
        className="equation-widget lf-return-dialog"
      >
        <div className="lf-return-inner">{children(returnBtnRef)}</div>
      </div>
    </div>
  );
}

/**
 * Pannello CALCOLATRICE SCIENTIFICA — promemoria coordinato dopo l'apertura
 * di Desmos in una nuova scheda.
 */
export default function CalculatorPanel({ onClose }: { onClose: () => void }) {
  return (
    <ReturnModalFrame
      open={true}
      titleId="calc-return-title"
      descId="calc-return-desc"
      ariaLabel="Calcolatrice scientifica aperta in una nuova scheda"
      testId="calculator-overlay"
      onClose={onClose}
    >
      {returnBtnRef => (
        <>
          <div className="lf-return-icon" aria-hidden="true">
            <Calculator className="h-7 w-7" />
          </div>

          <h2 id="calc-return-title" className="lf-return-title">
            CALCOLATRICE SCIENTIFICA APERTA IN UNA NUOVA SCHEDA
          </h2>

          <p id="calc-return-desc" className="clone-natural lf-return-desc">
            Quando hai finito con la calcolatrice scientifica, premi il pulsante qui sotto per tornare subito al tuo esercizio.
          </p>

          <div className="lf-return-actions">
            <button
              ref={returnBtnRef}
              type="button"
              onClick={onClose}
              className="clone-button primary lf-return-btn"
              aria-label="Chiudi il promemoria e torna all'esercizio"
              data-testid="calculator-close"
            >
              ← TORNA ALL&apos;ESERCIZIO
            </button>
          </div>

          <div className="lf-return-links">
            <a
              href={DESMOS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="lf-return-link"
              data-testid="calculator-newtab-link"
            >
              RIAPRI LA CALCOLATRICE SCIENTIFICA ↗
            </a>
          </div>
        </>
      )}
    </ReturnModalFrame>
  );
}

/**
 * Finestra di rientro mostrata dopo la preparazione dell'email con il PDF finale
 * dello svolgimento (identica nel funzionamento a Mappe Matematica e Fisica):
 * offre `COPIA LINK DIRETTO DEL PDF`, `← TORNA ALL'ESERCIZIO` e i due soli link
 * inferiori `APRI CON GMAIL ↗` e `SCARICA PDF ↓`.
 */
export function ShareReturnPanel({
  open,
  destination,
  sharePdfUrl,
  localPdfUrl,
  pdfName,
  gmailUrl,
  exerciseLabel,
  onClose,
}: {
  open: boolean;
  destination: string;
  sharePdfUrl: string | null;
  localPdfUrl: string | null;
  pdfName: string;
  gmailUrl: string;
  exerciseLabel?: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const copyLink = async () => {
    if (!sharePdfUrl) return;
    try {
      await navigator.clipboard.writeText(sharePdfUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard non disponibile */
    }
  };

  return (
    <ReturnModalFrame
      open={open}
      titleId="share-return-title"
      descId="share-return-desc"
      testId="share-return-overlay"
      onClose={onClose}
    >
      {returnBtnRef => (
        <>
          <div className="lf-return-icon" aria-hidden="true">
            <Mail className="h-7 w-7" />
          </div>

          <h2 id="share-return-title" className="lf-return-title">
            MESSAGGIO EMAIL PRONTO CON IL PDF
          </h2>

          {exerciseLabel && <span className="lf-return-badge">{exerciseLabel}</span>}

          <p id="share-return-desc" className="clone-natural lf-return-desc">
            {sharePdfUrl ? (
              <>
                È stata aperta la composizione email verso{' '}
                <strong className="lf-return-dest">
                  {destination.includes('@') ? (
                    <>
                      {destination.slice(0, destination.indexOf('@') + 1)}
                      <wbr />
                      {destination.slice(destination.indexOf('@') + 1)}
                    </>
                  ) : (
                    destination
                  )}
                </strong>{' '}
                con il link diretto al PDF dello svolgimento. Quando hai inviato il messaggio premi qui sotto per tornare alla pagina finale.
              </>
            ) : (
              <>
                È stata aperta la composizione email verso{' '}
                <strong className="lf-return-dest">
                  {destination.includes('@') ? (
                    <>
                      {destination.slice(0, destination.indexOf('@') + 1)}
                      <wbr />
                      {destination.slice(destination.indexOf('@') + 1)}
                    </>
                  ) : (
                    destination
                  )}
                </strong>
                . Puoi scaricare qui sotto il file PDF per allegarlo al messaggio, poi premi il pulsante per tornare alla pagina finale.
              </>
            )}
          </p>

          <div className="lf-return-actions">
            {sharePdfUrl && (
              <button
                type="button"
                data-testid="copy-pdf-link-btn"
                onClick={() => void copyLink()}
                className="clone-button pale lf-return-copy-btn"
              >
                {copied ? (
                  <>
                    <Check className="h-5 w-5" aria-hidden="true" />
                    LINK DIRETTO DEL PDF COPIATO
                  </>
                ) : (
                  <>
                    <Copy className="h-5 w-5" aria-hidden="true" />
                    COPIA LINK DIRETTO DEL PDF
                  </>
                )}
              </button>
            )}

            <button
              ref={returnBtnRef}
              type="button"
              data-testid="share-return-btn"
              onClick={onClose}
              className="clone-button primary lf-return-btn"
            >
              ← TORNA ALL&apos;ESERCIZIO
            </button>
          </div>

          <div className="lf-return-links">
            <a
              href={gmailUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="share-open-gmail"
              className="lf-return-link"
            >
              APRI CON GMAIL ↗
            </a>

            {(localPdfUrl || sharePdfUrl) && (
              <a
                href={localPdfUrl || sharePdfUrl || '#'}
                download={pdfName}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="share-download-pdf"
                className="lf-return-link"
              >
                SCARICA PDF ↓
              </a>
            )}
          </div>
        </>
      )}
    </ReturnModalFrame>
  );
}
