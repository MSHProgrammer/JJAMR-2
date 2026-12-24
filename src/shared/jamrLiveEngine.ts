import { normalizeArabic, normalizeDigits, sanitizeText, wordStartsWithLetter } from '../utils/arabicNormalize.ts';
import type {
  LiveBroadcastControls,
  LiveChatMessage,
  LiveFeedEvent,
  LiveGameId,
  LivePlayer,
  LiveRoundState,
  LiveSessionState,
  TikTokUserProfile,
} from '../types/jamrLive.ts';
import {
  CHAIN_STARTERS,
  EMOJI_PUZZLES_BANK,
  ESTIMATION_AUCTION_BANK,
  FAST_ANSWER_BANK,
  FIRST_LETTER_CATEGORIES,
  FLAG_CAPITAL_BANK,
  getLiveGameById,
  MAJORITY_DILEMMAS_BANK,
  PROVERB_FILL_BANK,
  RIDDLES_BANK,
  TRIVIA_ABCD_BANK,
  TRUE_FALSE_BANK,
  UNPOPULAR_BANK,
  WORD_SCRAMBLE_BANK,
} from '../data/jamrLiveGames.ts';
import { ALL_JAMRAIN_TOPIC_SPECS } from '../data/jamrain100Topics.ts';

function pickAt<T>(arr: T[], idx: number): T {
  return arr[((idx % arr.length) + arr.length) % arr.length];
}

function scrambleArabicWord(word: string): string {
  const chars = Array.from(word);
  if (chars.length <= 2) return chars.reverse().join(' ');
  const copy = [...chars];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.join('') === word) {
    [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
  }
  return copy.join('  ');
}

function stripChatAnswerPrefixes(text: string): string {
  const norm = normalizeArabic(normalizeDigits(text))
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return norm
    .replace(/^(?:الاجابه|الاجابة|اجابه|اجابة|الجواب|جواب|الحل|حل|رقم|خيار|الخيار|اختار|اتوقع|اعتقد)\s+(?:هو|هي|ان|أنه|انه)?\s*/u, '')
    .replace(/^(?:هو|هي)\s+/u, '')
    .trim();
}

function matchesAcceptedAnswer(normComment: string, rawComment: string, acceptedAnswers: string[]): boolean {
  const stripped = stripChatAnswerPrefixes(rawComment);
  for (const ans of acceptedAnswers) {
    const normAns = normalizeArabic(normalizeDigits(ans)).trim();
    if (!normAns) continue;
    if (normComment === normAns || stripped === normAns) return true;
    if (normAns.length >= 3 && stripped.split(' ').length <= 5) {
      const paddedChat = ` ${stripped} `;
      if (paddedChat.includes(` ${normAns} `)) return true;
    }
  }
  return false;
}

function parseOptionChoice(text: string, options?: string[]): number | null {
  const norm = stripChatAnswerPrefixes(text);
  if (!norm) return null;
  if (norm === '1' || norm === 'ا' || norm === 'أ' || norm === 'a' || norm === 'الاول' || norm === 'اول') return 0;
  if (norm === '2' || norm === 'ب' || norm === 'b' || norm === 'الثاني' || norm === 'ثاني') return 1;
  if (norm === '3' || norm === 'ج' || norm === 'c' || norm === 'الثالث' || norm === 'ثالث') return 2;
  if (norm === '4' || norm === 'د' || norm === 'd' || norm === 'الرابع' || norm === 'رابع') return 3;
  if (Array.isArray(options) && options.length > 0) {
    for (let i = 0; i < options.length; i++) {
      const optClean = stripChatAnswerPrefixes(options[i]);
      if (optClean && (norm === optClean || (optClean.length >= 3 && norm.includes(optClean)))) {
        return i;
      }
    }
  }
  return null;
}

export function createDefaultLiveControls(): LiveBroadcastControls {
  return {
    joinKeyword: 'العب',
    autoJoinOnAnswer: true,
    selectedJamrainTopicId: 'default',
    lobbyLocked: false,
    maxPlayers: 150,
    spamCooldownMs: 1200,
    chatFilterMode: 'all',
    bannedUsers: [],
    vipUsers: [],
    pointsMultiplier: 1,
    roundDurationSec: 25,
    autoNext: true,
    giftPerksEnabled: true,
    pinnedAnnouncement: 'أجب مباشرة في الشات أو اكتب «العب» لتدخل التحدي باسمك وصورتك! 🔥',
    cleanOverlayMode: false,
    spotlightPlayerId: null,
    confettiNonce: 0,
    soundTrigger: null,
    cameraActive: false,
    micActive: false,
    screenShareActive: false,
  };
}

export function createInitialLiveSession(liveId: string, hostPlayerId: string): LiveSessionState {
  return {
    liveId,
    hostPlayerId,
    tiktokUser: null,
    tiktokRoomUsername: '',
    tiktokConnectionStatus: 'disconnected',
    tiktokError: '',
    isLiveOnAir: false,
    stats: {
      viewerCount: 0,
      likeCount: 0,
      totalGiftsDiamonds: 0,
    },
    players: [],
    chatMessages: [],
    eventsFeed: [],
    currentGameId: 'fast_answer',
    round: null,
    controls: createDefaultLiveControls(),
    updatedAt: Date.now(),
  };
}

