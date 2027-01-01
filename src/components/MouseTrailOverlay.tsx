import React, { useEffect, useRef, useState } from 'react';
import { MousePointer2, X } from 'lucide-react';

interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

interface EmberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface MouseTrailOverlayProps {
  virtualMouseEnabled: boolean;
  onDisableVirtualMouse?: () => void;
}

export const MouseTrailOverlay: React.FC<MouseTrailOverlayProps> = ({
  virtualMouseEnabled,
  onDisableVirtualMouse,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef<TrailPoint[]>([]);
  const sparksRef = useRef<EmberSpark[]>([]);
  const rafRef = useRef<number | null>(null);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>(() => ({
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 180,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 240,
  }));
  const [cursorPressed, setCursorPressed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const pushTrailPoint = (x: number, y: number) => {
      const now = performance.now();
      const pts = pointsRef.current;
      const last = pts[pts.length - 1];
      if (last && Math.hypot(x - last.x, y - last.y) < 2) return;
      pts.push({ x, y, t: now });
      if (pts.length > 42) pts.shift();

      if (Math.random() < 0.45 && sparksRef.current.length < 70) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.4 + Math.random() * 1.4;
        sparksRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.5,
          life: 0,
          maxLife: 24 + Math.random() * 18,
          size: 1.6 + Math.random() * 2.2,
        });
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || virtualMouseEnabled) {
        pushTrailPoint(e.clientX, e.clientY);
        if (virtualMouseEnabled) {
          setCursorPos({ x: e.clientX, y: e.clientY });
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!virtualMouseEnabled || e.touches.length === 0) return;
      const touch = e.touches[0];
      pushTrailPoint(touch.clientX, touch.clientY);
      setCursorPos({ x: touch.clientX, y: touch.clientY });
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (!virtualMouseEnabled || e.touches.length === 0) return;
      const touch = e.touches[0];
      setCursorPressed(true);
      setCursorPos({ x: touch.clientX, y: touch.clientY });
      pushTrailPoint(touch.clientX, touch.clientY);
    };

    const handleTouchEnd = () => {
      if (virtualMouseEnabled) setCursorPressed(false);
    };

    const handlePointerDown = () => setCursorPressed(true);
    const handlePointerUp = () => setCursorPressed(false);

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });

    const MAX_AGE_MS = 420;

    const render = () => {
      const now = performance.now();
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      // Keep only recent trail points
      const pts = pointsRef.current.filter((p) => now - p.t < MAX_AGE_MS);
      pointsRef.current = pts;

      // Draw smooth continuous round paintbrush stroke (tapered organic ribbon)
      if (pts.length > 1) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const pPrev = i > 1 ? pts[i - 2] : p0;
          const mid0x = (pPrev.x + p0.x) / 2;
          const mid0y = (pPrev.y + p0.y) / 2;
          const mid1x = (p0.x + p1.x) / 2;
          const mid1y = (p0.y + p1.y) / 2;

          const age = 1 - (now - p1.t) / MAX_AGE_MS;
          const alpha = Math.max(0, Math.min(1, age));
          const progress = i / pts.length;
          const brushWidth = 2 + Math.pow(progress, 0.85) * alpha * 14;

          // Outer dark-orange brush border
          ctx.beginPath();
          ctx.moveTo(mid0x, mid0y);
          ctx.quadraticCurveTo(p0.x, p0.y, mid1x, mid1y);
          ctx.strokeStyle = `rgba(154, 52, 18, ${alpha * 0.5})`;
          ctx.lineWidth = brushWidth + 4;
          ctx.stroke();

          // Smooth orange paint stroke
          ctx.beginPath();
          ctx.moveTo(mid0x, mid0y);
          ctx.quadraticCurveTo(p0.x, p0.y, mid1x, mid1y);
          ctx.strokeStyle = `rgba(249, 115, 22, ${alpha * 0.92})`;
          ctx.lineWidth = brushWidth;
          ctx.stroke();

          // Soft cream-amber brush core highlight
          if (alpha > 0.3) {
            ctx.beginPath();
            ctx.moveTo(mid0x, mid0y);
            ctx.quadraticCurveTo(p0.x, p0.y, mid1x, mid1y);
            ctx.strokeStyle = `rgba(255, 237, 213, ${(alpha - 0.25) * 0.65})`;
            ctx.lineWidth = Math.max(1, brushWidth * 0.32);
            ctx.stroke();
          }
        }
      }

      // Draw soft round orange brush droplets/sparks
      const nextSparks: EmberSpark[] = [];
      for (const s of sparksRef.current) {
        s.life += 1;
        if (s.life >= s.maxLife) continue;
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.03;
        const alpha = 1 - s.life / s.maxLife;
        const radius = Math.max(0.8, s.size * alpha);
        ctx.beginPath();
        ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(251, 146, 60, ${alpha * 0.85})`;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = `rgba(154, 52, 18, ${alpha * 0.55})`;
        ctx.stroke();
        nextSparks.push(s);
      }
      sparksRef.current = nextSparks;

      rafRef.current = window.requestAnimationFrame(render);
    };

    rafRef.current = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [virtualMouseEnabled]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-[9998]"
        aria-hidden="true"
      />

      {/* Virtual orange touch cursor (activated by secret code "mouse") */}
      {virtualMouseEnabled && (
        <>
          <div
            className="pointer-events-none fixed z-[9999] transition-transform duration-75"
            style={{
              left: cursorPos.x,
              top: cursorPos.y,
              transform: `translate(-2px, -2px) scale(${cursorPressed ? 0.88 : 1})`,
              filter: 'drop-shadow(0 3px 8px rgba(154, 52, 18, 0.55))',
            }}
            aria-hidden="true"
          >
            <svg width="30" height="30" viewBox="0 0 28 28" fill="none">
              <path
                d="M4 3L23.5 14L14.5 16.2L11.2 24.5L4 3Z"
                fill="#F97316"
                stroke="#9A3412"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {onDisableVirtualMouse && (
            <button
              type="button"
              onClick={onDisableVirtualMouse}
              className="fixed bottom-4 left-4 z-[9999] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F97316] hover:bg-[#EA580C] border-2 border-[#9A3412] text-white text-[11px] font-black shadow-lg cursor-pointer"
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span>إيقاف الماوس</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </>
      )}
    </>
  );
};
