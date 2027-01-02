export type BadgeRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'secret';

export type BadgeConditionType =
  | 'wins'
  | 'matches'
  | 'rooms_created'
  | 'unique_opponents'
  | 'win_streak'
  | 'games_played_distinct'
  | 'total_points'
  | 'comeback_win'
  | 'secret_code_discovered'
  | 'late_night_win'
  | 'flawless_streak'
  | 'rare_badge_collector'
  | 'manual';

export type BadgeIconKey =
  | 'flame'
  | 'crown'
  | 'trophy'
  | 'shield'
  | 'compass'
  | 'bolt'
  | 'users'
  | 'door'
  | 'star'
  | 'gem'
  | 'owl'
  | 'key'
  | 'phoenix'
  | 'mask'
  | 'obsidian_crown'
  | 'medal'
  | 'target'
  | 'sparkles';

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  hint: string;
  rarity: BadgeRarity;
  isSecret: boolean;
  secretLabel?: string;
  iconKey: BadgeIconKey;
  category: string;
  conditionType: BadgeConditionType;
  threshold: number;
  pointsReward: number;
  unlocksTitle?: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EarnedBadgeEntry {
  badgeId: string;
  earnedAt: number;
  source: 'auto' | 'admin';
  reason?: string;
}

export interface PeriodStats {
  periodKey: string;
  points: number;
  wins: number;
  losses: number;
  matches: number;
}

export interface LegendProfile {
  playerKey: string;
  accountEmail?: string;
  displayName: string;
  avatar: string;
  avatarBg?: string;
  isPlus?: boolean;
  wins: number;
  losses: number;
  matchesPlayed: number;
  totalPoints: number;
  currentStreak: number;
  bestStreak: number;
  roomsCreated: number;
  uniqueOpponentKeys: string[];
  gamesPlayedCounts: Record<string, number>;
  weeklyStats: PeriodStats;
  monthlyStats: PeriodStats;
  earnedBadges: EarnedBadgeEntry[];
  unlockedTitles: string[];
  equippedTitle: string | null;
  favoriteBadgeId: string | null;
  secretCodesFound: string[];
  comebackWins: number;
  lateNightWins: number;
  unseenBadgeIds: string[];
  firstSeenAt: number;
  lastMatchAt: number | null;
  updatedAt: number;
}

export interface LegendAwardLog {
  id: string;
  playerKey: string;
  playerName: string;
  badgeId: string;
  badgeName: string;
  rarity: BadgeRarity;
  isSecret: boolean;
  source: 'auto' | 'admin';
  reason: string;
  earnedAt: number;
}

export interface LegendsStoreData {
  badges: BadgeDefinition[];
  profiles: Record<string, LegendProfile>;
  awardLog: LegendAwardLog[];
  processedMatchIds: string[];
}

export interface RarityMeta {
  id: BadgeRarity;
  labelAr: string;
  labelEn: string;
  rank: number;
  primary: string;
  secondary: string;
  border: string;
  glow: string;
  bgDark: string;
  textLight: string;
}

export const RARITY_ORDER: BadgeRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'secret',
];

