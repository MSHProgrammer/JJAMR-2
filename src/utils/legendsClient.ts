import { apiFetchJson } from './apiClient';
import type { BadgeConditionType, BadgeIconKey, BadgeRarity } from '../shared/legendsRules';

export type LeaderboardCategory =
  | 'overall'
  | 'wins'
  | 'matches'
  | 'rarest'
  | 'weekly'
  | 'monthly';

export interface ClientBadgeView {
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
  conditionType?: BadgeConditionType;
  threshold?: number;
  currentValue?: number;
  progressPct?: number;
  earnedCount?: number;
}

export interface UnlockedBadgeNotification {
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

export interface LeaderboardEntry {
  rank: number;
  playerKey: string;
  displayName: string;
  avatar: string;
  avatarBg?: string;
  isPlus?: boolean;
  equippedTitle: string | null;
  favoriteBadge: {
    id: string;
    name: string;
    rarity: BadgeRarity;
    iconKey: BadgeIconKey;
    isSecret: boolean;
  } | null;
  topBadges: Array<{
    id: string;
    name: string;
    rarity: BadgeRarity;
    iconKey: BadgeIconKey;
    isSecret: boolean;
  }>;
  rarestBadge: ClientBadgeView | null;
  badgeCount: number;
  secretCount: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  totalPoints: number;
  bestStreak: number;
  weeklyPoints: number;
  weeklyWins: number;
  monthlyPoints: number;
  monthlyWins: number;
  rarityScore: number;
  mostPlayedGame: { gameId: string; title: string; count: number } | null;
  compositeScore: number;
}

export interface LeaderboardResponse {
  ok: boolean;
  category: LeaderboardCategory;
  updatedAt: number;
  totalPlayers: number;
  totalBadges: number;
  knownBadgesCount: number;
  secretBadgesCount: number;
  entries: LeaderboardEntry[];
}

export interface PlayerLegendProfileResponse {
  ok: boolean;
  isOwner?: boolean;
  player?: {
    playerKey: string;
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
    uniqueOpponentsCount: number;
    gamesPlayedDistinct: number;
    mostPlayedGame: { gameId: string; title: string; count: number } | null;
    equippedTitle: string | null;
    unlockedTitles: string[];
    favoriteBadgeId: string | null;
    favoriteBadge: ClientBadgeView | null;
    rarestBadge: ClientBadgeView | null;
    completionPct: number;
    earnedCount: number;
    totalBadges: number;
    secretEarned: number;
    secretTotal: number;
    firstSeenAt: number;
    lastMatchAt: number | null;
  };
  earnedBadges?: ClientBadgeView[];
  catalogBadges?: ClientBadgeView[];
  unseenUnlocks?: UnlockedBadgeNotification[];
}

const LEGEND_KEY_STORAGE = 'jamr_legend_key_v1';

export function getStoredLegendKey(): string {
  try {
    return window.localStorage.getItem(LEGEND_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredLegendKey(key: string) {
  try {
    if (key) {
      window.localStorage.setItem(LEGEND_KEY_STORAGE, key);
    }
  } catch {
    // ignore
  }
}

function getAuthHeaders(accountToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = {};
  const lk = getStoredLegendKey();
  if (lk) headers['x-legend-key'] = lk;
  if (accountToken) headers.Authorization = `Bearer ${accountToken}`;
  return headers;
}

export async function registerLegendIdentity(params: {
  displayName: string;
  avatar: string;
  avatarBg?: string;
  isPlus?: boolean;
  accountToken?: string | null;
}): Promise<{
  ok: boolean;
  playerKey?: string;
  profile?: PlayerLegendProfileResponse | null;
  newlyUnlocked?: UnlockedBadgeNotification[];
}> {
  const res = await apiFetchJson<{
    ok?: boolean;
    playerKey?: string;
    profile?: PlayerLegendProfileResponse | null;
    newlyUnlocked?: UnlockedBadgeNotification[];
  }>('/api/legends/register-identity', {
    method: 'POST',
    headers: getAuthHeaders(params.accountToken),
    body: JSON.stringify({
      legendKey: getStoredLegendKey() || undefined,
      displayName: params.displayName,
      avatar: params.avatar,
      avatarBg: params.avatarBg,
      isPlus: params.isPlus,
      accountToken: params.accountToken || undefined,
    }),
  });
  if (res.ok && res.data?.ok && res.data.playerKey) {
    setStoredLegendKey(res.data.playerKey);
    return {
      ok: true,
      playerKey: res.data.playerKey,
      profile: res.data.profile || null,
      newlyUnlocked: Array.isArray(res.data.newlyUnlocked) ? res.data.newlyUnlocked : [],
    };
  }
  return { ok: false };
}

export async function fetchLegendsLeaderboard(
  category: LeaderboardCategory,
  limit = 50
): Promise<LeaderboardResponse | null> {
  const res = await apiFetchJson<LeaderboardResponse>(
    `/api/legends/leaderboard?category=${encodeURIComponent(category)}&limit=${limit}`
  );
  if (res.ok && res.data?.ok) return res.data;
  return null;
}

export async function fetchLegendCatalog(accountToken?: string | null): Promise<{
  knownBadges: ClientBadgeView[];
  secretBadges: ClientBadgeView[];
  totalKnown: number;
  totalSecret: number;
} | null> {
  const lk = getStoredLegendKey();
  const qs = lk ? `?legendKey=${encodeURIComponent(lk)}` : '';
  const res = await apiFetchJson<{
    ok?: boolean;
    knownBadges: ClientBadgeView[];
    secretBadges: ClientBadgeView[];
    totalKnown: number;
    totalSecret: number;
  }>(`/api/legends/catalog${qs}`, {
    headers: getAuthHeaders(accountToken),
  });
  if (res.ok && res.data?.ok) return res.data;
  return null;
}

export async function fetchLegendProfile(
  targetKey: string,
  accountToken?: string | null
): Promise<PlayerLegendProfileResponse | null> {
  const lk = getStoredLegendKey();
  const qs = lk ? `?legendKey=${encodeURIComponent(lk)}` : '';
  const res = await apiFetchJson<PlayerLegendProfileResponse>(
    `/api/legends/profile/${encodeURIComponent(targetKey)}${qs}`,
    {
      headers: getAuthHeaders(accountToken),
    }
  );
  if (res.ok && res.data?.ok) return res.data;
  return null;
}

export async function fetchMyLegendProfile(
  accountToken?: string | null
): Promise<PlayerLegendProfileResponse | null> {
  const lk = getStoredLegendKey();
  const qs = lk ? `?legendKey=${encodeURIComponent(lk)}` : '';
  const res = await apiFetchJson<PlayerLegendProfileResponse>(`/api/legends/me${qs}`, {
    headers: getAuthHeaders(accountToken),
  });
  if (res.ok && res.data?.ok) return res.data;
  return null;
}

export async function equipLegendItem(params: {
  equippedTitle?: string | null;
  favoriteBadgeId?: string | null;
  accountToken?: string | null;
}): Promise<{ ok: boolean; error?: string; profile?: PlayerLegendProfileResponse }> {
  const res = await apiFetchJson<{
    ok?: boolean;
    error?: string;
    profile?: PlayerLegendProfileResponse;
  }>('/api/legends/equip', {
    method: 'POST',
    headers: getAuthHeaders(params.accountToken),
    body: JSON.stringify({
      legendKey: getStoredLegendKey(),
      equippedTitle: params.equippedTitle,
      favoriteBadgeId: params.favoriteBadgeId,
      accountToken: params.accountToken || undefined,
    }),
  });
  if (res.ok && res.data?.ok) {
    return { ok: true, profile: res.data.profile };
  }
  return { ok: false, error: res.data?.error || 'تعذر حفظ الاختيار.' };
}

export async function ackLegendUnlocks(accountToken?: string | null): Promise<void> {
  const lk = getStoredLegendKey();
  if (!lk && !accountToken) return;
  await apiFetchJson('/api/legends/ack-unlocks', {
    method: 'POST',
    headers: getAuthHeaders(accountToken),
    body: JSON.stringify({ legendKey: lk, accountToken: accountToken || undefined }),
  });
}

export function formatArabicDate(ts?: number | null): string {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString('ar');
  }
}
