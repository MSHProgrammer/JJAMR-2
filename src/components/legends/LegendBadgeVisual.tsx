import React, { useId } from 'react';
import {
  Flame,
  Crown,
  Trophy,
  Shield,
  Compass,
  Zap,
  Users,
  DoorOpen,
  Star,
  Gem,
  MoonStar,
  KeyRound,
  Bird,
  EyeOff,
  Award,
  Target,
  Sparkles,
  HelpCircle,
} from 'lucide-react';
import { BadgeIconKey, BadgeRarity, RARITY_META } from '../../shared/legendsRules';

interface LegendBadgeVisualProps {
  rarity: BadgeRarity;
  iconKey: BadgeIconKey;
  size?: number;
  locked?: boolean;
  isSecret?: boolean;
  className?: string;
}

const ICON_COMPONENTS: Record<BadgeIconKey, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  flame: Flame,
  crown: Crown,
  trophy: Trophy,
  shield: Shield,
  compass: Compass,
  bolt: Zap,
  users: Users,
  door: DoorOpen,
  star: Star,
  gem: Gem,
  owl: MoonStar,
  key: KeyRound,
  phoenix: Bird,
  mask: EyeOff,
  obsidian_crown: Crown,
  medal: Award,
  target: Target,
  sparkles: Sparkles,
};

