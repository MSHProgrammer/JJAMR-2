import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { Award, ChevronLeft, Crown, X } from 'lucide-react';
import { RARITY_META } from '../../shared/legendsRules';
import { UnlockedBadgeNotification } from '../../utils/legendsClient';
import { SoundFX } from '../../utils/soundFx';
import { LegendBadgeVisual } from './LegendBadgeVisual';

interface BadgeUnlockCelebrationProps {
  queue: UnlockedBadgeNotification[];
  onDismissAll: () => void;
  onOpenProfile?: () => void;
}

export const BadgeUnlockCelebration: React.FC<BadgeUnlockCelebrationProps> = ({
  queue,
  onDismissAll,
  onOpenProfile,
}) => {
  const [index, setIndex] = useState(0);
  const current = queue[index] || null;

  useEffect(() => {
    setIndex(0);
  }, [queue]);

  useEffect(() => {
    if (!current) return;
    SoundFX.playWin();

    const meta = RARITY_META[current.rarity];
    if (current.rarity === 'legendary') {
      void confetti({
        particleCount: 150,
        spread: 100,
        origin: { y: 0.5 },
        colors: ['#F59E0B', '#FEF08A', '#B92222', '#FFFFFF'],
      });
    } else if (current.rarity === 'secret') {
      void confetti({
        particleCount: 140,
        spread: 95,
        origin: { y: 0.5 },
        colors: ['#E11D48', '#FDA4AF', '#2E0718', '#F5C451'],
      });
    } else if (current.rarity === 'epic' || current.rarity === 'rare') {
      void confetti({
        particleCount: 85,
        spread: 75,
        origin: { y: 0.55 },
        colors: [meta.primary, meta.secondary, '#FFFFFF'],
      });
    } else {
      void confetti({
        particleCount: 45,
        spread: 55,
        origin: { y: 0.6 },
        colors: [meta.primary, meta.secondary],
      });
    }
  }, [current?.badgeId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return null;

  const meta = RARITY_META[current.rarity] || RARITY_META.common;
  const isGrand = current.rarity === 'legendary' || current.rarity === 'secret';
  const hasMore = index + 1 < queue.length;

  const handleNext = () => {
    SoundFX.playClick();
    if (hasMore) {
      setIndex((i) => i + 1);
    } else {
      onDismissAll();
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-[#140407]/75 backdrop-blur-md"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleNext();
        }}
      >
        <motion.div
          key={current.badgeId}
          initial={{ opacity: 0, scale: 0.78, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: -12 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md rounded-3xl overflow-hidden text-center shadow-2xl border-2"
          style={{
            background: isGrand
              ? `radial-gradient(circle at 50% 25%, ${meta.bgDark} 0%, #160508 75%)`
              : `linear-gradient(180deg, ${meta.bgDark} 0%, #160508 100%)`,
            borderColor: meta.secondary,
            boxShadow: `0 0 60px -10px ${meta.glow}`,
          }}
        >
          <button
            type="button"
            onClick={onDismissAll}
            className="absolute top-3.5 left-3.5 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="px-6 pt-8 pb-7 space-y-5">
            <div className="space-y-1">
              <div
                className="text-xs font-black tracking-wide"
                style={{ color: meta.secondary }}
              >
                {current.isSecret
                  ? 'تم كشف شارة سرية نادرة!'
                  : isGrand
                    ? 'إنجاز أسطوري جديد!'
                    : 'حصلت على شارة جديدة!'}
              </div>
              <div className="text-[11px] font-bold text-white/65">
                {meta.labelAr} · {meta.labelEn}
                {queue.length > 1 && (
                  <>
                    {' '}
                    · <span className="tabular-nums">{index + 1}/{queue.length}</span>
                  </>
                )}
              </div>
            </div>

            {/* Progressive Reveal Crest */}
            <motion.div
              initial={{ scale: 0.4, rotate: -18, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ delay: 0.12, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex items-center justify-center py-2"
            >
              {isGrand && (
                <div
                  className="absolute w-40 h-40 rounded-full blur-2xl opacity-45 pointer-events-none"
                  style={{ background: meta.primary }}
                />
              )}
              <LegendBadgeVisual
                rarity={current.rarity}
                iconKey={current.iconKey}
                size={isGrand ? 132 : 112}
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.3 }}
              className="space-y-2"
            >
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                {current.name}
              </h2>
              <p className="text-sm text-white/80 font-readex leading-relaxed">
                {current.description}
              </p>
              {current.reason && current.source === 'admin' && (
                <p className="text-xs font-bold text-amber-200/90">
                  سبب المنح: {current.reason}
                </p>
              )}
            </motion.div>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs font-bold">
              {current.pointsReward > 0 && (
                <span className="inline-flex items-center gap-1.5 text-amber-300 tabular-nums">
                  <Award className="w-4 h-4" />
                  +{current.pointsReward.toLocaleString('ar-SA')} نقطة
                </span>
              )}
              {current.unlocksTitle && (
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <Crown className="w-4 h-4" />
                  لقب جديد: {current.unlocksTitle}
                </span>
              )}
            </div>

            <div className="flex items-center justify-center gap-2.5 pt-2">
              {onOpenProfile && !hasMore && (
                <button
                  type="button"
                  onClick={() => {
                    onDismissAll();
                    onOpenProfile();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black cursor-pointer transition-colors"
                >
                  عرض ملفي وشاراتي
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="px-6 py-2.5 rounded-xl text-sm font-black inline-flex items-center gap-1.5 cursor-pointer shadow-lg transition-transform active:scale-95"
                style={{
                  background: `linear-gradient(135deg, ${meta.secondary}, ${meta.primary})`,
                  color: '#1A0507',
                }}
              >
                <span>{hasMore ? 'الشارة التالية' : 'رائع! متابعة'}</span>
                {hasMore && <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