export const RARITY_META: Record<BadgeRarity, RarityMeta> = {
  common: {
    id: 'common',
    labelAr: 'عادية',
    labelEn: 'Common',
    rank: 1,
    primary: '#94A3B8',
    secondary: '#CBD5E1',
    border: '#64748B',
    glow: 'rgba(148, 163, 184, 0.35)',
    bgDark: '#1E293B',
    textLight: '#E2E8F0',
  },
  uncommon: {
    id: 'uncommon',
    labelAr: 'غير شائعة',
    labelEn: 'Uncommon',
    rank: 2,
    primary: '#10B981',
    secondary: '#6EE7B7',
    border: '#059669',
    glow: 'rgba(16, 185, 129, 0.45)',
    bgDark: '#064E3B',
    textLight: '#D1FAE5',
  },
  rare: {
    id: 'rare',
    labelAr: 'نادرة',
    labelEn: 'Rare',
    rank: 3,
    primary: '#3B82F6',
    secondary: '#93C5FD',
    border: '#1D4ED8',
    glow: 'rgba(59, 130, 246, 0.5)',
    bgDark: '#172554',
    textLight: '#DBEAFE',
  },
  epic: {
    id: 'epic',
    labelAr: 'ملحمية',
    labelEn: 'Epic',
    rank: 4,
    primary: '#A855F7',
    secondary: '#E879F9',
    border: '#7E22CE',
    glow: 'rgba(168, 85, 247, 0.58)',
    bgDark: '#3B0764',
    textLight: '#F3E8FF',
  },
  legendary: {
    id: 'legendary',
    labelAr: 'أسطورية',
    labelEn: 'Legendary',
    rank: 5,
    primary: '#F59E0B',
    secondary: '#FEF08A',
    border: '#B45309',
    glow: 'rgba(245, 158, 11, 0.68)',
    bgDark: '#451A03',
    textLight: '#FEF3C7',
  },
  secret: {
    id: 'secret',
    labelAr: 'سرية',
    labelEn: 'Secret',
    rank: 6,
    primary: '#E11D48',
    secondary: '#FDA4AF',
    border: '#881337',
    glow: 'rgba(225, 29, 72, 0.68)',
    bgDark: '#20060F',
    textLight: '#FFE4E6',
  },
};

export function getRarityRank(rarity: BadgeRarity): number {
  return RARITY_META[rarity]?.rank || 0;
}