export function appendLiveFeed(
  feed: LiveFeedEvent[],
  text: string,
  kind: LiveFeedEvent['kind']
): LiveFeedEvent[] {
  const item: LiveFeedEvent = {
    id: `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    text: sanitizeText(text, 140),
    kind,
    timestamp: Date.now(),
  };
  return [item, ...feed].slice(0, 35);
}

function expandJamrainAcceptedAnswers(rawAnswer: string): string[] {
  const variants = new Set<string>();
  const clean = String(rawAnswer || '').trim();
  if (!clean) return [];
  variants.add(clean);
  const withoutParens = clean.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (withoutParens.length >= 2) {
    variants.add(withoutParens);
    for (const part of withoutParens.split(/[\/،]+/)) {
      const p = part.trim();
      if (p.length >= 2) variants.add(p);
    }
  }
  return Array.from(variants);
}

export function buildRoundForLiveGame(
  gameId: LiveGameId,
  roundNumber: number,
  durationOverrideSec: number,
  players: LivePlayer[],
  selectedTopicId = 'default'
): LiveRoundState {
  const def = getLiveGameById(gameId);
  const now = Date.now();
  const durationSec = Math.max(10, Math.min(90, durationOverrideSec || def.defaultDurationSec));
  const idx = roundNumber - 1 + Math.floor(Math.random() * 5);

  const base: LiveRoundState = {
    gameId,
    roundNumber,
    phase: 'active',
    promptTitle: def.title,
    acceptedAnswers: [],
    answeredPlayerIds: [],
    winnersThisRound: [],
    votesByPlayer: {},
    numericGuessesByPlayer: {},
    startedAt: now,
    endsAt: now + durationSec * 1000,
    pausedRemainingMs: null,
  };

  switch (gameId) {
    case 'fast_answer':
    case 'knockout_10': {
      if (selectedTopicId && selectedTopicId !== 'default') {
        const spec =
          selectedTopicId === 'jamrain_all'
            ? pickAt(ALL_JAMRAIN_TOPIC_SPECS, roundNumber * 7 + Math.floor(Math.random() * 17))
            : ALL_JAMRAIN_TOPIC_SPECS.find((t) => t.id === selectedTopicId);
        if (spec) {
          const pool = [...spec.tier200, ...spec.tier400, ...spec.tier600];
          if (pool.length > 0) {
            const picked = pickAt(pool, idx);
            return {
              ...base,
              promptTitle: `[${spec.name}] ${picked.q}`,
              promptImage: picked.image,
              hintText: picked.hint || picked.explanation || '',
              acceptedAnswers: expandJamrainAcceptedAnswers(picked.a),
              revealAnswerLabel: picked.a,
            };
          }
        }
      }
      const item = pickAt(FAST_ANSWER_BANK, idx);
      return {
        ...base,
        promptTitle: item.q,
        hintText: item.hint,
        acceptedAnswers: item.a,
        revealAnswerLabel: item.a[0],
      };
    }
    case 'trivia_abcd': {
      const item = pickAt(TRIVIA_ABCD_BANK, idx);
      return {
        ...base,
        promptTitle: item.q,
        options: item.options,
        acceptedAnswers: [String(item.correctIndex)],
        revealAnswerLabel: `${item.correctIndex + 1}) ${item.options[item.correctIndex]}`,
      };
    }
    case 'emoji_movie': {
      const item = pickAt(EMOJI_PUZZLES_BANK, idx);
      return {
        ...base,
        promptTitle: `خمن ${item.category} من الرموز:`,
        promptVisual: item.emojis,
        hintText: item.hint,
        acceptedAnswers: item.a,
        revealAnswerLabel: item.a[0],
      };
    }
    case 'word_scramble': {
      const item = pickAt(WORD_SCRAMBLE_BANK, idx);
      return {
        ...base,
        promptTitle: 'رتّب الحروف المبعثرة في الشات:',
        promptVisual: scrambleArabicWord(item.word),
        hintText: item.hint,
        acceptedAnswers: [item.word],
        revealAnswerLabel: item.word,
      };
    }
    case 'math_blitz': {
      const a = 12 + ((roundNumber * 7 + Math.floor(Math.random() * 19)) % 45);
      const b = 3 + ((roundNumber * 5 + Math.floor(Math.random() * 11)) % 14);
      const opType = roundNumber % 3;
      const promptTitle =
        opType === 0 ? `${a} + ${b} × 2 = ؟` : opType === 1 ? `${a * b} ÷ ${b} = ؟` : `${a} × ${b} = ؟`;
      const ans = opType === 0 ? a + b * 2 : opType === 1 ? a : a * b;
      return {
        ...base,
        promptTitle: `احسب الناتج بسرعة: ${promptTitle}`,
        promptVisual: promptTitle,
        acceptedAnswers: [String(ans)],
        revealAnswerLabel: String(ans),
      };
    }
    case 'first_letter_rush': {
      const item = pickAt(FIRST_LETTER_CATEGORIES, idx);
      return {
        ...base,
        promptTitle: `اكتب (${item.category}) تبدأ بحرف «${item.letter}»`,
        promptVisual: item.letter,
        constraintLetter: item.letter,
        hintText: 'أي كلمة عربية صحيحة تبدأ بالحرف المطلوب تُقبل!',
        revealAnswerLabel: `مقبول كل ما يبدأ بحرف «${item.letter}»`,
      };
    }
    case 'true_false': {
      const item = pickAt(TRUE_FALSE_BANK, idx);
      return {
        ...base,
        promptTitle: item.statement,
        options: ['صح ✅', 'خطأ ❌'],
        acceptedAnswers: [item.isTrue ? 'true' : 'false'],
        hintText: item.explain,
        revealAnswerLabel: item.isTrue ? 'الإجابة: صح ✅' : 'الإجابة: خطأ ❌',
      };
    }
    case 'majority_crowd': {
      const item = pickAt(MAJORITY_DILEMMAS_BANK, idx);
      return {
        ...base,
        promptTitle: item.q,
        options: [item.a, item.b],
        revealAnswerLabel: 'تفوز الأغلبية في الشات!',
      };
    }
    case 'unpopular_choice': {
      const item = pickAt(UNPOPULAR_BANK, idx);
      return {
        ...base,
        promptTitle: item.q,
        options: item.options,
        revealAnswerLabel: 'يفوز صاحب الخيار الأقل تصويتاً!',
      };
    }
    case 'team_tug': {
      return {
        ...base,
        promptTitle: 'شد الحبل المباشر: فريق النار 🔥 ضد فريق الثلج ❄️',
        options: ['فريق النار 🔥 (اكتب: نار أو 1)', 'فريق الثلج ❄️ (اكتب: ثلج أو 2)'],
        teamAScore: 0,
        teamBScore: 0,
        revealAnswerLabel: 'الفريق صاحب أكثر رسائل الدعم يفوز!',
      };
    }
    case 'hot_bomb': {
      const activePlayers = players.filter((p) => !p.eliminated);
      const starter = activePlayers.length > 0 ? activePlayers[Math.floor(Math.random() * activePlayers.length)].uniqueId : null;
      const explodeSec = Math.max(12, Math.min(durationSec, 15 + Math.floor(Math.random() * 14)));
      return {
        ...base,
        promptTitle: 'القنبلة بيد متابع الآن! اكتب «تمرير» بسرعة قبل الانفجار!',
        promptVisual: '💣',
        bombHolderId: starter,
        bombExplodeAt: now + explodeSec * 1000,
        endsAt: now + explodeSec * 1000,
        revealAnswerLabel: 'انفجرت القنبلة!',
      };
    }
    case 'memory_code': {
      const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      let code = '';
      for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
      return {
        ...base,
        promptTitle: 'احفظ الشيفرة جيداً قبل أن تختفي خلال 5 ثوانٍ!',
        promptVisual: code,
        memoryHiddenAt: now + 5000,
        acceptedAnswers: [code],
        revealAnswerLabel: code,
      };
    }
    case 'number_auction': {
      const item = pickAt(ESTIMATION_AUCTION_BANK, idx);
      return {
        ...base,
        promptTitle: item.q,
        targetNumber: item.target,
        hintText: `الوحدة: ${item.unit}`,
        revealAnswerLabel: `${item.target} ${item.unit}`,
      };
    }
    case 'proverb_fill': {
      const item = pickAt(PROVERB_FILL_BANK, idx);
      return {
        ...base,
        promptTitle: `أكمل المثل العربي: ${item.prompt}`,
        acceptedAnswers: item.a,
        revealAnswerLabel: item.full,
      };
    }
    case 'flag_capital': {
      const item = pickAt(FLAG_CAPITAL_BANK, idx);
      return {
        ...base,
        promptTitle: `ما عاصمة هذه الدولة؟ (${item.country})`,
        promptVisual: item.flag,
        acceptedAnswers: [...item.capitals, item.country],
        revealAnswerLabel: `${item.capitals[0]} (${item.country})`,
      };
    }
    case 'riddle_night': {
      const item = pickAt(RIDDLES_BANK, idx);
      return {
        ...base,
        promptTitle: item.q,
        hintText: item.hint,
        acceptedAnswers: item.a,
        revealAnswerLabel: item.a[0],
      };
    }
    case 'chain_word': {
      const starterWord = pickAt(CHAIN_STARTERS, idx);
      const lastChar = starterWord[starterWord.length - 1];
      return {
        ...base,
        promptTitle: `سلسلة الحروف — اكتب كلمة تبدأ بحرف «${lastChar}»`,
        promptVisual: starterWord,
        currentChainWord: starterWord,
        constraintLetter: lastChar,
        revealAnswerLabel: `آخر كلمة في السلسلة: ${starterWord}`,
      };
    }
    case 'boss_raid': {
      const weaknesses = ['نار', 'برق', 'سيف', 'نور', 'رمح'];
      const weak = pickAt(weaknesses, idx);
      return {
        ...base,
        promptTitle: `زعيم البث ظهر! اكتب «هجوم» أو نقطة الضعف («${weak}») لهزيمته معاً!`,
        promptVisual: '🐉',
        bossHp: 500,
        bossMaxHp: 500,
        bossWeaknessWord: weak,
        revealAnswerLabel: `تم سحق الزعيم! (نقطة الضعف كانت: ${weak})`,
      };
    }
    case 'wheel_giveaway': {
      return {
        ...base,
        promptTitle: 'عجلة الحظ المباشرة! اكتب «سحب» أو «العب» لتدخل السحب!',
        promptVisual: '🎡',
        revealAnswerLabel: 'جاهز لتدوير العجلة!',
      };
    }
  }
}

export function processIncomingTikTokChat(
  state: LiveSessionState,
  input: {
    uniqueId: string;
    nickname: string;
    avatarUrl: string;
    comment: string;
    isFollower?: boolean;
  }
): { state: LiveSessionState; soundToTrigger?: string; triggerConfetti?: boolean } {
  const uniqueId = sanitizeText(input.uniqueId, 50).replace(/^@/, '').toLowerCase();
  const nickname = sanitizeText(input.nickname || uniqueId, 40) || uniqueId;
  const avatarUrl = String(input.avatarUrl || '');
  const rawComment = sanitizeText(input.comment, 180);
  if (!uniqueId || !rawComment) return { state };

  if (state.controls.bannedUsers.includes(uniqueId)) {
    return { state };
  }

  const now = Date.now();
  const normComment = normalizeArabic(normalizeDigits(rawComment)).trim();
  const joinNorm = normalizeArabic(state.controls.joinKeyword || 'العب').trim() || 'العب';
  const isVip = state.controls.vipUsers.includes(uniqueId);

  if (state.controls.chatFilterMode === 'vip' && !isVip) {
    return { state };
  }
  if (state.controls.chatFilterMode === 'followers' && !input.isFollower && !isVip) {
    return { state };
  }

  let players = [...state.players];
  let eventsFeed = state.eventsFeed;
  let playerIdx = players.findIndex((p) => p.uniqueId === uniqueId);
  let soundToTrigger: string | undefined;
  let triggerConfetti = false;

  const baseChat: LiveChatMessage = {
    id: `msg_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    uniqueId,
    nickname,
    avatarUrl,
    comment: rawComment,
    timestamp: now,
    kind: 'chat',
    isVip,
  };

  // 1) Check join command ("العب" or "سحب" in wheel_giveaway)
  const isJoinCmd =
    normComment === joinNorm ||
    normComment.startsWith(`${joinNorm} `) ||
    (state.currentGameId === 'wheel_giveaway' && normComment === 'سحب');

  if (isJoinCmd) {
    if (playerIdx === -1) {
      if (state.controls.lobbyLocked) {
        return {
          state: {
            ...state,
            chatMessages: [baseChat, ...state.chatMessages].slice(0, 60),
            updatedAt: now,
          },
        };
      }
      if (players.length < state.controls.maxPlayers) {
        const newPlayer: LivePlayer = {
          uniqueId,
          nickname,
          avatarUrl,
          score: 0,
          joinedAt: now,
          lastAnswerAt: 0,
          correctCount: 0,
          streak: 0,
          isVip,
          isFollower: input.isFollower,
        };
        players.push(newPlayer);
        playerIdx = players.length - 1;
        eventsFeed = appendLiveFeed(eventsFeed, `${nickname} (@${uniqueId}) انضم للعبة عبر الشات!`, 'join');
        soundToTrigger = 'join';
        baseChat.kind = 'join';
      }
    } else if (avatarUrl && players[playerIdx].avatarUrl !== avatarUrl) {
      players[playerIdx] = { ...players[playerIdx], avatarUrl, nickname };
    }
  }

  // Auto-enroll viewer straight from live chat when answering during an active round
  // (unless lobby is locked or autoJoinOnAnswer is turned off)
  const canAutoJoinFromChat =
    playerIdx === -1 &&
    !state.controls.lobbyLocked &&
    state.controls.autoJoinOnAnswer !== false &&
    state.round?.phase === 'active' &&
    players.length < state.controls.maxPlayers;

  if (canAutoJoinFromChat) {
    const newPlayer: LivePlayer = {
      uniqueId,
      nickname,
      avatarUrl,
      score: 0,
      joinedAt: now,
      lastAnswerAt: 0,
      correctCount: 0,
      streak: 0,
      isVip,
      isFollower: input.isFollower,
    };
    players.push(newPlayer);
    playerIdx = players.length - 1;
    eventsFeed = appendLiveFeed(eventsFeed, `${nickname} (@${uniqueId}) شارك من الشات مباشرة!`, 'join');
  }

  if (playerIdx === -1) {
    return {
      state: {
        ...state,
        chatMessages: [baseChat, ...state.chatMessages].slice(0, 60),
        eventsFeed,
        updatedAt: now,
      },
    };
  }

  // Spam cooldown per player
  const player = players[playerIdx];
  if (!isJoinCmd && state.controls.spamCooldownMs > 0 && now - player.lastAnswerAt < state.controls.spamCooldownMs) {
    return {
      state: {
        ...state,
        chatMessages: [baseChat, ...state.chatMessages].slice(0, 60),
        updatedAt: now,
      },
    };
  }

  // Update avatar/nickname freshness
  players[playerIdx] = {
    ...player,
    nickname,
    avatarUrl: avatarUrl || player.avatarUrl,
    isVip,
  };

  let round = state.round ? { ...state.round } : null;
  let pointsAwarded = 0;

  if (round && round.phase === 'active' && !isJoinCmd && !players[playerIdx].eliminated) {
    const mult = state.controls.pointsMultiplier;

    switch (round.gameId) {
      case 'fast_answer':
      case 'emoji_movie':
      case 'word_scramble':
      case 'math_blitz':
      case 'proverb_fill':
      case 'flag_capital':
      case 'riddle_night':
      case 'memory_code':
      case 'knockout_10': {
        if (!round.answeredPlayerIds.includes(uniqueId)) {
          const matched = matchesAcceptedAnswer(normComment, rawComment, round.acceptedAnswers);
          if (matched) {
            const rankBonus = round.winnersThisRound.length === 0 ? 15 : round.winnersThisRound.length === 1 ? 10 : 5;
            pointsAwarded = rankBonus * mult;
            round.answeredPlayerIds = [...round.answeredPlayerIds, uniqueId];
            round.winnersThisRound = [
              ...round.winnersThisRound,
              { uniqueId, nickname, avatarUrl: players[playerIdx].avatarUrl, points: pointsAwarded, answerText: rawComment },
            ];
            players[playerIdx] = {
              ...players[playerIdx],
              score: players[playerIdx].score + pointsAwarded,
              correctCount: players[playerIdx].correctCount + 1,
              streak: players[playerIdx].streak + 1,
              lastAnswerAt: now,
            };
            baseChat.kind = 'answer';
            baseChat.pointsAwarded = pointsAwarded;
            soundToTrigger = 'correct';
            if (round.winnersThisRound.length === 1) {
              eventsFeed = appendLiveFeed(eventsFeed, `⚡ ${nickname} أجاب أولاً (+${pointsAwarded})!`, 'win');
              triggerConfetti = true;
            }
          }
        }
        break;
      }

      case 'trivia_abcd': {
        const chosenIdx = parseOptionChoice(rawComment, round.options);
        if (chosenIdx !== null && !round.answeredPlayerIds.includes(uniqueId)) {
          round.answeredPlayerIds = [...round.answeredPlayerIds, uniqueId];
          round.votesByPlayer = { ...round.votesByPlayer, [uniqueId]: String(chosenIdx) };
          players[playerIdx] = { ...players[playerIdx], lastAnswerAt: now };
          if (String(chosenIdx) === round.acceptedAnswers[0]) {
            pointsAwarded = 10 * mult;
            round.winnersThisRound = [
              ...round.winnersThisRound,
              { uniqueId, nickname, avatarUrl: players[playerIdx].avatarUrl, points: pointsAwarded },
            ];
            players[playerIdx].score += pointsAwarded;
            players[playerIdx].correctCount += 1;
            baseChat.kind = 'answer';
            baseChat.pointsAwarded = pointsAwarded;
            soundToTrigger = 'correct';
          }
        }
        break;
      }

      case 'true_false': {
        let pick: 'true' | 'false' | null = null;
        const cleanTf = stripChatAnswerPrefixes(rawComment);
        if (cleanTf === 'صح' || cleanTf === 'صحيح' || cleanTf === '1') pick = 'true';
        else if (cleanTf === 'خطا' || cleanTf === 'غلط' || cleanTf === '2') pick = 'false';
        if (pick && !round.answeredPlayerIds.includes(uniqueId)) {
          round.answeredPlayerIds = [...round.answeredPlayerIds, uniqueId];
          round.votesByPlayer = { ...round.votesByPlayer, [uniqueId]: pick };
          players[playerIdx] = { ...players[playerIdx], lastAnswerAt: now };
          if (pick === round.acceptedAnswers[0]) {
            pointsAwarded = 10 * mult;
            round.winnersThisRound = [
              ...round.winnersThisRound,
              { uniqueId, nickname, avatarUrl: players[playerIdx].avatarUrl, points: pointsAwarded },
            ];
            players[playerIdx].score += pointsAwarded;
            players[playerIdx].correctCount += 1;
            baseChat.kind = 'answer';
            baseChat.pointsAwarded = pointsAwarded;
            soundToTrigger = 'correct';
          }
        }
        break;
      }

      case 'first_letter_rush': {
        const targetLtr = round.constraintLetter || 'م';
        const firstWord = rawComment.split(/\s+/)[0] || '';
        if (
          !round.answeredPlayerIds.includes(uniqueId) &&
          firstWord.length >= 2 &&
          wordStartsWithLetter(firstWord, targetLtr)
        ) {
          pointsAwarded = 10 * mult;
          round.answeredPlayerIds = [...round.answeredPlayerIds, uniqueId];
          round.winnersThisRound = [
            ...round.winnersThisRound,
            { uniqueId, nickname, avatarUrl: players[playerIdx].avatarUrl, points: pointsAwarded, answerText: firstWord },
          ];
          players[playerIdx] = {
            ...players[playerIdx],
            score: players[playerIdx].score + pointsAwarded,
            correctCount: players[playerIdx].correctCount + 1,
            lastAnswerAt: now,
          };
          baseChat.kind = 'answer';
          baseChat.pointsAwarded = pointsAwarded;
          soundToTrigger = 'correct';
        }
        break;
      }

      case 'majority_crowd': {
        const cIdx = parseOptionChoice(rawComment, round.options);
        if (cIdx === 0 || cIdx === 1) {
          round.votesByPlayer = { ...round.votesByPlayer, [uniqueId]: String(cIdx) };
          players[playerIdx] = { ...players[playerIdx], lastAnswerAt: now };
        }
        break;
      }

      case 'unpopular_choice': {
        const cIdx = parseOptionChoice(rawComment, round.options);
        if (cIdx !== null && cIdx >= 0 && cIdx <= 3) {
          round.votesByPlayer = { ...round.votesByPlayer, [uniqueId]: String(cIdx) };
          players[playerIdx] = { ...players[playerIdx], lastAnswerAt: now };
        }
        break;
      }

      case 'team_tug': {
        const isFire = normComment === '1' || normComment.includes('نار');
        const isIce = normComment === '2' || normComment.includes('ثلج');
        if (isFire || isIce) {
          const team = isFire ? 'A' : 'B';
          players[playerIdx] = { ...players[playerIdx], team, lastAnswerAt: now };
          if (team === 'A') round.teamAScore = (round.teamAScore || 0) + 1;
          else round.teamBScore = (round.teamBScore || 0) + 1;
          baseChat.kind = 'answer';
        }
        break;
      }

      case 'hot_bomb': {
        const wantsPass = normComment === 'تمرير' || normComment === 'مرر' || normComment === 'باص';
        if (wantsPass && (round.bombHolderId === uniqueId || !round.bombHolderId)) {
          const candidates = players.filter((p) => !p.eliminated && p.uniqueId !== uniqueId);
          if (candidates.length > 0) {
            const nextHolder = candidates[Math.floor(Math.random() * candidates.length)];
            round.bombHolderId = nextHolder.uniqueId;
            pointsAwarded = 5 * mult;
            players[playerIdx].score += pointsAwarded;
            players[playerIdx].lastAnswerAt = now;
            eventsFeed = appendLiveFeed(eventsFeed, `💣 ${nickname} مرّر القنبلة إلى ${nextHolder.nickname}!`, 'control');
            soundToTrigger = 'pass';
          }
        }
        break;
      }

      case 'number_auction': {
        const numMatch = normalizeDigits(rawComment).match(/-?\d+(\.\d+)?/);
        if (numMatch) {
          const val = Number(numMatch[0]);
          if (Number.isFinite(val)) {
            round.numericGuessesByPlayer = { ...round.numericGuessesByPlayer, [uniqueId]: val };
            players[playerIdx] = { ...players[playerIdx], lastAnswerAt: now };
          }
        }
        break;
      }

      case 'chain_word': {
        const ltr = round.constraintLetter || 'م';
        const firstWord = rawComment.split(/\s+/)[0] || '';
        const cleanNormWord = normalizeArabic(firstWord);
        if (
          cleanNormWord.length >= 3 &&
          cleanNormWord !== normalizeArabic(round.currentChainWord || '') &&
          wordStartsWithLetter(firstWord, ltr)
        ) {
          pointsAwarded = 8 * mult;
          const nextLetter = cleanNormWord[cleanNormWord.length - 1];
          round.currentChainWord = firstWord;
          round.promptVisual = firstWord;
          round.constraintLetter = nextLetter;
          round.promptTitle = `سلسلة الحروف — اكتب كلمة تبدأ بحرف «${nextLetter}»`;
          round.winnersThisRound = [
            { uniqueId, nickname, avatarUrl: players[playerIdx].avatarUrl, points: pointsAwarded, answerText: firstWord },
            ...round.winnersThisRound,
          ].slice(0, 6);
          players[playerIdx] = {
            ...players[playerIdx],
            score: players[playerIdx].score + pointsAwarded,
            correctCount: players[playerIdx].correctCount + 1,
            lastAnswerAt: now,
          };
          baseChat.kind = 'answer';
          baseChat.pointsAwarded = pointsAwarded;
          soundToTrigger = 'correct';
        }
        break;
      }

      case 'boss_raid': {
        const weak = normalizeArabic(round.bossWeaknessWord || 'نار');
        const isHit = normComment.includes('هجوم') || normComment.includes('ضرب') || normComment === weak;
        if (isHit && (round.bossHp || 0) > 0) {
          const dmg = normComment === weak ? 45 : 15;
          round.bossHp = Math.max(0, (round.bossHp || 0) - dmg);
          pointsAwarded = (normComment === weak ? 12 : 4) * mult;
          players[playerIdx] = {
            ...players[playerIdx],
            score: players[playerIdx].score + pointsAwarded,
            lastAnswerAt: now,
          };
          baseChat.kind = 'answer';
          baseChat.pointsAwarded = pointsAwarded;
          if (round.bossHp === 0) {
            round.phase = 'reveal';
            eventsFeed = appendLiveFeed(eventsFeed, `🐉 الضربة القاضية من ${nickname}! سقط الزعيم!`, 'win');
            triggerConfetti = true;
            soundToTrigger = 'win';
          }
        }
        break;
      }

      default:
        break;
    }
  }

  return {
    state: {
      ...state,
      players,
      round,
      chatMessages: [baseChat, ...state.chatMessages].slice(0, 60),
      eventsFeed,
      updatedAt: now,
    },
    soundToTrigger,
    triggerConfetti,
  };
}

