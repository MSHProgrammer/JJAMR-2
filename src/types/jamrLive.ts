export type LiveGameId =
  | 'fast_answer'
  | 'trivia_abcd'
  | 'emoji_movie'
  | 'word_scramble'
  | 'math_blitz'
  | 'first_letter_rush'
  | 'true_false'
  | 'majority_crowd'
  | 'unpopular_choice'
  | 'team_tug'
  | 'hot_bomb'
  | 'memory_code'
  | 'number_auction'
  | 'proverb_fill'
  | 'flag_capital'
  | 'riddle_night'
  | 'chain_word'
  | 'knockout_10'
  | 'boss_raid'
  | 'wheel_giveaway';

export type LiveGameCategory = 'speed' | 'trivia' | 'word' | 'vote' | 'chaos' | 'team';

export interface LiveGameDefinition {
  id: LiveGameId;
  title: string;
  shortTag: string;
  icon: string;
  category: LiveGameCategory;
  description: string;
  chatInstruction: string;
  defaultDurationSec: number;
}

export interface TikTokUserProfile {
  openId: string;
  unionId?: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  linkedAt: number;
}

export interface LivePlayer {
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  score: number;
  joinedAt: number;
  lastAnswerAt: number;
  correctCount: number;
  streak: number;
  isVip: boolean;
  isFollower?: boolean;
  eliminated?: boolean;
  team?: 'A' | 'B';
  giftsCoins?: number;
}

export interface LiveChatMessage {
  id: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  comment: string;
  timestamp: number;
  kind: 'chat' | 'join' | 'answer' | 'gift' | 'system';
  isVip?: boolean;
  giftName?: string;
  giftCount?: number;
  pointsAwarded?: number;
}

export interface LiveFeedEvent {
  id: string;
  text: string;
  kind: 'join' | 'win' | 'gift' | 'control' | 'alert';
  timestamp: number;
}

export interface LiveRoundState {
  gameId: LiveGameId;
  roundNumber: number;
  phase: 'active' | 'reveal';
  promptTitle: string;
  promptSubtitle?: string;
  promptVisual?: string; // emoji, flag, scrambled letters, chain word, sequence
  promptImage?: string; // image URL for visual Jamrain questions
  options?: string[];
  acceptedAnswers: string[];
  revealAnswerLabel?: string;
  hintText?: string;
  targetNumber?: number; // for estimation auction
  constraintLetter?: string; // for first_letter_rush / chain_word
  currentChainWord?: string;
  memoryHiddenAt?: number; // timestamp when sequence hides
  answeredPlayerIds: string[];
  winnersThisRound: Array<{
    uniqueId: string;
    nickname: string;
    avatarUrl: string;
    points: number;
    answerText?: string;
  }>;
  votesByPlayer: Record<string, string>; // option index or team
  numericGuessesByPlayer: Record<string, number>;
  bombHolderId?: string | null;
  bombExplodeAt?: number | null;
  teamAScore?: number;
  teamBScore?: number;
  bossHp?: number;
  bossMaxHp?: number;
  bossWeaknessWord?: string;
  wheelWinner?: {
    uniqueId: string;
    nickname: string;
    avatarUrl: string;
    spunAt: number;
  } | null;
  startedAt: number;
  endsAt: number;
  pausedRemainingMs?: number | null;
}

export interface LiveBroadcastControls {
  joinKeyword: string;
  autoJoinOnAnswer: boolean;
  selectedJamrainTopicId: string;
  lobbyLocked: boolean;
  maxPlayers: number;
  spamCooldownMs: number;
  chatFilterMode: 'all' | 'followers' | 'vip';
  bannedUsers: string[];
  vipUsers: string[];
  pointsMultiplier: 1 | 2 | 3;
  roundDurationSec: number;
  autoNext: boolean;
  giftPerksEnabled: boolean;
  pinnedAnnouncement: string;
  cleanOverlayMode: boolean;
  spotlightPlayerId: string | null;
  confettiNonce: number;
  soundTrigger: { id: string; nonce: number } | null;
  cameraActive: boolean;
  micActive: boolean;
  screenShareActive: boolean;
}

export interface LiveStreamStats {
  viewerCount: number;
  likeCount: number;
  totalGiftsDiamonds: number;
  roomTitle?: string;
}

export interface LiveSessionState {
  liveId: string;
  hostPlayerId: string;
  tiktokUser: TikTokUserProfile | null;
  tiktokRoomUsername: string;
  tiktokConnectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  tiktokError: string;
  isLiveOnAir: boolean;
  stats: LiveStreamStats;
  players: LivePlayer[];
  chatMessages: LiveChatMessage[];
  eventsFeed: LiveFeedEvent[];
  currentGameId: LiveGameId;
  round: LiveRoundState | null;
  controls: LiveBroadcastControls;
  updatedAt: number;
}
