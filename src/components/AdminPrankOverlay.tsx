import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { AdminRoomEffect } from '../types/jamr';
import { SoundFX } from '../utils/soundFx';

interface AdminPrankOverlayProps {
  effects?: AdminRoomEffect[];
  localPlayerId: string;
  pinnedBanner?: string | null;
}

export const AdminPrankOverlay: React.FC<AdminPrankOverlayProps> = ({
  effects = [],
  localPlayerId,
  pinnedBanner,
}) => {
  const [now, setNow] = useState(Date.now());
  const [triggeredIds] = useState(() => new Set<string>());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(id);
  }, []);

  const active = effects.filter(
    (e) => e.expiresAt > now && (!e.targetPlayerId || e.targetPlayerId === localPlayerId)
  );

  // Apply root CSS transform/filter pranks dynamically & clean up immediately on expiry
  useEffect(() => {
    const root = document.documentElement;
    const names = new Set(active.map((e) => e.effect));

    // One-shot side effects (confetti / audio)
    for (const e of active) {
      if (triggeredIds.has(e.id)) continue;
      triggeredIds.add(e.id);
      if (e.effect === 'confetti_bomb') {
        confetti({ particleCount: 150, spread: 120, origin: { y: 0.5 } });
        SoundFX.playWin();
      } else if (e.effect === 'siren' || e.effect === 'fake_lose') {
        SoundFX.playWrong();
      } else if (e.effect === 'laugh_sfx' || e.effect === 'warning_popup') {
        SoundFX.playClick();
      }
    }

    const transforms: string[] = [];
    const filters: string[] = [];
    if (names.has('flip')) transforms.push('rotate(180deg)');
    if (names.has('spin_360')) transforms.push('rotate(12deg) scale(0.95)');
    if (names.has('shake')) {
      transforms.push(`translate(${(Math.random() - 0.5) * 14}px, ${(Math.random() - 0.5) * 10}px)`);
    }
    if (names.has('invert')) filters.push('invert(1) hue-rotate(180deg)');
    if (names.has('blur')) filters.push('blur(4px)');
    if (names.has('glitch')) filters.push('contrast(180%) saturate(240%)');
    if (names.has('rainbow')) filters.push(`hue-rotate(${(now / 8) % 360}deg) saturate(180%)`);

    root.style.transform = transforms.join(' ');
    root.style.filter = filters.join(' ');
    root.style.fontSize = names.has('tiny_font') ? '11px' : names.has('huge_font') ? '22px' : '';

    return () => {
      root.style.transform = '';
      root.style.filter = '';
      root.style.fontSize = '';
    };
  }, [active, now, triggeredIds]);

  const warning = active.find((e) => e.effect === 'warning_popup');
  const fakeDisconnect = active.find((e) => e.effect === 'fake_disconnect');
  const blackout = active.find((e) => e.effect === 'blackout');
  const strobe = active.find((e) => e.effect === 'strobe');
  const matrix = active.find((e) => e.effect === 'matrix_rain');
  const fakeLose = active.find((e) => e.effect === 'fake_lose');
  const fakeLoading = active.find((e) => e.effect === 'fake_loading');

  return (
    <>
      {pinnedBanner && (
        <div className="fixed top-0 inset-x-0 z-[120] bg-gradient-to-l from-[#7C1212] via-[#B92222] to-[#7C1212] border-b-2 border-[#F5C451] text-[#FDE68A] px-4 py-2 text-center text-xs sm:text-sm font-black shadow-lg pointer-events-none">
          {pinnedBanner}
        </div>
      )}

      {blackout && (
        <div className="fixed inset-0 z-[200] bg-black flex items-center justify-center text-white text-xl font-black pointer-events-none">
          تم إطفاء الشاشة بواسطة الأدمن...
        </div>
      )}

      {strobe && (
        <div
          className="fixed inset-0 z-[195] pointer-events-none transition-colors duration-75"
          style={{ backgroundColor: Math.floor(now / 150) % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(220,38,38,0.28)' }}
        />
      )}

      {matrix && (
        <div className="fixed inset-0 z-[185] pointer-events-none bg-emerald-950/35 flex items-center justify-center overflow-hidden">
          <div className="font-mono text-emerald-400/80 text-xs sm:text-sm tracking-[0.4em] leading-loose select-none text-center animate-pulse">
            01001010 01000001 01001101 01010010<br />
            10110011 ADMIN OVERRIDE ACTIVE 01011001<br />
            01101110 01001111 01010100 01000101
          </div>
        </div>
      )}

      {warning && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[210] w-[92vw] max-w-md rounded-2xl bg-gradient-to-l from-[#7C1212] to-[#B92222] border-2 border-[#F5C451] text-white px-5 py-4 shadow-2xl text-center space-y-1 pointer-events-none animate-bounce">
          <div className="text-[11px] font-black text-[#FDE68A]">تنبيه مباشر من الأدمن</div>
          <div className="text-sm sm:text-base font-black">{warning.text || 'الأدمن يراقب الغرفة الآن!'}</div>
        </div>
      )}

      {fakeDisconnect && (
        <div className="fixed inset-0 z-[220] bg-black/75 flex items-center justify-center p-4 pointer-events-none">
          <div className="rounded-3xl bg-white border-4 border-rose-500 p-7 text-center max-w-sm space-y-2 shadow-2xl">
            <div className="text-2xl font-black text-rose-600">انقطع الاتصال بالخادم!</div>
            <div className="text-xs font-bold text-[#5A3E32]">جاري إعادة المحاولة... (مقلب من الأدمن!)</div>
          </div>
        </div>
      )}

      {fakeLose && (
        <div className="fixed inset-0 z-[220] bg-rose-950/75 flex items-center justify-center p-4 pointer-events-none">
          <div className="rounded-3xl bg-[#3B0A0D] border-4 border-[#F5C451] p-8 text-center max-w-sm space-y-2 shadow-2xl">
            <div className="text-3xl font-black text-[#FDE68A]">خسرت المباراة!</div>
            <div className="text-xs font-bold text-white/90">لا تصدق... مقلب من الأدمن!</div>
          </div>
        </div>
      )}

      {fakeLoading && (
        <div className="fixed inset-0 z-[215] bg-black/60 flex items-center justify-center p-4 pointer-events-none">
          <div className="rounded-2xl bg-white px-7 py-5 flex items-center gap-3 shadow-2xl">
            <div className="w-6 h-6 rounded-full border-4 border-orange-500 border-t-transparent animate-spin" />
            <span className="text-sm font-black text-[#23140E]">جاري تحميل تحديث طارئ 99%...</span>
          </div>
        </div>
      )}
    </>
  );
};