export function finalizeLiveRound(state: LiveSessionState): LiveSessionState {
  if (!state.round || state.round.phase === 'reveal') return state;
  const round = { ...state.round, phase: 'reveal' as const };
  let players = [...state.players];
  let eventsFeed = state.eventsFeed;
  const mult = state.controls.pointsMultiplier;

  if (round.gameId === 'majority_crowd') {
    const votes = Object.entries(round.votesByPlayer);
    const c0 = votes.filter(([, v]) => v === '0').length;
    const c1 = votes.filter(([, v]) => v === '1').length;
    const winIdx = c0 >= c1 ? '0' : '1';
    const winners: LiveRoundState['winnersThisRound'] = [];
    players = players.map((p) => {
      if (round.votesByPlayer[p.uniqueId] === winIdx) {
        const pts = 10 * mult;
        winners.push({ uniqueId: p.uniqueId, nickname: p.nickname, avatarUrl: p.avatarUrl, points: pts });
        return { ...p, score: p.score + pts, correctCount: p.correctCount + 1 };
      }
      return p;
    });
    round.winnersThisRound = winners;
    round.revealAnswerLabel = `فازت الأغلبية: ${round.options?.[Number(winIdx)] || ''} (${Math.max(c0, c1)} صوتاً)`;
  } else if (round.gameId === 'unpopular_choice') {
    const counts = [0, 0, 0, 0];
    Object.values(round.votesByPlayer).forEach((v) => {
      const n = Number(v);
      if (n >= 0 && n <= 3) counts[n] += 1;
    });
    const nonZero = counts.map((cnt, i) => ({ cnt, i })).filter((x) => x.cnt > 0);
    if (nonZero.length > 0) {
      nonZero.sort((a, b) => a.cnt - b.cnt);
      const minIdx = String(nonZero[0].i);
      const winners: LiveRoundState['winnersThisRound'] = [];
      players = players.map((p) => {
        if (round.votesByPlayer[p.uniqueId] === minIdx) {
          const pts = 15 * mult;
          winners.push({ uniqueId: p.uniqueId, nickname: p.nickname, avatarUrl: p.avatarUrl, points: pts });
          return { ...p, score: p.score + pts, correctCount: p.correctCount + 1 };
        }
        return p;
      });
      round.winnersThisRound = winners;
      round.revealAnswerLabel = `أقل خيار تصويتاً: ${round.options?.[Number(minIdx)] || ''}`;
    }
  } else if (round.gameId === 'team_tug') {
    const a = round.teamAScore || 0;
    const b = round.teamBScore || 0;
    const winTeam = a >= b ? 'A' : 'B';
    players = players.map((p) => {
      if (p.team === winTeam) {
        return { ...p, score: p.score + 12 * mult, correctCount: p.correctCount + 1 };
      }
      return p;
    });
    round.revealAnswerLabel =
      a >= b ? `فاز فريق النار 🔥 (${a} مقابل ${b})` : `فاز فريق الثلج ❄️ (${b} مقابل ${a})`;
  } else if (round.gameId === 'number_auction' && typeof round.targetNumber === 'number') {
    const target = round.targetNumber;
    let bestId: string | null = null;
    let bestDiff = Infinity;
    for (const [uid, val] of Object.entries(round.numericGuessesByPlayer)) {
      const diff = Math.abs(val - target);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestId = uid;
      }
    }
    if (bestId) {
      const winner = players.find((p) => p.uniqueId === bestId);
      if (winner) {
        const pts = 20 * mult;
        winner.score += pts;
        winner.correctCount += 1;
        round.winnersThisRound = [
          {
            uniqueId: winner.uniqueId,
            nickname: winner.nickname,
            avatarUrl: winner.avatarUrl,
            points: pts,
            answerText: String(round.numericGuessesByPlayer[bestId]),
          },
        ];
        eventsFeed = appendLiveFeed(
          eventsFeed,
          `🎯 أقرب تخمين: ${winner.nickname} (${round.numericGuessesByPlayer[bestId]})!`,
          'win'
        );
      }
    }
  } else if (round.gameId === 'hot_bomb' && round.bombHolderId) {
    const loser = players.find((p) => p.uniqueId === round.bombHolderId);
    if (loser) {
      loser.eliminated = true;
      eventsFeed = appendLiveFeed(eventsFeed, `💥 انفجرت القنبلة على ${loser.nickname}!`, 'alert');
    }
    players = players.map((p) => (!p.eliminated ? { ...p, score: p.score + 8 * mult } : p));
  } else if (round.gameId === 'knockout_10') {
    players = players.map((p) => {
      if (!round.answeredPlayerIds.includes(p.uniqueId)) {
        return { ...p, eliminated: true };
      }
      return p;
    });
  }

  return {
    ...state,
    players,
    round,
    eventsFeed,
    updatedAt: Date.now(),
  };
}

