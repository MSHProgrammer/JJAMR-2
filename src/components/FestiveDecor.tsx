import React from 'react';
import { motion } from 'motion/react';

const OFFICIAL_JAMR_LOGO_SRC = '/assets/aistudio/_________________3e4a1eea.png';

export const JamrFlameLogo: React.FC<{ size?: number; className?: string }> = ({
  size = 44,
  className = '',
}) => (
  <img
    src={OFFICIAL_JAMR_LOGO_SRC}
    alt="شعار جَمْر"
    width={size}
    height={size}
    style={{ width: size, height: size }}
    className={`rounded-xl object-cover bg-[#100816] border border-orange-500/40 shadow-sm shrink-0 ${className}`}
    draggable={false}
  />
);

export const FestiveHeroArtwork: React.FC = () => (
  <div className="relative w-full max-w-[330px] mx-auto select-none pointer-events-none" aria-hidden="true">
    <div className="absolute inset-0 -z-10 rounded-full bg-gradient-to-tr from-orange-500/35 via-amber-400/25 to-red-500/25 blur-3xl scale-105" />
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="relative rounded-[34px] p-1.5 bg-gradient-to-br from-[#FFB703] via-[#FF6B00] to-[#E62E1B] shadow-[0_22px_50px_-14px_rgba(249,115,22,0.52)]"
    >
      <div className="rounded-[29px] overflow-hidden bg-[#0E0713]">
        <img
          src={OFFICIAL_JAMR_LOGO_SRC}
          alt="جَمْر — ولّع جمعتكم"
          className="w-full h-auto aspect-square object-cover block"
          draggable={false}
        />
      </div>
    </motion.div>
  </div>
);

export const FestiveGarlandStrip: React.FC = () => (
  <div className="w-full overflow-hidden pointer-events-none select-none opacity-85" aria-hidden="true">
    <svg viewBox="0 0 1200 36" className="w-full h-7 sm:h-8" preserveAspectRatio="none">
      <path d="M0 4 Q150 28 300 6 T600 6 T900 6 T1200 6" stroke="#FF8C1A" strokeOpacity="0.38" strokeWidth="2" fill="none" />
      {[
        { x: 60, c: '#FF6B00' },
        { x: 140, c: '#FFB703' },
        { x: 220, c: '#E62E1B' },
        { x: 360, c: '#0D9488' },
        { x: 440, c: '#FFB703' },
        { x: 520, c: '#FF6B00' },
        { x: 660, c: '#E62E1B' },
        { x: 740, c: '#FFB703' },
        { x: 820, c: '#10B981' },
        { x: 960, c: '#FF6B00' },
        { x: 1040, c: '#E62E1B' },
        { x: 1120, c: '#FFB703' },
      ].map((p, idx) => (
        <polygon
          key={idx}
          points={`${p.x - 10},12 ${p.x + 10},12 ${p.x},29`}
          fill={p.c}
          fillOpacity="0.82"
        />
      ))}
    </svg>
  </div>
);
