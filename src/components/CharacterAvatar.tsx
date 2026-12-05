import React, { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CHARACTERS_ENABLED, resolveAvatarBgCss, resolveCharacterAvatar } from '../data/characterAvatars';
import { CharacterMood } from '../context/CharacterReactionContext';
import { PlusGlowConfig } from '../types/jamr';
import { getGlowStyleForPlayer, PLUS_AVATAR_FRAMES } from '../utils/plusManager';
import { resolvePlusAnimation } from '../data/plusAnimations';

interface CharacterAvatarProps {
  avatarId?: string | null;
  backgroundColor?: string | null;
  size?: number;
  mood?: CharacterMood;
  reactionKey?: number;
  bubbleText?: string | null;
  showBubble?: boolean;
  interactive?: boolean;
  isPlus?: boolean;
  plusGlow?: PlusGlowConfig;
  plusFrame?: string;
  plusAnimation?: string;
  className?: string;
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = (props) => {
  if (!CHARACTERS_ENABLED) return null;
  return <CharacterAvatarInner {...props} />;
};

const CharacterAvatarInner: React.FC<CharacterAvatarProps> = ({
  avatarId,
  backgroundColor,
  size = 44,
  mood = 'idle',
  reactionKey = 0,
  bubbleText,
  showBubble = false,
  interactive = true,
  isPlus = false,
  plusGlow,
  plusFrame,
  plusAnimation,
  className = '',
}) => {
  const shouldReduceMotion = useReducedMotion();
  const info = resolveCharacterAvatar(avatarId);
  const bgCss = resolveAvatarBgCss(backgroundColor);
  const customPlusAnim = isPlus ? resolvePlusAnimation(plusAnimation) : null;

  // Deterministic per-avatar phase offset so multiple avatars don't blink in robot unison
  const blinkDelaySec = useMemo(() => {
    const seed = hashSeed(info.id || 'char');
    return Number(((seed % 22) * 0.11).toFixed(2));
  }, [info.id]);

  // Base face-muscle expression (strictly on the face inside the stationary frame — never moves the circle container)
  const getFaceMotion = () => {
    if (shouldReduceMotion) {
      return {
        animate: { scaleX: 1, scaleY: 1, rotateY: 0, rotateX: 0 },
        transition: { duration: 0.15 },
      };
    }

    if (mood === 'idle' && customPlusAnim) {
      return {
        animate: customPlusAnim.animate,
        transition: customPlusAnim.transition,
      };
    }

    switch (mood) {
      case 'win':
        return {
          animate: {
            scaleX: [1, 1.06, 0.98, 1.07, 1],
            scaleY: [1, 0.96, 1.06, 0.96, 1],
            rotateY: [0, -7, 7, -5, 0],
            filter: ['brightness(1)', 'brightness(1.12)', 'brightness(1.04)', 'brightness(1)'],
          },
          transition: { duration: 0.95, repeat: 2, ease: 'easeInOut' as const },
        };
      case 'lose':
        return {
          animate: {
            scaleX: [1, 0.98, 1.01, 1],
            scaleY: [1, 0.94, 0.97, 1],
            rotateX: [0, 9, 5, 0],
            filter: ['saturate(1)', 'saturate(0.8)', 'saturate(0.9)', 'saturate(1)'],
          },
          transition: { duration: 0.8, ease: 'easeInOut' as const },
        };
      case 'shocked':
        return {
          animate: {
            scaleX: [1, 0.94, 1.06, 1],
            scaleY: [1, 1.09, 0.97, 1],
            rotateX: [0, -8, 0],
          },
          transition: { duration: 0.55, ease: 'easeOut' as const },
        };
      case 'picking_game':
        return {
          animate: {
            scaleX: [1, 1.04, 0.99, 1],
            scaleY: [1, 1.04, 1.01, 1],
            rotateY: [0, 8, -8, 0],
          },
          transition: { duration: 0.75, ease: 'easeInOut' as const },
        };
      case 'typing':
        return {
          animate: {
            scaleX: [1, 1.03, 0.98, 1.03, 1],
            scaleY: [1, 0.97, 1.04, 0.98, 1],
            rotateY: [-4, 4, -4],
          },
          transition: { duration: 0.58, repeat: Infinity, ease: 'easeInOut' as const },
        };
      case 'chat_sent':
        return {
          animate: {
            scaleX: [1, 1.07, 1],
            scaleY: [1, 0.95, 1.04, 1],
            rotateY: [0, 9, -5, 0],
          },
          transition: { duration: 0.55, ease: 'easeOut' as const },
        };
      case 'excited':
        return {
          animate: {
            scaleX: [1, 1.06, 0.98, 1],
            scaleY: [1, 1.05, 1.02, 1],
            rotateY: [0, -7, 7, 0],
          },
          transition: { duration: 0.65, repeat: 1, ease: 'easeInOut' as const },
        };
      case 'idle':
      default:
        return {
          animate: {
            scaleX: [1, 1.018, 1, 0.992, 1],
            scaleY: [1, 0.99, 1.022, 1, 1],
            rotateY: [0, 6, 0, -6, 0],
          },
          transition: {
            duration: 4.4,
            delay: blinkDelaySec * 0.4,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
    }
  };

  // Eye-region animation (natural blink, wide surprise, cheerful squint, sleepy droop)
  const getEyeMotion = () => {
    if (shouldReduceMotion) {
      return {
        animate: { scaleY: 1, scaleX: 1 },
        transition: { duration: 0.15 },
      };
    }

    switch (mood) {
      case 'shocked':
        return {
          animate: { scaleY: [1, 1.24, 1.18, 1], scaleX: [1, 1.06, 1] },
          transition: { duration: 0.5, ease: 'easeOut' as const },
        };
      case 'win':
      case 'chat_sent':
        return {
          animate: { scaleY: [1, 0.25, 1.05, 0.28, 1], scaleX: [1, 1.06, 1, 1.05, 1] },
          transition: { duration: 1.0, repeat: 1, ease: 'easeInOut' as const },
        };
      case 'lose':
        return {
          animate: { scaleY: [1, 0.42, 0.68, 0.45, 0.95] },
          transition: { duration: 1.1, ease: 'easeInOut' as const },
        };
      case 'excited':
      case 'picking_game':
        return {
          animate: { scaleY: [1, 1.14, 0.18, 1.12, 1], scaleX: [1, 1.04, 1.02, 1] },
          transition: { duration: 0.95, ease: 'easeInOut' as const },
        };
      case 'typing':
        return {
          animate: {
            scaleY: [1, 1, 0.14, 1, 1],
            x: [-1, 1.5, -1, 0.5, -1],
          },
          transition: { duration: 1.9, repeat: Infinity, ease: 'easeInOut' as const },
        };
      case 'idle':
      default:
        return {
          animate: {
            scaleY: [1, 1, 1, 0.1, 1, 1, 0.12, 1, 1],
            scaleX: [1, 1, 1, 1.04, 1, 1, 1.03, 1, 1],
          },
          transition: {
            duration: 5.2,
            times: [0, 0.52, 0.56, 0.59, 0.62, 0.88, 0.91, 0.94, 1],
            delay: blinkDelaySec,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
    }
  };

  // Lower-face / mouth & jaw animation (talking while typing, laughing on win, jaw-drop on shock, gentle smile breath on idle)
  const getMouthMotion = () => {
    if (shouldReduceMotion) {
      return {
        animate: { scaleX: 1, scaleY: 1, y: 0 },
        transition: { duration: 0.15 },
      };
    }

    switch (mood) {
      case 'typing':
        return {
          animate: {
            scaleY: [1, 1.24, 0.86, 1.28, 0.88, 1.18, 1],
            scaleX: [1, 0.93, 1.06, 0.92, 1.05, 0.96, 1],
            y: [0, 1.2, -0.4, 1.4, -0.3, 0.8, 0],
          },
          transition: { duration: 0.65, repeat: Infinity, ease: 'easeInOut' as const },
        };
      case 'chat_sent':
      case 'win':
        return {
          animate: {
            scaleX: [1, 1.1, 1.02, 1.12, 1],
            scaleY: [1, 1.18, 0.94, 1.16, 1],
            y: [0, 0.8, -0.4, 0.8, 0],
          },
          transition: { duration: 0.72, repeat: mood === 'win' ? 2 : 1, ease: 'easeInOut' as const },
        };
      case 'shocked':
        return {
          animate: {
            scaleY: [1, 1.28, 1.2, 1],
            scaleX: [1, 0.9, 0.94, 1],
            y: [0, 1.8, 1.2, 0],
          },
          transition: { duration: 0.55, ease: 'easeOut' as const },
        };
      case 'excited':
      case 'picking_game':
        return {
          animate: {
            scaleX: [1, 1.08, 1.02, 1],
            scaleY: [1, 1.12, 0.96, 1],
          },
          transition: { duration: 0.65, ease: 'easeInOut' as const },
        };
      case 'lose':
        return {
          animate: {
            scaleX: [1, 0.92, 0.95, 1],
            scaleY: [1, 0.88, 0.92, 1],
          },
          transition: { duration: 0.85, ease: 'easeInOut' as const },
        };
      case 'idle':
      default:
        return {
          animate: {
            scaleX: [1, 1.045, 1, 1.03, 1],
            scaleY: [1, 0.97, 1.04, 0.98, 1],
          },
          transition: {
            duration: 3.6,
            delay: blinkDelaySec * 0.5,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
    }
  };

  const faceMotion = getFaceMotion();
  const eyeMotion = getEyeMotion();
  const mouthMotion = getMouthMotion();

  const ringClass =
    mood === 'win'
      ? 'ring-2 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.65)]'
      : mood === 'lose'
        ? 'ring-2 ring-rose-300 opacity-90'
        : mood === 'typing' || mood === 'chat_sent'
          ? 'ring-2 ring-teal-400 shadow-[0_0_12px_rgba(20,184,166,0.4)]'
          : mood === 'picking_game' || mood === 'excited'
            ? 'ring-2 ring-orange-400 shadow-[0_0_14px_rgba(249,115,22,0.45)]'
            : mood === 'shocked'
              ? 'ring-2 ring-purple-400 shadow-[0_0_14px_rgba(168,85,247,0.45)]'
              : 'ring-1 ring-purple-300/80 shadow-sm';

  const statusEmoji =
    mood === 'win'
      ? '👑'
      : mood === 'lose'
        ? '💫'
        : mood === 'typing'
          ? '✍️'
          : mood === 'chat_sent'
            ? '💬'
            : mood === 'picking_game'
              ? '🎮'
              : mood === 'shocked'
                ? '😮'
                : mood === 'excited'
                  ? '🔥'
                  : null;

  const frameMeta = plusFrame ? PLUS_AVATAR_FRAMES.find((f) => f.id === plusFrame) : undefined;
  const glowCss = getGlowStyleForPlayer(isPlus, plusGlow);
  const showBlush = mood === 'win' || mood === 'chat_sent' || mood === 'excited';
  const showEyeSparkle = !shouldReduceMotion && (mood === 'win' || mood === 'excited' || mood === 'picking_game');

  const eyeMaskStyle: React.CSSProperties = {
    WebkitMaskImage: 'radial-gradient(ellipse 64% 22% at 50% 44%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 96%)',
    maskImage: 'radial-gradient(ellipse 64% 22% at 50% 44%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 96%)',
    transformOrigin: '50% 44%',
  };

  const mouthMaskStyle: React.CSSProperties = {
    WebkitMaskImage: 'radial-gradient(ellipse 46% 24% at 50% 69%, rgba(0,0,0,1) 38%, rgba(0,0,0,0) 96%)',
    maskImage: 'radial-gradient(ellipse 46% 24% at 50% 69%, rgba(0,0,0,1) 38%, rgba(0,0,0,0) 96%)',
    transformOrigin: '50% 66%',
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Floating Speech / Reaction Bubble */}
      <AnimatePresence>
        {showBubble && bubbleText && mood !== 'idle' && (
          <motion.div
            key={`${mood}_${reactionKey}_${bubbleText}`}
            initial={{ opacity: 0, y: 6, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.85 }}
            transition={{ duration: 0.2 }}
            className={`absolute -top-8 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-black shadow-md border pointer-events-none ${
              mood === 'win'
                ? 'bg-amber-400 text-[#23140E] border-amber-500'
                : mood === 'lose'
                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                  : mood === 'typing' || mood === 'chat_sent'
                    ? 'bg-teal-500 text-white border-teal-600'
                    : 'bg-orange-500 text-white border-orange-600'
            }`}
          >
            {bubbleText}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stationary Circular Portrait Container — Animation happens strictly on the character's FACE inside */}
      <div
        style={{
          background: bgCss,
          perspective: 260,
          ...(glowCss ? { boxShadow: glowCss.boxShadow } : {}),
        }}
        className={`relative w-full h-full rounded-full overflow-hidden ${
          isPlus && frameMeta && frameMeta.ringCss ? frameMeta.ringCss : ringClass
        }`}
      >
        <motion.div
          key={`${info.id}_${mood}_${reactionKey}_${customPlusAnim?.id || 'std'}`}
          animate={faceMotion.animate}
          transition={faceMotion.transition}
          whileHover={
            interactive && !shouldReduceMotion
              ? { scaleX: 1.07, scaleY: 1.05, filter: 'brightness(1.06)' }
              : undefined
          }
          style={{ transformOrigin: '50% 50%', transformStyle: 'preserve-3d' }}
          className="relative w-full h-full"
        >
          {/* Base Character Face Image */}
          <img
            src={info.imageUrl}
            alt={info.tagline}
            draggable={false}
            className="w-full h-full object-cover select-none"
          />

          {/* Feathered Animated Eye-Band Layer (blinks / widens / squints the face's actual eyes) */}
          {!shouldReduceMotion && (
            <motion.img
              src={info.imageUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              animate={eyeMotion.animate}
              transition={eyeMotion.transition}
              style={eyeMaskStyle}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            />
          )}

          {/* Soft Natural Blink Shadow Veil over Eye-Line synced with natural blink */}
          {!shouldReduceMotion && mood === 'idle' && (
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0, 0, 0, 0.24, 0, 0, 0.22, 0, 0] }}
              transition={{
                duration: 5.2,
                times: [0, 0.52, 0.56, 0.59, 0.62, 0.88, 0.91, 0.94, 1],
                delay: blinkDelaySec,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{
                background:
                  'radial-gradient(ellipse 48% 8% at 50% 44%, rgba(65,30,15,0.42), transparent 85%)',
              }}
              className="absolute inset-0 pointer-events-none"
            />
          )}

          {/* Feathered Animated Mouth/Jaw-Band Layer (talks on typing, grins on win, drops jaw on shock) */}
          {!shouldReduceMotion && (
            <motion.img
              src={info.imageUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              animate={mouthMotion.animate}
              transition={mouthMotion.transition}
              style={mouthMaskStyle}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            />
          )}

          {/* Rosy Cheek Blush Expression on Happy / Chat / Win Moods */}
          {showBlush && !shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0.25, 0.58, 0.35] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                background:
                  'radial-gradient(circle at 31% 56%, rgba(251,113,133,0.42), transparent 16%), radial-gradient(circle at 69% 56%, rgba(251,113,133,0.42), transparent 16%)',
              }}
              className="absolute inset-0 pointer-events-none"
            />
          )}

          {/* Subtle Eye Glint / Sparkle Sweep across the Eyes */}
          {!shouldReduceMotion && size >= 32 && (
            <motion.div
              aria-hidden="true"
              animate={
                showEyeSparkle
                  ? { opacity: [0.2, 0.85, 0.2], scale: [0.85, 1.15, 0.85] }
                  : { opacity: [0, 0, 0.45, 0], x: ['-18%', '18%', '42%', '42%'] }
              }
              transition={
                showEyeSparkle
                  ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 4.8, delay: blinkDelaySec, repeat: Infinity, ease: 'easeInOut' }
              }
              style={{
                background:
                  'radial-gradient(circle at 38% 43%, rgba(255,255,255,0.65) 0%, transparent 11%), radial-gradient(circle at 62% 43%, rgba(255,255,255,0.65) 0%, transparent 11%)',
              }}
              className="absolute inset-0 pointer-events-none"
            />
          )}
        </motion.div>
      </div>

      {/* Corner Reaction Micro-Badge */}
      <AnimatePresence>
        {statusEmoji && size >= 32 && (
          <motion.span
            key={statusEmoji}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            className="absolute -bottom-1 -left-1 z-20 text-[11px] leading-none bg-white rounded-full p-0.5 shadow border border-amber-200 pointer-events-none"
          >
            {statusEmoji}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
};