export function getIsoWeekKey(ts = Date.now()): string {
  const d = new Date(ts);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(ts = Date.now()): string {
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export const CONDITION_LABELS: Record<BadgeConditionType, string> = {
  wins: 'عدد الانتصارات',
  matches: 'المباريات المكتملة',
  rooms_created: 'الغرف المُنشأة',
  unique_opponents: 'لاعبون مختلفون لعبت معهم',
  win_streak: 'أفضل سلسلة انتصارات متتالية',
  games_played_distinct: 'ألعاب مختلفة تم تجربتها',
  total_points: 'إجمالي النقاط المكتسبة',
  comeback_win: 'انتصار بعودة أسطورية (من التأخر للفوز)',
  secret_code_discovered: 'عدد الأكواد السرية المكتشفة',
  late_night_win: 'انتصار في وقت متأخر (02:00 - 05:00)',
  flawless_streak: 'سلسلة انتصارات متتالية بدون هزيمة',
  rare_badge_collector: 'عدد الشارات الملحمية أو الأسطورية',
  manual: 'منح يدوي من الإدارة فقط',
};

export function createDefaultBadges(now = Date.now()): BadgeDefinition[] {
  // 15 Known Badges (75%) + 5 Secret Badges (25%) = 20 Total
  return [
    {
      id: 'first_spark',
      name: 'أول انتصار',
      description: 'حقق أول فوز رسمي لك داخل مباريات جَمْر الأونلاين.',
      hint: 'افتح سجل انتصاراتك بفوزك الأول.',
      rarity: 'common',
      isSecret: false,
      iconKey: 'flame',
      category: 'الانتصارات',
      conditionType: 'wins',
      threshold: 1,
      pointsReward: 100,
      unlocksTitle: 'شرارة جمر',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'warmup_5',
      name: 'بداية الرحلة',
      description: 'أكمل 5 مباريات أونلاين داخل غرف جَمْر.',
      hint: 'أكمل 5 مباريات مع أصدقائك.',
      rarity: 'common',
      isSecret: false,
      iconKey: 'medal',
      category: 'النشاط',
      conditionType: 'matches',
      threshold: 5,
      pointsReward: 120,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'host_5',
      name: 'مضيف المجلس',
      description: 'أنشئ 5 غرف أونلاين واجمع اللاعبين.',
      hint: 'أنشئ 5 غرف للعب.',
      rarity: 'common',
      isSecret: false,
      iconKey: 'door',
      category: 'الغرف',
      conditionType: 'rooms_created',
      threshold: 5,
      pointsReward: 120,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'active_50',
      name: 'لاعب نشيط',
      description: 'أكمل 50 مباراة رسمية داخل منصة جَمْر.',
      hint: 'استمر في اللعب حتى تكمل 50 مباراة.',
      rarity: 'uncommon',
      isSecret: false,
      iconKey: 'bolt',
      category: 'النشاط',
      conditionType: 'matches',
      threshold: 50,
      pointsReward: 400,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'streak_3',
      name: 'شعلة متقدة',
      description: 'حقق سلسلة من 3 انتصارات متتالية بدون خسارة.',
      hint: 'فُز في 3 مباريات متتالية.',
      rarity: 'uncommon',
      isSecret: false,
      iconKey: 'flame',
      category: 'السلاسل',
      conditionType: 'win_streak',
      threshold: 3,
      pointsReward: 250,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'social_50',
      name: 'اللاعب الاجتماعي',
      description: 'العب مع 50 لاعباً مختلفاً داخل غرف جَمْر.',
      hint: 'واجه 50 لاعباً مختلفاً في الغرف.',
      rarity: 'uncommon',
      isSecret: false,
      iconKey: 'users',
      category: 'الاجتماعي',
      conditionType: 'unique_opponents',
      threshold: 50,
      pointsReward: 450,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'points_1000',
      name: 'صياد النقاط',
      description: 'اجمع 1,000 نقطة إجمالية من مبارياتك وإنجازاتك.',
      hint: 'اوصل إلى 1,000 نقطة.',
      rarity: 'uncommon',
      isSecret: false,
      iconKey: 'star',
      category: 'النقاط',
      conditionType: 'total_points',
      threshold: 1000,
      pointsReward: 200,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'room_king',
      name: 'ملك الغرف',
      description: 'أنشئ 25 غرفة أونلاين وكن صانع الجمعات الأول.',
      hint: 'أنشئ 25 غرفة أونلاين.',
      rarity: 'rare',
      isSecret: false,
      iconKey: 'crown',
      category: 'الغرف',
      conditionType: 'rooms_created',
      threshold: 25,
      pointsReward: 500,
      unlocksTitle: 'ملك الغرف',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'game_explorer',
      name: 'خبير الألعاب',
      description: 'جرّب وأكمل مباريات في 5 ألعاب مختلفة متاحة في جَمْر.',
      hint: 'العب في 5 ألعاب مختلفة.',
      rarity: 'rare',
      isSecret: false,
      iconKey: 'compass',
      category: 'الاستكشاف',
      conditionType: 'games_played_distinct',
      threshold: 5,
      pointsReward: 550,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'veteran_100',
      name: 'المخضرم',
      description: 'أكمل 100 مباراة وأثبت استمراريتك داخل ساحة جَمْر.',
      hint: 'أكمل 100 مباراة رسمية.',
      rarity: 'rare',
      isSecret: false,
      iconKey: 'shield',
      category: 'النشاط',
      conditionType: 'matches',
      threshold: 100,
      pointsReward: 800,
      unlocksTitle: 'المخضرم',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'streak_7',
      name: 'سلسلة لا تُقهر',
      description: 'حقق 7 انتصارات متتالية وأشعل هيبتك في القاعة.',
      hint: 'حقق 7 انتصارات متتالية.',
      rarity: 'epic',
      isSecret: false,
      iconKey: 'target',
      category: 'السلاسل',
      conditionType: 'win_streak',
      threshold: 7,
      pointsReward: 1000,
      unlocksTitle: 'سيد التحديات',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'points_10000',
      name: 'المحترف',
      description: 'تجاوز حاجز 10,000 نقطة مكتسبة في مسيرتك داخل جَمْر.',
      hint: 'اجمع 10,000 نقطة إجمالية.',
      rarity: 'epic',
      isSecret: false,
      iconKey: 'gem',
      category: 'النقاط',
      conditionType: 'total_points',
      threshold: 10000,
      pointsReward: 1200,
      unlocksTitle: 'المحترف',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'social_100',
      name: 'محبوب الجمعات',
      description: 'العب وتنافس مع 100 لاعب مختلف عبر المنصة.',
      hint: 'واجه 100 لاعب مختلف.',
      rarity: 'epic',
      isSecret: false,
      iconKey: 'users',
      category: 'الاجتماعي',
      conditionType: 'unique_opponents',
      threshold: 100,
      pointsReward: 1100,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'wins_100',
      name: 'أسطورة الانتصارات',
      description: 'حقق 100 انتصار رسمي ودوّن اسمك بين عظماء جَمْر.',
      hint: 'حقق 100 انتصار رسمي.',
      rarity: 'legendary',
      isSecret: false,
      iconKey: 'trophy',
      category: 'الانتصارات',
      conditionType: 'wins',
      threshold: 100,
      pointsReward: 2500,
      unlocksTitle: 'ملك الانتصارات',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'points_25000',
      name: 'أسطورة جمر',
      description: 'أعلى وسام معروف: تجاوز 25,000 نقطة مكتسبة في منصة جَمْر.',
      hint: 'اجمع 25,000 نقطة لتُخلّد كأسطورة.',
      rarity: 'legendary',
      isSecret: false,
      iconKey: 'crown',
      category: 'النقاط',
      conditionType: 'total_points',
      threshold: 25000,
      pointsReward: 3500,
      unlocksTitle: 'الأسطورة',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },

    // --- 5 SECRET BADGES (25%) — Hidden conditions & zero progress shown before unlock ---
    {
      id: 'secret_code_hunter',
      name: 'مكتشف الأسرار',
      description: 'بفضولك وملاحظتك اكتشفت 3 أكواد سرية مخبأة داخل منصة جَمْر.',
      hint: 'اكتشف 3 أكواد سرية مخبأة داخل منصة جَمْر.',
      rarity: 'secret',
      isSecret: true,
      secretLabel: 'وسام مجهول',
      iconKey: 'key',
      category: 'سرية',
      conditionType: 'secret_code_discovered',
      threshold: 3,
      pointsReward: 1500,
      unlocksTitle: 'مكتشف الأسرار',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'secret_shadow_owl',
      name: 'ساهر الليالي',
      description: 'انتصرت في مباراة أونلاين بين الساعة الثانية والخامسة فجراً!',
      hint: 'انتصر في مباراة أونلاين بين الساعة 02:00 و 05:00 فجراً.',
      rarity: 'secret',
      isSecret: true,
      secretLabel: 'ظل الليل',
      iconKey: 'owl',
      category: 'سرية',
      conditionType: 'late_night_win',
      threshold: 1,
      pointsReward: 1200,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'secret_phoenix',
      name: 'عودة العنقاء',
      description: 'قلبت الطاولة وحققت انتصاراً بعد تأخرك في النتيجة داخل مباراة حقيقية.',
      hint: 'اقلب النتيجة وحقق انتصاراً بعد تأخرك في مباراة حقيقية.',
      rarity: 'secret',
      isSecret: true,
      secretLabel: '؟؟؟',
      iconKey: 'phoenix',
      category: 'سرية',
      conditionType: 'comeback_win',
      threshold: 1,
      pointsReward: 1600,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'secret_enigma',
      name: 'اللاعب الغامض',
      description: 'إنجاز نادر للغاية: 10 انتصارات متتالية بدون أي خسارة واحدة!',
      hint: 'حقق 10 انتصارات متتالية بدون أي خسارة.',
      rarity: 'secret',
      isSecret: true,
      secretLabel: 'لغز جمر',
      iconKey: 'mask',
      category: 'سرية',
      conditionType: 'flawless_streak',
      threshold: 10,
      pointsReward: 2500,
      unlocksTitle: 'اللاعب الغامض',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'secret_obsidian_crown',
      name: 'التاج الأسود',
      description: 'جمعت 3 شارات ملحمية أو أسطورية على الأقل وتصدرت النخبة النادرة.',
      hint: 'اجمع 3 شارات ملحمية أو أسطورية على الأقل.',
      rarity: 'secret',
      isSecret: true,
      secretLabel: 'ختم النخبة',
      iconKey: 'obsidian_crown',
      category: 'سرية',
      conditionType: 'rare_badge_collector',
      threshold: 3,
      pointsReward: 3000,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
