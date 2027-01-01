import React from 'react';
import { motion } from 'motion/react';

export const OFFICIAL_JAMR_LOGO_SRC = '/assets/aistudio/IMG_4326_0da5026a.png';
export const GALAXY_EMBLEM_SRC = '/assets/galaxy_emblem_clean.jpg';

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
    className={`rounded-xl object-cover bg-[#B92222] border border-[#EF4136]/60 shadow-sm shrink-0 ${className}`}
    draggable={false}
  />
);

export const FestiveHeroArtwork: React.FC<{ galaxyMode?: boolean }> = ({ galaxyMode = false }) => (
  <div className="relative w-full max-w-[320px] mx-auto select-none pointer-events-none" aria-hidden="true">
    <div
      className={`absolute inset-0 -z-10 rounded-full blur-3xl scale-105 ${
        galaxyMode
          ? 'bg-gradient-to-tr from-violet-600/45 via-fuchsia-500/30 to-cyan-400/30'
          : 'bg-gradient-to-tr from-[#B92222]/30 via-[#EF4136]/25 to-[#FFF4E6]/40'
      }`}
    />
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className={`relative rounded-[34px] p-1.5 ${
        galaxyMode
          ? 'bg-gradient-to-br from-cyan-400 via-violet-500 to-fuchsia-500 shadow-[0_22px_50px_-14px_rgba(139,92,246,0.65)]'
          : 'bg-gradient-to-br from-[#EF4136] via-[#B92222] to-[#7F1D1D] shadow-[0_22px_50px_-14px_rgba(185,34,34,0.48)]'
      }`}
    >
      <div className="rounded-[29px] overflow-hidden bg-[#B92222]">
        <img
          src={OFFICIAL_JAMR_LOGO_SRC}
          alt="جَمْر"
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
      <path d="M0 4 Q150 28 300 6 T600 6 T900 6 T1200 6" stroke="#B92222" strokeOpacity="0.3" strokeWidth="2" fill="none" />
      {[
        { x: 60, c: '#B92222' },
        { x: 140, c: '#EF4136' },
        { x: 220, c: '#DC2626' },
        { x: 360, c: '#F59E0B' },
        { x: 440, c: '#B92222' },
        { x: 520, c: '#EF4136' },
        { x: 660, c: '#991B1B' },
        { x: 740, c: '#EF4136' },
        { x: 820, c: '#F59E0B' },
        { x: 960, c: '#B92222' },
        { x: 1040, c: '#EF4136' },
        { x: 1120, c: '#DC2626' },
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
