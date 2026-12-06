import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { StrokeRecorder } from "@/lib/strokeRecorder";

export interface StrokePoint {
  x: number;
  y: number;
}

export interface Stroke {
  points: StrokePoint[];
  lineWidth: number;
}

interface MathDrawCanvasProps {
  strokes: Stroke[];
  onStrokesChange: (strokes: Stroke[]) => void;
  tool: "write" | "erase" | "select";
  width?: number;
  height?: number;
  className?: string;
  disabled?: boolean;
  hideWatermark?: boolean;
  /* (26/10, anti-scarabocchi): chiamato quando il canvas ha misurato il
     contenitore ed è davvero pronto a ricevere la scrittura */
  onReady?: () => void;
}

const ERASER_RADIUS = 20;

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.beginPath();
  ctx.strokeStyle = "#3d2e1c";
  ctx.lineWidth = stroke.lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (pts.length === 1) {
    const p = pts[0];
    ctx.arc(p.x, p.y, stroke.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = "#3d2e1c";
    ctx.fill();
    return;
  }

  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const xc = (pts[i].x + pts[i + 1].x) / 2;
    const yc = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

export function MathDrawCanvas({
  strokes,
  onStrokesChange,
  tool,
  width,
  height,
  className = "",
  disabled = false,
  hideWatermark = false,
  onReady,
}: MathDrawCanvasProps) {
  const isEmpty = strokes.length === 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: width || 700, height: height || 180 });
  const [pronto, setPronto] = useState(false);

  const [recorder] = useState(() => new StrokeRecorder());
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  // Il tratto attivo, il cursore gomma e la selezione vivono in ref + rAF:
  // ZERO re-render React durante la scrittura veloce su touch, penna o mouse!
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const eraserPosRef = useRef<{ x: number; y: number } | null>(null);
  const selectRectRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const readySignaledRef = useRef(false);

  const signalReady = useCallback(() => {
    if (readySignaledRef.current) return;
    readySignaledRef.current = true;
    setPronto(true);
    onReadyRef.current?.();
  }, []);

  // Misurazione immediata sincrona prima del primo paint (niente flash "CARICAMENTO…")
  // + ResizeObserver per adattamento fluido.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const measure = (rectW: number, rectH: number) => {
      const nextW = Math.max(120, Math.floor(width || rectW));
      const nextH = Math.max(140, Math.floor(height || rectH));
      setCanvasSize(prev => (prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }));
      if (rectW > 0 || width) signalReady();
    };

    const rect = container.getBoundingClientRect();
    if (rect.width > 0 || width) {
      measure(rect.width, rect.height);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        measure(entry.contentRect.width, entry.contentRect.height);
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [width, height, signalReady]);

  const drawNow = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Griglia leggera
    ctx.strokeStyle = "rgba(176, 95, 60, 0.08)";
    ctx.lineWidth = 0.5;
    const gridSize = 20;
    ctx.beginPath();
    for (let x = gridSize; x < canvas.width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
    }
    for (let y = gridSize; y < canvas.height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    for (const stroke of strokesRef.current) {
      drawStroke(ctx, stroke);
    }

    if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
      drawStroke(ctx, activeStrokeRef.current);
    }

    if (tool === "erase" && eraserPosRef.current) {
      const pos = eraserPosRef.current;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ERASER_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(239, 68, 68, 0.15)";
      ctx.fill();
      ctx.strokeStyle = "rgba(239, 68, 68, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (tool === "select" && selectRectRef.current) {
      const { x1, y1, x2, y2 } = selectRectRef.current;
      ctx.fillStyle = "rgba(6, 182, 212, 0.1)";
      ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.strokeStyle = "rgba(6, 182, 212, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 3]);
      ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.setLineDash([]);
    }
  }, [tool]);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      drawNow();
    });
  }, [drawNow]);

  useEffect(() => {
    drawNow();
  }, [strokes, canvasSize, drawNow]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    },
    [],
  );

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const isNearStroke = (x: number, y: number, stroke: Stroke): boolean => {
    const r2 = ERASER_RADIUS * ERASER_RADIUS;
    for (const point of stroke.points) {
      const dx = point.x - x;
      const dy = point.y - y;
      if (dx * dx + dy * dy < r2) return true;
    }
    return false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const coords = getPointerCoords(e);
    if (!coords) return;

    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* opzionale su alcuni browser */
    }

    if (tool === "write") {
      activeStrokeRef.current = recorder.start(coords);
      scheduleDraw();
    } else if (tool === "erase") {
      eraserPosRef.current = coords;
      const remaining = strokesRef.current.filter((s) => !isNearStroke(coords.x, coords.y, s));
      if (remaining.length !== strokesRef.current.length) {
        strokesRef.current = remaining;
        onStrokesChange(remaining);
      }
      scheduleDraw();
    } else if (tool === "select") {
      selectRectRef.current = { x1: coords.x, y1: coords.y, x2: coords.x, y2: coords.y };
      scheduleDraw();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    const coords = getPointerCoords(e);
    if (!coords) return;

    if (tool === "write" && recorder.active) {
      e.preventDefault();
      // Usa eventuali eventi coalescenti ad alta frequenza (penna / 120Hz touch) per curve più fedeli
      const nativeEv = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
      const coalesced = typeof nativeEv.getCoalescedEvents === "function" ? nativeEv.getCoalescedEvents() : null;
      if (coalesced && coalesced.length > 1 && canvasRef.current) {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        let lastSnapshot = activeStrokeRef.current;
        for (const ce of coalesced) {
          const pt = {
            x: (ce.clientX - rect.left) * (canvas.width / rect.width),
            y: (ce.clientY - rect.top) * (canvas.height / rect.height),
          };
          const snap = recorder.move(pt);
          if (snap) lastSnapshot = snap;
        }
        activeStrokeRef.current = lastSnapshot;
      } else {
        const snapshot = recorder.move(coords);
        if (snapshot) activeStrokeRef.current = snapshot;
      }
      scheduleDraw();
    } else if (tool === "erase" && (activePointerIdRef.current === e.pointerId || e.buttons === 1)) {
      e.preventDefault();
      eraserPosRef.current = coords;
      const remaining = strokesRef.current.filter((s) => !isNearStroke(coords.x, coords.y, s));
      if (remaining.length !== strokesRef.current.length) {
        strokesRef.current = remaining;
        onStrokesChange(remaining);
      }
      scheduleDraw();
    } else if (tool === "select" && selectRectRef.current && activePointerIdRef.current === e.pointerId) {
      e.preventDefault();
      selectRectRef.current = { ...selectRectRef.current, x2: coords.x, y2: coords.y };
      scheduleDraw();
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* già rilasciato */
    }

    if (disabled) {
      recorder.cancel();
      activeStrokeRef.current = null;
      eraserPosRef.current = null;
      selectRectRef.current = null;
      return;
    }

    const coords = getPointerCoords(e);

    if (tool === "write") {
      const finished = recorder.end();
      activeStrokeRef.current = null;
      if (finished) {
        const next = [...strokesRef.current, finished];
        strokesRef.current = next;
        onStrokesChange(next);
      }
    } else if (tool === "select" && selectRectRef.current && coords) {
      const dx = selectRectRef.current.x2 - selectRectRef.current.x1;
      const dy = selectRectRef.current.y2 - selectRectRef.current.y1;
      if (Math.abs(dx) < 5 && Math.abs(dy) < 5) {
        const selectedIndex = strokesRef.current.findIndex((s) => isNearStroke(coords.x, coords.y, s));
        if (selectedIndex >= 0) {
          const selectedStroke = strokesRef.current[selectedIndex];
          const remaining = strokesRef.current.filter((_, i) => i !== selectedIndex);
          onStrokesChange([...remaining, selectedStroke]);
        }
      }
    }

    eraserPosRef.current = null;
    selectRectRef.current = null;
    scheduleDraw();
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden rounded-xl border-2 border-border bg-card shadow-inner shadow-black/[0.04] ring-1 ring-black/[0.04] group ${className}`}
      style={{ minHeight: height || 140 }}
    >
      {!hideWatermark && isEmpty && tool === "write" && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0">
          <div className="text-center opacity-25 transition-opacity duration-300 group-hover:opacity-30">
            <p className="text-base sm:text-lg font-light text-foreground/40 tracking-wide">
              Scrivi qui le espressioni matematiche
            </p>
            <p className="text-sm text-muted-foreground/40 mt-1">
              Usa il mouse, touch o pennino
            </p>
          </div>
        </div>
      )}
      {!pronto && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/60">
          <p className="text-sm tracking-widest text-muted-foreground">CARICAMENTO…</p>
        </div>
      )}
      <canvas
        ref={canvasRef}
        width={canvasSize.width}
        height={canvasSize.height}
        className={`math-grid-pattern block w-full h-full touch-none ${disabled ? "opacity-50" : ""}`}
        style={{
          cursor: disabled ? "not-allowed" : "crosshair",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
}