export const LegendBadgeVisual: React.FC<LegendBadgeVisualProps> = ({
  rarity,
  iconKey,
  size = 64,
  locked = false,
  isSecret = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const meta = RARITY_META[rarity] || RARITY_META.common;
  const Icon = isSecret && locked ? HelpCircle : ICON_COMPONENTS[iconKey] || Award;

  const isMaskedSecret = isSecret && locked;
  const gradId = `lg_g_${uid}`;
  const innerId = `lg_i_${uid}`;
  const glowId = `lg_f_${uid}`;

  const outerFill = locked && !isMaskedSecret ? '#334155' : `url(#${gradId})`;
  const innerFill = isMaskedSecret
    ? '#14040B'
    : locked
      ? '#1E293B'
      : `url(#${innerId})`;
  const strokeColor = isMaskedSecret
    ? '#9F1239'
    : locked
      ? '#475569'
      : meta.secondary;

  const renderShape = () => {
    switch (rarity) {
      case 'common':
        // Forged Rounded Shield
        return (
          <>
            <path
              d="M50 8 L86 20 L86 52 C86 74 68 87 50 93 C32 87 14 74 14 52 L14 20 Z"
              fill={outerFill}
              stroke={strokeColor}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M50 15 L79 25 L79 51 C79 69 64 80 50 85 C36 80 21 69 21 51 L21 25 Z"
              fill={innerFill}
              stroke={strokeColor}
              strokeOpacity="0.4"
              strokeWidth="1.5"
            />
          </>
        );
      case 'uncommon':
        // Cut Emerald Hexagon
        return (
          <>
            <polygon
              points="50,6 90,26 90,74 50,94 10,74 10,26"
              fill={outerFill}
              stroke={strokeColor}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <polygon
              points="50,15 81,31 81,69 50,85 19,69 19,31"
              fill={innerFill}
              stroke={strokeColor}
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            <polygon
              points="50,10 54,16 50,20 46,16"
              fill={locked ? '#64748B' : meta.secondary}
            />
          </>
        );
      case 'rare':
        // Pointed Sapphire Kite Shield with Wing Flanks
        return (
          <>
            <path
              d="M50 5 L78 16 L94 34 L82 64 L50 95 L18 64 L6 34 L22 16 Z"
              fill={outerFill}
              stroke={strokeColor}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M50 14 L73 23 L84 37 L74 60 L50 85 L26 60 L16 37 L27 23 Z"
              fill={innerFill}
              stroke={strokeColor}
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            <path
              d="M14 35 L4 24 L18 22 Z M86 35 L96 24 L82 22 Z"
              fill={locked ? '#475569' : meta.secondary}
              opacity={locked ? 0.5 : 0.95}
            />
          </>
        );
      case 'epic':
        // Royal Octagonal Star-Cut Crest
        return (
          <>
            <polygon
              points="50,4 66,14 86,14 86,34 96,50 86,66 86,86 66,86 50,96 34,86 14,86 14,66 4,50 14,34 14,14 34,14"
              fill={outerFill}
              stroke={strokeColor}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <polygon
              points="50,14 63,22 78,22 78,37 86,50 78,63 78,78 63,78 50,86 37,78 22,78 22,63 14,50 22,37 22,22 37,22"
              fill={innerFill}
              stroke={strokeColor}
              strokeOpacity="0.6"
              strokeWidth="1.5"
            />
            <circle cx="50" cy="11" r="2.6" fill={locked ? '#64748B' : meta.secondary} />
            <circle cx="50" cy="89" r="2.6" fill={locked ? '#64748B' : meta.secondary} />
          </>
        );
      case 'legendary':
        // Sovereign Sunburst Crowned Emblem
        return (
          <>
            <path
              d="M50 3 L61 17 L79 11 L78 29 L95 36 L83 51 L92 69 L73 74 L68 92 L50 83 L32 92 L27 74 L8 69 L17 51 L5 36 L22 29 L21 11 L39 17 Z"
              fill={outerFill}
              stroke={strokeColor}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M50 14 L59 25 L73 22 L72 36 L84 42 L76 53 L81 65 L67 69 L63 82 L50 75 L37 82 L33 69 L19 65 L24 53 L16 42 L28 36 L27 22 L41 25 Z"
              fill={innerFill}
              stroke="#FEF08A"
              strokeOpacity="0.7"
              strokeWidth="1.6"
            />
            {/* Top sovereign crown jewel */}
            <path
              d="M42 15 L50 4 L58 15 Z"
              fill={locked ? '#64748B' : '#FEF08A'}
            />
          </>
        );
      case 'secret':
      default:
        // Obsidian Shrouded Diamond Sigil
        return (
          <>
            <polygon
              points="50,4 94,50 50,96 6,50"
              fill={isMaskedSecret ? '#1F0610' : outerFill}
              stroke={isMaskedSecret ? '#E11D48' : strokeColor}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <polygon
              points="50,14 84,50 50,86 16,50"
              fill={innerFill}
              stroke={isMaskedSecret ? '#FB7185' : meta.secondary}
              strokeOpacity={isMaskedSecret ? '0.6' : '0.75'}
              strokeWidth="1.5"
              strokeDasharray={isMaskedSecret ? '4 3' : undefined}
            />
            {/* Corner shards */}
            <polygon points="50,0 54,8 46,8" fill={isMaskedSecret ? '#E11D48' : '#FDA4AF'} />
            <polygon points="50,100 54,92 46,92" fill={isMaskedSecret ? '#E11D48' : '#FDA4AF'} />
            <polygon points="0,50 8,46 8,54" fill={isMaskedSecret ? '#E11D48' : '#FDA4AF'} />
            <polygon points="100,50 92,46 92,54" fill={isMaskedSecret ? '#E11D48' : '#FDA4AF'} />
          </>
        );
    }
  };

  const iconSize = Math.round(size * 0.36);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        !locked && (rarity === 'legendary' || rarity === 'secret' || rarity === 'epic')
          ? 'drop-shadow-[0_0_12px_var(--badge-glow)]'
          : ''
      } ${className}`}
      style={{
        width: size,
        height: size,
        ['--badge-glow' as string]: meta.glow,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={meta.secondary} />
            <stop offset="48%" stopColor={meta.primary} />
            <stop offset="100%" stopColor={meta.border} />
          </linearGradient>
          <radialGradient id={innerId} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor={meta.primary} stopOpacity="0.48" />
            <stop offset="70%" stopColor={meta.bgDark} stopOpacity="0.96" />
            <stop offset="100%" stopColor="#0D0608" stopOpacity="1" />
          </radialGradient>
          <filter id={glowId}>
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {renderShape()}
      </svg>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <Icon
          style={{
            width: iconSize,
            height: iconSize,
            color: isMaskedSecret
              ? '#FDA4AF'
              : locked
                ? '#64748B'
                : meta.secondary,
            filter: !locked
              ? `drop-shadow(0 2px 4px rgba(0,0,0,0.65))`
              : undefined,
          }}
        />
      </div>
    </div>
  );
};
