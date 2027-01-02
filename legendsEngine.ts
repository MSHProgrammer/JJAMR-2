import crypto from 'node:crypto';
import type { RoomState } from './src/types/jamr.ts';
import type {
  BadgeConditionType,
  BadgeDefinition,
  BadgeIconKey,
  BadgeRarity,
  EarnedBadgeEntry,
  LegendAwardLog,
  LegendProfile,
  LegendsStoreData,
} from './src/shared/legendsRules.ts';
import {
  createDefaultBadges,
  getIsoWeekKey,
  getMonthKey,
  getRarityRank,
  RARITY_META,
} from './src/shared/legendsRules.ts';

export type LeaderboardCategory =
  | 'overall'
  | 'wins'
  | 'matches'
  | 'rarest'
  | 'weekly'
  | 'monthly';

export interface PublicBadgeView {
  id: string;
  name: string;
  description: string;
  hint: string;
  rarity: BadgeRarity;
  isSecret: boolean;
  iconKey: BadgeIconKey;
  category: string;
  pointsReward: number;
  unlocksTitle?: string;
  enabled: boolean;
  unlocked: boolean;
  earnedAt?: number;
  source?: 'auto' | 'admin';
  reason?: string;
  // Progress fields ONLY for known badges (stripped completely for unearned secret badges)
  conditionType?: BadgeConditionType;
  threshold?: number;
  currentValue?: number;
  progressPct?: number;
  earnedCount?: number;
}

export interface UnlockedBadgeEvent {
  badgeId: string;
  name: string;
  description: string;
  rarity: BadgeRarity;
  isSecret: boolean;
  iconKey: BadgeIconKey;
  pointsReward: number;
  unlocksTitle?: string;
  earnedAt: number;
  source: 'auto' | 'admin';
  reason?: string;
}

export interface LegendEngineCallbacks {
  getStore: () => LegendsStoreData;
  persist: () => void;
  getGameTitle: (gameId: string) => string;
  onBadgesUnlocked: (playerKey: string, unlocked: UnlockedBadgeEvent[]) => void;
  onStoreChanged: (reason: string) => void;
}

const VALID_RARITIES: BadgeRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'secret',
];

const VALID_CONDITIONS: BadgeConditionType[] = [
  'wins',
  'matches',
  'rooms_created',
  'unique_opponents',
  'win_streak',
  'games_played_distinct',
  'total_points',
  'comeback_win',
  'secret_code_discovered',
  'late_night_win',
  'flawless_streak',
  'rare_badge_collector',
  'manual',
];

const VALID_ICONS: BadgeIconKey[] = [
  'flame',
  'crown',
  'trophy',
  'shield',
  'compass',
  'bolt',
  'users',
  'door',
  'star',
  'gem',
  'owl',
  'key',
  'phoenix',
  'mask',
  'obsidian_crown',
  'medal',
  'target',
  'sparkles',
];

export function reconcileLegendsStore(raw: unknown): LegendsStoreData {
  const now = Date.now();
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<LegendsStoreData>;
  const defaults = createDefaultBadges(now);
  const existingBadges = Array.isArray(parsed.badges) ? parsed.badges : [];
  const mergedBadges: BadgeDefinition[] =
    existingBadges.length > 0 ? [...existingBadges] : [...defaults];

  // Ensure any brand-new default badges are added and empty default hints are backfilled without overwriting admin edits
  if (existingBadges.length > 0) {
    const existingById = new Map(mergedBadges.map((b) => [b.id, b]));
    for (const def of defaults) {
      const existing = existingById.get(def.id);
      if (!existing) {
        mergedBadges.push(def);
      } else if (!existing.hint && def.hint) {
        existing.hint = def.hint;
      }
    }
  }

  return {
    badges: mergedBadges,
    profiles: parsed.profiles && typeof parsed.profiles === 'object' ? { ...parsed.profiles } : {},
    awardLog: Array.isArray(parsed.awardLog) ? parsed.awardLog.slice(0, 500) : [],
    processedMatchIds: Array.isArray(parsed.processedMatchIds)
      ? parsed.processedMatchIds.slice(-5000)
      : [],
  };
}

export function sanitizeLegendKey(raw: unknown): string {
  const s = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (s.length >= 6 && s.length <= 64) return s;
  return '';
}

export function makeAccountLegendKey(email: string): string {
  const hash = crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 18);
  return `acc_${hash}`;
}

