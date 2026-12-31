import React, { useEffect, useRef, useState } from 'react';

interface GlitchSlice {
  topPct: number;
  heightPx: number;
  shiftPx: number;
  tint: string;
}

/**
 * Full-screen falling binary (0/1) matrix rain + CRT scanlines + periodic glitch slices
 * activated by secret code `1010`.
 */
export const HackerMatrixOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [slices, setSlices] = useState<GlitchSlice[]>([]);
  const [flashActive, setFlashActive] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fontSize = 15;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let columns = Math.max(1, Math.floor(width / fontSize));
    let drops = new Array<number>(columns).fill(0).map(() => Math.floor(Math.random() * -40));

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      columns = Math.max(1, Math.floor(width / fontSize));
      drops = new Array<number>(columns).fill(0).map((_, i) => drops[i] ?? Math.floor(Math.random() * -30));
    };

    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (now - lastDraw < 48) return;
      lastDraw = now;

      ctx.fillStyle = 'rgba(2, 8, 4, 0.14)';
      ctx.fillRect(0, 0, width, height);

      ctx.font = `700 ${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const y = drops[i] * fontSize;
        if (y >= 0) {
          const bit = Math.random() > 0.5 ? '1' : '0';
          const isHead = Math.random() > 0.84;
          ctx.fillStyle = isHead ? '#D9FFE2' : Math.random() > 0.45 ? '#00FF41' : '#00A832';
          ctx.fillText(bit, i * fontSize, y);
        }
        if (y > height && Math.random() > 0.965) {
          drops[i] = Math.floor(Math.random() * -18);
        } else {
          drops[i] += 1;
        }
      }
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Periodic glitch distortion slices simulating a hacked terminal display
  useEffect(() => {
    let timeoutId = 0;
    const scheduleGlitch = () => {
      const delay = 2200 + Math.random() * 3400;
      timeoutId = window.setTimeout(() => {
        const count = 2 + Math.floor(Math.random() * 4);
        const generated: GlitchSlice[] = Array.from({ length: count }).map(() => ({
          topPct: Math.random() * 94,
          heightPx: 3 + Math.random() * 14,
          shiftPx: (Math.random() - 0.5) * 32,
          tint:
            Math.random() > 0.72
              ? 'rgba(255, 0, 60, 0.16)'
              : Math.random() > 0.5
              ? 'rgba(0, 255, 213, 0.18)'
              : 'rgba(0, 255, 65, 0.2)',
        }));
        setSlices(generated);
        if (Math.random() > 0.65) {
          setFlashActive(true);
          window.setTimeout(() => setFlashActive(false), 90);
        }
        window.setTimeout(() => {
          setSlices([]);
          scheduleGlitch();
        }, 120 + Math.random() * 140);
      }, delay);
    };
    scheduleGlitch();
    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full opacity-55 block" />
      <div className="hacker-scanlines fixed inset-0 opacity-65" />
      {flashActive && (
        <div className="fixed inset-0 bg-[#00FF41]/10 mix-blend-screen" />
      )}
      {slices.map((s, idx) => (
        <div
          key={idx}
          style={{
            top: `${s.topPct}%`,
            height: `${s.heightPx}px`,
            transform: `translateX(${s.shiftPx}px)`,
            background: `linear-gradient(90deg, transparent 0%, ${s.tint} 18%, rgba(0,255,65,0.28) 52%, ${s.tint} 82%, transparent 100%)`,
          }}
          className="fixed left-0 right-0 z-[2] mix-blend-screen"
        />
      ))}
      <div className="fixed inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/45" />
    </div>
  );
};