export function applyHostControlToLiveSession(
  state: LiveSessionState,
  action: Record<string, unknown>
): LiveSessionState {
  const type = String(action.control || '');
  const now = Date.now();
  let controls = { ...state.controls };
  let players = [...state.players];
  let round = state.round ? { ...state.round } : null;
  let eventsFeed = state.eventsFeed;
  let currentGameId = state.currentGameId;

  switch (type) {
    case 'select_game': {
      const nextId = String(action.gameId || 'fast_answer') as LiveGameId;
      currentGameId = nextId;
      players = players.map((p) => ({ ...p, eliminated: false }));
      round = buildRoundForLiveGame(
        nextId,
        (round?.roundNumber || 0) + 1,
        controls.roundDurationSec,
        players,
        controls.selectedJamrainTopicId
      );
      eventsFeed = appendLiveFeed(eventsFeed, `تم تشغيل لعبة: ${getLiveGameById(nextId).title}`, 'control');
      break;
    }
    case 'set_jamrain_topic': {
      const topicId = String(action.topicId || 'default').trim() || 'default';
      controls.selectedJamrainTopicId = topicId;
      if (currentGameId !== 'fast_answer' && currentGameId !== 'knockout_10') {
        currentGameId = 'fast_answer';
      }
      round = buildRoundForLiveGame(
        currentGameId,
        (round?.roundNumber || 0) + 1,
        controls.roundDurationSec,
        players,
        topicId
      );
      eventsFeed = appendLiveFeed(eventsFeed, 'تم تغيير بنك أسئلة المسابقة في البث!', 'control');
      break;
    }
    case 'toggle_auto_join_on_answer': {
      controls.autoJoinOnAnswer = !controls.autoJoinOnAnswer;
      eventsFeed = appendLiveFeed(
        eventsFeed,
        controls.autoJoinOnAnswer ? '✅ استقبال الإجابات من كل الشات مباشرة مفعل' : '🔒 استقبال الإجابات للمنضمين فقط',
        'control'
      );
      break;
    }
    case 'start_round':
    case 'next_round': {
      const nextNum = (round?.roundNumber || 0) + 1;
      round = buildRoundForLiveGame(
        currentGameId,
        nextNum,
        controls.roundDurationSec,
        players,
        controls.selectedJamrainTopicId
      );
      break;
    }
    case 'reveal_now': {
      return finalizeLiveRound(state);
    }
    case 'pause_toggle': {
      if (round && round.phase === 'active') {
        if (round.pausedRemainingMs != null) {
          round.endsAt = now + round.pausedRemainingMs;
          round.pausedRemainingMs = null;
        } else {
          round.pausedRemainingMs = Math.max(1000, round.endsAt - now);
        }
      }
      break;
    }
    case 'add_time': {
      const sec = Number(action.seconds || 15);
      if (round && round.phase === 'active') {
        if (round.pausedRemainingMs != null) {
          round.pausedRemainingMs += sec * 1000;
        } else {
          round.endsAt += sec * 1000;
        }
      }
      break;
    }
    case 'spin_wheel': {
      if (players.length > 0) {
        const picked = players[Math.floor(Math.random() * players.length)];
        const pts = 25 * controls.pointsMultiplier;
        picked.score += pts;
        if (!round || round.gameId !== 'wheel_giveaway') {
          currentGameId = 'wheel_giveaway';
          round = buildRoundForLiveGame('wheel_giveaway', (round?.roundNumber || 0) + 1, 40, players);
        }
        round.wheelWinner = {
          uniqueId: picked.uniqueId,
          nickname: picked.nickname,
          avatarUrl: picked.avatarUrl,
          spunAt: now,
        };
        round.revealAnswerLabel = `الفائز بالسحب: ${picked.nickname} (@${picked.uniqueId})`;
        controls.confettiNonce += 1;
        eventsFeed = appendLiveFeed(eventsFeed, `🎡 عجلة الحظ اختارت ${picked.nickname}! (+${pts})`, 'win');
      }
      break;
    }
    case 'toggle_lobby_lock': {
      controls.lobbyLocked = !controls.lobbyLocked;
      eventsFeed = appendLiveFeed(eventsFeed, controls.lobbyLocked ? '🔒 تم إغلاق دخول اللاعبين الجدد' : '🔓 تم فتح دخول اللاعبين', 'control');
      break;
    }
    case 'set_join_keyword': {
      const kw = sanitizeText(String(action.keyword || 'العب'), 20) || 'العب';
      controls.joinKeyword = kw;
      break;
    }
    case 'set_max_players': {
      controls.maxPlayers = Math.max(5, Math.min(500, Number(action.maxPlayers || 150)));
      break;
    }
    case 'set_spam_cooldown': {
      controls.spamCooldownMs = Math.max(0, Math.min(10000, Number(action.cooldownMs ?? 1200)));
      break;
    }
    case 'set_chat_filter': {
      const mode = String(action.mode || 'all');
      if (mode === 'all' || mode === 'followers' || mode === 'vip') {
        controls.chatFilterMode = mode;
      }
      break;
    }
    case 'kick_player': {
      const uid = String(action.uniqueId || '').toLowerCase();
      players = players.filter((p) => p.uniqueId !== uid);
      eventsFeed = appendLiveFeed(eventsFeed, `تم إخراج @${uid} من قائمة اللعب`, 'alert');
      break;
    }
    case 'ban_player': {
      const uid = String(action.uniqueId || '').toLowerCase();
      players = players.filter((p) => p.uniqueId !== uid);
      if (uid && !controls.bannedUsers.includes(uid)) {
        controls.bannedUsers = [...controls.bannedUsers, uid];
      }
      eventsFeed = appendLiveFeed(eventsFeed, `🚫 تم حظر @${uid} من اللعب في البث`, 'alert');
      break;
    }
    case 'unban_player': {
      const uid = String(action.uniqueId || '').toLowerCase();
      controls.bannedUsers = controls.bannedUsers.filter((x) => x !== uid);
      break;
    }
    case 'toggle_vip': {
      const uid = String(action.uniqueId || '').toLowerCase();
      if (controls.vipUsers.includes(uid)) {
        controls.vipUsers = controls.vipUsers.filter((x) => x !== uid);
      } else {
        controls.vipUsers = [...controls.vipUsers, uid];
      }
      players = players.map((p) => (p.uniqueId === uid ? { ...p, isVip: controls.vipUsers.includes(uid) } : p));
      break;
    }
    case 'adjust_score': {
      const uid = String(action.uniqueId || '').toLowerCase();
      const delta = Number(action.delta || 0);
      players = players.map((p) => (p.uniqueId === uid ? { ...p, score: Math.max(0, p.score + delta) } : p));
      break;
    }
    case 'set_multiplier': {
      const m = Number(action.multiplier || 1);
      controls.pointsMultiplier = m === 2 || m === 3 ? m : 1;
      break;
    }
    case 'set_round_duration': {
      controls.roundDurationSec = Math.max(10, Math.min(90, Number(action.seconds || 25)));
      break;
    }
    case 'toggle_auto_next': {
      controls.autoNext = !controls.autoNext;
      break;
    }
    case 'toggle_gift_perks': {
      controls.giftPerksEnabled = !controls.giftPerksEnabled;
      break;
    }
    case 'set_announcement': {
      controls.pinnedAnnouncement = sanitizeText(String(action.text || ''), 160);
      break;
    }
    case 'toggle_clean_overlay': {
      controls.cleanOverlayMode = !controls.cleanOverlayMode;
      break;
    }
    case 'set_spotlight': {
      const uid = action.uniqueId ? String(action.uniqueId).toLowerCase() : null;
      controls.spotlightPlayerId = controls.spotlightPlayerId === uid ? null : uid;
      break;
    }
    case 'trigger_confetti': {
      controls.confettiNonce += 1;
      break;
    }
    case 'trigger_sound': {
      controls.soundTrigger = { id: String(action.soundId || 'horn'), nonce: now };
      break;
    }
    case 'reset_scores': {
      players = players.map((p) => ({ ...p, score: 0, correctCount: 0, streak: 0, eliminated: false }));
      eventsFeed = appendLiveFeed(eventsFeed, '🔄 تم تصفير نقاط جميع المتابعين', 'control');
      break;
    }
    case 'clear_lobby': {
      players = [];
      round = null;
      eventsFeed = appendLiveFeed(eventsFeed, '🧹 تم تفريغ قائمة المشاركين لبدء دورة جديدة', 'control');
      break;
    }
    case 'set_media_flags': {
      if (typeof action.cameraActive === 'boolean') controls.cameraActive = action.cameraActive;
      if (typeof action.micActive === 'boolean') controls.micActive = action.micActive;
      if (typeof action.screenShareActive === 'boolean') controls.screenShareActive = action.screenShareActive;
      return {
        ...state,
        isLiveOnAir: controls.cameraActive || controls.screenShareActive || state.tiktokConnectionStatus === 'connected',
        controls,
        updatedAt: now,
      };
    }
  }

  return {
    ...state,
    currentGameId,
    players,
    round,
    controls,
    eventsFeed,
    updatedAt: now,
  };
}