export function generateGuestLegendKey(): string {
  return `lg_${crypto.randomBytes(10).toString('hex')}`;
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function ensurePeriodStats(profile: LegendProfile, now = Date.now()) {
  const weekKey = getIsoWeekKey(now);
  const monthKey = getMonthKey(now);
  if (!profile.weeklyStats || profile.weeklyStats.periodKey !== weekKey) {
    profile.weeklyStats = { periodKey: weekKey, points: 0, wins: 0, losses: 0, matches: 0 };
  }
  if (!profile.monthlyStats || profile.monthlyStats.periodKey !== monthKey) {
    profile.monthlyStats = { periodKey: monthKey, points: 0, wins: 0, losses: 0, matches: 0 };
  }
}

export function createLegendsEngine(cb: LegendEngineCallbacks) {
  function getOrCreateProfile(
    playerKey: string,
    meta?: {
      displayName?: string;
      avatar?: string;
      avatarBg?: string;
      isPlus?: boolean;
      accountEmail?: string;
    }
  ): LegendProfile {
    const store = cb.getStore();
    const now = Date.now();
    let profile = store.profiles[playerKey];
    if (!profile) {
      profile = {
        playerKey,
        accountEmail: meta?.accountEmail,
        displayName: cleanText(meta?.displayName, 24) || 'لاعب جَمْر',
        avatar: cleanText(meta?.avatar, 240) || 'char_01',
        avatarBg: cleanText(meta?.avatarBg, 32) || undefined,
        isPlus: Boolean(meta?.isPlus),
        wins: 0,
        losses: 0,
        matchesPlayed: 0,
        totalPoints: 0,
        currentStreak: 0,
        bestStreak: 0,
        roomsCreated: 0,
        uniqueOpponentKeys: [],
        gamesPlayedCounts: {},
        weeklyStats: { periodKey: getIsoWeekKey(now), points: 0, wins: 0, losses: 0, matches: 0 },
        monthlyStats: { periodKey: getMonthKey(now), points: 0, wins: 0, losses: 0, matches: 0 },
        earnedBadges: [],
        unlockedTitles: [],
        equippedTitle: null,
        favoriteBadgeId: null,
        secretCodesFound: [],
        comebackWins: 0,
        lateNightWins: 0,
        unseenBadgeIds: [],
        firstSeenAt: now,
        lastMatchAt: null,
        updatedAt: now,
      };
      store.profiles[playerKey] = profile;
    } else {
      ensurePeriodStats(profile, now);
      if (meta?.displayName) profile.displayName = cleanText(meta.displayName, 24) || profile.displayName;
      if (meta?.avatar && !meta.avatar.startsWith('javascript:')) {
        profile.avatar = cleanText(meta.avatar, 20000) || profile.avatar;
      }
      if (meta?.avatarBg) profile.avatarBg = cleanText(meta.avatarBg, 32) || profile.avatarBg;
      if (meta?.isPlus !== undefined) profile.isPlus = Boolean(meta.isPlus);
      if (meta?.accountEmail) profile.accountEmail = meta.accountEmail;
      profile.updatedAt = now;
    }
    return profile;
  }

  function getEarnedCountMap(): Record<string, number> {
    const store = cb.getStore();
    const counts: Record<string, number> = {};
    for (const p of Object.values(store.profiles)) {
      for (const e of p.earnedBadges || []) {
        counts[e.badgeId] = (counts[e.badgeId] || 0) + 1;
      }
    }
    return counts;
  }

  function getConditionValue(
    profile: LegendProfile,
    conditionType: BadgeConditionType,
    allBadges: BadgeDefinition[]
  ): number {
    switch (conditionType) {
      case 'wins':
        return profile.wins || 0;
      case 'matches':
        return profile.matchesPlayed || 0;
      case 'rooms_created':
        return profile.roomsCreated || 0;
      case 'unique_opponents':
        return Array.isArray(profile.uniqueOpponentKeys) ? profile.uniqueOpponentKeys.length : 0;
      case 'win_streak':
      case 'flawless_streak':
        return profile.bestStreak || 0;
      case 'games_played_distinct':
        return Object.keys(profile.gamesPlayedCounts || {}).length;
      case 'total_points':
        return profile.totalPoints || 0;
      case 'comeback_win':
        return profile.comebackWins || 0;
      case 'secret_code_discovered':
        return Array.isArray(profile.secretCodesFound) ? profile.secretCodesFound.length : 0;
      case 'late_night_win':
        return profile.lateNightWins || 0;
      case 'rare_badge_collector': {
        const byId = new Map(allBadges.map((b) => [b.id, b]));
        return (profile.earnedBadges || []).filter((e) => {
          const b = byId.get(e.badgeId);
          return b && (b.rarity === 'epic' || b.rarity === 'legendary');
        }).length;
      }
      case 'manual':
      default:
        return 0;
    }
  }

  function awardBadgeInternal(
    profile: LegendProfile,
    badge: BadgeDefinition,
    source: 'auto' | 'admin',
    reason: string
  ): UnlockedBadgeEvent | null {
    if (profile.earnedBadges.some((e) => e.badgeId === badge.id)) {
      return null; // Strict anti-duplicate guarantee
    }
    const store = cb.getStore();
    const now = Date.now();
    const entry: EarnedBadgeEntry = {
      badgeId: badge.id,
      earnedAt: now,
      source,
      reason: cleanText(reason, 200),
    };
    profile.earnedBadges.push(entry);
    if (!Array.isArray(profile.unseenBadgeIds)) profile.unseenBadgeIds = [];
    profile.unseenBadgeIds.push(badge.id);

    // Points reward for unlocking badge
    if (badge.pointsReward > 0) {
      ensurePeriodStats(profile, now);
      profile.totalPoints += badge.pointsReward;
      profile.weeklyStats.points += badge.pointsReward;
      profile.monthlyStats.points += badge.pointsReward;
    }

    // Unlock linked title automatically
    if (badge.unlocksTitle && !profile.unlockedTitles.includes(badge.unlocksTitle)) {
      profile.unlockedTitles.push(badge.unlocksTitle);
      if (!profile.equippedTitle) {
        profile.equippedTitle = badge.unlocksTitle;
      }
    }

    // Auto-equip first badge or rarest badge as favorite if none picked yet
    if (!profile.favoriteBadgeId) {
      profile.favoriteBadgeId = badge.id;
    }

    const logItem: LegendAwardLog = {
      id: `lgl_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      playerKey: profile.playerKey,
      playerName: profile.displayName,
      badgeId: badge.id,
      badgeName: badge.name,
      rarity: badge.rarity,
      isSecret: badge.isSecret,
      source,
      reason: cleanText(reason, 200),
      earnedAt: now,
    };
    store.awardLog.unshift(logItem);
    if (store.awardLog.length > 500) {
      store.awardLog.length = 500;
    }

    profile.updatedAt = now;

    return {
      badgeId: badge.id,
      name: badge.name,
      description: badge.description,
      rarity: badge.rarity,
      isSecret: badge.isSecret,
      iconKey: badge.iconKey,
      pointsReward: badge.pointsReward,
      unlocksTitle: badge.unlocksTitle,
      earnedAt: now,
      source,
      reason: entry.reason,
    };
  }

  function evaluateBadgesForProfile(profile: LegendProfile): UnlockedBadgeEvent[] {
    const store = cb.getStore();
    const unlocked: UnlockedBadgeEvent[] = [];

    // Multi-pass loop so unlocking Epic/Legendary badges can immediately trigger `rare_badge_collector`
    for (let pass = 0; pass < 3; pass++) {
      let awardedInPass = false;
      for (const badge of store.badges) {
        if (!badge.enabled || badge.conditionType === 'manual') continue;
        if (profile.earnedBadges.some((e) => e.badgeId === badge.id)) continue;
        const current = getConditionValue(profile, badge.conditionType, store.badges);
        if (current >= Math.max(1, badge.threshold)) {
          const evt = awardBadgeInternal(
            profile,
            badge,
            'auto',
            `تحقق الشرط تلقائياً (${current}/${badge.threshold})`
          );
          if (evt) {
            unlocked.push(evt);
            awardedInPass = true;
          }
        }
      }
      if (!awardedInPass) break;
    }

    if (unlocked.length > 0) {
      cb.onBadgesUnlocked(profile.playerKey, unlocked);
    }
    return unlocked;
  }

  function buildPublicBadgeView(
    badge: BadgeDefinition,
    profile: LegendProfile | null,
    allBadges: BadgeDefinition[],
    earnedCounts: Record<string, number>
  ): PublicBadgeView {
    const earnedEntry = profile?.earnedBadges.find((e) => e.badgeId === badge.id);
    const unlocked = Boolean(earnedEntry);

    if (badge.isSecret && !unlocked) {
      // STRICT: Never leak secret badge name, description, hint, condition, or progress!
      return {
        id: badge.id,
        name: badge.secretLabel || '؟؟؟',
        description: 'شارة سرية مخفية داخل جَمْر — تكتشف فقط عند تحقق حدث غير متوقع.',
        hint: '',
        rarity: 'secret',
        isSecret: true,
        iconKey: 'mask',
        category: 'سرية',
        pointsReward: badge.pointsReward,
        enabled: badge.enabled,
        unlocked: false,
        earnedCount: earnedCounts[badge.id] || 0,
      };
    }

    const currentValue = profile
      ? getConditionValue(profile, badge.conditionType, allBadges)
      : 0;
    const threshold = Math.max(1, badge.threshold || 1);
    const progressPct = unlocked ? 100 : Math.min(100, Math.round((currentValue / threshold) * 100));

    return {
      id: badge.id,
      name: badge.name,
      description: badge.description,
      hint: badge.isSecret && !unlocked ? '' : badge.hint,
      rarity: badge.rarity,
      isSecret: badge.isSecret,
      iconKey: badge.iconKey,
      category: badge.category,
      pointsReward: badge.pointsReward,
      unlocksTitle: badge.unlocksTitle,
      enabled: badge.enabled,
      unlocked,
      earnedAt: earnedEntry?.earnedAt,
      source: earnedEntry?.source,
      reason: earnedEntry?.reason,
      conditionType: badge.conditionType,
      threshold,
      currentValue,
      progressPct,
      earnedCount: earnedCounts[badge.id] || 0,
    };
  }

  function getRarestEarnedBadge(profile: LegendProfile): PublicBadgeView | null {
    const store = cb.getStore();
    if (!profile.earnedBadges || profile.earnedBadges.length === 0) return null;
    const byId = new Map(store.badges.map((b) => [b.id, b]));
    const earnedCounts = getEarnedCountMap();
    let best: { badge: BadgeDefinition; entry: EarnedBadgeEntry; score: number } | null = null;
    for (const e of profile.earnedBadges) {
      const b = byId.get(e.badgeId);
      if (!b) continue;
      // Weight secret & higher rarity higher; tie-break by fewer owners
      const owners = earnedCounts[b.id] || 1;
      const score = getRarityRank(b.rarity) * 10000 - owners;
      if (!best || score > best.score) {
        best = { badge: b, entry: e, score };
      }
    }
    if (!best) return null;
    return buildPublicBadgeView(best.badge, profile, store.badges, earnedCounts);
  }

  function getMostPlayedGame(profile: LegendProfile): { gameId: string; title: string; count: number } | null {
    const entries = Object.entries(profile.gamesPlayedCounts || {});
    if (entries.length === 0) return null;
    entries.sort((a, b) => b[1] - a[1]);
    const [gameId, count] = entries[0];
    return { gameId, title: cb.getGameTitle(gameId), count };
  }

  function getRoomPlayerDecoration(playerKey: string): {
    legendKey: string;
    equippedTitle: string | null;
    favoriteBadgeId: string | null;
    favoriteBadgeName: string | null;
    favoriteBadgeRarity: BadgeRarity | null;
    favoriteBadgeIconKey: BadgeIconKey | null;
  } | null {
    const store = cb.getStore();
    const profile = store.profiles[playerKey];
    if (!profile) return null;
    const favBadge = profile.favoriteBadgeId
      ? store.badges.find(
          (b) =>
            b.id === profile.favoriteBadgeId &&
            profile.earnedBadges.some((e) => e.badgeId === b.id)
        )
      : null;
    return {
      legendKey: profile.playerKey,
      equippedTitle:
        profile.equippedTitle && profile.unlockedTitles.includes(profile.equippedTitle)
          ? profile.equippedTitle
          : null,
      favoriteBadgeId: favBadge ? favBadge.id : null,
      favoriteBadgeName: favBadge ? favBadge.name : null,
      favoriteBadgeRarity: favBadge ? favBadge.rarity : null,
      favoriteBadgeIconKey: favBadge ? favBadge.iconKey : null,
    };
  }

  function registerIdentity(payload: {
    legendKey?: unknown;
    displayName?: unknown;
    avatar?: unknown;
    avatarBg?: unknown;
    isPlus?: unknown;
    accountEmail?: string;
  }) {
    const rawKey = sanitizeLegendKey(payload.legendKey);
    const playerKey = payload.accountEmail
      ? makeAccountLegendKey(payload.accountEmail)
      : rawKey || generateGuestLegendKey();

    const store = cb.getStore();
    const profile = getOrCreateProfile(playerKey, {
      displayName: cleanText(payload.displayName, 24) || undefined,
      avatar: typeof payload.avatar === 'string' ? payload.avatar : undefined,
      avatarBg: typeof payload.avatarBg === 'string' ? payload.avatarBg : undefined,
      isPlus: Boolean(payload.isPlus),
      accountEmail: payload.accountEmail,
    });

    // If user just signed into an account and previously had a guest legendKey, merge safely once
    if (payload.accountEmail && rawKey && rawKey !== playerKey && store.profiles[rawKey]) {
      const guest = store.profiles[rawKey];
      if (!guest.accountEmail && guest.matchesPlayed > 0 && profile.matchesPlayed === 0) {
        profile.wins = guest.wins;
        profile.losses = guest.losses;
        profile.matchesPlayed = guest.matchesPlayed;
        profile.totalPoints = guest.totalPoints;
        profile.currentStreak = guest.currentStreak;
        profile.bestStreak = guest.bestStreak;
        profile.roomsCreated = guest.roomsCreated;
        profile.uniqueOpponentKeys = Array.from(new Set([...guest.uniqueOpponentKeys]));
        profile.gamesPlayedCounts = { ...guest.gamesPlayedCounts };
        profile.secretCodesFound = Array.from(new Set([...guest.secretCodesFound]));
        profile.comebackWins = guest.comebackWins;
        profile.lateNightWins = guest.lateNightWins;
        profile.earnedBadges = [...guest.earnedBadges];
        profile.unlockedTitles = [...guest.unlockedTitles];
        profile.equippedTitle = guest.equippedTitle;
        profile.favoriteBadgeId = guest.favoriteBadgeId;
        delete store.profiles[rawKey];
      }
    }

    const newlyUnlocked = evaluateBadgesForProfile(profile);
    cb.persist();
    cb.onStoreChanged('legend_identity');

    return {
      ok: true,
      playerKey: profile.playerKey,
      profile: buildProfileResponse(profile.playerKey, profile.playerKey),
      newlyUnlocked,
    };
  }

  function recordRoomCreated(
    playerKeyRaw: string | undefined,
    meta?: { displayName?: string; avatar?: string; avatarBg?: string; isPlus?: boolean }
  ) {
    const key = sanitizeLegendKey(playerKeyRaw);
    if (!key) return;
    const profile = getOrCreateProfile(key, meta);
    profile.roomsCreated = (profile.roomsCreated || 0) + 1;
    evaluateBadgesForProfile(profile);
    cb.persist();
    cb.onStoreChanged('legend_room_created');
  }

  function recordSecretCodeFound(playerKeyRaw: string | undefined, codeKey: string) {
    const key = sanitizeLegendKey(playerKeyRaw);
    if (!key || !codeKey) return;
    const store = cb.getStore();
    const profile = store.profiles[key];
    if (!profile) return;
    const cleanCode = codeKey.trim().toLowerCase();
    if (!Array.isArray(profile.secretCodesFound)) profile.secretCodesFound = [];
    if (!profile.secretCodesFound.includes(cleanCode)) {
      profile.secretCodesFound.push(cleanCode);
      evaluateBadgesForProfile(profile);
      cb.persist();
      cb.onStoreChanged('legend_secret_code');
    }
  }

  function recordRoomMatchResult(params: {
    room: RoomState;
    gameId: string;
    matchKey: string;
    winnerPlayerIds: string[];
    comebackPlayerIds?: string[];
  }): { recorded: boolean; unlockedCount: number } {
    const { room, gameId, matchKey, winnerPlayerIds, comebackPlayerIds = [] } = params;
    const store = cb.getStore();

    // STRICT IDEMPOTENCY: Prevent double-counting any match ever!
    if (!matchKey || store.processedMatchIds.includes(matchKey)) {
      return { recorded: false, unlockedCount: 0 };
    }
    store.processedMatchIds.push(matchKey);
    if (store.processedMatchIds.length > 5000) {
      store.processedMatchIds.splice(0, store.processedMatchIds.length - 5000);
    }

    const now = Date.now();
    const hour = new Date(now).getUTCHours() + 3; // Approximate KSA (UTC+3) late-night check
    const ksaHour = ((hour % 24) + 24) % 24;
    const isLateNight = ksaHour >= 2 && ksaHour < 5;

    const winnerSet = new Set(winnerPlayerIds);
    const comebackSet = new Set(comebackPlayerIds);
    const eligiblePlayers = room.players.filter((p) => Boolean(sanitizeLegendKey(p.legendKey)));
    if (eligiblePlayers.length === 0) {
      return { recorded: false, unlockedCount: 0 };
    }

    // Track unique opponents across players in this match
    const allKeysInRoom = eligiblePlayers.map((p) => sanitizeLegendKey(p.legendKey));
    let totalUnlocked = 0;

    for (const p of eligiblePlayers) {
      const key = sanitizeLegendKey(p.legendKey);
      if (!key) continue;
      const profile = getOrCreateProfile(key, {
        displayName: p.name,
        avatar: p.avatar,
        avatarBg: p.avatarBg,
        isPlus: p.isPlus,
      });
      ensurePeriodStats(profile, now);

      const won = winnerSet.has(p.id);
      const earnedMatchPoints = won
        ? 180 + Math.min(200, Math.max(0, Math.round((p.score || 0) * 0.25)))
        : 65 + Math.min(80, Math.max(0, Math.round((p.score || 0) * 0.1)));

      profile.matchesPlayed += 1;
      profile.totalPoints += earnedMatchPoints;
      profile.weeklyStats.matches += 1;
      profile.weeklyStats.points += earnedMatchPoints;
      profile.monthlyStats.matches += 1;
      profile.monthlyStats.points += earnedMatchPoints;
      profile.lastMatchAt = now;

      if (won) {
        profile.wins += 1;
        profile.weeklyStats.wins += 1;
        profile.monthlyStats.wins += 1;
        profile.currentStreak += 1;
        if (profile.currentStreak > profile.bestStreak) {
          profile.bestStreak = profile.currentStreak;
        }
        if (isLateNight) {
          profile.lateNightWins = (profile.lateNightWins || 0) + 1;
        }
        if (comebackSet.has(p.id)) {
          profile.comebackWins = (profile.comebackWins || 0) + 1;
        }
      } else {
        profile.losses += 1;
        profile.weeklyStats.losses += 1;
        profile.monthlyStats.losses += 1;
        profile.currentStreak = 0;
      }

      if (!profile.gamesPlayedCounts) profile.gamesPlayedCounts = {};
      profile.gamesPlayedCounts[gameId] = (profile.gamesPlayedCounts[gameId] || 0) + 1;

      if (!Array.isArray(profile.uniqueOpponentKeys)) profile.uniqueOpponentKeys = [];
      for (const otherKey of allKeysInRoom) {
        if (otherKey && otherKey !== key && !profile.uniqueOpponentKeys.includes(otherKey)) {
          profile.uniqueOpponentKeys.push(otherKey);
        }
      }

      const newly = evaluateBadgesForProfile(profile);
      totalUnlocked += newly.length;
    }

    cb.persist();
    cb.onStoreChanged('legend_match_recorded');
    return { recorded: true, unlockedCount: totalUnlocked };
  }

  function equipForPlayer(params: {
    playerKey: string;
    equippedTitle?: string | null;
    favoriteBadgeId?: string | null;
  }): { ok: boolean; error?: string; profile?: ReturnType<typeof buildProfileResponse> } {
    const store = cb.getStore();
    const profile = store.profiles[params.playerKey];
    if (!profile) {
      return { ok: false, error: 'ملف اللاعب غير موجود.' };
    }

    if (params.equippedTitle !== undefined) {
      if (params.equippedTitle === null || params.equippedTitle === '') {
        profile.equippedTitle = null;
      } else if (!profile.unlockedTitles.includes(params.equippedTitle)) {
        return { ok: false, error: 'هذا اللقب غير مفتوح لك بعد.' };
      } else {
        profile.equippedTitle = params.equippedTitle;
      }
    }

    if (params.favoriteBadgeId !== undefined) {
      if (params.favoriteBadgeId === null || params.favoriteBadgeId === '') {
        profile.favoriteBadgeId = null;
      } else if (!profile.earnedBadges.some((e) => e.badgeId === params.favoriteBadgeId)) {
        return { ok: false, error: 'لم تحصل على هذه الشارة بعد.' };
      } else {
        profile.favoriteBadgeId = params.favoriteBadgeId;
      }
    }

    profile.updatedAt = Date.now();
    cb.persist();
    cb.onStoreChanged('legend_equip');
    return { ok: true, profile: buildProfileResponse(profile.playerKey, profile.playerKey) };
  }

  function ackUnlocks(playerKey: string) {
    const store = cb.getStore();
    const profile = store.profiles[playerKey];
    if (!profile) return { ok: true };
    profile.unseenBadgeIds = [];
    cb.persist();
    return { ok: true };
  }

  function buildLeaderboard(category: LeaderboardCategory = 'overall', limit = 50) {
    const store = cb.getStore();
    const now = Date.now();
    const weekKey = getIsoWeekKey(now);
    const monthKey = getMonthKey(now);
    const earnedCounts = getEarnedCountMap();
    const byId = new Map(store.badges.map((b) => [b.id, b]));

    const rows = Object.values(store.profiles)
      .filter((p) => p.matchesPlayed > 0 || p.totalPoints > 0 || p.earnedBadges.length > 0)
      .map((p) => {
        const weeklyPts = p.weeklyStats?.periodKey === weekKey ? p.weeklyStats.points : 0;
        const monthlyPts = p.monthlyStats?.periodKey === monthKey ? p.monthlyStats.points : 0;
        const weeklyWins = p.weeklyStats?.periodKey === weekKey ? p.weeklyStats.wins : 0;
        const monthlyWins = p.monthlyStats?.periodKey === monthKey ? p.monthlyStats.wins : 0;
        const rarestBadge = getRarestEarnedBadge(p);
        const rarityScore = (p.earnedBadges || []).reduce((sum, e) => {
          const b = byId.get(e.badgeId);
          if (!b) return sum;
          const owners = Math.max(1, earnedCounts[b.id] || 1);
          return sum + getRarityRank(b.rarity) * 100 + Math.round(500 / owners);
        }, 0);

        const favBadge = p.favoriteBadgeId
          ? byId.get(p.favoriteBadgeId)
          : null;
        const topBadges = (p.earnedBadges || [])
          .map((e) => byId.get(e.badgeId))
          .filter((b): b is BadgeDefinition => Boolean(b))
          .sort((a, b) => getRarityRank(b.rarity) - getRarityRank(a.rarity))
          .slice(0, 4)
          .map((b) => ({
            id: b.id,
            name: b.name,
            rarity: b.rarity,
            iconKey: b.iconKey,
            isSecret: b.isSecret,
          }));

        return {
          playerKey: p.playerKey,
          displayName: p.displayName,
          avatar: p.avatar,
          avatarBg: p.avatarBg,
          isPlus: Boolean(p.isPlus),
          equippedTitle:
            p.equippedTitle && p.unlockedTitles.includes(p.equippedTitle)
              ? p.equippedTitle
              : null,
          favoriteBadge: favBadge
            ? {
                id: favBadge.id,
                name: favBadge.name,
                rarity: favBadge.rarity,
                iconKey: favBadge.iconKey,
                isSecret: favBadge.isSecret,
              }
            : null,
          topBadges,
          rarestBadge,
          badgeCount: (p.earnedBadges || []).length,
          secretCount: (p.earnedBadges || []).filter((e) => byId.get(e.badgeId)?.isSecret).length,
          wins: p.wins || 0,
          losses: p.losses || 0,
          matchesPlayed: p.matchesPlayed || 0,
          totalPoints: p.totalPoints || 0,
          bestStreak: p.bestStreak || 0,
          weeklyPoints: weeklyPts,
          weeklyWins,
          monthlyPoints: monthlyPts,
          monthlyWins,
          rarityScore,
          mostPlayedGame: getMostPlayedGame(p),
          compositeScore: (p.totalPoints || 0) + (p.earnedBadges || []).length * 150 + (p.wins || 0) * 50,
        };
      });

    rows.sort((a, b) => {
      switch (category) {
        case 'wins':
          return b.wins - a.wins || b.totalPoints - a.totalPoints;
        case 'matches':
          return b.matchesPlayed - a.matchesPlayed || b.wins - a.wins;
        case 'rarest':
          return b.rarityScore - a.rarityScore || b.badgeCount - a.badgeCount;
        case 'weekly':
          return b.weeklyPoints - a.weeklyPoints || b.weeklyWins - a.weeklyWins;
        case 'monthly':
          return b.monthlyPoints - a.monthlyPoints || b.monthlyWins - a.monthlyWins;
        case 'overall':
        default:
          return b.compositeScore - a.compositeScore || b.totalPoints - a.totalPoints;
      }
    });

    const filtered =
      category === 'weekly'
        ? rows.filter((r) => r.weeklyPoints > 0 || r.weeklyWins > 0)
        : category === 'monthly'
          ? rows.filter((r) => r.monthlyPoints > 0 || r.monthlyWins > 0)
          : rows;

    const activeBadges = store.badges.filter((b) => b.enabled);
    const totalBadges = activeBadges.length;
    const secretBadgesCount = activeBadges.filter((b) => b.isSecret).length;

    return {
      ok: true,
      category,
      updatedAt: now,
      totalPlayers: Object.keys(store.profiles).length,
      totalBadges,
      knownBadgesCount: totalBadges - secretBadgesCount,
      secretBadgesCount,
      entries: filtered.slice(0, Math.min(100, Math.max(1, limit))).map((r, idx) => ({
        ...r,
        rank: idx + 1,
      })),
    };
  }

  function buildProfileResponse(targetKey: string, viewerKey?: string) {
    const store = cb.getStore();
    const profile = store.profiles[targetKey];
    const earnedCounts = getEarnedCountMap();
    const activeBadges = store.badges.filter((b) => b.enabled || (profile?.earnedBadges || []).some((e) => e.badgeId === b.id));

    if (!profile) {
      return null;
    }

    const isOwner = Boolean(viewerKey && viewerKey === targetKey);
    const badgeViews = activeBadges.map((b) => buildPublicBadgeView(b, profile, store.badges, earnedCounts));
    const earnedViews = badgeViews
      .filter((b) => b.unlocked)
      .sort((a, b) => getRarityRank(b.rarity) - getRarityRank(a.rarity) || (b.earnedAt || 0) - (a.earnedAt || 0));

    const totalEnabled = Math.max(1, store.badges.filter((b) => b.enabled).length);
    const secretTotal = store.badges.filter((b) => b.enabled && b.isSecret).length;
    const secretEarned = earnedViews.filter((b) => b.isSecret).length;

    const unseenEvents: UnlockedBadgeEvent[] = [];
    if (isOwner) {
      for (const bid of profile.unseenBadgeIds || []) {
        const b = store.badges.find((x) => x.id === bid);
        const e = profile.earnedBadges.find((x) => x.badgeId === bid);
        if (!b || !e) continue;
        unseenEvents.push({
          badgeId: b.id,
          name: b.name,
          description: b.description,
          rarity: b.rarity,
          isSecret: b.isSecret,
          iconKey: b.iconKey,
          pointsReward: b.pointsReward,
          unlocksTitle: b.unlocksTitle,
          earnedAt: e.earnedAt,
          source: e.source,
          reason: e.reason,
        });
      }
    }

    const byId = new Map(store.badges.map((b) => [b.id, b]));
    const favBadge = profile.favoriteBadgeId ? byId.get(profile.favoriteBadgeId) : null;

    return {
      ok: true,
      isOwner,
      player: {
        playerKey: profile.playerKey,
        displayName: profile.displayName,
        avatar: profile.avatar,
        avatarBg: profile.avatarBg,
        isPlus: Boolean(profile.isPlus),
        wins: profile.wins || 0,
        losses: profile.losses || 0,
        matchesPlayed: profile.matchesPlayed || 0,
        totalPoints: profile.totalPoints || 0,
        currentStreak: profile.currentStreak || 0,
        bestStreak: profile.bestStreak || 0,
        roomsCreated: profile.roomsCreated || 0,
        uniqueOpponentsCount: (profile.uniqueOpponentKeys || []).length,
        gamesPlayedDistinct: Object.keys(profile.gamesPlayedCounts || {}).length,
        mostPlayedGame: getMostPlayedGame(profile),
        equippedTitle:
          profile.equippedTitle && profile.unlockedTitles.includes(profile.equippedTitle)
            ? profile.equippedTitle
            : null,
        unlockedTitles: profile.unlockedTitles || [],
        favoriteBadgeId: profile.favoriteBadgeId || null,
        favoriteBadge: favBadge
          ? buildPublicBadgeView(favBadge, profile, store.badges, earnedCounts)
          : null,
        rarestBadge: getRarestEarnedBadge(profile),
        completionPct: Math.min(100, Math.round((earnedViews.length / totalEnabled) * 100)),
        earnedCount: earnedViews.length,
        totalBadges: totalEnabled,
        secretEarned,
        secretTotal,
        firstSeenAt: profile.firstSeenAt,
        lastMatchAt: profile.lastMatchAt,
      },
      earnedBadges: earnedViews,
      catalogBadges: badgeViews,
      unseenUnlocks: unseenEvents,
    };
  }

  function buildCatalogResponse(viewerKey?: string) {
    const store = cb.getStore();
    const profile = viewerKey ? store.profiles[viewerKey] || null : null;
    const earnedCounts = getEarnedCountMap();
    const activeBadges = store.badges.filter((b) => b.enabled);
    const items = activeBadges.map((b) => buildPublicBadgeView(b, profile, store.badges, earnedCounts));
    return {
      ok: true,
      knownBadges: items.filter((b) => !b.isSecret),
      secretBadges: items.filter((b) => b.isSecret),
      totalKnown: items.filter((b) => !b.isSecret).length,
      totalSecret: items.filter((b) => b.isSecret).length,
    };
  }

  // -------------------- ADMIN BADGE MANAGEMENT --------------------
  function buildAdminLegendsSnapshot() {
    const store = cb.getStore();
    const earnedCounts = getEarnedCountMap();
    const badges = store.badges.map((b) => ({
      ...b,
      earnedCount: earnedCounts[b.id] || 0,
      rarityMeta: RARITY_META[b.rarity],
    }));
    const players = Object.values(store.profiles)
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .map((p) => ({
        playerKey: p.playerKey,
        displayName: p.displayName,
        avatar: p.avatar,
        wins: p.wins,
        losses: p.losses,
        matchesPlayed: p.matchesPlayed,
        totalPoints: p.totalPoints,
        badgeCount: p.earnedBadges.length,
        equippedTitle: p.equippedTitle,
      }));
    return {
      ok: true,
      badges,
      players,
      awardLog: store.awardLog.slice(0, 150),
      stats: {
        totalBadges: store.badges.length,
        knownCount: store.badges.filter((b) => !b.isSecret).length,
        secretCount: store.badges.filter((b) => b.isSecret).length,
        enabledCount: store.badges.filter((b) => b.enabled).length,
        totalProfiles: Object.keys(store.profiles).length,
        totalAwards: store.awardLog.length,
      },
    };
  }

  function adminCreateOrUpdateBadge(
    payload: Record<string, unknown>,
    existingId?: string
  ): { ok: boolean; error?: string; badge?: BadgeDefinition; snapshot?: ReturnType<typeof buildAdminLegendsSnapshot> } {
    const store = cb.getStore();
    const name = cleanText(payload.name, 40);
    if (!name) return { ok: false, error: 'اسم الشارة مطلوب.' };

    const isSecret = Boolean(payload.isSecret);
    const rarityInput = String(payload.rarity || (isSecret ? 'secret' : 'common')) as BadgeRarity;
    const rarity: BadgeRarity = VALID_RARITIES.includes(rarityInput)
      ? isSecret
        ? 'secret'
        : rarityInput
      : 'common';
    const conditionInput = String(payload.conditionType || 'manual') as BadgeConditionType;
    const conditionType: BadgeConditionType = VALID_CONDITIONS.includes(conditionInput)
      ? conditionInput
      : 'manual';
    const iconInput = String(payload.iconKey || 'medal') as BadgeIconKey;
    const iconKey: BadgeIconKey = VALID_ICONS.includes(iconInput) ? iconInput : 'medal';
    const threshold = Math.max(1, Math.min(1000000, Math.round(Number(payload.threshold) || 1)));
    const pointsReward = Math.max(0, Math.min(100000, Math.round(Number(payload.pointsReward) || 0)));
    const now = Date.now();

    if (existingId) {
      const idx = store.badges.findIndex((b) => b.id === existingId);
      if (idx === -1) return { ok: false, error: 'الشارة غير موجودة.' };
      const updated: BadgeDefinition = {
        ...store.badges[idx],
        name,
        description: cleanText(payload.description, 220) || store.badges[idx].description,
        hint: isSecret ? '' : cleanText(payload.hint, 160),
        rarity,
        isSecret,
        secretLabel: isSecret ? cleanText(payload.secretLabel, 30) || '؟؟؟' : undefined,
        iconKey,
        category: cleanText(payload.category, 30) || (isSecret ? 'سرية' : 'عام'),
        conditionType,
        threshold,
        pointsReward,
        unlocksTitle: cleanText(payload.unlocksTitle, 32) || undefined,
        enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : store.badges[idx].enabled,
        updatedAt: now,
      };
      store.badges[idx] = updated;
      cb.persist();
      cb.onStoreChanged('admin_badge_updated');
      return { ok: true, badge: updated, snapshot: buildAdminLegendsSnapshot() };
    }

    const idBase = `bdg_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const created: BadgeDefinition = {
      id: idBase,
      name,
      description: cleanText(payload.description, 220) || 'إنجاز مميز داخل منصة جَمْر.',
      hint: isSecret ? '' : cleanText(payload.hint, 160),
      rarity,
      isSecret,
      secretLabel: isSecret ? cleanText(payload.secretLabel, 30) || '؟؟؟' : undefined,
      iconKey,
      category: cleanText(payload.category, 30) || (isSecret ? 'سرية' : 'عام'),
      conditionType,
      threshold,
      pointsReward,
      unlocksTitle: cleanText(payload.unlocksTitle, 32) || undefined,
      enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : true,
      createdAt: now,
      updatedAt: now,
    };
    store.badges.push(created);
    cb.persist();
    cb.onStoreChanged('admin_badge_created');
    return { ok: true, badge: created, snapshot: buildAdminLegendsSnapshot() };
  }

  function adminDeleteBadge(id: string) {
    const store = cb.getStore();
    const before = store.badges.length;
    store.badges = store.badges.filter((b) => b.id !== id);
    if (store.badges.length === before) {
      return { ok: false, error: 'الشارة غير موجودة.' };
    }
    cb.persist();
    cb.onStoreChanged('admin_badge_deleted');
    return { ok: true, snapshot: buildAdminLegendsSnapshot() };
  }

  function adminGrantBadge(params: {
    playerKey: string;
    badgeId: string;
    reason: string;
  }) {
    const store = cb.getStore();
    const key = sanitizeLegendKey(params.playerKey);
    const badge = store.badges.find((b) => b.id === params.badgeId);
    const reason = cleanText(params.reason, 200);
    if (!key || !store.profiles[key]) {
      return { ok: false, error: 'اللاعب غير موجود.' };
    }
    if (!badge) {
      return { ok: false, error: 'الشارة غير موجودة.' };
    }
    if (!reason) {
      return { ok: false, error: 'يرجى تسجيل سبب منح الشارة.' };
    }

    const profile = store.profiles[key];
    const evt = awardBadgeInternal(profile, badge, 'admin', reason);
    if (!evt) {
      return { ok: false, error: 'اللاعب يمتلك هذه الشارة مسبقاً (لا يُسمح بالتكرار).' };
    }

    cb.onBadgesUnlocked(profile.playerKey, [evt]);
    evaluateBadgesForProfile(profile);
    cb.persist();
    cb.onStoreChanged('admin_badge_granted');
    return {
      ok: true,
      event: evt,
      snapshot: buildAdminLegendsSnapshot(),
    };
  }

  function unlockAndRevealAllForTrophe(
    playerKeyRaw: unknown,
    meta?: { displayName?: string; avatar?: string; avatarBg?: string; isPlus?: boolean }
  ) {
    const store = cb.getStore();
    const key = sanitizeLegendKey(playerKeyRaw) || generateGuestLegendKey();
    const profile = getOrCreateProfile(key, meta);
    const newlyUnlocked: UnlockedBadgeEvent[] = [];

    for (const badge of store.badges) {
      if (!badge.enabled) continue;
      const evt = awardBadgeInternal(profile, badge, 'admin', 'كود سري (trophe)');
      if (evt) newlyUnlocked.push(evt);
    }

    if (newlyUnlocked.length > 0) {
      cb.onBadgesUnlocked(profile.playerKey, newlyUnlocked);
    }
    cb.persist();
    cb.onStoreChanged('legend_trophe_unlock');

    return {
      ok: true,
      playerKey: profile.playerKey,
      newlyUnlocked,
      totalUnlockedCount: profile.earnedBadges.length,
      profile: buildProfileResponse(profile.playerKey, profile.playerKey),
    };
  }

  return {
    getOrCreateProfile,
    getRoomPlayerDecoration,
    registerIdentity,
    recordRoomCreated,
    recordSecretCodeFound,
    recordRoomMatchResult,
    equipForPlayer,
    ackUnlocks,
    unlockAndRevealAllForTrophe,
    buildLeaderboard,
    buildProfileResponse,
    buildCatalogResponse,
    buildAdminLegendsSnapshot,
    adminCreateOrUpdateBadge,
    adminDeleteBadge,
    adminGrantBadge,
  };
}