export function applyTikTokGiftToLiveSession(
  state: LiveSessionState,
  gift: { uniqueId: string; nickname: string; avatarUrl: string; giftName: string; repeatCount: number; diamondCount: number }
): LiveSessionState {
  const uniqueId = sanitizeText(gift.uniqueId, 50).replace(/^@/, '').toLowerCase();
  const nickname = sanitizeText(gift.nickname || uniqueId, 40) || uniqueId;
  const diamonds = Math.max(1, Number(gift.diamondCount || 1) * Math.max(1, Number(gift.repeatCount || 1)));
  const now = Date.now();

  let players = [...state.players];
  if (state.controls.giftPerksEnabled) {
    const idx = players.findIndex((p) => p.uniqueId === uniqueId);
    const bonusPts = Math.min(100, Math.max(5, diamonds));
    if (idx !== -1) {
      players[idx] = {
        ...players[idx],
        score: players[idx].score + bonusPts,
        giftsCoins: (players[idx].giftsCoins || 0) + diamonds,
      };
    }
  }

  const chatMsg: LiveChatMessage = {
    id: `gift_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    uniqueId,
    nickname,
    avatarUrl: gift.avatarUrl || '',
    comment: `أرسل هدية ${gift.giftName} ×${gift.repeatCount || 1}`,
    timestamp: now,
    kind: 'gift',
    giftName: gift.giftName,
    giftCount: gift.repeatCount || 1,
  };

  return {
    ...state,
    players,
    stats: {
      ...state.stats,
      totalGiftsDiamonds: state.stats.totalGiftsDiamonds + diamonds,
    },
    chatMessages: [chatMsg, ...state.chatMessages].slice(0, 60),
    eventsFeed: appendLiveFeed(state.eventsFeed, `🎁 ${nickname} أرسل ${gift.giftName} (${diamonds} 💎)!`, 'gift'),
    updatedAt: now,
  };
}

export function serializeLiveStateForClient(state: LiveSessionState): LiveSessionState {
  if (!state.round || state.round.phase === 'reveal') return state;
  // Hide memory_code visual after 5 seconds so viewers can't copy it anymore
  if (
    state.round.gameId === 'memory_code' &&
    state.round.memoryHiddenAt &&
    Date.now() >= state.round.memoryHiddenAt
  ) {
    return {
      ...state,
      round: {
        ...state.round,
        promptVisual: '••••••',
        promptTitle: 'انتهت مدة المعاينة! اكتب الشيفرة الآن في الشات!',
      },
    };
  }
  return state;
}

export function sanitizeTikTokProfile(raw: TikTokUserProfile | null): TikTokUserProfile | null {
  return raw;
}
