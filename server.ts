import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import nodemailer from 'nodemailer';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  AccountRecord,
  AdminProvisionedUser,
  AppNotification,
  BarrahCategory,
  BrokenTvReactionType,
  BugReport,
  CheatCodeConfig,
  DataStoreSnapshot,
  GameConfig,
  IsmFieldEvaluation,
  IsmFieldKey,
  IsmPlayerAnswers,
  JamrPlusStatus,
  MimicSound,
  Player,
  PlusGlowConfig,
  Question,
  ReservedUsernameRecord,
  RoomState,
  Section,
  Topic,
  TvCastSession,
  UserRecord,
} from './src/types/jamr.ts';
import { DEFAULT_GAMES, DEFAULT_SECTIONS } from './src/data/defaultGames.ts';
import {
  buildDefault6000Questions,
  DEFAULT_100_TOPICS,
  isLegacyFillerQuestion,
} from './src/data/jamrain100Topics.ts';
import { DEFAULT_BARRAH_CATEGORIES } from './src/data/barrahSalfaCategories.ts';
import { CHEAT_EFFECTS_CATALOG } from './src/data/cheatCodesCatalog.ts';
import { checkArabicSaudiDictionary } from './src/data/arabicSaudiDictionary.ts';
import {
  ismWordStartsWithLetter,
  normalizeArabic,
  normalizeDigits,
  sanitizeText,
} from './src/utils/arabicNormalize.ts';
import {
  appendSystemChat,
  applyBarrahCategoryVote,
  applyBrokenTvReaction,
  applyBrokenTvStepSubmission,
  areAllIsmFieldsFilled,
  computeIsmScores,
  createInitialBrokenTvState,
  createInitialDetectiveState,
  createInitialIsmState,
  finalizeBarrahCategoryVote,
  generateRoomCode,
  pickUnusedArabicLetter,
  startBarrahCategoryVote,
  startBarrahOnlineRound,
  startMafiaOnlineRound,
} from './src/shared/roomEngine.ts';
import {
  DETECTIVE_CATEGORIES,
  DIFFICULTY_LEVELS,
  PUBLIC_DETECTIVE_CASES,
} from './src/data/detectivePublicCases.ts';
import { evaluateAccusationSolution } from './src/data/detectiveSolutions.server.ts';
import type {
  DetectivePlayerAccusation,
  DetectivePlayerRoundResult,
  DetectiveRoomPhase,
} from './src/types/detective.ts';
import {
  handleJamrLiveWsClose,
  handleJamrLiveWsMessage,
  registerJamrLiveRoutes,
} from './jamrLiveServer.ts';
import type { LeaderboardCategory } from './legendsEngine.ts';
import {
  createLegendsEngine,
  reconcileLegendsStore,
  sanitizeLegendKey,
} from './legendsEngine.ts';

function getCliFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  const prefix = `${name}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  return eq ? eq.slice(prefix.length) : undefined;
}

const PORT = Number(getCliFlag('--port') || process.env.PORT) || 3000;
const HOST = getCliFlag('--host') || process.env.HOST || '0.0.0.0';
const STORE_PATH = path.resolve(process.cwd(), 'jamr_data_store.json');

// ---------------------------------------------------------------------------
// Data Store Persistence & Smart Startup Reconciliation
// ---------------------------------------------------------------------------
function reconcileById<T extends { id: string }>(defaults: T[], saved?: T[]): T[] {
  if (!Array.isArray(saved) || saved.length === 0) return [...defaults];
  const map = new Map<string, T>();
  for (const item of defaults) {
    map.set(item.id, item);
  }
  for (const item of saved) {
    if (item && item.id) {
      const base = map.get(item.id);
      map.set(item.id, base ? { ...base, ...item } : item);
    }
  }
  return Array.from(map.values());
}

function loadAndReconcileStore(): DataStoreSnapshot {
  const defaultQuestions = buildDefault6000Questions();
  let parsed: Partial<DataStoreSnapshot> = {};

  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      parsed = JSON.parse(raw) as Partial<DataStoreSnapshot>;
    } catch (err) {
      console.warn('[JAMR] Failed to parse jamr_data_store.json, starting fresh:', err);
    }
  }

  const games = reconcileById(DEFAULT_GAMES, parsed.games)
    .filter((g) => g.id !== 'dub_mic' && g.id !== 'sound_mimic')
    .map((g) => {
      const cleanedTags = Array.isArray(g.tags)
        ? g.tags
            .filter((t) => t !== 'الأكثر لعباً 🔥' && t !== 'الأكثر لعباً')
            .map((t) => (g.id === 'jamrain' && (t === '100 موضوع' || t === '117 موضوع') ? '122 موضوع' : t))
        : [];
      const defaultMatch = DEFAULT_GAMES.find((d) => d.id === g.id);
      const baseGame: GameConfig = {
        ...g,
        isMostPlayed: undefined,
        tags: cleanedTags,
        ...(defaultMatch
          ? {
              bgGradient: defaultMatch.bgGradient,
              accentColor: defaultMatch.accentColor,
              ...(defaultMatch.imageUrl ? { imageUrl: defaultMatch.imageUrl } : {}),
            }
          : {}),
        ...(g.id === 'jamrain' && defaultMatch
          ? {
              subtitle: defaultMatch.subtitle || g.subtitle,
              description: defaultMatch.description || g.description,
              rules: defaultMatch.rules || g.rules,
              specialMechanic: defaultMatch.specialMechanic || g.specialMechanic,
            }
          : {}),
      };
      return baseGame;
    });

  const REMOVED_TOPIC_IDS = new Set(['top_soundtracks']);

  const cleanedSavedQuestions = Array.isArray(parsed.questions)
    ? parsed.questions.filter(
        (q) => !isLegacyFillerQuestion(q) && !REMOVED_TOPIC_IDS.has(String(q.topicId || ''))
      )
    : undefined;

  const defaultTopicMap = new Map(DEFAULT_100_TOPICS.map((t) => [t.id, t]));
  const topics = reconcileById(DEFAULT_100_TOPICS, parsed.topics)
    .filter((topic) => !REMOVED_TOPIC_IDS.has(topic.id))
    .map((topic) => {
      const def = defaultTopicMap.get(topic.id);
      if (!def) return topic;
      const savedCover = typeof topic.coverImage === 'string' && topic.coverImage.trim() ? topic.coverImage : '';
      return {
        ...topic,
        name: topic.id === 'top_pixar_disney' ? def.name : topic.name,
        icon: topic.id === 'top_pixar_disney' ? def.icon : topic.icon,
        coverImage: !savedCover || savedCover.startsWith('/assets/') ? def.coverImage : savedCover,
      };
    });

  const defaultQuestionMap = new Map(defaultQuestions.map((q) => [q.id, q]));

  const reconciledQuestions = reconcileById(defaultQuestions, cleanedSavedQuestions).map((q) => {
    const defQ = defaultQuestionMap.get(q.id);
    if (defQ && !q.isWebResearched) {
      return {
        ...q,
        points: defQ.points,
        difficulty: defQ.difficulty,
        question: defQ.question,
        answer: defQ.answer,
        hint: defQ.hint,
        explanation: defQ.explanation,
        image: defQ.image,
      };
    }
    return q;
  });

  const store: DataStoreSnapshot = {
    sections: reconcileById(DEFAULT_SECTIONS, parsed.sections),
    topics,
    questions: reconciledQuestions,
    games,
    barrahCategories: reconcileById(DEFAULT_BARRAH_CATEGORIES, parsed.barrahCategories),
    reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    mimicSounds: Array.isArray(parsed.mimicSounds) ? parsed.mimicSounds : [],
    cheatCodes: Array.isArray(parsed.cheatCodes) ? parsed.cheatCodes : [],
    users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
    accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
    pendingAdminUsernames:
      parsed.pendingAdminUsernames && typeof parsed.pendingAdminUsernames === 'object'
        ? parsed.pendingAdminUsernames
        : {},
    reservedUsernames: Array.isArray(parsed.reservedUsernames) ? parsed.reservedUsernames : [],
    bridgeConfig:
      parsed.bridgeConfig && typeof parsed.bridgeConfig === 'object'
        ? parsed.bridgeConfig
        : { mainGameUrl: '', bridgeKey: '1100321', totalBridgeRequests: 0 },
    legends: reconcileLegendsStore(parsed.legends),
  };

  if (!fs.existsSync(STORE_PATH)) {
    persistStore(store);
  }
  return store;
}

let catalogVersion = Date.now();

function persistStore(store: DataStoreSnapshot): void {
  catalogVersion = Date.now();
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store), 'utf8');
  } catch (err) {
    console.error('[JAMR] Failed to persist jamr_data_store.json:', err);
  }
}

let dataStore: DataStoreSnapshot = loadAndReconcileStore();

const legendsEngine = createLegendsEngine({
  getStore: () => {
    if (!dataStore.legends) {
      dataStore.legends = reconcileLegendsStore(undefined);
    }
    return dataStore.legends;
  },
  persist: () => persistStore(dataStore),
  getGameTitle: (gameId) => dataStore.games.find((g) => g.id === gameId)?.title || gameId,
  onBadgesUnlocked: (playerKey, unlocked) => {
    const payload = JSON.stringify({
      type: 'badge_unlocked',
      playerKey,
      badges: unlocked,
    });
    clients.forEach((meta) => {
      if (meta.legendKey === playerKey && meta.ws.readyState === WebSocket.OPEN) {
        meta.ws.send(payload);
      }
    });
  },
  onStoreChanged: (reason) => {
    scheduleAdminBroadcast(reason);
  },
});

function resolveCallerLegendKey(req: Request, body?: Record<string, unknown>): string {
  const acc = resolveAccountFromToken(req.headers.authorization, body?.accountToken);
  if (acc) {
    const res = legendsEngine.registerIdentity({
      legendKey: body?.legendKey || req.headers['x-legend-key'],
      displayName: acc.displayName,
      avatar: acc.avatar,
      avatarBg: acc.avatarBg,
      isPlus: Boolean(acc.plus?.isActive),
      accountEmail: acc.email,
    });
    return res.playerKey;
  }
  return sanitizeLegendKey(req.headers['x-legend-key'] || req.query.legendKey || body?.legendKey);
}

function decoratePlayerWithLegend(player: Player, legendKeyRaw?: unknown): Player {
  const key = sanitizeLegendKey(legendKeyRaw);
  if (!key) return player;
  legendsEngine.getOrCreateProfile(key, {
    displayName: player.name,
    avatar: player.avatar,
    avatarBg: player.avatarBg,
    isPlus: player.isPlus,
  });
  const dec = legendsEngine.getRoomPlayerDecoration(key);
  if (!dec) return { ...player, legendKey: key };
  return {
    ...player,
    legendKey: dec.legendKey,
    equippedTitle: dec.equippedTitle,
    favoriteBadgeId: dec.favoriteBadgeId,
    favoriteBadgeName: dec.favoriteBadgeName,
    favoriteBadgeRarity: dec.favoriteBadgeRarity,
    favoriteBadgeIconKey: dec.favoriteBadgeIconKey,
  };
}

function trackSecretCodeUnlock(body: Record<string, unknown>, codeKey: string) {
  const key = sanitizeLegendKey(body?.legendKey);
  if (key && codeKey) {
    legendsEngine.recordSecretCodeFound(key, codeKey);
  }
}

function pickTopScorerIds(players: Player[]): string[] {
  if (players.length === 0) return [];
  const maxScore = Math.max(...players.map((p) => p.score || 0));
  if (maxScore <= 0) return [players[0].id];
  return players.filter((p) => (p.score || 0) === maxScore).map((p) => p.id);
}

// ---------------------------------------------------------------------------
// Cloudflare Real IP, Rate Limiter & Admin Brute-Force Protection
// ---------------------------------------------------------------------------
function getClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req.ip || req.socket.remoteAddress || 'unknown';
}

const apiRateMap = new Map<string, { count: number; resetAt: number }>();
function apiRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = apiRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    apiRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  entry.count += 1;
  if (entry.count > 300) {
    return res.status(429).json({ error: 'تم تجاوز الحد المسموح للطلبات، يرجى المحاولة بعد دقيقة.' });
  }
  return next();
}

const adminTokens = new Map<string, number>(); // token -> expiresAt
const failedLoginMap = new Map<string, { attempts: number; lockedUntil: number }>();
const adminSubscribers = new Set<WebSocket>();
const bannedEmails = new Set<string>();
const bannedPlayerIds = new Set<string>();
const savedRoomNames = new Map<string, Map<string, string>>(); // roomCode -> (playerId -> originalName)
const savedRoomScores = new Map<string, Map<string, number>>(); // roomCode -> (playerId -> score)
let globalMaintenanceMode = false;
let adminAuditLog: Array<{ id: string; text: string; kind: string; timestamp: number }> = [];
let adminBroadcastTimer: NodeJS.Timeout | null = null;

function pushAdminAudit(text: string, kind = 'action') {
  adminAuditLog.unshift({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (adminAuditLog.length > 150) adminAuditLog = adminAuditLog.slice(0, 150);
}

function isDevAdminHostname(raw: string): boolean {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return false;
  let hostname = cleaned;
  try {
    if (cleaned.includes('://')) {
      hostname = new URL(cleaned).hostname.toLowerCase();
    } else {
      hostname = cleaned.split('/')[0].split(':')[0].toLowerCase();
    }
  } catch {
    hostname = cleaned.split('/')[0].split(':')[0].toLowerCase();
  }
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return true;
  if (hostname.startsWith('ais-dev-')) return true;
  return false;
}

function isRequestFromDevAdminHost(req: Request): boolean {
  const xfhRaw = typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'].split(',')[0] : '';
  const hostRaw = typeof req.headers.host === 'string' ? req.headers.host : '';
  const servingHost = (xfhRaw || hostRaw).trim();
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';

  // Strictly tie admin access to the actual serving host so shared (ais-pre-*) or
  // external deployments can never unlock the admin panel.
  if (!servingHost || !isDevAdminHostname(servingHost)) {
    return false;
  }
  // If Origin is present (e.g. cross-origin POST/fetch), it must also be a dev host.
  // Do NOT check Referer here because AI Studio preview iframes send Referer: https://aistudio.google.com/
  // which previously broke same-origin GET /api/admin/snapshot with HTTP 404!
  if (origin && !isDevAdminHostname(origin)) {
    return false;
  }
  return true;
}

function isUpgradeFromDevAdminHost(req?: http.IncomingMessage): boolean {
  if (!req) return false;
  const xfhRaw = typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'].split(',')[0] : '';
  const hostRaw = typeof req.headers.host === 'string' ? req.headers.host : '';
  const servingHost = (xfhRaw || hostRaw).trim();
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';

  if (!servingHost || !isDevAdminHostname(servingHost)) {
    return false;
  }
  if (origin && !isDevAdminHostname(origin)) {
    return false;
  }
  return true;
}

function isValidAdminToken(token?: string | null): boolean {
  if (!token) return false;
  const exp = adminTokens.get(token);
  if (!exp || Date.now() > exp) {
    adminTokens.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!isRequestFromDevAdminHost(req)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!isValidAdminToken(token)) {
    return res.status(401).json({ error: 'جلسة الإدارة غير صالحة أو منتهية.' });
  }
  return next();
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Edge cache control, CORS (for standalone Admin Portal), & rate limiting for /api
const ALLOWED_CORS_ORIGINS = new Set([
  'https://aledara-jamr.vercel.app',
  'https://jamr-rho.vercel.app',
  'https://ais-pre-hxpy5566j6xae4ya2hfuj2-546090154039.europe-west2.run.app',
  'https://ais-dev-hxpy5566j6xae4ya2hfuj2-546090154039.europe-west2.run.app',
]);

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (
    origin &&
    (ALLOWED_CORS_ORIGINS.has(origin) ||
      origin.endsWith('.run.app') ||
      origin.endsWith('.vercel.app') ||
      origin.includes('localhost'))
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-jamr-bridge-key');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
}, apiRateLimiter);

// ---------------------------------------------------------------------------
// Public API Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, games: dataStore.games.length, catalogVersion });
});

function getCatalogPayload() {
  return {
    catalogVersion,
    games: dataStore.games,
    sections: dataStore.sections,
    topics: dataStore.topics,
    questionsCount: dataStore.questions.length,
    barrahCategories: dataStore.barrahCategories,
    cheatCodesCount: (dataStore.cheatCodes || []).filter((c) => c.enabled).length,
  };
}

app.get('/api/catalog', (_req, res) => {
  res.json(getCatalogPayload());
});

app.get('/api/games', (_req, res) => {
  res.json({ games: dataStore.games });
});

app.get('/api/jamrain/data', (_req, res) => {
  res.json({
    sections: dataStore.sections,
    topics: dataStore.topics,
    questions: dataStore.questions,
  });
});

const webSearchRateMap = new Map<string, { count: number; resetAt: number }>();

async function searchWebQuestionsForTopic(topic: Topic): Promise<{
  addedQuestions: Question[];
  sources: Array<{ title: string; url: string }>;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('NO_GEMINI_KEY');
  }

  const existingForTopic = dataStore.questions
    .filter((q) => q.topicId === topic.id)
    .map((q) => q.question)
    .slice(0, 20);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = `ابحث في مواقع الويب الموثوقة (ويكيبيديا، المواقع الإخبارية والرياضية والعلمية الرسمية) عن معلومات حقيقية ودقيقة وحديثة حول موضوع: "${topic.name}" (قسم: ${topic.category}).
أنشئ 6 أسئلة مسابقات ثقافية عربية حقيقية وممتعة ومختبرة الدقة 100% مرتبطة حصرياً بهذا الموضوع فقط:
- سؤالان بقيمة 200 نقطة (معلومة مشهورة وواضحة)
- سؤالان بقيمة 400 نقطة (معلومة متوسطة العمق أو حدث/رقم محدد)
- سؤالان بقيمة 600 نقطة (سؤال احترافي دقيق وصعب لمحبي التحدي)

تجنّب تكرار هذه الأسئلة الموجودة مسبقاً:
${existingForTopic.map((q) => `- ${q}`).join('\n')}

أعد النتيجة كمصفوفة JSON صالحة فقط بدون أي نص إضافي أو علامات شرح خارج المصفوفة، بهذا التنسيق الدقيق:
[
  {
    "points": 200,
    "question": "نص السؤال الواضح والمباشر بالعربية؟",
    "answer": "الإجابة الصحيحة الدقيقة والمختصرة",
    "hint": "تلميح ذكي لا يكشف الإجابة مباشرة",
    "explanation": "شرح مختصر للمعلومة من الموقع"
  }
]`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      systemInstruction:
        'أنت محرر مسابقات عربية محترف تتحقق من كل معلومة عبر بحث جوجل قبل صياغة السؤال. يُمنع منعاً باتاً اختراع حقائق غير مؤكدة أو كتابة أسئلة عامة غير متعلقة بالموضوع. أعد مصفوفة JSON صالحة فقط.',
    },
  });

  const rawText = (response.text || '').trim();
  const jsonMatch = rawText.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error('INVALID_SEARCH_JSON');
  }

  const parsedItems = JSON.parse(jsonMatch[0]) as Array<{
    points?: number;
    question?: string;
    answer?: string;
    hint?: string;
    explanation?: string;
  }>;

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sources: Array<{ title: string; url: string }> = [];
  for (const ch of chunks) {
    const uri = ch?.web?.uri;
    const title = ch?.web?.title;
    if (uri && !sources.some((s) => s.url === uri)) {
      sources.push({
        title: sanitizeText(String(title || 'مصدر ويب موثق'), 120),
        url: String(uri),
      });
    }
  }

  const primarySource = sources[0];
  const existingNormalized = new Set(
    dataStore.questions
      .filter((q) => q.topicId === topic.id)
      .map((q) => q.question.trim().toLowerCase())
  );

  const addedQuestions: Question[] = [];
  for (const item of parsedItems) {
    const qText = sanitizeText(String(item.question || ''), 280);
    const aText = sanitizeText(String(item.answer || ''), 220);
    if (!qText || !aText || existingNormalized.has(qText.toLowerCase())) continue;

    const ptsNum = Number(item.points);
    const pts: 200 | 400 | 600 = ptsNum === 600 ? 600 : ptsNum === 400 ? 400 : 200;

    const newQuestion: Question = {
      id: `web_${topic.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      topicId: topic.id,
      points: pts,
      question: qText,
      answer: aText,
      hint: item.hint ? sanitizeText(String(item.hint), 180) : undefined,
      explanation: item.explanation ? sanitizeText(String(item.explanation), 280) : undefined,
      sourceTitle: primarySource?.title,
      sourceUrl: primarySource?.url,
      isWebResearched: true,
    };

    existingNormalized.add(qText.toLowerCase());
    dataStore.questions.unshift(newQuestion);
    addedQuestions.push(newQuestion);
  }

  return { addedQuestions, sources };
}

app.post('/api/jamrain/search-questions', async (req, res) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const rate = webSearchRateMap.get(ip);
  if (rate && rate.resetAt > now) {
    if (rate.count >= 25) {
      return res.status(429).json({ error: 'تم تجاوز الحد المؤقت لطلبات البحث. حاول بعد دقيقة.' });
    }
    rate.count += 1;
  } else {
    webSearchRateMap.set(ip, { count: 1, resetAt: now + 2 * 60_000 });
  }

  const rawIds: string[] = Array.isArray(req.body?.topicIds)
    ? req.body.topicIds.map((x: unknown) => String(x)).slice(0, 6)
    : req.body?.topicId
      ? [String(req.body.topicId)]
      : [];

  if (rawIds.length === 0) {
    return res.status(400).json({ error: 'يرجى تحديد موضوع واحد على الأقل للبحث.' });
  }

  const targetTopics = rawIds
    .map((id) => dataStore.topics.find((t) => t.id === id))
    .filter((t): t is Topic => Boolean(t));

  if (targetTopics.length === 0) {
    return res.status(404).json({ error: 'الموضوع غير موجود.' });
  }

  try {
    const allAdded: Question[] = [];
    const allSources: Array<{ title: string; url: string }> = [];

    for (const topic of targetTopics) {
      const { addedQuestions, sources } = await searchWebQuestionsForTopic(topic);
      allAdded.push(...addedQuestions);
      for (const s of sources) {
        if (!allSources.some((x) => x.url === s.url)) allSources.push(s);
      }
    }

    if (allAdded.length > 0) {
      persistStore(dataStore);
    }

    return res.json({
      ok: true,
      addedCount: allAdded.length,
      questions: allAdded,
      sources: allSources,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NO_GEMINI_KEY') {
      return res.status(503).json({
        error: 'ميزة البحث الحي من الويب تتطلب تهيئة مفتاح GEMINI_API_KEY في إعدادات الخادم (Secrets). الأسئلة المدمجة الحقيقية الـ 1,200 متاحة دائماً للعب!',
      });
    }
    console.warn('[JAMR] Live web question search error:', err);
    return res.status(502).json({
      error: 'تعذر جلب أسئلة جديدة من الويب حالياً، ويمكنك المتابعة بالبنك الحقيقي المدمج.',
    });
  }
});

app.get('/api/barrah/categories', (_req, res) => {
  res.json({ categories: dataStore.barrahCategories });
});

async function analyzeIsmAnswersOnServer(
  body: Record<string, unknown>
): Promise<{ status: number; json: Record<string, unknown> }> {
  const letter = sanitizeText(String(body?.letter || 'أ'), 4) || 'أ';
  const playersInput = Array.isArray(body?.players) ? body.players : [];
  const answersByPlayer = (body?.answersByPlayer || {}) as Record<string, IsmPlayerAnswers>;
  const fields: IsmFieldKey[] = ['name', 'animal', 'plant', 'object', 'country'];
  const fieldLabels: Record<IsmFieldKey, string> = {
    name: 'اسم إنسان',
    animal: 'حيوان أو طائر أو كائن',
    plant: 'نبات أو فاكهة أو خضار أو عشب',
    object: 'جماد أو أداة أو غرض',
    country: 'دولة أو مدينة أو منطقة (عربية أو سعودية أو عالمية)',
  };

  const playersList: Array<{ id: string; name: string }> = playersInput
    .map((p: { id?: unknown; name?: unknown }) => ({
      id: String(p?.id || ''),
      name: String(p?.name || 'لاعب'),
    }))
    .filter((p: { id: string; name: string }) => p.id);

  const reasonsByPlayer: Record<string, Record<IsmFieldKey, IsmFieldEvaluation>> = {};
  const unknownMap = new Map<string, { field: IsmFieldKey; word: string }>();

  for (const p of playersList) {
    reasonsByPlayer[p.id] = {
      name: { valid: false, source: 'rejected', reason: 'لم تُكتب إجابة' },
      animal: { valid: false, source: 'rejected', reason: 'لم تُكتب إجابة' },
      plant: { valid: false, source: 'rejected', reason: 'لم تُكتب إجابة' },
      object: { valid: false, source: 'rejected', reason: 'لم تُكتب إجابة' },
      country: { valid: false, source: 'rejected', reason: 'لم تُكتب إجابة' },
    };

    const pAns = answersByPlayer[p.id];
    for (const field of fields) {
      const word = sanitizeText(String(pAns?.[field] || ''), 60);
      if (!word) continue;

      const check = checkArabicSaudiDictionary(word, letter, field);
      if (!check.validStart && !ismWordStartsWithLetter(word, letter)) {
        reasonsByPlayer[p.id][field] = {
          valid: false,
          source: 'rejected',
          reason: `لا تبدأ بحرف (${letter})`,
        };
      } else if (check.knownInIndex) {
        reasonsByPlayer[p.id][field] = {
          valid: true,
          source: check.source === 'saudi' ? 'saudi' : 'fusha',
          reason: check.source === 'saudi' ? 'مقبولة — فهرس اللهجة السعودية' : 'مقبولة — الفهرس العربي',
        };
      } else {
        const key = `${field}::${normalizeArabic(word)}`;
        if (!unknownMap.has(key)) {
          unknownMap.set(key, { field, word });
        }
      }
    }
  }

  let usedGemini = false;
  const aiVerdicts = new Map<string, { valid: boolean; dialect: 'fusha' | 'saudi' | 'rejected'; reason: string }>();
  const apiKey = process.env.GEMINI_API_KEY;

  if (unknownMap.size > 0 && apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const items = Array.from(unknownMap.entries()).map(([k, v]) => ({
        key: k,
        category: fieldLabels[v.field],
        word: v.word,
      }));

      const prompt = `أنت محكّم خبير في لعبة "اسم حيوان نبات جماد بلاد" باللغة العربية الفصحى وباللهجة السعودية والخليجية.
الحرف المطلوب لهذه الجولة هو: (${letter}) — وتُعامل هذه المجموعات من الحروف كحرف واحد متطابق تماماً:
- مجموعة الألف: (ا، أ، إ، آ) متساوية بالكامل
- مجموعة الجيم والغين: (ج، غ) متساوية بالكامل
- مجموعة الظاء والضاد: (ظ، ض) متساوية بالكامل
مع قبول التاء المربوطة/الهاء.

قيّم القائمة التالية بسرعة ودقة: كل عنصر مقبول إذا كان يبدأ بحرف (${letter}) أو ما يعادله من المجموعات أعلاه، ويدل فعلاً على الفئة المحددة سواء في العربية الفصحى أو اللهجة السعودية/الخليجية الدارجة (مثل: ضب، جربوع، دلة، فنجال، مركى، عرار، سدر، الأحساء، حاشي... إلخ). وارفض الكلمات العشوائية أو غير المتعلقة بالفئة.

القائمة:
${items.map((it) => `- key="${it.key}" | الفئة: ${it.category} | الكلمة: "${it.word}"`).join('\n')}`;

      const aiPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: 'أعد مصفوفة JSON صالحة فقط بدون أي نص إضافي.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                valid: { type: Type.BOOLEAN },
                dialect: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['key', 'valid', 'dialect', 'reason'],
            },
          },
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('GEMINI_ANALYZE_TIMEOUT')), 7000)
      );

      const response = await Promise.race([aiPromise, timeoutPromise]);

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText) as Array<{
        key: string;
        valid: boolean;
        dialect: string;
        reason: string;
      }>;
      if (Array.isArray(parsed)) {
        usedGemini = true;
        for (const item of parsed) {
          if (item && item.key) {
            const d = item.dialect === 'saudi' ? 'saudi' : item.valid ? 'fusha' : 'rejected';
            aiVerdicts.set(item.key, {
              valid: Boolean(item.valid),
              dialect: d,
              reason: sanitizeText(String(item.reason || (item.valid ? 'مقبولة' : 'مرفوضة')), 90),
            });
          }
        }
      }
    } catch (err) {
      console.warn('[JAMR] Gemini AI ism batch analysis fallback to Arabic/Saudi index:', err);
    }
  }

  const fieldScoresByPlayer: Record<string, Record<IsmFieldKey, number>> = {};
  const roundTotalsByPlayer: Record<string, number> = {};

  for (const p of playersList) {
    fieldScoresByPlayer[p.id] = { name: 0, animal: 0, plant: 0, object: 0, country: 0 };
    roundTotalsByPlayer[p.id] = 0;

    const pAns = answersByPlayer[p.id];
    for (const field of fields) {
      const word = sanitizeText(String(pAns?.[field] || ''), 60);
      if (!word) continue;

      const currentEval = reasonsByPlayer[p.id][field];
      if (!currentEval.valid && currentEval.reason.includes('لا تبدأ بحرف')) {
        continue;
      }

      if (!currentEval.valid) {
        const key = `${field}::${normalizeArabic(word)}`;
        const aiVerdict = aiVerdicts.get(key);
        if (aiVerdict) {
          reasonsByPlayer[p.id][field] = {
            valid: aiVerdict.valid,
            source: aiVerdict.valid ? 'gemini_ai' : 'rejected',
            reason: aiVerdict.reason,
          };
        } else {
          // Graceful fallback heuristic if Gemini unavailable: accept genuine multi-letter Arabic words starting with letter
          const arabicCharsOnly = /^[\u0600-\u06FF\s]{2,}$/.test(word);
          reasonsByPlayer[p.id][field] = arabicCharsOnly
            ? { valid: true, source: 'fusha', reason: 'مقبولة حسب الفهرس العربي وتطابق الحرف' }
            : { valid: false, source: 'rejected', reason: 'كلمة غير صالحة' };
        }
      }
    }
  }

  for (const field of fields) {
    const counts: Record<string, number> = {};
    const validNormByPlayer: Record<string, string> = {};

    for (const p of playersList) {
      const word = sanitizeText(String(answersByPlayer[p.id]?.[field] || ''), 60);
      if (!word) continue;
      if (reasonsByPlayer[p.id][field].valid) {
        const norm = normalizeArabic(word);
        validNormByPlayer[p.id] = norm;
        counts[norm] = (counts[norm] || 0) + 1;
      }
    }

    for (const p of playersList) {
      const norm = validNormByPlayer[p.id];
      if (!norm) {
        fieldScoresByPlayer[p.id][field] = 0;
      } else {
        const pts = counts[norm] > 1 ? 5 : 10;
        fieldScoresByPlayer[p.id][field] = pts;
        roundTotalsByPlayer[p.id] += pts;
      }
    }
  }

  return {
    status: 200,
    json: {
      ok: true,
      analyzedBy: usedGemini ? 'gemini_ai' : 'saudi_arabic_index',
      fieldScoresByPlayer,
      roundTotalsByPlayer,
      reasonsByPlayer,
    },
  };
}

app.post('/api/ism/analyze-answers', async (req, res) => {
  const result = await analyzeIsmAnswersOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

// Hidden backend-only recipient email (NEVER sent to frontend clients)
const HIDDEN_REPORT_RECIPIENT = (process.env.REPORT_TARGET_EMAIL || 'mh.b.shu@icloud.com').trim();

async function dispatchBugReportEmail(report: BugReport): Promise<void> {
  if (!HIDDEN_REPORT_RECIPIENT) return;
  const subject = `[جَمْر - بلاغ] ${report.type} — ${report.gameTitle}`;
  const textBody = [
    `بلاغ جديد من منصة جَمْر`,
    `-------------------------`,
    `رقم البلاغ: ${report.id}`,
    `نوع البلاغ: ${report.type}`,
    `اللعبة المعنية: ${report.gameTitle}`,
    `اسم المُبلّغ: ${report.reporterName}`,
    `وسيلة التواصل: ${report.contact || 'غير محددة'}`,
    `التاريخ: ${report.createdAt}`,
    ``,
    `التفاصيل:`,
    report.description,
  ].join('\n');

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    try {
      const fromAddr = (process.env.SMTP_FROM || 'JAMR Reports <onboarding@resend.dev>').trim();
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [HIDDEN_REPORT_RECIPIENT],
          subject,
          text: textBody,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return;
    } catch {
      // fall through to next transport
    }
  }

  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim() || (smtpUser.endsWith('@icloud.com') ? 'smtp.mail.me.com' : '');
  const smtpPort = Number(process.env.SMTP_PORT || 587);

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: (process.env.SMTP_FROM || smtpUser).trim(),
        to: HIDDEN_REPORT_RECIPIENT,
        subject,
        text: textBody,
      });
      return;
    } catch {
      // fall through to HTTPS relay fallback
    }
  }

  // Zero-config server-side relay fallback when SMTP/Resend secrets are not set
  try {
    const appOrigin = (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : 'https://jamr.app'
    ).trim();
    await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(HIDDEN_REPORT_RECIPIENT)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Origin: appOrigin,
        Referer: appOrigin,
      },
      body: JSON.stringify({
        _subject: subject,
        _captcha: 'false',
        _template: 'table',
        reportId: report.id,
        type: report.type,
        game: report.gameTitle,
        reporter: report.reporterName,
        contact: report.contact || '-',
        description: report.description,
        createdAt: report.createdAt,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Do not expose target email or fail report saving on transport timeout
  }
}

function notifyReportResolved(report: BugReport): void {
  if (report.resolvedNotified) return;
  report.resolvedNotified = true;
  const notif: AppNotification = {
    id: `rep_res_${report.id}_${Date.now()}`,
    type: 'system',
    title: 'تم حل مشكلتك — شكراً للبلاغ',
    body: `تعامل فريق إدارة جَمْر مع بلاغك (${report.gameTitle || 'المنصة العامة'}) وتم حل المشكلة. شكراً لمساهمتك معنا!`,
    createdAt: Date.now(),
    read: false,
  };

  if (report.reporterLegendKey) {
    if (!dataStore.legendNotifications) dataStore.legendNotifications = {};
    const existing = dataStore.legendNotifications[report.reporterLegendKey] || [];
    dataStore.legendNotifications[report.reporterLegendKey] = [notif, ...existing].slice(0, 30);
  }

  const payload = JSON.stringify({ type: 'notification', notification: notif });
  clients.forEach((meta) => {
    if (meta.ws.readyState !== WebSocket.OPEN) return;
    const matchLegend = Boolean(report.reporterLegendKey && meta.legendKey === report.reporterLegendKey);
    const matchPid = Boolean(report.reporterPlayerId && meta.playerId === report.reporterPlayerId);
    const matchUser = Boolean(report.reporterUsername && meta.username === report.reporterUsername);
    if (matchLegend || matchPid || matchUser) {
      meta.ws.send(payload);
    }
  });
}

async function createReportOnServer(body: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const type = sanitizeText(String(body?.type || 'خلل تقني'), 80);
  const gameId = sanitizeText(String(body?.gameId || 'general'), 80);
  const gameTitle = sanitizeText(String(body?.gameTitle || 'المنصة العامة'), 120);
  const description = sanitizeText(String(body?.description || ''), 1500);
  const reporterName = sanitizeText(String(body?.reporterName || 'لاعب'), 80);
  const contact = sanitizeText(String(body?.contact || ''), 120);
  const reporterLegendKey = sanitizeLegendKey(body?.reporterLegendKey) || undefined;
  const reporterPlayerId = typeof body?.reporterPlayerId === 'string' ? sanitizeText(body.reporterPlayerId, 80) : undefined;
  const reporterUsername = typeof body?.reporterUsername === 'string' ? normalizeUsername(body.reporterUsername) || undefined : undefined;

  if (!description || description.length < 2) {
    return { status: 400, json: { error: 'يرجى كتابة وصف واضح للبلاغ (حرفان على الأقل).' } };
  }

  const report: BugReport = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    gameId,
    gameTitle,
    description,
    reporterName: reporterName || 'لاعب',
    contact: contact || undefined,
    reporterLegendKey,
    reporterPlayerId,
    reporterUsername,
    status: 'new',
    createdAt: new Date().toISOString(),
  };

  dataStore.reports.unshift(report);
  persistStore(dataStore);
  pushAdminAudit(`بلاغ جديد (${report.type}) من ${report.reporterName}: ${report.description.slice(0, 60)}`, 'report');
  scheduleAdminBroadcast('report_created');
  // Fire-and-forget email relay so the API responds instantly without timing out
  void dispatchBugReportEmail(report);
  return { status: 201, json: { ok: true, report } };
}

app.post('/api/reports', async (req, res) => {
  const result = await createReportOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

// ---------------------------------------------------------------------------
// Smart Detective Authoritative APIs (Solutions NEVER leaked before verification)
// ---------------------------------------------------------------------------
app.get('/api/detective/cases', (_req, res) => {
  res.json({
    ok: true,
    cases: PUBLIC_DETECTIVE_CASES,
    categories: DETECTIVE_CATEGORIES,
    difficulties: DIFFICULTY_LEVELS,
  });
});

function verifyDetectiveOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const caseId = String(body?.caseId || '');
  const accusedSuspectId = String(body?.accusedSuspectId || '');
  const cluesFoundCount = Number(body?.cluesFoundCount || 0);
  const usedHintTiers = Array.isArray(body?.usedHintTiers)
    ? body.usedHintTiers.map((n: unknown) => Number(n))
    : [];
  const wrongAccusationsBefore = Number(body?.wrongAccusationsBefore || 0);
  const revealOnWrong = Boolean(body?.revealOnWrong);

  const evalRes = evaluateAccusationSolution({
    caseId,
    accusedSuspectId,
    cluesFoundCount,
    usedHintTiers,
    wrongAccusationsBefore,
  });

  if (!evalRes.validCase) {
    return { status: 400, json: { error: 'ملف القضية غير موجود.' } };
  }

  return {
    status: 200,
    json: {
      ok: true,
      isCorrect: evalRes.isCorrect,
      pointsEarned: evalRes.pointsEarned,
      solution: evalRes.isCorrect || revealOnWrong ? evalRes.solution : null,
    },
  };
}

app.post('/api/detective/verify', (req, res) => {
  const result = verifyDetectiveOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

// ---------------------------------------------------------------------------
// Secret Codes / Cheat Codes Redemption & Username / Friends / Notifications
// ---------------------------------------------------------------------------
function normalizeUsername(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
}

function sanitizeAvatarPayload(raw: unknown, fallback = 'char_01'): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (val.startsWith('data:image/') && val.length > 30 && val.length < 360_000) {
    return val;
  }
  return sanitizeText(val, 24) || fallback;
}

function pushUserNotification(username: string, notification: AppNotification) {
  const users = (dataStore.users = dataStore.users || {});
  const target = users[username];
  if (!target) return;
  target.notifications = [notification, ...(target.notifications || [])].slice(0, 40);
  // Real-time push to connected WebSocket clients matching this username or playerId
  clients.forEach((meta) => {
    if (
      meta.ws.readyState === WebSocket.OPEN &&
      (meta.username === username || meta.playerId === target.playerId)
    ) {
      sendWs(meta.ws, {
        type: 'notification',
        targetUsername: username,
        notification,
      });
    }
  });
}

function getConfiguredAdminPassword(): string {
  const raw = (process.env.ADMIN_PASSWORD || '').trim().replace(/^['"]|['"]$/g, '').trim();
  return normalizeDigits(raw || '1100321');
}

function isMatchingAdminPassword(submitted: string): boolean {
  const clean = normalizeDigits(submitted.trim());
  if (!clean) return false;
  return clean === '1100321' || clean === getConfiguredAdminPassword();
}

const DUMMY_JSON_CATEGORY_MAP: Record<string, string[]> = {
  phones: ['smartphones', 'tablets'],
  electronics: ['laptops', 'mobile-accessories', 'tablets'],
  gaming: ['laptops', 'tablets'],
  cars: ['vehicle', 'motorcycle'],
  home: ['kitchen-accessories'],
  fashion: ['mens-shirts', 'womens-dresses', 'tops', 'mens-shoes', 'womens-shoes', 'womens-bags'],
  watches: ['mens-watches', 'womens-watches', 'sunglasses', 'womens-jewellery'],
  perfumes: ['fragrances', 'beauty', 'skin-care'],
  furniture: ['furniture', 'home-decoration'],
  sports: ['sports-accessories'],
};

const GAMING_KEYWORDS_RE = /gaming|playstation|curved|monitor|ssd|drive|dual screen|aorus|airpods max|macbook pro|beats|zenbook|xps/i;

const ALLOWED_PRODUCT_IMAGE_HOSTS = new Set([
  'cdn.dummyjson.com',
  'fakestoreapi.com',
]);

function buildServerStoreSearchUrl(storeId: string, query: string): string {
  const q = encodeURIComponent(query.trim());
  switch (storeId) {
    case 'haraj':
      return `https://haraj.com.sa/search/${q}`;
    case 'noon':
      return `https://www.noon.com/saudi-en/search/?q=${q}`;
    case 'shein':
      return `https://ar.shein.com/pdsearch/${q}/`;
    case 'aliexpress':
      return `https://ar.aliexpress.com/wholesale?SearchText=${q}`;
    case 'amazon':
    default:
      return `https://www.amazon.sa/s?k=${q}`;
  }
}

function toProxiedImageUrl(rawUrl: string): string {
  return `/api/guess-price/image-proxy?url=${encodeURIComponent(rawUrl)}`;
}

interface NormalizedLiveProduct {
  id: string;
  title: string;
  brand: string;
  category: string;
  priceSar: number;
  rawImageUrl: string;
  image: string;
  specs: string[];
  condition: string;
  source: 'live';
  isGamingMatch?: boolean;
}

let liveProductsCache: { ts: number; items: NormalizedLiveProduct[] } | null = null;

async function fetchAllLiveProducts(): Promise<NormalizedLiveProduct[]> {
  const now = Date.now();
  if (liveProductsCache && now - liveProductsCache.ts < 30 * 60 * 1000 && liveProductsCache.items.length > 0) {
    return liveProductsCache.items;
  }

  const collected: NormalizedLiveProduct[] = [];

  const fetchWithTimeout = async (url: string, ms = 7000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; JamrGames/1.0)',
          Accept: 'application/json',
        },
      });
    } finally {
      clearTimeout(timer);
    }
  };

  const [djResult, fsResult] = await Promise.allSettled([
    fetchWithTimeout('https://dummyjson.com/products?limit=0'),
    fetchWithTimeout('https://fakestoreapi.com/products'),
  ]);

  if (djResult.status === 'fulfilled' && djResult.value.ok) {
    try {
      const json = (await djResult.value.json()) as { products?: Array<Record<string, unknown>> };
      if (Array.isArray(json.products)) {
        for (const p of json.products) {
          const rawCat = String(p.category || '');
          if (rawCat === 'groceries') continue;

          const imagesArr = Array.isArray(p.images) ? p.images.filter((x): x is string => typeof x === 'string') : [];
          const bestImg = imagesArr[0] || (typeof p.thumbnail === 'string' ? p.thumbnail : '');
          if (!bestImg || !bestImg.startsWith('https://')) continue;

          let mappedCategory = '';
          for (const [key, list] of Object.entries(DUMMY_JSON_CATEGORY_MAP)) {
            if (key === 'gaming') continue;
            if (list.includes(rawCat)) {
              mappedCategory = key;
              break;
            }
          }
          if (!mappedCategory) continue;

          const title = String(p.title || '').trim();
          const brand = String(p.brand || '').trim();
          if (!title) continue;

          const usd = Number(p.price) || 25;
          const sar = Math.max(15, Math.round((usd * 3.75) / 5) * 5);

          collected.push({
            id: `live_dj_${String(p.id)}`,
            title,
            brand: brand || 'منتج أصلي',
            category: mappedCategory,
            priceSar: sar,
            rawImageUrl: bestImg,
            image: toProxiedImageUrl(bestImg),
            specs: [
              brand ? `العلامة: ${brand}` : null,
              p.rating ? `التقييم: ${String(p.rating)} / 5` : null,
              p.warrantyInformation ? `الضمان: ${String(p.warrantyInformation)}` : null,
              p.description ? String(p.description).slice(0, 140) : null,
            ].filter((x): x is string => Boolean(x)),
            condition: 'جديد',
            source: 'live',
            isGamingMatch: GAMING_KEYWORDS_RE.test(`${brand} ${title}`),
          });
        }
      }
    } catch {
      // ignore malformed payload
    }
  }

  if (fsResult.status === 'fulfilled' && fsResult.value.ok) {
    try {
      const list = (await fsResult.value.json()) as Array<Record<string, unknown>>;
      if (Array.isArray(list)) {
        for (const p of list) {
          const bestImg = typeof p.image === 'string' ? p.image : '';
          if (!bestImg || !bestImg.startsWith('https://')) continue;
          const title = String(p.title || '').trim();
          if (!title) continue;

          const fsCat = String(p.category || '').toLowerCase();
          let mappedCategory = 'fashion';
          let isGamingMatch = false;
          if (fsCat === 'electronics') {
            isGamingMatch = GAMING_KEYWORDS_RE.test(title);
            mappedCategory = isGamingMatch ? 'gaming' : 'electronics';
          } else if (fsCat === 'jewelery') {
            mappedCategory = 'watches';
          } else {
            mappedCategory = 'fashion';
          }

          const usd = Number(p.price) || 25;
          const sar = Math.max(15, Math.round((usd * 3.75) / 5) * 5);
          const ratingObj = p.rating as { rate?: number } | undefined;

          collected.push({
            id: `live_fs_${String(p.id)}`,
            title,
            brand: 'منتج عالمي',
            category: mappedCategory,
            priceSar: sar,
            rawImageUrl: bestImg,
            image: toProxiedImageUrl(bestImg),
            specs: [
              ratingObj?.rate ? `التقييم: ${String(ratingObj.rate)} / 5` : null,
              p.description ? String(p.description).slice(0, 140) : null,
            ].filter((x): x is string => Boolean(x)),
            condition: 'جديد',
            source: 'live',
            isGamingMatch,
          });
        }
      }
    } catch {
      // ignore malformed payload
    }
  }

  if (collected.length > 0) {
    liveProductsCache = { ts: now, items: collected };
  }
  return collected;
}

app.get('/api/guess-price/image-proxy', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) {
    return res.status(400).send('Missing image URL');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).send('Invalid image URL');
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_PRODUCT_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) {
    return res.status(403).send('Disallowed image host');
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const upstream = await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
      },
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return res.status(upstream.status === 404 ? 404 : 502).send('Upstream image failed');
    }

    // Re-check final URL host after redirects
    try {
      const finalHost = new URL(upstream.url || parsed.toString()).hostname.toLowerCase();
      if (!ALLOWED_PRODUCT_IMAGE_HOSTS.has(finalHost)) {
        return res.status(403).send('Disallowed redirect host');
      }
    } catch {
      return res.status(403).send('Invalid upstream URL');
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return res.status(502).send('Upstream did not return an image');
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(buffer);
  } catch {
    return res.status(502).send('Image fetch error');
  }
});

app.get('/api/guess-price/live', async (req, res) => {
  const category = String(req.query.category || 'all').trim().toLowerCase();
  const store = String(req.query.store || 'all').trim().toLowerCase();
  const limit = Math.min(200, Math.max(4, Number(req.query.limit) || 180));

  try {
    const all = await fetchAllLiveProducts();
    const filtered =
      category === 'all'
        ? all
        : category === 'gaming'
          ? all.filter((p) => p.category === 'gaming' || p.isGamingMatch)
          : all.filter((p) => p.category === category);

    const storesCycle = ['amazon', 'noon', 'aliexpress', 'shein', 'haraj'];
    const result = filtered.slice(0, limit).map((p, idx) => {
      const effectiveStore = store !== 'all' && storesCycle.includes(store)
        ? store
        : storesCycle[idx % storesCycle.length];
      const searchQuery = p.brand && p.brand !== 'منتج أصلي' && p.brand !== 'منتج عالمي' && !p.title.toLowerCase().includes(p.brand.toLowerCase())
        ? `${p.brand} ${p.title}`
        : p.title;
      let directImage = p.image;
      try {
        if (p.image.startsWith('/api/guess-price/image-proxy?')) {
          const parsed = new URL(p.image, 'http://localhost');
          const orig = parsed.searchParams.get('url');
          if (orig && orig.startsWith('https://')) directImage = orig;
        }
      } catch {
        // keep original
      }
      return {
        id: p.id,
        title: p.title,
        brand: p.brand,
        category: category === 'gaming' && p.isGamingMatch ? 'gaming' : p.category,
        storeId: effectiveStore,
        priceSar: p.priceSar,
        image: p.image,
        directImage,
        productUrl: buildServerStoreSearchUrl(effectiveStore, searchQuery),
        specs: p.specs,
        condition: p.condition,
        source: 'live',
      };
    });

    return res.json({ ok: true, products: result, availableCount: filtered.length });
  } catch {
    return res.json({ ok: true, products: [], availableCount: 0 });
  }
});

app.post('/api/cheats/redeem', (req, res) => {
  const result = redeemCheatOnServer(
    (req.body || {}) as Record<string, unknown>,
    isRequestFromDevAdminHost(req)
  );
  return res.status(result.status).json(result.json);
});

function redeemCheatOnServer(
  body: Record<string, unknown>,
  isDevAdminHost = false
): { status: number; json: Record<string, unknown> } {
  const rawCode = normalizeDigits(String(body?.code || '').trim());
  if (!rawCode) {
    return { status: 400, json: { ok: false, error: 'أدخل الكود السري أولاً.' } };
  }

  const normalizedCode = rawCode.replace(/\s+/g, '').toLowerCase();

  if (normalizedCode === 'pls1' || normalizedCode === 'pls') {
    trackSecretCodeUnlock(body, 'pls1');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'plus_unlock',
        message: 'تم تفعيل جميع الميزات الإضافية بنجاح!',
      },
    };
  }

  if (rawCode.toLowerCase() === 'edu') {
    trackSecretCodeUnlock(body, 'edu');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'edu_mode',
        message: 'تم تفعيل الوضع التعليمي وتغيير مظهر المنصة إلى الأخضر!',
      },
    };
  }

  if (rawCode.toLowerCase() === 'live') {
    trackSecretCodeUnlock(body, 'live');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'live_mode',
        message: 'تم فتح نظام جَمْر لايف للبث المباشر!',
      },
    };
  }

  if (rawCode.toLowerCase() === 'galaxy') {
    trackSecretCodeUnlock(body, 'galaxy');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'galaxy_mode',
        message: 'تم تفعيل وضع المجرة الفضائي!',
      },
    };
  }

  if (normalizedCode === '2983746501') {
    if (!isDevAdminHost) {
      return {
        status: 400,
        json: { ok: false, error: 'الكود السري غير صحيح أو معطّل.' },
      };
    }
    const token = crypto.randomBytes(32).toString('hex');
    adminTokens.set(token, Date.now() + 12 * 60 * 60 * 1000);
    pushAdminAudit('تم فتح جلسة الأدمن بنجاح من بيئة التطوير.', 'auth');
    scheduleAdminBroadcast('admin_login');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'admin_unlock',
        token,
        message: 'تم تفعيل صلاحيات ومزايا الأدمن بنجاح!',
      },
    };
  }

  if (normalizedCode === 'trophe') {
    const tropheRes = legendsEngine.unlockAndRevealAllForTrophe(body.legendKey);
    trackSecretCodeUnlock({ ...body, legendKey: tropheRes.playerKey }, 'trophe');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'trophe_mode',
        playerKey: tropheRes.playerKey,
        newlyUnlocked: tropheRes.newlyUnlocked,
        totalUnlockedCount: tropheRes.totalUnlockedCount,
        message: 'تم فتح جميع الإنجازات والشارات وكشف طريقة الحصول عليها!',
      },
    };
  }

  if (normalizedCode === 'whj') {
    trackSecretCodeUnlock(body, 'whj');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'whj_mode',
        message: 'تم فتح لعبة وهج (WHJ)!',
      },
    };
  }

  if (normalizedCode === 'alhamdan') {
    trackSecretCodeUnlock(body, 'alhamdan');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'alhamdan_mode',
        message: 'كود سري (alhamdan): تم تفعيل فرصة الإنقاذ الأخيرة للأونلاين فقط!',
      },
    };
  }

  if (normalizedCode === '1010') {
    trackSecretCodeUnlock(body, '1010');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'hacker_mode',
        message: 'تم اختراق النظام... وضع الهكر 1010 مفعّل!',
      },
    };
  }

  if (normalizedCode === 'mouse') {
    trackSecretCodeUnlock(body, 'mouse');
    return {
      status: 200,
      json: {
        ok: true,
        kind: 'mouse_mode',
        message: 'تم تفعيل الماوس البرتقالي الافتراضي لتجربة الذيل!',
      },
    };
  }

  const cheats = dataStore.cheatCodes || [];
  const match = cheats.find(
    (c) => c.enabled && normalizeDigits(c.code.trim()).toUpperCase() === rawCode.toUpperCase()
  );

  if (!match) {
    return { status: 404, json: { ok: false, error: 'الكود السري غير صحيح أو معطّل.' } };
  }

  match.usageCount = (match.usageCount || 0) + 1;
  trackSecretCodeUnlock(body, `custom_${match.id}`);
  persistStore(dataStore);

  const effect = CHEAT_EFFECTS_CATALOG.find((e) => e.id === match.effectId) || {
    id: match.effectId,
    title: match.effectTitle,
    category: 'ميزة سرية',
    description: match.description || 'تم تفعيل الكود السري!',
    badge: '',
  };

  return {
    status: 200,
    json: {
      ok: true,
      kind: 'cheat',
      cheat: match,
      effect,
      message: `تم تفعيل كود «${match.code}»: ${effect.title}!`,
    },
  };
}

function registerUserOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const username = normalizeUsername(body?.username);
  const playerId = sanitizeText(String(body?.playerId || ''), 80);
  const displayName = sanitizeText(String(body?.displayName || 'لاعب جَمْر'), 30) || 'لاعب جَمْر';
  const avatar = sanitizeAvatarPayload(body?.avatar, 'char_01');
  const avatarBg = sanitizeText(String(body?.avatarBg || ''), 32) || undefined;
  const isPlus = Boolean(body?.isPlus);
  const plusGlow =
    body?.plusGlow && typeof body.plusGlow === 'object' ? (body.plusGlow as PlusGlowConfig) : undefined;
  const plusTitle = body?.plusTitle ? sanitizeText(String(body.plusTitle), 40) : undefined;
  const plusFrame = body?.plusFrame ? sanitizeText(String(body.plusFrame), 24) : undefined;
  const plusAnimation = body?.plusAnimation ? sanitizeText(String(body.plusAnimation), 48) : undefined;

  if (username.length < 1 || username.length > 20) {
    return {
      status: 400,
      json: {
        ok: false,
        error: 'يجب أن يكون اليوزر نيم بين 1 و 20 خانة (أحرف إنجليزية وأرقام و _ فقط).',
      },
    };
  }

  const users = (dataStore.users = dataStore.users || {});
  const existing = users[username];
  if (existing && existing.playerId && playerId && existing.playerId !== playerId) {
    return {
      status: 409,
      json: {
        ok: false,
        error: `اليوزر نيم @${username} محجوز ومستخدم لشخص آخر! اختر يوزر نيم غير مكرر.`,
      },
    };
  }

  const record: UserRecord = existing
    ? {
        ...existing,
        playerId: playerId || existing.playerId,
        displayName,
        avatar,
        avatarBg,
        isPlus: isPlus || existing.isPlus,
        plusGlow: plusGlow || existing.plusGlow,
        plusTitle: plusTitle || existing.plusTitle,
        plusFrame: plusFrame || existing.plusFrame,
        plusAnimation: plusAnimation || existing.plusAnimation,
        lastSeen: Date.now(),
      }
    : {
        username,
        playerId: playerId || `u_${Date.now().toString(36)}`,
        displayName,
        avatar,
        avatarBg,
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
        notifications: [],
        dubXp: 0,
        dubTitles: [],
        dubAchievements: [],
        isPlus,
        plusGlow,
        plusTitle,
        plusFrame,
        plusAnimation,
        lastSeen: Date.now(),
      };

  users[username] = record;
  persistStore(dataStore);
  return { status: 200, json: { ok: true, user: record } };
}

function syncPresenceOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const username = normalizeUsername(body?.username);
  if (!username || username.length > 20) return { status: 200, json: { ok: true } };
  const users = (dataStore.users = dataStore.users || {});
  let u = users[username];
  let created = false;
  if (!u) {
    created = true;
    u = {
      username,
      playerId: sanitizeText(String(body?.playerId || `u_${Date.now().toString(36)}`), 80),
      displayName: sanitizeText(String(body?.displayName || username), 30) || username,
      avatar: sanitizeAvatarPayload(body?.avatar, 'char_01'),
      avatarBg: sanitizeText(String(body?.avatarBg || ''), 32) || undefined,
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      notifications: [],
      isPlus: Boolean(body?.isPlus),
      plusAnimation: body?.plusAnimation ? sanitizeText(String(body.plusAnimation), 48) : undefined,
      lastSeen: Date.now(),
    };
    users[username] = u;
  }

  u.lastSeen = Date.now();
  if (created) persistStore(dataStore);
  if (body?.displayName) u.displayName = sanitizeText(String(body.displayName), 30) || u.displayName;
  if (body?.avatar) u.avatar = sanitizeAvatarPayload(body.avatar, u.avatar);
  if (body?.avatarBg) u.avatarBg = sanitizeText(String(body.avatarBg), 32);
  if (body?.playerId) u.playerId = sanitizeText(String(body.playerId), 80);
  if (body?.isPlus !== undefined) u.isPlus = Boolean(body.isPlus);
  if (body?.plusGlow && typeof body.plusGlow === 'object') {
    u.plusGlow = body.plusGlow as PlusGlowConfig;
  }
  if (body?.plusTitle !== undefined) {
    u.plusTitle = sanitizeText(String(body.plusTitle || ''), 40) || undefined;
  }
  if (body?.plusFrame !== undefined) {
    u.plusFrame = sanitizeText(String(body.plusFrame || ''), 24) || undefined;
  }
  if (body?.plusAnimation !== undefined) {
    u.plusAnimation = sanitizeText(String(body.plusAnimation || ''), 48) || undefined;
  }
  if (body?.roomCode !== undefined) {
    const rc = String(body.roomCode || '').trim().toUpperCase();
    u.currentRoomCode = rc && rooms.has(rc) ? rc : null;
    u.currentGameId = rc && rooms.has(rc) ? rooms.get(rc)!.gameId : null;
  }
  return { status: 200, json: { ok: true } };
}

app.post('/api/users/register', (req, res) => {
  const result = registerUserOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.post('/api/users/sync-presence', (req, res) => {
  const result = syncPresenceOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

// ---------------------------------------------------------------------------
// Optional Account Auth (Email + Password, ZERO Emails Sent) & Jamr Plus (1 Year, 2 SAR)
// ---------------------------------------------------------------------------
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const accountTokens = new Map<string, string>(); // token -> normalizedEmail
const tvSessions = new Map<string, TvCastSession>(); // tvCode -> session

function normalizeEmail(raw: unknown): string {
  return String(raw || '').trim().toLowerCase().slice(0, 120);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, origHex] = String(stored || '').split(':');
  if (!salt || !origHex) return false;
  const hashBuf = crypto.scryptSync(password, salt, 64);
  const origBuf = Buffer.from(origHex, 'hex');
  if (hashBuf.length !== origBuf.length) return false;
  return crypto.timingSafeEqual(hashBuf, origBuf);
}

function defaultGlowConfig(): PlusGlowConfig {
  return {
    enabled: true,
    color: '#FBBF24',
    style: 'royal_gold',
    intensity: 'bright',
  };
}

function checkAndNormalizePlus(plus?: JamrPlusStatus): { plus?: JamrPlusStatus; expired: boolean } {
  if (!plus) return { plus: undefined, expired: false };
  if (plus.isActive && plus.expiresAt && Date.now() > plus.expiresAt) {
    return {
      plus: { ...plus, isActive: false },
      expired: true,
    };
  }
  return { plus, expired: false };
}

function toSafeAccount(acc: AccountRecord) {
  const { plus, expired } = checkAndNormalizePlus(acc.plus);
  return {
    id: acc.id,
    email: acc.email,
    displayName: acc.displayName,
    username: acc.username,
    avatar: acc.avatar,
    avatarBg: acc.avatarBg,
    plus,
    plusExpired: expired,
    createdAt: acc.createdAt,
  };
}

function resolveAccountFromToken(authHeader?: string, fallbackToken?: unknown): AccountRecord | null {
  const auth = String(authHeader || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : auth.trim();
  const token = bearer || String(fallbackToken || '');
  const email = accountTokens.get(token);
  if (!email) return null;
  const accounts = (dataStore.accounts = dataStore.accounts || {});
  return accounts[email] || null;
}

function resolveAccountFromReq(req: Request): AccountRecord | null {
  return resolveAccountFromToken(req.headers.authorization, req.body?.accountToken);
}

function registerAccountOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const email = normalizeEmail(body?.email);
  const password = String(body?.password || '');
  const displayName = sanitizeText(String(body?.displayName || 'لاعب جَمْر'), 30) || 'لاعب جَمْر';
  const username = normalizeUsername(body?.username);
  const avatar = body?.avatar ? sanitizeAvatarPayload(body.avatar, 'char_01') : undefined;
  const avatarBg = body?.avatarBg ? sanitizeText(String(body.avatarBg), 32) : undefined;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 400, json: { ok: false, error: 'أدخل بريداً إلكترونياً صحيحاً.' } };
  }
  if (password.length < 4 || password.length > 64) {
    return { status: 400, json: { ok: false, error: 'كلمة السر يجب أن تكون 4 أحرف على الأقل.' } };
  }

  if (bannedEmails.has(email)) {
    return { status: 403, json: { ok: false, error: 'تم حظر هذا البريد الإلكتروني من قبل الإدارة.' } };
  }

  const accounts = (dataStore.accounts = dataStore.accounts || {});
  if (accounts[email]) {
    return { status: 409, json: { ok: false, error: 'هذا البريد مسجّل مسبقاً، اختر تسجيل الدخول لحسابك.' } };
  }

  const clientPlus = body?.plus && typeof body.plus === 'object' ? (body.plus as JamrPlusStatus) : undefined;
  const validClientPlus =
    clientPlus?.isActive && clientPlus.expiresAt && clientPlus.expiresAt > Date.now()
      ? clientPlus
      : undefined;

  const account: AccountRecord = {
    id: `acc_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    email,
    passwordHash: hashPassword(password),
    displayName,
    username: username || undefined,
    avatar,
    avatarBg,
    plus: validClientPlus,
    createdAt: Date.now(),
    lastLoginAt: Date.now(),
  };

  accounts[email] = account;
  if (username && dataStore.users?.[username]) {
    dataStore.users[username].accountEmail = email;
  }
  persistStore(dataStore);

  const token = crypto.randomBytes(28).toString('hex');
  accountTokens.set(token, email);
  return { status: 200, json: { ok: true, token, account: toSafeAccount(account) } };
}

function loginAccountOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const email = normalizeEmail(body?.email);
  const password = String(body?.password || '');
  const accounts = (dataStore.accounts = dataStore.accounts || {});
  const account = accounts[email];

  if (bannedEmails.has(email)) {
    return { status: 403, json: { ok: false, error: 'تم حظر هذا الحساب من قبل الإدارة.' } };
  }
  if (!account || !verifyPassword(password, account.passwordHash)) {
    return { status: 401, json: { ok: false, error: 'البريد الإلكتروني أو كلمة السر غير صحيحة.' } };
  }

  const { plus, expired } = checkAndNormalizePlus(account.plus);
  if (expired && plus) {
    account.plus = plus;
  }
  account.lastLoginAt = Date.now();
  persistStore(dataStore);

  const token = crypto.randomBytes(28).toString('hex');
  accountTokens.set(token, email);
  return { status: 200, json: { ok: true, token, account: toSafeAccount(account), plusExpired: expired } };
}

function getAccountMeOnServer(account: AccountRecord | null): { status: number; json: Record<string, unknown> } {
  if (!account) {
    return { status: 401, json: { ok: false, error: 'غير مسجّل دخول.' } };
  }
  return { status: 200, json: { ok: true, account: toSafeAccount(account) } };
}

function checkoutPlusOnServer(
  account: AccountRecord | null,
  body: Record<string, unknown>
): { status: number; json: Record<string, unknown> } {
  if (!account) {
    return {
      status: 401,
      json: {
        ok: false,
        error: 'يرجى تسجيل الدخول بالإيميل وكلمة السر قبل إتمام الدفع لحفظ اشتراكك لمدة سنة.',
      },
    };
  }

  const paymentMethod = sanitizeText(String(body?.paymentMethod || ''), 32);
  const allowedMethods = new Set([
    'mada',
    'apple_pay',
    'visa',
    'mastercard',
    'stc_pay',
    'google_pay',
    'samsung_pay',
    'paypal',
    'tabby',
    'tamara',
  ]);
  if (!allowedMethods.has(paymentMethod)) {
    return { status: 400, json: { ok: false, error: 'يرجى اختيار طريقة دفع معتمدة.' } };
  }

  const now = Date.now();
  const prevGlow = account.plus?.glow || (body?.glow as PlusGlowConfig | undefined) || defaultGlowConfig();
  const plus: JamrPlusStatus = {
    isActive: true,
    startedAt: now,
    expiresAt: now + ONE_YEAR_MS,
    planLabel: 'جَمْر بلس — سنة كاملة',
    paymentMethod,
    priceSar: 2,
    activatedVia: 'checkout',
    glow: prevGlow,
    profileTitle: account.plus?.profileTitle || 'عضو جَمْر بلس الملكي',
    avatarFrame: account.plus?.avatarFrame || 'gold_crown',
    reactionStyle: account.plus?.reactionStyle || 'confetti',
    soundPack: account.plus?.soundPack || 'royal_brass',
    heroParticles: account.plus?.heroParticles ?? true,
    vipChatBadge: true,
    fastHostBoost: true,
  };

  account.plus = plus;
  if (body?.username) {
    account.username = normalizeUsername(body.username) || account.username;
  }
  if (account.username && dataStore.users?.[account.username]) {
    dataStore.users[account.username].isPlus = true;
    dataStore.users[account.username].plusExpiresAt = plus.expiresAt;
    dataStore.users[account.username].plusGlow = plus.glow;
  }
  persistStore(dataStore);

  return {
    status: 200,
    json: {
      ok: true,
      plus,
      account: toSafeAccount(account),
      message: 'تم تفعيل اشتراك جَمْر بلس بنجاح لمدة سنة كاملة (ريالان سعوديان)!',
    },
  };
}

function freeUnlockPlusOnServer(account: AccountRecord | null): { status: number; json: Record<string, unknown> } {
  const now = Date.now();
  const plus: JamrPlusStatus = {
    isActive: true,
    startedAt: now,
    expiresAt: now + ONE_YEAR_MS,
    planLabel: 'جَمْر بلس — سنة كاملة',
    paymentMethod: 'free_pass',
    priceSar: 0,
    activatedVia: 'hidden_pass',
    glow: account?.plus?.glow || defaultGlowConfig(),
    profileTitle: account?.plus?.profileTitle || 'عضو جَمْر بلس الملكي',
    avatarFrame: account?.plus?.avatarFrame || 'gold_crown',
    reactionStyle: account?.plus?.reactionStyle || 'confetti',
    soundPack: account?.plus?.soundPack || 'royal_brass',
    heroParticles: true,
    vipChatBadge: true,
    fastHostBoost: true,
  };

  if (account) {
    account.plus = plus;
    if (account.username && dataStore.users?.[account.username]) {
      dataStore.users[account.username].isPlus = true;
      dataStore.users[account.username].plusExpiresAt = plus.expiresAt;
      dataStore.users[account.username].plusGlow = plus.glow;
    }
    persistStore(dataStore);
  }

  return { status: 200, json: { ok: true, plus } };
}

function customizePlusOnServer(
  account: AccountRecord | null,
  body: Record<string, unknown>
): { status: number; json: Record<string, unknown> } {
  const glow = body?.glow && typeof body.glow === 'object' ? (body.glow as PlusGlowConfig) : undefined;
  const profileTitle = body?.profileTitle !== undefined ? sanitizeText(String(body.profileTitle), 40) : undefined;
  const avatarFrame = body?.avatarFrame ? sanitizeText(String(body.avatarFrame), 24) : undefined;
  const avatarAnimation = body?.avatarAnimation !== undefined ? sanitizeText(String(body.avatarAnimation), 48) : undefined;
  const reactionStyle = body?.reactionStyle ? sanitizeText(String(body.reactionStyle), 20) : undefined;
  const soundPack = body?.soundPack ? sanitizeText(String(body.soundPack), 20) : undefined;
  const heroParticles = typeof body?.heroParticles === 'boolean' ? body.heroParticles : undefined;

  if (account && account.plus?.isActive) {
    account.plus = {
      ...account.plus,
      glow: glow || account.plus.glow,
      profileTitle: profileTitle !== undefined ? profileTitle : account.plus.profileTitle,
      avatarFrame: (avatarFrame as JamrPlusStatus['avatarFrame']) || account.plus.avatarFrame,
      avatarAnimation: avatarAnimation !== undefined ? avatarAnimation : account.plus.avatarAnimation,
      reactionStyle: (reactionStyle as JamrPlusStatus['reactionStyle']) || account.plus.reactionStyle,
      soundPack: (soundPack as JamrPlusStatus['soundPack']) || account.plus.soundPack,
      heroParticles: heroParticles !== undefined ? heroParticles : account.plus.heroParticles,
    };
    if (account.username && dataStore.users?.[account.username]) {
      dataStore.users[account.username].plusGlow = account.plus.glow;
      dataStore.users[account.username].plusTitle = account.plus.profileTitle;
      dataStore.users[account.username].plusFrame = account.plus.avatarFrame;
      dataStore.users[account.username].plusAnimation = account.plus.avatarAnimation;
    }
    persistStore(dataStore);
  }
  return { status: 200, json: { ok: true, plus: account?.plus || null } };
}

app.post('/api/auth/register', (req, res) => {
  const result = registerAccountOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.post('/api/auth/login', (req, res) => {
  const result = loginAccountOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.get('/api/auth/me', (req, res) => {
  const result = getAccountMeOnServer(resolveAccountFromReq(req));
  return res.status(result.status).json(result.json);
});

app.post('/api/plus/checkout', (req, res) => {
  const result = checkoutPlusOnServer(resolveAccountFromReq(req), (req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.post('/api/plus/free-unlock', (req, res) => {
  const result = freeUnlockPlusOnServer(resolveAccountFromReq(req));
  return res.status(result.status).json(result.json);
});

app.post('/api/plus/customize', (req, res) => {
  const result = customizePlusOnServer(resolveAccountFromReq(req), (req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

// ---------------------------------------------------------------------------
// Smart TV Screen Cast Mode (Login OR Luxury Gold QR -> Scan -> Broadcast Live Room)
// ---------------------------------------------------------------------------
function broadcastTvSession(tvCode: string) {
  const session = tvSessions.get(tvCode);
  if (!session) return;
  const activeRoom = session.roomCode && session.castingActive ? rooms.get(session.roomCode) : undefined;
  const safeRoom = activeRoom ? sanitizeRoomForClient(activeRoom) : null;
  const payload = JSON.stringify({ type: 'tv_state', session, room: safeRoom });
  clients.forEach((meta) => {
    if (meta.watchingTvCode === tvCode && meta.ws.readyState === WebSocket.OPEN) {
      meta.ws.send(payload);
    }
  });
}

function createTvSessionOnServer(account: AccountRecord | null): { status: number; json: Record<string, unknown> } {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tvCode = 'TV';
  for (let i = 0; i < 4; i++) {
    tvCode += chars[Math.floor(Math.random() * chars.length)];
  }
  while (tvSessions.has(tvCode)) {
    tvCode = 'TV' + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  const now = Date.now();
  const session: TvCastSession = {
    tvCode,
    accountEmail: account?.email,
    username: account?.username,
    displayName: account?.displayName,
    roomCode: null,
    castingActive: false,
    createdAt: now,
    updatedAt: now,
  };
  tvSessions.set(tvCode, session);
  return { status: 200, json: { ok: true, session } };
}

function getTvStatusOnServer(rawTvCode: unknown): { status: number; json: Record<string, unknown> } {
  const tvCode = String(rawTvCode || '').trim().toUpperCase();
  const session = tvSessions.get(tvCode);
  if (!session) {
    return { status: 404, json: { ok: false, error: 'جلسة الشاشة غير موجودة أو انتهت.' } };
  }
  const activeRoom = session.roomCode && session.castingActive ? rooms.get(session.roomCode) : undefined;
  return {
    status: 200,
    json: {
      ok: true,
      session,
      room: activeRoom ? sanitizeRoomForClient(activeRoom) : null,
    },
  };
}

function pairTvSessionOnServer(
  account: AccountRecord | null,
  body: Record<string, unknown>
): { status: number; json: Record<string, unknown> } {
  const tvCode = String(body?.tvCode || '').trim().toUpperCase();
  const session = tvSessions.get(tvCode);
  if (!session) {
    return { status: 404, json: { ok: false, error: 'كود شاشة التلفاز غير صالح.' } };
  }
  const roomCode = body?.roomCode ? String(body.roomCode).trim().toUpperCase() : session.roomCode;
  session.accountEmail = account?.email || (body?.email ? normalizeEmail(body.email) : session.accountEmail);
  session.username = normalizeUsername(body?.username) || account?.username || session.username;
  session.displayName = sanitizeText(String(body?.displayName || account?.displayName || ''), 30) || session.displayName;
  session.roomCode = roomCode || null;
  if (body?.startCast !== undefined) {
    session.castingActive = Boolean(body.startCast) && Boolean(session.roomCode);
  }
  session.updatedAt = Date.now();
  tvSessions.set(tvCode, session);
  broadcastTvSession(tvCode);
  return { status: 200, json: { ok: true, session } };
}

function castTvSessionOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const tvCode = String(body?.tvCode || '').trim().toUpperCase();
  const session = tvSessions.get(tvCode);
  if (!session) {
    return { status: 404, json: { ok: false, error: 'لم يتم العثور على جلسة الشاشة.' } };
  }
  const roomCode = body?.roomCode ? String(body.roomCode).trim().toUpperCase() : session.roomCode;
  const active = Boolean(body?.active);
  session.roomCode = roomCode || null;
  session.castingActive = active && Boolean(session.roomCode);
  if (body?.displayName) {
    session.displayName = sanitizeText(String(body.displayName), 30);
  }
  session.updatedAt = Date.now();
  tvSessions.set(tvCode, session);
  broadcastTvSession(tvCode);
  const activeRoom = session.roomCode && session.castingActive ? rooms.get(session.roomCode) : undefined;
  return {
    status: 200,
    json: {
      ok: true,
      session,
      room: activeRoom ? sanitizeRoomForClient(activeRoom) : null,
    },
  };
}

app.post('/api/tv/create', (req, res) => {
  const result = createTvSessionOnServer(resolveAccountFromReq(req));
  return res.status(result.status).json(result.json);
});

app.get('/api/tv/status/:tvCode', (req, res) => {
  const result = getTvStatusOnServer(req.params.tvCode);
  return res.status(result.status).json(result.json);
});

app.post('/api/tv/pair', (req, res) => {
  const result = pairTvSessionOnServer(resolveAccountFromReq(req), (req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.post('/api/tv/cast', (req, res) => {
  const result = castTvSessionOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

// ---------------------------------------------------------------------------
// Standalone & Integrated Admin Portal Usernames, QR Claim & Bridge Sync
// ---------------------------------------------------------------------------
function getEffectiveBridgeKey(): string {
  return String(
    dataStore.bridgeConfig?.bridgeKey || process.env.BRIDGE_KEY || getConfiguredAdminPassword() || '1100321'
  ).trim();
}

function isBridgeOrAdminAuthorized(req: Request): boolean {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const exp = adminTokens.get(token);
  if (token && exp && Date.now() <= exp) return true;

  const keyHeader = String(req.headers['x-jamr-bridge-key'] || req.query.bridgeKey || '').trim();
  if (!keyHeader) return false;
  return keyHeader === getEffectiveBridgeKey() || isMatchingAdminPassword(keyHeader);
}

function requireBridgeOrAdmin(req: Request, res: Response, next: NextFunction) {
  if (!isBridgeOrAdminAuthorized(req)) {
    return res.status(401).json({ ok: false, error: 'مفتاح الربط أو جلسة الإدارة غير صالحة.' });
  }
  return next();
}

function applySnapshotPayload(mode: 'merge' | 'replace', payload: Partial<DataStoreSnapshot>) {
  if (mode === 'replace') {
    dataStore = {
      ...dataStore,
      sections: Array.isArray(payload.sections) ? payload.sections : dataStore.sections,
      topics: Array.isArray(payload.topics) ? payload.topics : dataStore.topics,
      questions: Array.isArray(payload.questions) ? payload.questions : dataStore.questions,
      games: (Array.isArray(payload.games) ? payload.games : dataStore.games).filter((g) => g.id !== 'dub_mic'),
      barrahCategories: Array.isArray(payload.barrahCategories) ? payload.barrahCategories : dataStore.barrahCategories,
      reports: Array.isArray(payload.reports) ? payload.reports : dataStore.reports,
      mimicSounds: Array.isArray(payload.mimicSounds) ? payload.mimicSounds : dataStore.mimicSounds,
      cheatCodes: Array.isArray(payload.cheatCodes) ? payload.cheatCodes : dataStore.cheatCodes,
      reservedUsernames: Array.isArray(payload.reservedUsernames) ? payload.reservedUsernames : dataStore.reservedUsernames,
      users: payload.users && typeof payload.users === 'object' ? payload.users : dataStore.users,
      pendingAdminUsernames:
        payload.pendingAdminUsernames && typeof payload.pendingAdminUsernames === 'object'
          ? payload.pendingAdminUsernames
          : dataStore.pendingAdminUsernames,
    };
  } else {
    dataStore = {
      ...dataStore,
      sections: payload.sections ? reconcileById(dataStore.sections, payload.sections) : dataStore.sections,
      topics: payload.topics ? reconcileById(dataStore.topics, payload.topics) : dataStore.topics,
      questions: payload.questions ? reconcileById(dataStore.questions, payload.questions) : dataStore.questions,
      games: (payload.games ? reconcileById(dataStore.games, payload.games) : dataStore.games).filter((g) => g.id !== 'dub_mic'),
      barrahCategories: payload.barrahCategories
        ? reconcileById(dataStore.barrahCategories, payload.barrahCategories)
        : dataStore.barrahCategories,
      reports: payload.reports ? reconcileById(dataStore.reports, payload.reports) : dataStore.reports,
      mimicSounds: payload.mimicSounds ? reconcileById(dataStore.mimicSounds, payload.mimicSounds) : dataStore.mimicSounds,
      cheatCodes: payload.cheatCodes ? reconcileById(dataStore.cheatCodes || [], payload.cheatCodes) : dataStore.cheatCodes,
      reservedUsernames: payload.reservedUsernames
        ? reconcileById(dataStore.reservedUsernames || [], payload.reservedUsernames)
        : dataStore.reservedUsernames,
      users: { ...(dataStore.users || {}), ...(payload.users || {}) },
      pendingAdminUsernames: {
        ...(dataStore.pendingAdminUsernames || {}),
        ...(payload.pendingAdminUsernames || {}),
      },
    };
  }
  persistStore(dataStore);
  broadcastCatalogUpdate();
}

function redeemAdminQrOrUsername(params: {
  rawUsername?: unknown;
  rawToken?: unknown;
  playerId?: unknown;
  displayName?: unknown;
  avatar?: unknown;
  avatarBg?: unknown;
}): { ok: boolean; error?: string; status?: number; user?: UserRecord; reserved?: ReservedUsernameRecord } {
  const tokenStr = String(params.rawToken || '').trim();
  const rawStr = String(params.rawUsername || '').trim();
  const parsedTokenFromRaw = (() => {
    const m = rawStr.match(/[?&#](?:claim_qr|qr_token|token|qr)=([a-zA-Z0-9._=-]{4,180})/i);
    if (m?.[1]) return m[1];
    if (/^(?:jqr_|qr_)[a-zA-Z0-9_-]{4,80}$/i.test(rawStr)) return rawStr;
    return '';
  })();

  const finalToken = tokenStr || parsedTokenFromRaw;
  const reservedList = (dataStore.reservedUsernames = dataStore.reservedUsernames || []);
  const pending = (dataStore.pendingAdminUsernames = dataStore.pendingAdminUsernames || {});
  const users = (dataStore.users = dataStore.users || {});

  let reservedMatch: ReservedUsernameRecord | undefined;
  if (finalToken) {
    reservedMatch = reservedList.find((r) => r.qrToken && r.qrToken === finalToken);
  }

  const parsedJsonOrBase64Handle = (() => {
    for (const candidate of [rawStr, finalToken]) {
      if (!candidate) continue;
      if (candidate.startsWith('{')) {
        try {
          const obj = JSON.parse(candidate) as Record<string, unknown>;
          const u = normalizeUsername(obj.username || obj.assign_username || obj.handle);
          if (u) return u;
        } catch {
          // ignore
        }
      }
      if (/^[A-Za-z0-9+/=_-]{12,}$/.test(candidate) && !candidate.startsWith('jqr_')) {
        try {
          const decoded = Buffer.from(candidate.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
          if (decoded.trim().startsWith('{')) {
            const obj = JSON.parse(decoded) as Record<string, unknown>;
            const u = normalizeUsername(obj.username || obj.assign_username || obj.handle);
            if (u) return u;
          }
        } catch {
          // ignore
        }
      }
    }
    return '';
  })();

  const parsedHandleFromRaw = (() => {
    const m = rawStr.match(/(?:assign_username|claim_username|admin_user|username|handle|user|u)=([a-zA-Z0-9_]{1,20})/i);
    if (m?.[1]) return normalizeUsername(m[1]);
    if (parsedJsonOrBase64Handle) return parsedJsonOrBase64Handle;
    if (parsedTokenFromRaw) return '';
    return normalizeUsername(rawStr);
  })();

  const resolvedUsername = reservedMatch?.username || parsedHandleFromRaw;
  if (!resolvedUsername || resolvedUsername.length < 1 || resolvedUsername.length > 20) {
    return {
      ok: false,
      status: 400,
      error: finalToken
        ? 'كود/رابط QR الإداري غير صالح أو لم تتم مزامنته من لوحة الإدارة مع الخادم بعد.'
        : 'اليوزر نيم غير صالح (1 إلى 20 حرف/رقم إنجليزي أو _).',
    };
  }

  if (!reservedMatch) {
    reservedMatch = reservedList.find((r) => r.username === resolvedUsername);
  }
  const provisioned = pending[resolvedUsername];
  const playerId = sanitizeText(String(params.playerId || ''), 80) || `u_${Date.now().toString(36)}`;
  const existing = users[resolvedUsername];

  if (existing && existing.playerId && existing.playerId !== playerId && !provisioned && !reservedMatch) {
    return {
      ok: false,
      status: 409,
      error: `اليوزر نيم @${resolvedUsername} محجوز للاعب آخر.`,
    };
  }

  const shouldGrantPlus = Boolean(provisioned?.isPlus || reservedMatch?.allowJamrPlus);
  const record: UserRecord = existing
    ? {
        ...existing,
        playerId,
        displayName: provisioned?.displayName || existing.displayName,
        isPlus: shouldGrantPlus || existing.isPlus,
        lastSeen: Date.now(),
      }
    : {
        username: resolvedUsername,
        playerId,
        displayName: provisioned?.displayName || sanitizeText(String(params.displayName || resolvedUsername), 30),
        avatar: provisioned?.avatar || sanitizeAvatarPayload(params.avatar, 'char_01'),
        avatarBg: provisioned?.avatarBg || sanitizeText(String(params.avatarBg || ''), 32) || undefined,
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
        notifications: [],
        isPlus: shouldGrantPlus,
        lastSeen: Date.now(),
      };

  users[resolvedUsername] = record;
  if (provisioned) {
    provisioned.claimedByPlayerId = playerId;
  }
  if (reservedMatch) {
    reservedMatch.status = 'claimed';
    reservedMatch.claimedByPlayerId = playerId;
    reservedMatch.claimedByDisplayName = record.displayName;
    reservedMatch.claimedVia = finalToken ? 'qr' : 'admin';
    reservedMatch.claimedAt = new Date().toISOString();
  }
  persistStore(dataStore);
  return { ok: true, user: record, reserved: reservedMatch };
}

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  return res.json({
    ok: true,
    users: Object.values(dataStore.users || {}),
    pendingAdminUsernames: Object.values(dataStore.pendingAdminUsernames || {}),
    reservedUsernames: dataStore.reservedUsernames || [],
  });
});

app.post('/api/admin/users/assign', requireAdmin, (req, res) => {
  const username = normalizeUsername(req.body?.username);
  if (!username || username.length < 1 || username.length > 20) {
    return res.status(400).json({ ok: false, error: 'اليوزر نيم غير صالح (1-20 خانة).' });
  }
  const displayName = sanitizeText(String(req.body?.displayName || username), 30) || username;
  const avatar = sanitizeAvatarPayload(req.body?.avatar, 'char_01');
  const avatarBg = sanitizeText(String(req.body?.avatarBg || ''), 32) || undefined;
  const isPlus = Boolean(req.body?.isPlus);

  const pending = (dataStore.pendingAdminUsernames = dataStore.pendingAdminUsernames || {});
  const entry: AdminProvisionedUser = {
    username,
    displayName,
    avatar,
    avatarBg,
    isPlus,
    createdAt: Date.now(),
  };
  pending[username] = entry;

  const list = (dataStore.reservedUsernames = dataStore.reservedUsernames || []);
  let resRec = list.find((r) => r.username === username);
  const qrToken = resRec?.qrToken || `jqr_${crypto.randomBytes(6).toString('hex')}`;
  if (!resRec) {
    resRec = {
      id: `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      username,
      tier: isPlus ? 'vip' : 'standard',
      status: 'reserved',
      allowJamrPlus: isPlus,
      note: displayName,
      qrToken,
      qrExpiresAt: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    list.unshift(resRec);
  } else {
    resRec.qrToken = qrToken;
    resRec.allowJamrPlus = isPlus || resRec.allowJamrPlus;
  }

  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true, provisioned: entry, record: resRec, qrToken });
});

app.get('/api/admin/usernames', requireAdmin, (_req, res) => {
  return res.json({ ok: true, usernames: dataStore.reservedUsernames || [] });
});

app.post('/api/admin/usernames', requireAdmin, (req, res) => {
  const username = normalizeUsername(req.body?.username);
  if (!username || username.length < 1 || username.length > 20) {
    return res.status(400).json({ ok: false, error: 'اليوزر نيم يجب أن يكون بين 1 و 20 خانة بالإنجليزية.' });
  }
  const list = (dataStore.reservedUsernames = dataStore.reservedUsernames || []);
  const dup = list.find((r) => r.username === username);
  if (dup) {
    return res.status(409).json({ ok: false, error: `اليوزر نيم @${username} موجود بالفعل في القائمة.` });
  }
  const allowJamrPlus = req.body?.allowJamrPlus !== undefined ? Boolean(req.body.allowJamrPlus) : true;
  const tier = (['standard', 'vip', 'brand'].includes(String(req.body?.tier)) ? req.body.tier : 'vip') as 'standard' | 'vip' | 'brand';
  const qrToken = `jqr_${crypto.randomBytes(6).toString('hex')}`;
  const rec: ReservedUsernameRecord = {
    id: `rsv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    username,
    tier,
    status: 'reserved',
    allowJamrPlus,
    note: req.body?.note ? sanitizeText(String(req.body.note), 160) : undefined,
    qrToken,
    qrExpiresAt: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  list.unshift(rec);
  const pending = (dataStore.pendingAdminUsernames = dataStore.pendingAdminUsernames || {});
  pending[username] = {
    username,
    displayName: username,
    isPlus: allowJamrPlus,
    createdAt: Date.now(),
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ ok: true, usernameRecord: rec });
});

app.put('/api/admin/usernames/:id', requireAdmin, (req, res) => {
  const list = (dataStore.reservedUsernames = dataStore.reservedUsernames || []);
  const idx = list.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ ok: false, error: 'السجل غير موجود.' });
  const prev = list[idx];
  list[idx] = {
    ...prev,
    tier: req.body?.tier && ['standard', 'vip', 'brand'].includes(req.body.tier) ? req.body.tier : prev.tier,
    allowJamrPlus: req.body?.allowJamrPlus !== undefined ? Boolean(req.body.allowJamrPlus) : prev.allowJamrPlus,
    note: req.body?.note !== undefined ? sanitizeText(String(req.body.note), 160) : prev.note,
    status: req.body?.status === 'reserved' || req.body?.status === 'claimed' ? req.body.status : prev.status,
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true, usernameRecord: list[idx] });
});

app.delete('/api/admin/usernames/:id', requireAdmin, (req, res) => {
  const list = (dataStore.reservedUsernames = dataStore.reservedUsernames || []);
  const target = list.find((r) => r.id === req.params.id);
  dataStore.reservedUsernames = list.filter((r) => r.id !== req.params.id);
  if (target && dataStore.pendingAdminUsernames?.[target.username]) {
    delete dataStore.pendingAdminUsernames[target.username];
  }
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

app.post('/api/admin/usernames/:id/qr', requireAdmin, (req, res) => {
  const list = (dataStore.reservedUsernames = dataStore.reservedUsernames || []);
  const idx = list.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ ok: false, error: 'السجل غير موجود.' });
  const qrToken = `jqr_${crypto.randomBytes(6).toString('hex')}`;
  list[idx] = {
    ...list[idx],
    qrToken,
    qrExpiresAt: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
  };
  persistStore(dataStore);
  return res.json({
    ok: true,
    usernameRecord: list[idx],
    qrToken,
    claimQuery: `?claim_qr=${encodeURIComponent(qrToken)}&assign_username=${encodeURIComponent(list[idx].username)}`,
  });
});

app.get('/api/admin/bridge', requireAdmin, (_req, res) => {
  return res.json({ ok: true, bridgeConfig: dataStore.bridgeConfig || { bridgeKey: getEffectiveBridgeKey() } });
});

app.put('/api/admin/bridge', requireAdmin, (req, res) => {
  dataStore.bridgeConfig = {
    ...(dataStore.bridgeConfig || {}),
    mainGameUrl: req.body?.mainGameUrl !== undefined ? sanitizeText(String(req.body.mainGameUrl), 250) : dataStore.bridgeConfig?.mainGameUrl,
    bridgeKey: req.body?.bridgeKey ? sanitizeText(String(req.body.bridgeKey), 80) : getEffectiveBridgeKey(),
  };
  persistStore(dataStore);
  return res.json({ ok: true, bridgeConfig: dataStore.bridgeConfig });
});

// Bridge Endpoints (used by aledara-jamr.vercel.app & instant API links)
app.get('/api/bridge/status', (_req, res) => {
  return res.json({
    ok: true,
    bridgeReady: true,
    catalogVersion,
    gamesCount: dataStore.games.length,
    cheatCodesCount: (dataStore.cheatCodes || []).length,
    reservedUsernamesCount: (dataStore.reservedUsernames || []).length,
    usersCount: Object.keys(dataStore.users || {}).length,
  });
});

app.post('/api/bridge/sync', requireBridgeOrAdmin, (req, res) => {
  const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
  const payload = (req.body?.data && typeof req.body.data === 'object' ? req.body.data : req.body) as Partial<DataStoreSnapshot>;
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ ok: false, error: 'بيانات المزامنة غير صالحة.' });
  }
  dataStore.bridgeConfig = {
    ...(dataStore.bridgeConfig || {}),
    totalBridgeRequests: (dataStore.bridgeConfig?.totalBridgeRequests || 0) + 1,
  };
  applySnapshotPayload(mode, payload);
  return res.json({ ok: true, catalogVersion, store: dataStore });
});

app.get('/api/bridge/usernames/check', (req, res) => {
  const uname = normalizeUsername(req.query.username);
  if (!uname || uname.length > 20) {
    return res.status(400).json({ ok: false, available: false, error: 'اليوزر نيم غير صالح.' });
  }
  const activeUser = dataStore.users?.[uname];
  const reserved = (dataStore.reservedUsernames || []).find((r) => r.username === uname);
  const available = !activeUser && !reserved;
  return res.json({
    ok: true,
    username: uname,
    available,
    reserved: Boolean(reserved),
    allowJamrPlus: Boolean(reserved?.allowJamrPlus),
    status: reserved?.status || (activeUser ? 'claimed' : 'available'),
  });
});

app.post('/api/bridge/usernames/claim-qr', (req, res) => {
  const result = redeemAdminQrOrUsername({
    rawUsername: req.body?.username,
    rawToken: req.body?.token || req.body?.qrToken || req.body?.claim_qr,
    playerId: req.body?.playerId,
    displayName: req.body?.displayName,
    avatar: req.body?.avatar,
    avatarBg: req.body?.avatarBg,
  });
  if (!result.ok || !result.user) {
    return res.status(result.status || 400).json({ ok: false, error: result.error || 'تعذر تفعيل اليوزر نيم.' });
  }
  return res.json({ ok: true, user: result.user, reserved: result.reserved });
});

app.post('/api/bridge/usernames/claim-plus', (req, res) => {
  const result = redeemAdminQrOrUsername({
    rawUsername: req.body?.username,
    rawToken: req.body?.token || req.body?.qrToken,
    playerId: req.body?.playerId,
    displayName: req.body?.displayName,
    avatar: req.body?.avatar,
    avatarBg: req.body?.avatarBg,
  });
  if (!result.ok || !result.user) {
    return res.status(result.status || 400).json({ ok: false, error: result.error });
  }
  result.user.isPlus = true;
  persistStore(dataStore);
  return res.json({ ok: true, user: result.user });
});

app.post('/api/bridge/plus/purchase', (req, res) => {
  const uname = normalizeUsername(req.body?.username);
  if (uname && dataStore.users?.[uname]) {
    dataStore.users[uname].isPlus = true;
    dataStore.users[uname].plusExpiresAt = Date.now() + ONE_YEAR_MS;
    persistStore(dataStore);
  }
  return res.json({ ok: true });
});

app.post('/api/users/claim-admin-qr', (req, res) => {
  const result = redeemAdminQrOrUsername({
    rawUsername: req.body?.username || req.body?.payload || req.body?.url,
    rawToken: req.body?.token || req.body?.qrToken || req.body?.claim_qr,
    playerId: req.body?.playerId,
    displayName: req.body?.displayName,
    avatar: req.body?.avatar,
    avatarBg: req.body?.avatarBg,
  });
  if (!result.ok || !result.user) {
    return res.status(result.status || 400).json({ ok: false, error: result.error || 'رمز اليوزر نيم غير صالح.' });
  }
  return res.json({ ok: true, user: result.user, reserved: result.reserved });
});

function getFriendsStateOnServer(rawUsername: unknown): { status: number; json: Record<string, unknown> } {
  const username = normalizeUsername(rawUsername);
  if (!username) {
    return { status: 200, json: { ok: true, registered: false, friends: [], incomingRequests: [], outgoingRequests: [], notifications: [] } };
  }
  const users = (dataStore.users = dataStore.users || {});
  const me = users[username];
  if (!me) {
    return { status: 200, json: { ok: true, registered: false, friends: [], incomingRequests: [], outgoingRequests: [], notifications: [] } };
  }

  me.lastSeen = Date.now();
  const now = Date.now();

  const enrich = (handle: string) => {
    const rec = users[handle];
    const activeRoom = rec?.currentRoomCode ? rooms.get(rec.currentRoomCode) : undefined;
    const gameTitle = activeRoom
      ? dataStore.games.find((g) => g.id === activeRoom.gameId)?.title || activeRoom.gameId
      : undefined;
    return {
      username: handle,
      displayName: rec?.displayName || handle,
      avatar: rec?.avatar || 'char_01',
      avatarBg: rec?.avatarBg,
      isPlus: Boolean(rec?.isPlus),
      plusGlow: rec?.plusGlow,
      plusAnimation: rec?.plusAnimation,
      isOnline: Boolean(rec && now - rec.lastSeen < 120_000),
      roomCode: activeRoom ? activeRoom.code : null,
      gameId: activeRoom ? activeRoom.gameId : null,
      gameTitle,
    };
  };

  return {
    status: 200,
    json: {
      ok: true,
      registered: true,
      user: {
        username: me.username,
        displayName: me.displayName,
        avatar: me.avatar,
        avatarBg: me.avatarBg,
        isPlus: me.isPlus,
        plusGlow: me.plusGlow,
        plusAnimation: me.plusAnimation,
        dubXp: me.dubXp || 0,
        dubTitles: me.dubTitles || [],
        dubAchievements: me.dubAchievements || [],
      },
      friends: (me.friends || []).map(enrich),
      incomingRequests: (me.incomingRequests || []).map(enrich),
      outgoingRequests: (me.outgoingRequests || []).map(enrich),
      notifications: me.notifications || [],
    },
  };
}

function requestFriendOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const fromUsername = normalizeUsername(body?.fromUsername);
  const targetUsername = normalizeUsername(body?.targetUsername);
  const users = (dataStore.users = dataStore.users || {});

  if (!fromUsername || fromUsername.length > 20) {
    return { status: 400, json: { ok: false, error: 'أنشئ يوزر نيم خاص بك أولاً في البطاقة أعلاه قبل إضافة الأصدقاء!' } };
  }

  // Seamless auto-hydration if user had a local handle or session reset
  if (!users[fromUsername]) {
    users[fromUsername] = {
      username: fromUsername,
      playerId: sanitizeText(String(body?.fromPlayerId || `u_${Date.now().toString(36)}`), 80),
      displayName: sanitizeText(String(body?.fromDisplayName || fromUsername), 30) || fromUsername,
      avatar: sanitizeAvatarPayload(body?.fromAvatar, 'char_01'),
      avatarBg: sanitizeText(String(body?.fromAvatarBg || ''), 32) || undefined,
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      notifications: [],
      isPlus: Boolean(body?.fromIsPlus),
      plusGlow: body?.fromPlusGlow && typeof body.fromPlusGlow === 'object' ? (body.fromPlusGlow as PlusGlowConfig) : undefined,
      plusAnimation: body?.fromPlusAnimation ? sanitizeText(String(body.fromPlusAnimation), 48) : undefined,
      lastSeen: Date.now(),
    };
  }

  // Also check accounts or claimed/pending reserved usernames for targetUsername
  if (targetUsername && !users[targetUsername]) {
    const matchedAccount = Object.values(dataStore.accounts || {}).find((a) => a.username === targetUsername);
    const matchedPending = dataStore.pendingAdminUsernames?.[targetUsername];
    if (matchedAccount) {
      users[targetUsername] = {
        username: targetUsername,
        playerId: matchedAccount.id,
        displayName: matchedAccount.displayName || targetUsername,
        avatar: matchedAccount.avatar || 'char_01',
        avatarBg: matchedAccount.avatarBg,
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
        notifications: [],
        isPlus: Boolean(matchedAccount.plus?.isActive),
        plusGlow: matchedAccount.plus?.glow,
        plusAnimation: matchedAccount.plus?.avatarAnimation,
        lastSeen: matchedAccount.lastLoginAt || Date.now(),
      };
    } else if (matchedPending) {
      users[targetUsername] = {
        username: targetUsername,
        playerId: matchedPending.claimedByPlayerId || `u_${Date.now().toString(36)}`,
        displayName: matchedPending.displayName || targetUsername,
        avatar: matchedPending.avatar || 'char_01',
        avatarBg: matchedPending.avatarBg,
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
        notifications: [],
        isPlus: Boolean(matchedPending.isPlus),
        lastSeen: matchedPending.createdAt || Date.now(),
      };
    }
  }

  if (!targetUsername || !users[targetUsername]) {
    return { status: 404, json: { ok: false, error: `لم يتم العثور على لاعب باليوزر نيم @${targetUsername || '؟'}. تأكد من كتابته أو اطلب من صديقك فتح صفحة الأصدقاء وتفعيل يوزر نيمه.` } };
  }
  if (fromUsername === targetUsername) {
    return { status: 400, json: { ok: false, error: 'لا يمكنك إضافة نفسك كصديق!' } };
  }

  const me = users[fromUsername];
  const target = users[targetUsername];

  if (me.friends.includes(targetUsername)) {
    return { status: 400, json: { ok: false, error: `@${targetUsername} موجود بالفعل في قائمة أصدقائك.` } };
  }

  // Mutual auto-accept: if target already sent an incoming request to me, accept immediately into friends list!
  if (me.incomingRequests.includes(targetUsername) || target.outgoingRequests.includes(fromUsername)) {
    me.incomingRequests = me.incomingRequests.filter((u) => u !== targetUsername);
    target.outgoingRequests = target.outgoingRequests.filter((u) => u !== fromUsername);
    if (!me.friends.includes(targetUsername)) me.friends.unshift(targetUsername);
    if (!target.friends.includes(fromUsername)) target.friends.unshift(fromUsername);
    pushUserNotification(targetUsername, {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'friend_request',
      title: 'تمت الصداقة بينكم تلقائياً',
      body: `أصبح ${me.displayName} (@${me.username}) صديقك الآن في منصة جَمْر!`,
      fromUsername: me.username,
      fromDisplayName: me.displayName,
      fromAvatar: me.avatar,
      fromAvatarBg: me.avatarBg,
      read: false,
      createdAt: Date.now(),
    });
    persistStore(dataStore);
    return {
      status: 200,
      json: {
        ok: true,
        acceptedDirectly: true,
        message: `تم قبول الصداقة مع @${targetUsername} وإضافته فوراً!`,
      },
    };
  }

  if (!target.incomingRequests.includes(fromUsername)) {
    target.incomingRequests.unshift(fromUsername);
  }
  if (!me.outgoingRequests.includes(targetUsername)) {
    me.outgoingRequests.unshift(targetUsername);
  }

  pushUserNotification(targetUsername, {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'friend_request',
    title: 'طلب صداقة جديد',
    body: `أرسل لك ${me.displayName} (@${me.username}) طلب صداقة في منصة جَمْر`,
    fromUsername: me.username,
    fromDisplayName: me.displayName,
    fromAvatar: me.avatar,
    fromAvatarBg: me.avatarBg,
    read: false,
    createdAt: Date.now(),
  });

  persistStore(dataStore);
  return { status: 200, json: { ok: true, message: `تم إرسال طلب الصداقة إلى @${targetUsername}` } };
}

function respondFriendOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const username = normalizeUsername(body?.username);
  const fromUsername = normalizeUsername(body?.fromUsername);
  const accept = Boolean(body?.accept);
  const users = (dataStore.users = dataStore.users || {});

  if (!username) {
    return { status: 400, json: { ok: false, error: 'يجب إنشاء يوزر نيم خاص بك أولاً لقبول طلبات الصداقة!' } };
  }
  if (!users[username]) {
    users[username] = {
      username,
      playerId: `u_${Date.now().toString(36)}`,
      displayName: username,
      avatar: 'char_01',
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      notifications: [],
      lastSeen: Date.now(),
    };
  }
  const me = users[username];
  const sender = users[fromUsername];

  me.incomingRequests = me.incomingRequests.filter((u) => u !== fromUsername);
  if (sender) {
    sender.outgoingRequests = sender.outgoingRequests.filter((u) => u !== username);
  }

  if (accept && sender) {
    if (!me.friends.includes(fromUsername)) me.friends.unshift(fromUsername);
    if (!sender.friends.includes(username)) sender.friends.unshift(username);
    pushUserNotification(fromUsername, {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'friend_request',
      title: 'تم قبول طلب الصداقة',
      body: `قبل ${me.displayName} (@${me.username}) طلب صداقتك! يمكنكم الآن اللعب ودعوة بعضكم مباشرة.`,
      fromUsername: me.username,
      fromDisplayName: me.displayName,
      fromAvatar: me.avatar,
      fromAvatarBg: me.avatarBg,
      read: false,
      createdAt: Date.now(),
    });
  }

  persistStore(dataStore);
  return { status: 200, json: { ok: true } };
}

function inviteFriendRoomOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const fromUsername = normalizeUsername(body?.fromUsername);
  const targetUsername = normalizeUsername(body?.targetUsername);
  const roomCode = String(body?.roomCode || '').trim().toUpperCase();
  const users = (dataStore.users = dataStore.users || {});
  const me = users[fromUsername];
  const target = users[targetUsername];
  const room = rooms.get(roomCode);

  if (!me || !target) {
    return { status: 404, json: { ok: false, error: 'تعذر العثور على اللاعب المستهدف.' } };
  }
  if (!room) {
    return { status: 404, json: { ok: false, error: 'الغرفة غير نشطة حالياً.' } };
  }
  const gameTitle = dataStore.games.find((g) => g.id === room.gameId)?.title || 'غرفة جَمْر';

  pushUserNotification(targetUsername, {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'room_invite',
    title: `دعوة للعب ${gameTitle}`,
    body: `يدعوك ${me.displayName} (@${me.username}) للانضمام إلى غرفته (${room.code}) الآن!`,
    fromUsername: me.username,
    fromDisplayName: me.displayName,
    fromAvatar: me.avatar,
    fromAvatarBg: me.avatarBg,
    roomCode: room.code,
    gameId: room.gameId,
    gameTitle,
    read: false,
    createdAt: Date.now(),
  });

  persistStore(dataStore);
  return { status: 200, json: { ok: true, message: `تم إرسال دعوة الغرفة إلى @${targetUsername}` } };
}

function markNotificationsReadOnServer(body: Record<string, unknown>): { status: number; json: Record<string, unknown> } {
  const username = normalizeUsername(body?.username);
  const notificationId = body?.notificationId ? String(body.notificationId) : null;
  const users = (dataStore.users = dataStore.users || {});
  const me = users[username];
  if (!me) return { status: 200, json: { ok: true } };
  me.notifications = (me.notifications || []).map((n) =>
    !notificationId || n.id === notificationId ? { ...n, read: true } : n
  );
  persistStore(dataStore);
  return { status: 200, json: { ok: true } };
}

app.get('/api/friends/state', (req, res) => {
  const result = getFriendsStateOnServer(req.query.username);
  return res.status(result.status).json(result.json);
});

app.post('/api/friends/request', (req, res) => {
  const result = requestFriendOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.post('/api/friends/respond', (req, res) => {
  const result = respondFriendOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.post('/api/friends/invite-room', (req, res) => {
  const result = inviteFriendRoomOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

app.post('/api/notifications/read', (req, res) => {
  const result = markNotificationsReadOnServer((req.body || {}) as Record<string, unknown>);
  return res.status(result.status).json(result.json);
});

// ---------------------------------------------------------------------------
// Admin Authentication & Protected Endpoints
// ---------------------------------------------------------------------------
app.post('/api/admin/login', (req, res) => {
  if (!isRequestFromDevAdminHost(req)) {
    return res.status(401).json({ error: 'كلمة المرور غير صحيحة.' });
  }
  const ip = getClientIp(req);
  const now = Date.now();
  const failRecord = failedLoginMap.get(ip);

  if (failRecord && failRecord.lockedUntil > now) {
    const remainingSec = Math.ceil((failRecord.lockedUntil - now) / 1000);
    return res.status(429).json({
      error: `تم قفل محاولات الدخول مؤقتاً بسبب كثرة الأخطاء. يرجى الانتظار ${remainingSec} ثانية.`,
    });
  }

  const submitted = normalizeDigits(String(req.body?.password || '').trim());

  if (!submitted || !isMatchingAdminPassword(submitted)) {
    const nextAttempts = (failRecord?.attempts || 0) + 1;
    if (nextAttempts >= 10) {
      failedLoginMap.set(ip, { attempts: nextAttempts, lockedUntil: now + 5 * 60_000 });
      return res.status(429).json({
        error: 'تم تجاوز 10 محاولات خاطئة. تم إيقاف الدخول لمدة 5 دقائق.',
      });
    }
    failedLoginMap.set(ip, { attempts: nextAttempts, lockedUntil: 0 });
    return res.status(401).json({
      error: 'كلمة المرور غير صحيحة.',
      attemptsRemaining: 10 - nextAttempts,
    });
  }

  // Clear lock on valid login
  failedLoginMap.delete(ip);
  const token = crypto.randomBytes(32).toString('hex');
  adminTokens.set(token, now + 12 * 60 * 60 * 1000);
  return res.json({ ok: true, token });
});

app.get('/api/admin/data', requireAdmin, (_req, res) => {
  res.json(dataStore);
});

app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const liveRooms = Array.from(rooms.values()).map((r) => ({
    code: r.code,
    gameId: r.gameId,
    status: r.status,
    playersCount: r.players.length,
    maxPlayers: r.maxPlayers,
    isJudgeRoom: Boolean(r.isJudgeRoom),
    createdAt: r.createdAt,
  }));
  res.json({
    liveRooms,
    totals: {
      rooms: liveRooms.length,
      playersOnline: liveRooms.reduce((acc, r) => acc + r.playersCount, 0),
      games: dataStore.games.length,
      topics: dataStore.topics.length,
      questions: dataStore.questions.length,
      reportsNew: dataStore.reports.filter((r) => r.status === 'new').length,
      mimicSounds: dataStore.mimicSounds.length,
    },
  });
});

// Games CRUD
app.post('/api/admin/games', requireAdmin, (req, res) => {
  const body = req.body as Partial<GameConfig>;
  const title = sanitizeText(String(body.title || ''), 100);
  if (!title) return res.status(400).json({ error: 'اسم اللعبة مطلوب.' });
  const id = sanitizeText(String(body.id || `custom_${Date.now().toString(36)}`), 60);
  const game: GameConfig = {
    id,
    title,
    subtitle: sanitizeText(String(body.subtitle || 'لعبة جماعية جديدة'), 160),
    description: sanitizeText(String(body.description || ''), 500),
    icon: sanitizeText(String(body.icon || '🎮'), 16),
    imageUrl: body.imageUrl,
    category: sanitizeText(String(body.category || 'مخصصة'), 60),
    minPlayers: Number(body.minPlayers) || 2,
    maxPlayers: Number(body.maxPlayers) || 12,
    duration: sanitizeText(String(body.duration || '15 دقيقة'), 40),
    difficulty: sanitizeText(String(body.difficulty || 'متوسطة'), 30),
    tags: Array.isArray(body.tags) ? body.tags.map((t) => sanitizeText(String(t), 40)) : ['جديد'],
    supportsOffline: body.supportsOffline !== false,
    supportsOnline: Boolean(body.supportsOnline),
    isActive: body.isActive !== false,
    underMaintenance: Boolean(body.underMaintenance),
    maintenanceNote: body.maintenanceNote ? sanitizeText(String(body.maintenanceNote), 300) : undefined,
    bgGradient: String(body.bgGradient || 'from-orange-600/30 via-amber-500/20 to-rose-600/25'),
    accentColor: String(body.accentColor || '#F97316'),
    rules: Array.isArray(body.rules) ? body.rules.map((r) => sanitizeText(String(r), 260)) : [],
    specialMechanic: body.specialMechanic ? sanitizeText(String(body.specialMechanic), 200) : undefined,
    isCustom: true,
  };
  dataStore.games.push(game);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ game });
});

app.put('/api/admin/games/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const idx = dataStore.games.findIndex((g) => g.id === id);
  if (idx === -1) return res.status(404).json({ error: 'اللعبة غير موجودة.' });
  const prev = dataStore.games[idx];
  const body = req.body as Partial<GameConfig>;
  const updated: GameConfig = {
    ...prev,
    ...body,
    id: prev.id,
    title: body.title !== undefined ? sanitizeText(String(body.title), 100) : prev.title,
    subtitle: body.subtitle !== undefined ? sanitizeText(String(body.subtitle), 180) : prev.subtitle,
    description: body.description !== undefined ? sanitizeText(String(body.description), 600) : prev.description,
    maintenanceNote: body.maintenanceNote !== undefined ? sanitizeText(String(body.maintenanceNote), 300) : prev.maintenanceNote,
    isMostPlayed: undefined,
  };
  dataStore.games[idx] = updated;
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ game: updated });
});

app.put('/api/admin/games/:id/image', requireAdmin, (req, res) => {
  const { id } = req.params;
  const idx = dataStore.games.findIndex((g) => g.id === id);
  if (idx === -1) return res.status(404).json({ error: 'اللعبة غير موجودة.' });
  const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : '';
  dataStore.games[idx] = { ...dataStore.games[idx], imageUrl: imageUrl || undefined };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ game: dataStore.games[idx] });
});

app.delete('/api/admin/games/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  dataStore.games = dataStore.games.filter((g) => g.id !== id);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

app.post('/api/admin/games/reset', requireAdmin, (_req, res) => {
  dataStore.games = DEFAULT_GAMES.map((g) => ({ ...g }));
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ games: dataStore.games });
});

// Sections CRUD
app.post('/api/admin/sections', requireAdmin, (req, res) => {
  const name = sanitizeText(String(req.body?.name || ''), 80);
  if (!name) return res.status(400).json({ error: 'اسم القسم مطلوب.' });
  const section: Section = {
    id: sanitizeText(String(req.body?.id || `sec_${Date.now().toString(36)}`), 50),
    name,
    icon: sanitizeText(String(req.body?.icon || ''), 16),
    description: sanitizeText(String(req.body?.description || ''), 200),
  };
  dataStore.sections.push(section);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ section });
});

app.put('/api/admin/sections/:id', requireAdmin, (req, res) => {
  const idx = dataStore.sections.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'القسم غير موجود.' });
  dataStore.sections[idx] = {
    ...dataStore.sections[idx],
    name: req.body?.name ? sanitizeText(String(req.body.name), 80) : dataStore.sections[idx].name,
    icon: req.body?.icon ? sanitizeText(String(req.body.icon), 16) : dataStore.sections[idx].icon,
    description: req.body?.description !== undefined ? sanitizeText(String(req.body.description), 200) : dataStore.sections[idx].description,
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ section: dataStore.sections[idx] });
});

app.delete('/api/admin/sections/:id', requireAdmin, (req, res) => {
  dataStore.sections = dataStore.sections.filter((s) => s.id !== req.params.id);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

// Topics CRUD & Custom Image
app.post('/api/admin/topics', requireAdmin, (req, res) => {
  const name = sanitizeText(String(req.body?.name || ''), 100);
  if (!name) return res.status(400).json({ error: 'اسم الموضوع مطلوب.' });
  const topic: Topic = {
    id: sanitizeText(String(req.body?.id || `top_${Date.now().toString(36)}`), 60),
    name,
    category: sanitizeText(String(req.body?.category || 'ثقافة وعامة'), 80),
    sectionId: sanitizeText(String(req.body?.sectionId || 'sec_culture'), 60),
    icon: sanitizeText(String(req.body?.icon || ''), 16),
    description: sanitizeText(String(req.body?.description || ''), 250),
    customImage: typeof req.body?.customImage === 'string' ? req.body.customImage : undefined,
  };
  dataStore.topics.push(topic);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ topic });
});

app.put('/api/admin/topics/:id', requireAdmin, (req, res) => {
  const idx = dataStore.topics.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'الموضوع غير موجود.' });
  const prev = dataStore.topics[idx];
  dataStore.topics[idx] = {
    ...prev,
    name: req.body?.name !== undefined ? sanitizeText(String(req.body.name), 100) : prev.name,
    category: req.body?.category !== undefined ? sanitizeText(String(req.body.category), 80) : prev.category,
    icon: req.body?.icon !== undefined ? sanitizeText(String(req.body.icon), 16) : prev.icon,
    description: req.body?.description !== undefined ? sanitizeText(String(req.body.description), 250) : prev.description,
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ topic: dataStore.topics[idx] });
});

app.put('/api/admin/topics/:id/image', requireAdmin, (req, res) => {
  const idx = dataStore.topics.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'الموضوع غير موجود.' });
  const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : '';
  dataStore.topics[idx] = {
    ...dataStore.topics[idx],
    customImage: imageUrl || undefined,
    coverImage: imageUrl || undefined,
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ topic: dataStore.topics[idx] });
});

app.delete('/api/admin/topics/:id', requireAdmin, (req, res) => {
  dataStore.topics = dataStore.topics.filter((t) => t.id !== req.params.id);
  dataStore.questions = dataStore.questions.filter((q) => q.topicId !== req.params.id);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

// Questions CRUD
app.post('/api/admin/questions', requireAdmin, (req, res) => {
  const questionText = sanitizeText(String(req.body?.question || ''), 400);
  const answerText = sanitizeText(String(req.body?.answer || ''), 300);
  const topicId = sanitizeText(String(req.body?.topicId || ''), 60);
  if (!questionText || !answerText || !topicId) {
    return res.status(400).json({ error: 'السؤال والإجابة والموضوع مطلوبة.' });
  }
  const q: Question = {
    id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    topicId,
    points: ([200, 400, 600].includes(Number(req.body?.points)) ? Number(req.body.points) : 200) as 200 | 400 | 600,
    question: questionText,
    answer: answerText,
    hint: req.body?.hint ? sanitizeText(String(req.body.hint), 200) : undefined,
    explanation: req.body?.explanation ? sanitizeText(String(req.body.explanation), 300) : undefined,
    image: typeof req.body?.image === 'string' && req.body.image.trim() ? req.body.image.trim() : undefined,
    video: typeof req.body?.video === 'string' && req.body.video.trim() ? req.body.video.trim() : undefined,
  };
  dataStore.questions.unshift(q);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ question: q });
});

app.put('/api/admin/questions/:id', requireAdmin, (req, res) => {
  const idx = dataStore.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'السؤال غير موجود.' });
  const prev = dataStore.questions[idx];
  dataStore.questions[idx] = {
    ...prev,
    points: req.body?.points ? Number(req.body.points) : prev.points,
    question: req.body?.question !== undefined ? sanitizeText(String(req.body.question), 400) : prev.question,
    answer: req.body?.answer !== undefined ? sanitizeText(String(req.body.answer), 300) : prev.answer,
    hint: req.body?.hint !== undefined ? sanitizeText(String(req.body.hint), 200) : prev.hint,
    explanation: req.body?.explanation !== undefined ? sanitizeText(String(req.body.explanation), 300) : prev.explanation,
    image: req.body?.image !== undefined ? (String(req.body.image).trim() || undefined) : prev.image,
    video: req.body?.video !== undefined ? (String(req.body.video).trim() || undefined) : prev.video,
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ question: dataStore.questions[idx] });
});

app.delete('/api/admin/questions/:id', requireAdmin, (req, res) => {
  dataStore.questions = dataStore.questions.filter((q) => q.id !== req.params.id);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

// Barrah Salfa Categories CRUD
app.post('/api/admin/barrah/categories', requireAdmin, (req, res) => {
  const name = sanitizeText(String(req.body?.name || ''), 80);
  if (!name) return res.status(400).json({ error: 'اسم القسم مطلوب.' });
  const words = Array.isArray(req.body?.words)
    ? req.body.words.map((w: unknown) => sanitizeText(String(w), 60)).filter(Boolean)
    : [];
  const cat: BarrahCategory = {
    id: sanitizeText(String(req.body?.id || `cat_${Date.now().toString(36)}`), 60),
    name,
    icon: sanitizeText(String(req.body?.icon || ''), 16),
    description: sanitizeText(String(req.body?.description || ''), 200),
    words,
  };
  dataStore.barrahCategories.push(cat);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ category: cat });
});

app.put('/api/admin/barrah/categories/:id', requireAdmin, (req, res) => {
  const idx = dataStore.barrahCategories.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'القسم غير موجود.' });
  const prev = dataStore.barrahCategories[idx];
  const words = Array.isArray(req.body?.words)
    ? req.body.words.map((w: unknown) => sanitizeText(String(w), 60)).filter(Boolean)
    : prev.words;
  dataStore.barrahCategories[idx] = {
    ...prev,
    name: req.body?.name ? sanitizeText(String(req.body.name), 80) : prev.name,
    icon: req.body?.icon ? sanitizeText(String(req.body.icon), 16) : prev.icon,
    description: req.body?.description !== undefined ? sanitizeText(String(req.body.description), 200) : prev.description,
    words,
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ category: dataStore.barrahCategories[idx] });
});

app.delete('/api/admin/barrah/categories/:id', requireAdmin, (req, res) => {
  dataStore.barrahCategories = dataStore.barrahCategories.filter((c) => c.id !== req.params.id);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

// Sound Mimic Bank CRUD
app.get('/api/admin/mimic/sounds', requireAdmin, (_req, res) => {
  res.json({ sounds: dataStore.mimicSounds });
});

app.post('/api/admin/mimic/sounds', requireAdmin, (req, res) => {
  const title = sanitizeText(String(req.body?.title || ''), 100);
  if (!title) return res.status(400).json({ error: 'عنوان المقطع الصوتي مطلوب.' });
  const sound: MimicSound = {
    id: `snd_${Date.now().toString(36)}`,
    title,
    category: sanitizeText(String(req.body?.category || 'مؤثرات'), 60),
    audioDataUrl: typeof req.body?.audioDataUrl === 'string' ? req.body.audioDataUrl : undefined,
    durationSec: Number(req.body?.durationSec) || undefined,
    hint: req.body?.hint ? sanitizeText(String(req.body.hint), 180) : undefined,
  };
  dataStore.mimicSounds.unshift(sound);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ sound });
});

app.put('/api/admin/mimic/sounds/:id', requireAdmin, (req, res) => {
  const idx = dataStore.mimicSounds.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'المقطع غير موجود.' });
  const prev = dataStore.mimicSounds[idx];
  dataStore.mimicSounds[idx] = {
    ...prev,
    title: req.body?.title ? sanitizeText(String(req.body.title), 100) : prev.title,
    category: req.body?.category ? sanitizeText(String(req.body.category), 60) : prev.category,
    hint: req.body?.hint !== undefined ? sanitizeText(String(req.body.hint), 180) : prev.hint,
    audioDataUrl: typeof req.body?.audioDataUrl === 'string' ? req.body.audioDataUrl : prev.audioDataUrl,
  };
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ sound: dataStore.mimicSounds[idx] });
});

app.delete('/api/admin/mimic/sounds/:id', requireAdmin, (req, res) => {
  dataStore.mimicSounds = dataStore.mimicSounds.filter((s) => s.id !== req.params.id);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

// Cheat Codes Admin CRUD (100 Effect Types)
app.get('/api/admin/cheats', requireAdmin, (_req, res) => {
  res.json({ cheatCodes: dataStore.cheatCodes || [] });
});

app.post('/api/admin/cheats', requireAdmin, (req, res) => {
  const code = sanitizeText(String(req.body?.code || '').trim().toUpperCase(), 32);
  const effectId = Math.max(1, Math.min(100, Number(req.body?.effectId) || 1));
  if (!code || code.length < 2) {
    return res.status(400).json({ error: 'أدخل رمز الكود (أحرف أو أرقام - خانتان على الأقل).' });
  }
  const effectDef = CHEAT_EFFECTS_CATALOG.find((e) => e.id === effectId) || CHEAT_EFFECTS_CATALOG[0];
  const cheat: CheatCodeConfig = {
    id: `cht_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    code,
    effectId,
    effectTitle: effectDef.title,
    description: sanitizeText(String(req.body?.description || effectDef.description), 200),
    enabled: req.body?.enabled !== false,
    usageCount: 0,
    createdAt: new Date().toISOString(),
  };
  dataStore.cheatCodes = [cheat, ...(dataStore.cheatCodes || [])];
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.status(201).json({ cheat });
});

app.put('/api/admin/cheats/:id', requireAdmin, (req, res) => {
  const cheats = dataStore.cheatCodes || [];
  const idx = cheats.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'الكود غير موجود.' });
  const prev = cheats[idx];
  const effectId = req.body?.effectId ? Math.max(1, Math.min(100, Number(req.body.effectId))) : prev.effectId;
  const effectDef = CHEAT_EFFECTS_CATALOG.find((e) => e.id === effectId);
  cheats[idx] = {
    ...prev,
    code: req.body?.code ? sanitizeText(String(req.body.code).trim().toUpperCase(), 32) : prev.code,
    effectId,
    effectTitle: effectDef ? effectDef.title : prev.effectTitle,
    enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : prev.enabled,
    description: req.body?.description !== undefined ? sanitizeText(String(req.body.description), 200) : prev.description,
  };
  dataStore.cheatCodes = cheats;
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ cheat: cheats[idx] });
});

app.delete('/api/admin/cheats/:id', requireAdmin, (req, res) => {
  dataStore.cheatCodes = (dataStore.cheatCodes || []).filter((c) => c.id !== req.params.id);
  persistStore(dataStore);
  broadcastCatalogUpdate();
  return res.json({ ok: true });
});

// Bug Reports Admin
app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  res.json({ reports: dataStore.reports });
});

app.put('/api/admin/reports/:id', requireAdmin, (req, res) => {
  const idx = dataStore.reports.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'البلاغ غير موجود.' });
  const status = req.body?.status;
  if (['new', 'investigating', 'resolved'].includes(status)) {
    dataStore.reports[idx] = { ...dataStore.reports[idx], status };
    if (status === 'resolved') {
      notifyReportResolved(dataStore.reports[idx]);
    }
    persistStore(dataStore);
    scheduleAdminBroadcast('report_updated');
  }
  return res.json({ report: dataStore.reports[idx] });
});

app.delete('/api/admin/reports/:id', requireAdmin, (req, res) => {
  dataStore.reports = dataStore.reports.filter((r) => r.id !== req.params.id);
  persistStore(dataStore);
  scheduleAdminBroadcast('report_deleted');
  return res.json({ ok: true });
});

// Super Admin Live Snapshot, Accounts CRUD & Unified Action Endpoint
app.get('/api/admin/snapshot', requireAdmin, (_req, res) => {
  return res.json({ ok: true, snapshot: buildAdminSnapshot() });
});

app.delete('/api/admin/accounts/:email', requireAdmin, (req, res) => {
  const email = normalizeEmail(decodeURIComponent(req.params.email || ''));
  const result = executeSuperAdminAction({ action: 'account_delete', email });
  return res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/admin/action', requireAdmin, (req, res) => {
  const result = executeSuperAdminAction((req.body || {}) as Record<string, unknown>);
  return res.status(result.ok ? 200 : 400).json(result);
});

// ---------------------------------------------------------------------------
// JAMR LEGENDS (أساطير جمر) — Public & Player Endpoints
// ---------------------------------------------------------------------------
app.get('/api/legends/leaderboard', (req, res) => {
  const rawCat = String(req.query.category || 'overall') as LeaderboardCategory;
  const allowedCats: LeaderboardCategory[] = ['overall', 'wins', 'matches', 'rarest', 'weekly', 'monthly'];
  const category: LeaderboardCategory = allowedCats.includes(rawCat) ? rawCat : 'overall';
  const limit = Number(req.query.limit) || 50;
  return res.json(legendsEngine.buildLeaderboard(category, limit));
});

app.get('/api/legends/catalog', (req, res) => {
  const viewerKey = resolveCallerLegendKey(req);
  return res.json(legendsEngine.buildCatalogResponse(viewerKey || undefined));
});

app.get('/api/legends/me', (req, res) => {
  const key = resolveCallerLegendKey(req);
  if (!key) {
    return res.json({ ...legendsEngine.buildCatalogResponse(), profile: null });
  }
  const prof = legendsEngine.buildProfileResponse(key, key);
  return res.json(prof || { ...legendsEngine.buildCatalogResponse(), profile: null });
});

app.get('/api/legends/profile/:playerKey', (req, res) => {
  const targetKey = sanitizeLegendKey(decodeURIComponent(req.params.playerKey || ''));
  if (!targetKey) return res.status(400).json({ ok: false, error: 'معرّف اللاعب غير صالح.' });
  const viewerKey = resolveCallerLegendKey(req);
  const prof = legendsEngine.buildProfileResponse(targetKey, viewerKey || undefined);
  if (!prof) return res.status(404).json({ ok: false, error: 'ملف اللاعب غير موجود.' });
  return res.json(prof);
});

app.post('/api/legends/register-identity', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const acc = resolveAccountFromReq(req);
  const result = legendsEngine.registerIdentity({
    legendKey: body.legendKey || req.headers['x-legend-key'],
    displayName: body.displayName || acc?.displayName,
    avatar: body.avatar || acc?.avatar,
    avatarBg: body.avatarBg || acc?.avatarBg,
    isPlus: body.isPlus ?? acc?.plus?.isActive,
    accountEmail: acc?.email,
  });
  return res.json(result);
});

app.post('/api/legends/equip', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const key = resolveCallerLegendKey(req, body);
  if (!key) return res.status(400).json({ ok: false, error: 'يرجى تسجيل ملفك أولاً.' });
  const result = legendsEngine.equipForPlayer({
    playerKey: key,
    equippedTitle: body.equippedTitle === null ? null : typeof body.equippedTitle === 'string' ? body.equippedTitle : undefined,
    favoriteBadgeId: body.favoriteBadgeId === null ? null : typeof body.favoriteBadgeId === 'string' ? body.favoriteBadgeId : undefined,
  });
  if (!result.ok) return res.status(400).json(result);
  // Immediately update active rooms where this player is sitting
  const dec = legendsEngine.getRoomPlayerDecoration(key);
  if (dec) {
    rooms.forEach((rm, code) => {
      if (rm.players.some((p) => p.legendKey === key)) {
        rm.players = rm.players.map((p) =>
          p.legendKey === key
            ? {
                ...p,
                equippedTitle: dec.equippedTitle,
                favoriteBadgeId: dec.favoriteBadgeId,
                favoriteBadgeName: dec.favoriteBadgeName,
                favoriteBadgeRarity: dec.favoriteBadgeRarity,
                favoriteBadgeIconKey: dec.favoriteBadgeIconKey,
              }
            : p
        );
        rooms.set(code, rm);
        broadcastRoom(code);
      }
    });
  }
  return res.json(result);
});

app.post('/api/legends/ack-unlocks', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const key = resolveCallerLegendKey(req, body);
  if (!key) return res.json({ ok: true });
  return res.json(legendsEngine.ackUnlocks(key));
});

app.get('/api/legends/notifications', (req, res) => {
  const key = resolveCallerLegendKey(req);
  if (!key) return res.json({ ok: true, notifications: [] });
  const list = dataStore.legendNotifications?.[key] || [];
  return res.json({ ok: true, notifications: list });
});

app.post('/api/legends/notifications/read', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const key = resolveCallerLegendKey(req, body);
  if (key && dataStore.legendNotifications?.[key]) {
    dataStore.legendNotifications[key] = dataStore.legendNotifications[key].map((n) => ({ ...n, read: true }));
    persistStore(dataStore);
  }
  return res.json({ ok: true });
});

// Admin Badge Management Endpoints (strictly requireAdmin + Dev Host)
app.get('/api/admin/legends/badges', requireAdmin, (_req, res) => {
  return res.json(legendsEngine.buildAdminLegendsSnapshot());
});

app.get('/api/admin/legends/logs', requireAdmin, (_req, res) => {
  const snap = legendsEngine.buildAdminLegendsSnapshot();
  return res.json({ ok: true, awardLog: snap.awardLog });
});

app.post('/api/admin/legends/badges', requireAdmin, (req, res) => {
  const result = legendsEngine.adminCreateOrUpdateBadge((req.body || {}) as Record<string, unknown>);
  return res.status(result.ok ? 201 : 400).json(result);
});

app.put('/api/admin/legends/badges/:id', requireAdmin, (req, res) => {
  const result = legendsEngine.adminCreateOrUpdateBadge((req.body || {}) as Record<string, unknown>, req.params.id);
  return res.status(result.ok ? 200 : 400).json(result);
});

app.delete('/api/admin/legends/badges/:id', requireAdmin, (req, res) => {
  const result = legendsEngine.adminDeleteBadge(req.params.id);
  return res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/admin/legends/grant', requireAdmin, (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const result = legendsEngine.adminGrantBadge({
    playerKey: String(body.playerKey || ''),
    badgeId: String(body.badgeId || ''),
    reason: String(body.reason || ''),
  });
  if (result.ok) {
    pushAdminAudit(`تم منح شارة [${body.badgeId}] يدوياً للاعب [${body.playerKey}]`, 'legends');
  }
  return res.status(result.ok ? 200 : 400).json(result);
});

// Export & Import Backup
app.get('/api/admin/export', requireAdmin, (_req, res) => {
  res.json(dataStore);
});

app.post('/api/admin/import', requireAdmin, (req, res) => {
  const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
  const payload = (req.body?.data && typeof req.body.data === 'object' ? req.body.data : req.body) as Partial<DataStoreSnapshot>;
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ error: 'ملف النسخة الاحتياطية غير صالح.' });
  }
  applySnapshotPayload(mode, payload);
  return res.json({ ok: true, catalogVersion, store: dataStore });
});

// AI Game Designer (Server-side @google/genai + Deterministic Fallback)
function buildFallbackGameFromPrompt(prompt: string): GameConfig {
  const clean = sanitizeText(prompt, 220) || 'تحدي المجلس السريع';
  const shortTitle = clean.split(/[.،!\n]/)[0].slice(0, 32) || 'تحدي جَمْر المبتكر';
  return {
    id: `ai_${Date.now().toString(36)}`,
    title: shortTitle,
    subtitle: 'تصميم مولّد تلقائياً لإشعال حماس الجلسة',
    description: `لعبة جماعية عربية مبنية حول فكرة: ${clean}. تتنافس فيها المجموعات بسرعة البديهة والضحك.`,
    icon: '🎲',
    category: 'تصميم ذكي',
    minPlayers: 3,
    maxPlayers: 16,
    duration: '15 دقيقة',
    difficulty: 'متوسطة',
    tags: ['جديد', 'أوفلاين'],
    supportsOffline: true,
    supportsOnline: false,
    isActive: true,
    underMaintenance: false,
    bgGradient: 'from-amber-600/30 via-orange-600/20 to-rose-700/25',
    accentColor: '#F97316',
    rules: [
      'ينقسم اللاعبون أو يلعبون بشكل فردي في جولات سريعة.',
      'يُطرح تحدي الجولة بناءً على الفكرة الأساسية للعبة.',
      'يُمنح اللاعبون نقاطاً مقابل الإبداع والسرعة والضحك.',
    ],
    specialMechanic: 'آلية جولات ديناميكية مصممة حسب الطلب.',
    isCustom: true,
  };
}

app.post('/api/admin/ai/games', requireAdmin, async (req, res) => {
  const prompt = sanitizeText(String(req.body?.prompt || ''), 800);
  if (!prompt) {
    return res.status(400).json({ error: 'يرجى كتابة وصف اللعبة المطلوبة.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const fallbackGame = buildFallbackGameFromPrompt(prompt);
    return res.json({ game: fallbackGame, source: 'fallback' });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `صمم لعبة جماعية عربية جديدة لمنصة "جَمْر" بناءً على هذا الطلب:\n"${prompt}"`,
      config: {
        systemInstruction:
          'أنت مصمم ألعاب جماعية عربية محترف. أرجع JSON فقط يصف لعبة ممتعة وواضحة بالعربية.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            description: { type: Type.STRING },
            icon: { type: Type.STRING },
            category: { type: Type.STRING },
            minPlayers: { type: Type.INTEGER },
            maxPlayers: { type: Type.INTEGER },
            duration: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            rules: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            specialMechanic: { type: Type.STRING },
          },
          required: ['title', 'subtitle', 'description', 'icon', 'category', 'minPlayers', 'maxPlayers', 'duration', 'difficulty', 'rules'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    const generated: GameConfig = {
      id: `ai_${Date.now().toString(36)}`,
      title: sanitizeText(String(parsed.title || 'لعبة جديدة'), 80),
      subtitle: sanitizeText(String(parsed.subtitle || 'تجربة جماعية ممتعة'), 150),
      description: sanitizeText(String(parsed.description || prompt), 500),
      icon: sanitizeText(String(parsed.icon || '🎲'), 12),
      category: sanitizeText(String(parsed.category || 'ابتكار'), 50),
      minPlayers: Math.max(2, Number(parsed.minPlayers) || 3),
      maxPlayers: Math.min(30, Math.max(3, Number(parsed.maxPlayers) || 12)),
      duration: sanitizeText(String(parsed.duration || '15-20 دقيقة'), 40),
      difficulty: sanitizeText(String(parsed.difficulty || 'متوسطة'), 30),
      tags: ['جديد', 'ذكاء اصطناعي'],
      supportsOffline: true,
      supportsOnline: false,
      isActive: true,
      underMaintenance: false,
      bgGradient: 'from-amber-600/30 via-orange-600/20 to-rose-700/25',
      accentColor: '#F97316',
      rules: Array.isArray(parsed.rules) ? parsed.rules.map((r: unknown) => sanitizeText(String(r), 260)) : [],
      specialMechanic: parsed.specialMechanic ? sanitizeText(String(parsed.specialMechanic), 200) : undefined,
      isCustom: true,
    };
    return res.json({ game: generated, source: 'gemini' });
  } catch (err) {
    console.warn('[JAMR] Gemini AI game generation fallback triggered:', err);
    const fallbackGame = buildFallbackGameFromPrompt(prompt);
    return res.json({ game: fallbackGame, source: 'fallback' });
  }
});

// ---------------------------------------------------------------------------
// HTTP Server + WebSocket Multiplayer Server + REST Room Sync Fallback
// ---------------------------------------------------------------------------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientMeta {
  ws: WebSocket;
  playerId: string;
  username?: string | null;
  legendKey?: string | null;
  roomCode: string | null;
  watchingTvCode?: string | null;
  isDevAdminHost?: boolean;
  isAdminSubscriber?: boolean;
}

const rooms = new Map<string, RoomState>();
const roomLastActivity = new Map<string, number>();
const clients = new Map<WebSocket, ClientMeta>();

function pushRoomChatNotifications(room: RoomState, sender: Player, text: string) {
  const users = dataStore.users || {};
  const gameTitle = dataStore.games.find((g) => g.id === room.gameId)?.title || 'غرفة جَمْر';
  for (const p of room.players) {
    if (p.id === sender.id) continue;
    const rec = Object.values(users).find((u) => u.playerId === p.id);
    if (!rec) continue;
    pushUserNotification(rec.username, {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'room_chat',
      title: `رسالة جديدة في ${gameTitle}`,
      body: `${sender.name}: ${text}`,
      fromDisplayName: sender.name,
      fromAvatar: sender.avatar,
      fromAvatarBg: sender.avatarBg,
      roomCode: room.code,
      gameId: room.gameId,
      gameTitle,
      read: false,
      createdAt: Date.now(),
    });
  }
}

function touchRoom(code: string) {
  roomLastActivity.set(code, Date.now());
}

function sendWs(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastCatalogUpdate() {
  const payload = JSON.stringify({ type: 'catalog_updated', updatedAt: catalogVersion });
  clients.forEach((meta) => {
    if (meta.ws.readyState === WebSocket.OPEN) {
      meta.ws.send(payload);
    }
  });
}

function sanitizeRoomForClient(room: RoomState): RoomState {
  if (
    room.gameId === 'smart_detective' &&
    room.detective &&
    room.detective.phase !== 'case_closed'
  ) {
    return {
      ...room,
      detective: {
        ...room.detective,
        accusationsByPlayer: undefined,
        revealedSolution: null,
      },
    };
  }
  return room;
}

const alhamdanUsedByRoom = new Map<string, Set<string>>();

function buildAdminSnapshot() {
  const liveRooms = Array.from(rooms.values()).map((r) => {
    const gameTitle = dataStore.games.find((g) => g.id === r.gameId)?.title || r.gameId;
    const host = r.players.find((p) => p.id === r.hostId);
    return {
      ...r,
      gameTitle,
      hostName: host?.name || 'مجهول',
      playersCount: r.players.length,
      messagesCount: r.messages.length,
    };
  });
  const accountsList = Object.values(dataStore.accounts || {})
    .map((acc) => ({
      id: acc.id,
      email: acc.email,
      displayName: acc.displayName,
      avatar: acc.avatar || 'char_01',
      avatarBg: acc.avatarBg,
      isPlus: Boolean(acc.plus?.isActive && (!acc.plus.expiresAt || acc.plus.expiresAt > Date.now())),
      isBanned: bannedEmails.has(acc.email),
      createdAt: acc.createdAt,
      lastLoginAt: acc.lastLoginAt,
    }))
    .sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0));

  return {
    stats: {
      liveRoomsCount: liveRooms.length,
      connectedPlayers: liveRooms.reduce((acc, r) => acc + r.players.length, 0),
      gamesCount: dataStore.games.length,
      topicsCount: dataStore.topics.length,
      questionsCount: dataStore.questions.length,
      reportsNew: dataStore.reports.filter((r) => r.status !== 'resolved').length,
      reportsTotal: dataStore.reports.length,
      accountsCount: accountsList.length,
      cheatCodesCount: (dataStore.cheatCodes || []).length,
      bannedCount: bannedEmails.size + bannedPlayerIds.size,
      globalMaintenance: globalMaintenanceMode,
      onlineSockets: clients.size,
    },
    rooms: liveRooms,
    reports: dataStore.reports.slice(0, 200),
    accounts: accountsList,
    cheats: (dataStore.cheatCodes || []).slice(0, 200),
    games: dataStore.games,
    bannedEmails: Array.from(bannedEmails),
    bannedPlayerIds: Array.from(bannedPlayerIds),
    auditLog: adminAuditLog.slice(0, 80),
    updatedAt: Date.now(),
  };
}

function scheduleAdminBroadcast(reason = 'update') {
  if (adminSubscribers.size === 0) return;
  if (adminBroadcastTimer) return;
  adminBroadcastTimer = setTimeout(() => {
    adminBroadcastTimer = null;
    if (adminSubscribers.size === 0) return;
    const payload = JSON.stringify({
      type: 'admin_snapshot',
      reason,
      snapshot: buildAdminSnapshot(),
    });
    adminSubscribers.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      } else {
        adminSubscribers.delete(ws);
      }
    });
  }, 80);
}

function pushAdminEffectToRoom(roomCode: string, effect: string, opts?: { targetPlayerId?: string | null; text?: string; durationMs?: number }) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const entry = {
    id: `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    effect,
    targetPlayerId: opts?.targetPlayerId || null,
    text: opts?.text || undefined,
    expiresAt: Date.now() + (opts?.durationMs || 6500),
  };
  if (effect === 'clear_effects') {
    room.adminEffects = [];
  } else {
    const active = (room.adminEffects || []).filter((e) => e.expiresAt > Date.now()).slice(-6);
    room.adminEffects = [...active, entry];
  }
  rooms.set(roomCode, room);
  const payload = JSON.stringify({ type: 'admin_effect', roomCode, effect: entry });
  clients.forEach((meta) => {
    if (
      meta.roomCode === roomCode &&
      meta.ws.readyState === WebSocket.OPEN &&
      (!entry.targetPlayerId || meta.playerId === entry.targetPlayerId)
    ) {
      meta.ws.send(payload);
    }
  });
  broadcastRoom(roomCode);
}

const TROLL_ARABIC_NAMES = [
  'بطاطس مقلي', 'سمبوسة جبن', 'فلافل حارة', 'كبسة بدون لحم', 'ملعقة ضايعة',
  'كاسة شاي', 'دلة قهوة', 'شاورما صاج', 'زبادي منتهي', 'نعال الحوش',
  'مكيف خربان', 'ريموت ضايع', 'كرتون بيض', 'ثلاجة فاضية', 'مقلاة تيفال',
  'بقلاوة يابسة', 'تمرة سكري', 'فطيرة لوزين', 'زبيدة', 'عمو صابر',
];

function executeSuperAdminAction(payload: Record<string, unknown>): { ok: boolean; message: string; snapshot?: ReturnType<typeof buildAdminSnapshot> } {
  const action = String(payload.action || '');
  const roomCode = String(payload.roomCode || '').trim().toUpperCase();
  const targetId = String(payload.targetPlayerId || '');
  const text = sanitizeText(String(payload.text || ''), 280);
  const valueNum = Number(payload.value ?? 0);
  const room = roomCode ? rooms.get(roomCode) : undefined;

  const ensureOriginalNames = (r: RoomState) => {
    if (!savedRoomNames.has(r.code)) {
      const m = new Map<string, string>();
      r.players.forEach((p) => m.set(p.id, p.name));
      savedRoomNames.set(r.code, m);
    }
  };

  try {
    // 1. Account & System actions (no room needed)
    if (action === 'account_delete') {
      const email = normalizeEmail(payload.email);
      const accounts = (dataStore.accounts = dataStore.accounts || {});
      if (!email || !accounts[email]) return { ok: false, message: 'الحساب غير موجود.' };
      const accName = accounts[email].displayName;
      delete accounts[email];
      for (const [tok, em] of accountTokens.entries()) {
        if (em === email) accountTokens.delete(tok);
      }
      persistStore(dataStore);
      pushAdminAudit(`تم حذف الحساب نهائياً: ${accName} (${email})`, 'account');
      scheduleAdminBroadcast('account_deleted');
      return { ok: true, message: `تم حذف الحساب ${email} نهائياً.`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'account_toggle_plus') {
      const email = normalizeEmail(payload.email);
      const acc = (dataStore.accounts || {})[email];
      if (!acc) return { ok: false, message: 'الحساب غير موجود.' };
      const active = Boolean(acc.plus?.isActive && (!acc.plus.expiresAt || acc.plus.expiresAt > Date.now()));
      const defaultGlow: PlusGlowConfig = acc.plus?.glow || {
        enabled: true,
        color: '#F5C451',
        style: 'royal_gold',
        intensity: 'bright',
      };
      acc.plus = active
        ? { ...(acc.plus || { isActive: false, glow: defaultGlow }), isActive: false, glow: defaultGlow }
        : {
            isActive: true,
            activatedVia: 'admin',
            planLabel: 'منحة الأدمن (سنة)',
            startedAt: Date.now(),
            expiresAt: Date.now() + 365 * 86400_000,
            glow: defaultGlow,
          };
      persistStore(dataStore);
      pushAdminAudit(`${active ? 'تم سحب' : 'تم منح'} بلس للحساب ${email}`, 'account');
      scheduleAdminBroadcast('account_updated');
      return { ok: true, message: active ? 'تم سحب بلس.' : 'تم منح بلس لمدة سنة.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'account_rename') {
      const email = normalizeEmail(payload.email);
      const acc = (dataStore.accounts || {})[email];
      if (!acc || !text) return { ok: false, message: 'الحساب أو الاسم غير صالح.' };
      acc.displayName = text.slice(0, 30);
      persistStore(dataStore);
      pushAdminAudit(`تم تغيير اسم حساب ${email} إلى ${acc.displayName}`, 'account');
      scheduleAdminBroadcast('account_updated');
      return { ok: true, message: `تم تغيير الاسم إلى ${acc.displayName}.`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'account_ban') {
      const email = normalizeEmail(payload.email);
      if (!email) return { ok: false, message: 'البريد غير صالح.' };
      if (bannedEmails.has(email)) {
        bannedEmails.delete(email);
        pushAdminAudit(`تم فك الحظر عن ${email}`, 'account');
        scheduleAdminBroadcast('account_unbanned');
        return { ok: true, message: `تم فك الحظر عن ${email}.`, snapshot: buildAdminSnapshot() };
      }
      bannedEmails.add(email);
      for (const [tok, em] of accountTokens.entries()) {
        if (em === email) accountTokens.delete(tok);
      }
      pushAdminAudit(`تم حظر الحساب ${email}`, 'danger');
      scheduleAdminBroadcast('account_banned');
      return { ok: true, message: `تم حظر ${email}.`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'account_unban_all' || action === 'accounts_clear_all_bans') {
      bannedEmails.clear();
      bannedPlayerIds.clear();
      pushAdminAudit('تم إلغاء جميع الحظر (الحسابات واللاعبين).', 'account');
      scheduleAdminBroadcast('bans_cleared');
      return { ok: true, message: 'تم إلغاء كل الحظر بنجاح.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'accounts_delete_inactive') {
      const accounts = (dataStore.accounts = dataStore.accounts || {});
      const cutoff = Date.now() - 30 * 86400_000;
      let removed = 0;
      for (const [em, acc] of Object.entries(accounts)) {
        if ((acc.lastLoginAt || acc.createdAt || 0) < cutoff) {
          delete accounts[em];
          removed += 1;
        }
      }
      persistStore(dataStore);
      pushAdminAudit(`تم حذف ${removed} حساب غير نشط.`, 'account');
      scheduleAdminBroadcast('accounts_pruned');
      return { ok: true, message: `تم حذف ${removed} حساب غير نشط.`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'system_maintenance_toggle') {
      globalMaintenanceMode = !globalMaintenanceMode;
      pushAdminAudit(globalMaintenanceMode ? 'تم تفعيل وضع الصيانة الشاملة.' : 'تم إيقاف وضع الصيانة الشاملة.', 'system');
      scheduleAdminBroadcast('maintenance_toggle');
      return { ok: true, message: globalMaintenanceMode ? 'الصيانة الشاملة مفعّلة.' : 'المنصة متاحة للجميع.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'games_maintenance_all') {
      dataStore.games = dataStore.games.map((g) => ({ ...g, underMaintenance: true, isActive: false }));
      persistStore(dataStore);
      broadcastCatalogUpdate();
      pushAdminAudit('تم وضع جميع الألعاب تحت الصيانة.', 'system');
      scheduleAdminBroadcast('games_updated');
      return { ok: true, message: 'تم وضع كل الألعاب تحت الصيانة.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'games_activate_all') {
      dataStore.games = dataStore.games.map((g) => ({ ...g, underMaintenance: false, isActive: true }));
      persistStore(dataStore);
      broadcastCatalogUpdate();
      pushAdminAudit('تم تفعيل جميع الألعاب للجميع.', 'system');
      scheduleAdminBroadcast('games_updated');
      return { ok: true, message: 'تم تفعيل كل الألعاب.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'reports_resolve_all') {
      dataStore.reports = dataStore.reports.map((r) => {
        const next = { ...r, status: 'resolved' as const };
        if (r.status !== 'resolved') notifyReportResolved(next);
        return next;
      });
      persistStore(dataStore);
      pushAdminAudit('تم إغلاق جميع البلاغات وإرسال إشعارات لأصحابها.', 'report');
      scheduleAdminBroadcast('reports_updated');
      return { ok: true, message: 'تم إغلاق جميع البلاغات وإرسال الإشعارات.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'reports_delete_resolved') {
      dataStore.reports = dataStore.reports.filter((r) => r.status !== 'resolved');
      persistStore(dataStore);
      pushAdminAudit('تم حذف البلاغات المغلقة.', 'report');
      scheduleAdminBroadcast('reports_updated');
      return { ok: true, message: 'تم حذف البلاغات المغلقة.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'reports_wipe_all') {
      dataStore.reports = [];
      persistStore(dataStore);
      pushAdminAudit('تم مسح جميع البلاغات.', 'danger');
      scheduleAdminBroadcast('reports_updated');
      return { ok: true, message: 'تم مسح جميع البلاغات.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'cheats_create_random') {
      const code = `JMR${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const list = (dataStore.cheatCodes = dataStore.cheatCodes || []);
      list.unshift({
        id: `cht_${Date.now()}`,
        code,
        effectId: Math.floor(Math.random() * 5) + 1,
        effectTitle: text || 'كود أدمن عشوائي خاص',
        enabled: true,
        usageCount: 0,
        createdAt: new Date().toISOString(),
      });
      persistStore(dataStore);
      pushAdminAudit(`تم إنشاء كود سري عشوائي: ${code}`, 'cheat');
      scheduleAdminBroadcast('cheats_updated');
      return { ok: true, message: `تم إنشاء الكود: ${code}`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'cheats_disable_all') {
      dataStore.cheatCodes = (dataStore.cheatCodes || []).map((c) => ({ ...c, enabled: false }));
      persistStore(dataStore);
      pushAdminAudit('تم تعطيل جميع الأكواد المخصصة.', 'cheat');
      scheduleAdminBroadcast('cheats_updated');
      return { ok: true, message: 'تم تعطيل كل الأكواد المخصصة.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'rooms_flush_empty') {
      let flushed = 0;
      for (const [c, r] of rooms.entries()) {
        if (r.players.length === 0 || !r.players.some((p) => p.connected)) {
          rooms.delete(c);
          flushed += 1;
        }
      }
      pushAdminAudit(`تم تنظيف ${flushed} غرفة فارغة/منقطعة.`, 'room');
      scheduleAdminBroadcast('rooms_flushed');
      return { ok: true, message: `تم تنظيف ${flushed} غرفة.`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'rooms_destroy_all') {
      const count = rooms.size;
      rooms.forEach((_r, c) => {
        clients.forEach((m) => {
          if (m.roomCode === c) {
            sendWs(m.ws, { type: 'kicked' });
            m.roomCode = null;
          }
        });
      });
      rooms.clear();
      pushAdminAudit(`تم تدمير وإغلاق جميع الغرف (${count}).`, 'danger');
      scheduleAdminBroadcast('rooms_destroyed');
      return { ok: true, message: `تم إغلاق ${count} غرفة.`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'rooms_announce_all') {
      const msg = text || 'رسالة من الأدمن لجميع الغرف!';
      rooms.forEach((r, c) => {
        r.messages = appendSystemChat(r, `[الأدمن] ${msg}`);
        pushAdminEffectToRoom(c, 'warning_popup', { text: msg, durationMs: 5500 });
      });
      pushAdminAudit(`تعميم عام لجميع الغرف: ${msg}`, 'broadcast');
      scheduleAdminBroadcast('broadcast_all');
      return { ok: true, message: 'تم إرسال التعميم لجميع الغرف.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'audit_clear') {
      adminAuditLog = [];
      scheduleAdminBroadcast('audit_cleared');
      return { ok: true, message: 'تم مسح سجل الأحداث.', snapshot: buildAdminSnapshot() };
    }
    if (action === 'account_kick_rooms') {
      const email = normalizeEmail(payload.email);
      const acc = (dataStore.accounts || {})[email];
      if (!acc) return { ok: false, message: 'الحساب غير موجود.' };
      let kicked = 0;
      rooms.forEach((r, c) => {
        const match = r.players.find((p) => p.name === acc.displayName);
        if (match) {
          removePlayerFromRoom(c, match.id, `تم إخراج ${match.name} بأمر الأدمن.`);
          kicked += 1;
        }
      });
      scheduleAdminBroadcast('account_kicked');
      return { ok: true, message: `تم إخراج الحساب من ${kicked} غرفة.`, snapshot: buildAdminSnapshot() };
    }
    if (action === 'unban_all') {
      bannedEmails.clear();
      bannedPlayerIds.clear();
      pushAdminAudit('تم إلغاء الحظر عن الجميع.', 'account');
      scheduleAdminBroadcast('bans_cleared');
      return { ok: true, message: 'تم فك الحظر عن الجميع.', snapshot: buildAdminSnapshot() };
    }

    // 2. Room-targeted super actions
    if (!room) return { ok: false, message: 'اختر غرفة نشطة أولاً لتنفيذ هذه الميزة!' };

    // Live Troll / Prank Visual Effects
    const prankEffects = new Set([
      'shake', 'flip', 'invert', 'blur', 'glitch', 'rainbow', 'blackout',
      'warning_popup', 'fake_disconnect', 'confetti_bomb', 'fake_lose',
      'matrix_rain', 'tiny_font', 'huge_font', 'spin_360', 'strobe',
      'siren', 'laugh_sfx', 'fake_loading', 'clear_effects',
    ]);
    if (prankEffects.has(action)) {
      pushAdminEffectToRoom(room.code, action, {
        targetPlayerId: targetId || null,
        text: text || undefined,
        durationMs: action === 'blackout' ? 5000 : action === 'warning_popup' || action === 'fake_disconnect' ? 6000 : 7500,
      });
      pushAdminAudit(`تم تفعيل تأثير [${action}] داخل غرفة ${room.code}${targetId ? ' (لاعب محدد)' : ''}`, 'prank');
      scheduleAdminBroadcast('effect_sent');
      return { ok: true, message: `تم تطبيق التأثير (${action}) مباشرة داخل الغرفة!`, snapshot: buildAdminSnapshot() };
    }

    switch (action) {
      case 'room_lock':
        room.isLocked = true;
        room.messages = appendSystemChat(room, 'الأدمن أغلق الغرفة — لا يمكن انضمام لاعبين جدد.');
        break;
      case 'room_unlock':
        room.isLocked = false;
        room.messages = appendSystemChat(room, 'الأدمن فتح الغرفة مجدداً للانضمام.');
        break;
      case 'room_freeze':
        room.frozen = true;
        room.messages = appendSystemChat(room, 'الأدمن جمّد الغرفة مؤقتاً!');
        pushAdminEffectToRoom(room.code, 'warning_popup', { text: 'تم تجميد الغرفة بواسطة الأدمن!', durationMs: 4000 });
        break;
      case 'room_unfreeze':
        room.frozen = false;
        room.messages = appendSystemChat(room, 'الأدمن فك تجميد الغرفة.');
        break;
      case 'room_mute_chat':
      case 'mute_all':
        room.chatMuted = true;
        room.messages = appendSystemChat(room, 'الأدمن كتم الدردشة في الغرفة.');
        break;
      case 'room_unmute_chat':
      case 'unmute_all':
        room.chatMuted = false;
        room.mutedPlayerIds = [];
        room.messages = appendSystemChat(room, 'الأدمن فتح الدردشة للجميع.');
        break;
      case 'room_slow_mode':
        room.slowModeSec = room.slowModeSec ? 0 : 10;
        room.messages = appendSystemChat(room, room.slowModeSec ? 'تم تفعيل الوضع البطيء للشات (10 ثوانٍ).' : 'تم إيقاف الوضع البطيء.');
        break;
      case 'room_wipe_chat':
        room.messages = appendSystemChat({ ...room, messages: [] }, 'الأدمن مسح سجل الدردشة بالكامل.');
        break;
      case 'room_pin_banner':
        room.pinnedBanner = text || 'رسالة مثبتة من الأدمن — انتبهوا!';
        break;
      case 'room_clear_banner':
        room.pinnedBanner = null;
        break;
      case 'room_announce_enter':
        room.messages = appendSystemChat(room, text || 'دخل الأدمن إلى الغرفة الآن! استعدوا...');
        pushAdminEffectToRoom(room.code, 'warning_popup', { text: text || 'دخل الأدمن إلى الغرفة الآن!', durationMs: 6000 });
        break;
      case 'room_announce':
      case 'room_say_as_system':
        room.messages = appendSystemChat(room, `[الأدمن] ${text || 'تنبيه من الإدارة!'}`);
        break;
      case 'room_say_as_player': {
        const fakeP = room.players.find((p) => p.id === targetId) || room.players[0];
        if (fakeP) {
          room.messages = [
            ...room.messages,
            {
              id: `msg_adm_${Date.now()}`,
              senderId: fakeP.id,
              senderName: fakeP.name,
              senderAvatar: fakeP.avatar,
              senderAvatarBg: fakeP.avatarBg,
              text: text || 'هلا والله!',
              timestamp: Date.now(),
            },
          ].slice(-80);
        }
        break;
      }
      case 'room_spam_system': {
        for (let i = 1; i <= 5; i += 1) {
          room.messages = appendSystemChat(room, `[إنذار #${i}] ${text || 'الأدمن يراقبكم الآن!'}`);
        }
        break;
      }
      case 'room_countdown':
        room.messages = appendSystemChat(room, '3... 2... 1... مفاجأة الأدمن!');
        pushAdminEffectToRoom(room.code, 'shake', { durationMs: 2500 });
        pushAdminEffectToRoom(room.code, 'confetti_bomb', { durationMs: 4000 });
        break;
      case 'room_force_lobby':
        room.status = 'lobby';
        room.brokenTv = undefined;
        room.ismHayawan = undefined;
        room.barrah = undefined;
        room.mafia = undefined;
        room.detective = undefined;
        room.messages = appendSystemChat(room, 'الأدمن أعاد الغرفة إلى الردهة.');
        break;
      case 'room_force_start':
        if (room.status === 'lobby') {
          const started = applyRoomActionOnServer(room, room.hostId, { type: 'start_game' });
          rooms.set(room.code, { ...started.room, messages: appendSystemChat(started.room, 'الأدمن بدأ المباراة إجبارياً!') });
          broadcastRoom(room.code);
          scheduleAdminBroadcast('room_started');
          return { ok: true, message: 'تم بدء المباراة إجبارياً!', snapshot: buildAdminSnapshot() };
        }
        break;
      case 'room_switch_game': {
        const gid = String(payload.gameId || 'barrah_salfa');
        const gObj = dataStore.games.find((g) => g.id === gid);
        room.gameId = gid;
        room.status = 'lobby';
        room.brokenTv = undefined;
        room.ismHayawan = undefined;
        room.barrah = undefined;
        room.mafia = undefined;
        room.detective = undefined;
        room.messages = appendSystemChat(room, `الأدمن غيّر اللعبة إلى: ${gObj?.title || gid}`);
        break;
      }
      case 'room_destroy':
        clients.forEach((m) => {
          if (m.roomCode === room.code) {
            sendWs(m.ws, { type: 'kicked' });
            m.roomCode = null;
          }
        });
        rooms.delete(room.code);
        roomLastActivity.delete(room.code);
        pushAdminAudit(`تم إغلاق وتدمير الغرفة ${room.code}`, 'danger');
        scheduleAdminBroadcast('room_destroyed');
        return { ok: true, message: `تم إغلاق الغرفة ${room.code} وطرد الجميع.`, snapshot: buildAdminSnapshot() };

      // Names & Identity Trolling
      case 'names_scramble_all':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({
          ...p,
          name: p.name.split('').sort(() => Math.random() - 0.5).join(''),
        }));
        room.messages = appendSystemChat(room, 'تم تشويش أسماء الجميع بواسطة الأدمن!');
        break;
      case 'names_reverse_all':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({ ...p, name: p.name.split('').reverse().join('') }));
        room.messages = appendSystemChat(room, 'تم عكس أسماء كل اللاعبين!');
        break;
      case 'names_glitch_all':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({ ...p, name: `▓${p.name.slice(0, 12)}░#` }));
        break;
      case 'names_troll_all':
        ensureOriginalNames(room);
        room.players = room.players.map((p, idx) => ({
          ...p,
          name: TROLL_ARABIC_NAMES[idx % TROLL_ARABIC_NAMES.length],
        }));
        room.messages = appendSystemChat(room, 'الأدمن غيّر أسماءكم جميعاً!');
        break;
      case 'names_prefix_watched':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({
          ...p,
          name: p.name.startsWith('[مراقَب]') ? p.name : `[مراقَب] ${p.name}`.slice(0, 28),
        }));
        break;
      case 'names_suffix_crown':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({ ...p, name: `${p.name.replace(/ 👑$/, '')} 👑` }));
        break;
      case 'names_wipe_unknown':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({ ...p, name: '???' }));
        break;
      case 'names_number_all':
        ensureOriginalNames(room);
        room.players = room.players.map((p, i) => ({ ...p, name: `مشتبه #${i + 1}` }));
        break;
      case 'names_all_admin':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({ ...p, name: 'الأدمن الحقيقي' }));
        break;
      case 'names_emoji_bomb':
        ensureOriginalNames(room);
        room.players = room.players.map((p) => ({ ...p, name: `🔥${p.name.slice(0, 14)}⚡` }));
        break;
      case 'names_swap_random': {
        ensureOriginalNames(room);
        const names = room.players.map((p) => p.name).sort(() => Math.random() - 0.5);
        room.players = room.players.map((p, i) => ({ ...p, name: names[i] }));
        room.messages = appendSystemChat(room, 'تم تبديل الأسماء عشوائياً بينكم!');
        break;
      }
      case 'player_rename':
        ensureOriginalNames(room);
        if (targetId && text) {
          room.players = room.players.map((p) => (p.id === targetId ? { ...p, name: text.slice(0, 28) } : p));
        }
        break;
      case 'player_corrupt_name':
        ensureOriginalNames(room);
        if (targetId) {
          const troll = TROLL_ARABIC_NAMES[Math.floor(Math.random() * TROLL_ARABIC_NAMES.length)];
          room.players = room.players.map((p) => (p.id === targetId ? { ...p, name: troll } : p));
        }
        break;
      case 'names_restore_all': {
        const orig = savedRoomNames.get(room.code);
        if (orig) {
          room.players = room.players.map((p) => ({ ...p, name: orig.get(p.id) || p.name }));
          room.messages = appendSystemChat(room, 'تمت استعادة الأسماء الأصلية.');
        }
        break;
      }
      case 'avatars_randomize':
        room.players = room.players.map((p) => ({
          ...p,
          avatar: `char_${String((Math.floor(Math.random() * 12) + 1)).padStart(2, '0')}`,
        }));
        break;
      case 'avatars_unify':
        room.players = room.players.map((p) => ({ ...p, avatar: 'char_01' }));
        break;

      // Score manipulation
      case 'scores_add_all':
        room.players = room.players.map((p) => ({ ...p, score: p.score + (valueNum || 100) }));
        room.messages = appendSystemChat(room, `الأدمن عدّل نقاط الجميع بمقدار (${valueNum || 100})!`);
        break;
      case 'scores_double_all':
        room.players = room.players.map((p) => ({ ...p, score: p.score * 2 }));
        room.messages = appendSystemChat(room, 'الأدمن دبّل نقاط الجميع ×2!');
        break;
      case 'scores_halve_all':
        room.players = room.players.map((p) => ({ ...p, score: Math.floor(p.score / 2) }));
        break;
      case 'scores_zero_all':
        room.players = room.players.map((p) => ({ ...p, score: 0 }));
        room.messages = appendSystemChat(room, 'الأدمن صفّر نقاط الجميع!');
        break;
      case 'scores_reverse_all':
        room.players = room.players.map((p) => ({ ...p, score: -p.score }));
        break;
      case 'scores_randomize':
        room.players = room.players.map((p) => ({ ...p, score: Math.floor(Math.random() * 900) - 100 }));
        room.messages = appendSystemChat(room, 'الأدمن بعثر نقاطكم عشوائياً!');
        break;
      case 'scores_swap_leader_last': {
        if (room.players.length >= 2) {
          const sorted = [...room.players].sort((a, b) => b.score - a.score);
          const leader = sorted[0];
          const last = sorted[sorted.length - 1];
          room.players = room.players.map((p) =>
            p.id === leader.id ? { ...p, score: last.score } : p.id === last.id ? { ...p, score: leader.score } : p
          );
          room.messages = appendSystemChat(room, `تم تبديل نقاط المتصدر (${leader.name}) مع الأخير (${last.name})!`);
        }
        break;
      }
      case 'scores_crown_random': {
        const lucky = room.players[Math.floor(Math.random() * room.players.length)];
        if (lucky) {
          room.players = room.players.map((p) => (p.id === lucky.id ? { ...p, score: Math.max(...room.players.map((x) => x.score)) + 500 } : p));
          room.messages = appendSystemChat(room, `الأدمن توّج ${lucky.name} في الصدارة (+500)!`);
        }
        break;
      }
      case 'scores_force_tie': {
        const avg = Math.round(room.players.reduce((a, p) => a + p.score, 0) / Math.max(1, room.players.length));
        room.players = room.players.map((p) => ({ ...p, score: avg }));
        break;
      }
      case 'scores_drain_leader': {
        const leader = [...room.players].sort((a, b) => b.score - a.score)[0];
        if (leader) {
          room.players = room.players.map((p) => (p.id === leader.id ? { ...p, score: Math.floor(p.score / 2) } : p));
          room.messages = appendSystemChat(room, `الأدمن خصم نصف نقاط المتصدر (${leader.name})!`);
        }
        break;
      }
      case 'scores_boost_last': {
        const sorted = [...room.players].sort((a, b) => b.score - a.score);
        if (sorted.length >= 2) {
          const top = sorted[0].score;
          const last = sorted[sorted.length - 1];
          room.players = room.players.map((p) => (p.id === last.id ? { ...p, score: top + 50 } : p));
          room.messages = appendSystemChat(room, `الأدمن رفع ${last.name} للصدارة!`);
        }
        break;
      }
      case 'player_score_set':
        if (targetId) {
          room.players = room.players.map((p) => (p.id === targetId ? { ...p, score: valueNum } : p));
        }
        break;
      case 'player_score_add':
        if (targetId) {
          room.players = room.players.map((p) => (p.id === targetId ? { ...p, score: p.score + (valueNum || 100) } : p));
        }
        break;
      case 'scores_snapshot_save': {
        const m = new Map<string, number>();
        room.players.forEach((p) => m.set(p.id, p.score));
        savedRoomScores.set(room.code, m);
        return { ok: true, message: 'تم حفظ لقطة النقاط الحالية.', snapshot: buildAdminSnapshot() };
      }
      case 'scores_snapshot_restore': {
        const m = savedRoomScores.get(room.code);
        if (m) {
          room.players = room.players.map((p) => ({ ...p, score: m.get(p.id) ?? p.score }));
          room.messages = appendSystemChat(room, 'تمت استعادة النقاط المحفوظة.');
        }
        break;
      }

      // Moderation & Kicks
      case 'player_kick': {
        if (!targetId) return { ok: false, message: 'اختر لاعباً للطرد.' };
        clients.forEach((m) => {
          if (m.roomCode === room.code && m.playerId === targetId) {
            sendWs(m.ws, { type: 'kicked' });
            m.roomCode = null;
          }
        });
        removePlayerFromRoom(room.code, targetId, 'تم طرد اللاعب بواسطة الأدمن.');
        pushAdminAudit(`تم طرد لاعب من غرفة ${room.code}`, 'kick');
        scheduleAdminBroadcast('player_kicked');
        return { ok: true, message: 'تم طرد اللاعب بنجاح.', snapshot: buildAdminSnapshot() };
      }
      case 'kick_leader': {
        const leader = [...room.players].sort((a, b) => b.score - a.score)[0];
        if (leader) return executeSuperAdminAction({ action: 'player_kick', roomCode: room.code, targetPlayerId: leader.id });
        break;
      }
      case 'kick_last': {
        const last = [...room.players].sort((a, b) => a.score - b.score)[0];
        if (last) return executeSuperAdminAction({ action: 'player_kick', roomCode: room.code, targetPlayerId: last.id });
        break;
      }
      case 'kick_random': {
        const rand = room.players[Math.floor(Math.random() * room.players.length)];
        if (rand) return executeSuperAdminAction({ action: 'player_kick', roomCode: room.code, targetPlayerId: rand.id });
        break;
      }
      case 'kick_non_hosts':
        room.players.filter((p) => p.id !== room.hostId).forEach((p) => {
          clients.forEach((m) => {
            if (m.roomCode === room.code && m.playerId === p.id) {
              sendWs(m.ws, { type: 'kicked' });
              m.roomCode = null;
            }
          });
        });
        room.players = room.players.filter((p) => p.id === room.hostId);
        room.messages = appendSystemChat(room, 'الأدمن طرد كل الضيوف وأبقى المضيف فقط.');
        break;
      case 'kick_all':
        return executeSuperAdminAction({ action: 'room_destroy', roomCode: room.code });
      case 'player_ban':
        if (targetId) {
          bannedPlayerIds.add(targetId);
          return executeSuperAdminAction({ action: 'player_kick', roomCode: room.code, targetPlayerId: targetId });
        }
        break;
      case 'transfer_host':
        if (targetId && room.players.some((p) => p.id === targetId)) {
          room.hostId = targetId;
          room.players = room.players.map((p) => ({ ...p, isHost: p.id === targetId }));
          const nh = room.players.find((p) => p.id === targetId);
          room.messages = appendSystemChat(room, `الأدمن نقل القيادة إلى ${nh?.name || 'لاعب'}!`);
        }
        break;
      case 'transfer_host_random': {
        const rand = room.players[Math.floor(Math.random() * room.players.length)];
        if (rand) {
          room.hostId = rand.id;
          room.players = room.players.map((p) => ({ ...p, isHost: p.id === rand.id }));
          room.messages = appendSystemChat(room, `الأدمن نقل القيادة عشوائياً إلى ${rand.name}!`);
        }
        break;
      }
      case 'player_mute':
        if (targetId) {
          const s = new Set(room.mutedPlayerIds || []);
          s.add(targetId);
          room.mutedPlayerIds = Array.from(s);
        }
        break;
      case 'player_unmute':
        if (targetId) {
          room.mutedPlayerIds = (room.mutedPlayerIds || []).filter((id) => id !== targetId);
        }
        break;
      case 'player_freeze':
        if (targetId) {
          const s = new Set(room.frozenPlayerIds || []);
          s.add(targetId);
          room.frozenPlayerIds = Array.from(s);
        }
        break;
      case 'player_unfreeze':
        if (targetId) {
          room.frozenPlayerIds = (room.frozenPlayerIds || []).filter((id) => id !== targetId);
        }
        break;

      // Game-Specific Sabotage & Secret Reveal
      case 'game_reveal_secret_chat':
        if (room.barrah) {
          const spy = room.players.find((p) => p.id === room.barrah?.spyId);
          room.messages = appendSystemChat(room, `الأدمن فضح اللعبة! برا السالفة هو (${spy?.name || '?'}) والسالفة هي: ${room.barrah.secretWord}`);
        } else if (room.mafia) {
          const mafiaNames = room.players.filter((p) => room.mafia?.rolesByPlayer[p.id] === 'mafia').map((p) => p.name).join('، ');
          room.messages = appendSystemChat(room, `الأدمن فضح المافيا: ${mafiaNames || 'لا يوجد'}`);
        } else if (room.detective) {
          room.messages = appendSystemChat(room, `الأدمن أرسل تلميحاً خاصاً للقضية!`);
        } else {
          room.messages = appendSystemChat(room, 'الأدمن كشف كواليس الغرفة!');
        }
        break;
      case 'barrah_swap_spy':
        if (room.barrah && room.players.length > 0) {
          const pick = room.players[Math.floor(Math.random() * room.players.length)];
          room.barrah.spyId = pick.id;
          room.messages = appendSystemChat(room, 'الأدمن بدّل اللي برا السالفة سراً!');
        }
        break;
      case 'barrah_force_vote':
        if (room.barrah) {
          room.barrah.phase = 'voting_pass';
          room.messages = appendSystemChat(room, 'الأدمن أجبركم على التصويت الآن!');
        }
        break;
      case 'barrah_skip_round':
        if (room.barrah) {
          room.barrah.phase = 'results';
          room.messages = appendSystemChat(room, 'الأدمن أنهى جولة برا السالفة فوراً!');
        }
        break;
      case 'mafia_reveal_roles_chat':
        if (room.mafia) {
          const summary = room.players.map((p) => `${p.name}: ${room.mafia?.rolesByPlayer[p.id] || 'citizen'}`).join(' | ');
          room.messages = appendSystemChat(room, `الأدمن فضح كل الأدوار: ${summary}`);
        }
        break;
      case 'mafia_force_night':
        if (room.mafia) {
          room.mafia.phase = 'night';
          room.messages = appendSystemChat(room, 'الأدمن أنزل الليل فجأة!');
        }
        break;
      case 'mafia_force_day':
        if (room.mafia) {
          room.mafia.phase = 'day_voting';
          room.messages = appendSystemChat(room, 'الأدمن أشرق النهار وبدأ التصويت!');
        }
        break;
      case 'ism_reroll_letter':
        if (room.ismHayawan) {
          const letters = 'أبتثجحخدذرزسشصضطظعغفقكلمنهوي';
          room.ismHayawan.currentLetter = letters[Math.floor(Math.random() * letters.length)];
          room.messages = appendSystemChat(room, `الأدمن غيّر الحرف فجأة إلى (${room.ismHayawan.currentLetter})!`);
        }
        break;
      case 'ism_force_stop':
        if (room.ismHayawan) {
          room.ismHayawan.phase = 'scoring';
          room.messages = appendSystemChat(room, 'الأدمن أوقف الجولة إجبارياً!');
        }
        break;
      case 'broken_tv_skip':
        if (room.brokenTv) {
          room.brokenTv.phase = 'reveal';
          room.messages = appendSystemChat(room, 'الأدمن قفز إلى مرحلة الكشف!');
        }
        break;
      case 'broken_tv_clear_draw':
        if (room.brokenTv) {
          room.brokenTv.chains = [];
          room.messages = appendSystemChat(room, 'الأدمن مسح كل الرسمات!');
        }
        break;
      case 'detective_clear_clues':
        if (room.detective) {
          room.detective.progressByPlayer = {};
          room.messages = appendSystemChat(room, 'الأدمن أخفى الأدلة المكتشفة!');
        }
        break;
      case 'detective_reveal_killer':
        if (room.detective) {
          room.detective.phase = 'case_closed';
          room.messages = appendSystemChat(room, 'الأدمن أنهى التحقيق وكشف الحقيقة!');
        }
        break;
      case 'huroof_skip_turn':
      case 'jamrain_double_points':
        room.players = room.players.map((p) => ({ ...p, score: action === 'jamrain_double_points' ? p.score * 2 : p.score }));
        room.messages = appendSystemChat(room, action === 'jamrain_double_points' ? 'الأدمن دبّل نقاط المباراة!' : 'الأدمن تخطّى الدور الحالي!');
        break;
      default:
        return { ok: false, message: `ميزة غير معروفة: ${action}` };
    }

    rooms.set(room.code, room);
    broadcastRoom(room.code);
    pushAdminAudit(`تم تنفيذ [${action}] في غرفة ${room.code}`, 'action');
    scheduleAdminBroadcast(action);
    return { ok: true, message: `تم تنفيذ (${action}) بنجاح!`, snapshot: buildAdminSnapshot() };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'تعذر تنفيذ الأمر.' };
  }
}

function broadcastRoom(roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room) return;
  touchRoom(roomCode);
  const safeRoom = sanitizeRoomForClient(room);
  const payload = JSON.stringify({ type: 'room_state', room: safeRoom });
  clients.forEach((meta) => {
    if (meta.roomCode === roomCode && meta.ws.readyState === WebSocket.OPEN) {
      meta.ws.send(payload);
    }
  });
  tvSessions.forEach((tv) => {
    if (tv.roomCode === roomCode && tv.castingActive) {
      broadcastTvSession(tv.tvCode);
    }
  });
  scheduleAdminBroadcast('room_state');
}

function removePlayerFromRoom(code: string, playerId: string, reasonText?: string) {
  const room = rooms.get(code);
  if (!room) return;
  const remaining = room.players.filter((p) => p.id !== playerId);
  if (remaining.length === 0) {
    rooms.delete(code);
    roomLastActivity.delete(code);
    return;
  }

  let newHostId = room.hostId;
  let updatedPlayers = remaining;
  if (room.hostId === playerId) {
    const nextHost = remaining.find((p) => p.connected) || remaining[0];
    newHostId = nextHost.id;
    updatedPlayers = remaining.map((p) => ({ ...p, isHost: p.id === newHostId }));
  }

  const leaver = room.players.find((p) => p.id === playerId);
  const updatedRoom: RoomState = {
    ...room,
    hostId: newHostId,
    players: updatedPlayers,
    messages: appendSystemChat(room, reasonText || `غادر ${leaver?.name || 'لاعب'} الغرفة.`),
  };
  rooms.set(code, updatedRoom);
  broadcastRoom(code);
}

function handleDisconnect(ws: WebSocket, explicitLeave = false) {
  const meta = clients.get(ws);
  if (!meta) return;
  clients.delete(ws);

  if (!meta.roomCode) return;
  const room = rooms.get(meta.roomCode);
  if (!room) return;

  if (explicitLeave) {
    removePlayerFromRoom(room.code, meta.playerId);
    return;
  }

  // Keep player & room alive during temporary WebSocket drops/reconnects
  const hasOtherSocket = Array.from(clients.values()).some(
    (c) => c.roomCode === room.code && c.playerId === meta.playerId && c.ws.readyState === WebSocket.OPEN
  );
  if (hasOtherSocket) return;

  const updatedRoom: RoomState = {
    ...room,
    players: room.players.map((p) =>
      p.id === meta.playerId ? { ...p, connected: false } : p
    ),
  };
  rooms.set(room.code, updatedRoom);
  broadcastRoom(room.code);
}

function createRoomOnServer(data: Record<string, unknown>, fallbackPlayerId: string): { room?: RoomState; error?: string } {
  const gameId = String(data.gameId || 'broken_tv');
  const targetGame = dataStore.games.find((g) => g.id === gameId);
  if (targetGame && (targetGame.underMaintenance || !targetGame.isActive)) {
    return { error: 'هذه اللعبة حالياً تحت الصيانة والتطوير.' };
  }

  const pid = typeof data.playerId === 'string' && data.playerId ? data.playerId : fallbackPlayerId;
  let code = generateRoomCode();
  while (rooms.has(code)) {
    code = generateRoomCode();
  }
  const playerName = sanitizeText(String(data.playerName || 'المضيف'), 30) || 'المضيف';
  const avatar = sanitizeAvatarPayload(data.avatar, 'char_01');
  const avatarBg = sanitizeText(String(data.avatarBg || ''), 32) || undefined;
  const isJudgeRoom = Boolean(data.isJudgeRoom) && gameId === 'ism_hayawan';
  const totalRounds = Math.max(1, Math.min(50, Number(data.totalRounds) || 5));
  const selectedCaseId = sanitizeText(
    String(data.selectedCaseId || PUBLIC_DETECTIVE_CASES[0].id),
    40
  );

  const isPlus = Boolean(data.isPlus);
  const plusGlow =
    data.plusGlow && typeof data.plusGlow === 'object' ? (data.plusGlow as PlusGlowConfig) : undefined;
  const plusTitle = data.plusTitle ? sanitizeText(String(data.plusTitle), 40) : undefined;
  const plusFrame = data.plusFrame ? sanitizeText(String(data.plusFrame), 24) : undefined;
  const plusAnimation = data.plusAnimation ? sanitizeText(String(data.plusAnimation), 48) : undefined;

  const hostPlayer: Player = decoratePlayerWithLegend({
    id: pid,
    name: playerName,
    avatar,
    avatarBg,
    isHost: true,
    isReady: true,
    team: null,
    score: 0,
    connected: true,
    isJudge: isJudgeRoom,
    isPlus,
    plusGlow,
    plusTitle,
    plusFrame,
    plusAnimation,
  }, data.legendKey);

  if (hostPlayer.legendKey) {
    legendsEngine.recordRoomCreated(hostPlayer.legendKey, {
      displayName: playerName,
      avatar,
      avatarBg,
      isPlus,
    });
  }

  const room: RoomState = {
    code,
    hostId: pid,
    gameId,
    status: 'lobby',
    maxPlayers: gameId === 'ism_hayawan' ? 100 : 16,
    players: [hostPlayer],
    messages: [],
    createdAt: Date.now(),
    isJudgeRoom,
    totalRounds,
    selectedCaseId,
  };
  room.messages = appendSystemChat(room, `أنشأ ${playerName} الغرفة بنجاح.`);
  rooms.set(code, room);
  touchRoom(code);
  return { room };
}

function joinRoomOnServer(data: Record<string, unknown>, fallbackPlayerId: string): { room?: RoomState; playerId?: string; error?: string } {
  const code = String(data.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const room = rooms.get(code);
  if (!room) {
    return { error: 'رمز الغرفة غير صحيح أو انتهت الجلسة.' };
  }
  const isAdminBypass = Boolean(data.adminJoin);
  if (globalMaintenanceMode && !isAdminBypass) {
    return { error: 'المنصة حالياً في وضع الصيانة الشاملة، يرجى المحاولة لاحقاً.' };
  }
  const candidateId =
    typeof data.existingPlayerId === 'string' && data.existingPlayerId
      ? data.existingPlayerId
      : typeof data.playerId === 'string' && data.playerId
        ? data.playerId
        : fallbackPlayerId;
  if (bannedPlayerIds.has(candidateId) && !isAdminBypass) {
    return { error: 'تم حظرك من الدخول لهذه الغرف.' };
  }
  const alreadyIn = room.players.some((p) => p.id === candidateId);
  if (room.isLocked && !alreadyIn && !isAdminBypass) {
    return { error: 'هذه الغرفة مقفلة من قبل الأدمن ولا تقبل لاعبين جدد حالياً.' };
  }

  const incomingId =
    typeof data.existingPlayerId === 'string' && data.existingPlayerId
      ? data.existingPlayerId
      : typeof data.playerId === 'string' && data.playerId
        ? data.playerId
        : fallbackPlayerId;

  const incomingName = sanitizeText(String(data.playerName || ''), 30);
  const incomingAvatar = data.avatar ? sanitizeAvatarPayload(data.avatar, '') : '';
  const incomingAvatarBg = sanitizeText(String(data.avatarBg || ''), 32);

  const incomingIsPlus = data.isPlus !== undefined ? Boolean(data.isPlus) : undefined;
  const incomingPlusGlow =
    data.plusGlow && typeof data.plusGlow === 'object' ? (data.plusGlow as PlusGlowConfig) : undefined;
  const incomingPlusTitle = data.plusTitle ? sanitizeText(String(data.plusTitle), 40) : undefined;
  const incomingPlusFrame = data.plusFrame ? sanitizeText(String(data.plusFrame), 24) : undefined;
  const incomingPlusAnimation = data.plusAnimation ? sanitizeText(String(data.plusAnimation), 48) : undefined;

  const existing = room.players.find((p) => p.id === incomingId);
  if (existing) {
    room.players = room.players.map((p) =>
      p.id === incomingId
        ? decoratePlayerWithLegend({
            ...p,
            connected: true,
            name: incomingName || p.name,
            avatar: incomingAvatar || p.avatar,
            avatarBg: incomingAvatarBg || p.avatarBg,
            isPlus: incomingIsPlus !== undefined ? incomingIsPlus : p.isPlus,
            plusGlow: incomingPlusGlow || p.plusGlow,
            plusTitle: incomingPlusTitle || p.plusTitle,
            plusFrame: incomingPlusFrame || p.plusFrame,
            plusAnimation: incomingPlusAnimation || p.plusAnimation,
          }, data.legendKey || p.legendKey)
        : p
    );
  } else {
    if (room.players.length >= room.maxPlayers) {
      return { error: `الغرفة ممتلئة (الحد الأقصى ${room.maxPlayers} لاعب).` };
    }
    const playerName = incomingName || 'ضيف';
    const avatar = incomingAvatar || 'char_04';
    room.players.push(decoratePlayerWithLegend({
      id: incomingId,
      name: playerName,
      avatar,
      avatarBg: incomingAvatarBg || undefined,
      isHost: false,
      isReady: false,
      team: null,
      score: 0,
      connected: true,
      isPlus: Boolean(incomingIsPlus),
      plusGlow: incomingPlusGlow,
      plusTitle: incomingPlusTitle,
      plusFrame: incomingPlusFrame,
      plusAnimation: incomingPlusAnimation,
    }, data.legendKey));
    room.messages = appendSystemChat(room, `انضم ${playerName} إلى الغرفة!`);
  }
  rooms.set(code, room);
  touchRoom(code);
  return { room, playerId: incomingId };
}

function applyRoomActionOnServer(
  initialRoom: RoomState,
  pid: string,
  data: Record<string, unknown>
): { room: RoomState; error?: string; stop?: boolean } {
  let room = initialRoom;
  const type = String(data.type || '');

  switch (type) {
    case 'toggle_ready': {
      room = {
        ...room,
        players: room.players.map((p) => (p.id === pid ? { ...p, isReady: !p.isReady } : p)),
      };
      break;
    }
    case 'set_team': {
      room = {
        ...room,
        players: room.players.map((p) =>
          p.id === pid ? { ...p, team: (data.team as 'A' | 'B' | null) || null } : p
        ),
      };
      break;
    }
    case 'change_game': {
      if (pid !== room.hostId) break;
      const newGameId = String(data.gameId || room.gameId);
      const target = dataStore.games.find((g) => g.id === newGameId);
      if (target && (target.underMaintenance || !target.isActive)) {
        return { room, error: 'هذه اللعبة تحت التعديل والصيانة حالياً.' };
      }
      room = {
        ...room,
        gameId: newGameId,
        status: 'lobby',
        maxPlayers: newGameId === 'ism_hayawan' ? 100 : 16,
        brokenTv: undefined,
        ismHayawan: undefined,
        barrah: undefined,
        mafia: undefined,
        detective: undefined,
        messages: appendSystemChat(room, `تم تغيير اللعبة إلى: ${target?.title || newGameId}`),
      };
      break;
    }
    case 'kick_player': {
      if (pid !== room.hostId) break;
      const targetId = String(data.targetId || '');
      if (!targetId || targetId === room.hostId) break;
      clients.forEach((cMeta) => {
        if (cMeta.roomCode === room.code && cMeta.playerId === targetId) {
          sendWs(cMeta.ws, { type: 'kicked' });
          cMeta.roomCode = null;
        }
      });
      const kicked = room.players.find((p) => p.id === targetId);
      room = {
        ...room,
        players: room.players.filter((p) => p.id !== targetId),
        messages: appendSystemChat(room, `تم إخراج ${kicked?.name || 'لاعب'} من الغرفة.`),
      };
      break;
    }
    case 'chat_message':
    case 'send_chat': {
      if (room.chatMuted || (room.mutedPlayerIds || []).includes(pid)) {
        return { room, error: 'الدردشة مكتومة حالياً من قبل الأدمن.' };
      }
      const sender = room.players.find((p) => p.id === pid);
      const text = sanitizeText(String(data.text || ''), 240);
      if (sender && text) {
        room = {
          ...room,
          messages: [
            ...room.messages,
            {
              id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              senderId: sender.id,
              senderName: sender.name,
              senderAvatar: sender.avatar,
              senderAvatarBg: sender.avatarBg,
              senderIsPlus: sender.isPlus,
              senderPlusGlow: sender.plusGlow,
              senderAnimation: sender.plusAnimation,
              text,
              timestamp: Date.now(),
            },
          ].slice(-80),
        };
        pushRoomChatNotifications(room, sender, text);
      }
      break;
    }
    case 'voice_signal': {
      const targetId = String(data.toId || data.targetId || '');
      clients.forEach((cMeta) => {
        if (
          cMeta.roomCode === room.code &&
          (!targetId || cMeta.playerId === targetId) &&
          cMeta.playerId !== pid
        ) {
          sendWs(cMeta.ws, {
            type: 'voice_signal',
            fromId: pid,
            toId: targetId || undefined,
            signal: data.signal,
            voiceActive: data.voiceActive,
            muted: data.muted,
          });
        }
      });
      return { room, stop: true };
    }
    case 'return_to_lobby': {
      alhamdanUsedByRoom.delete(room.code);
      room = {
        ...room,
        status: 'lobby',
        brokenTv: undefined,
        ismHayawan: undefined,
        barrah: undefined,
        mafia: undefined,
        detective: undefined,
      };
      break;
    }
    case 'start_game': {
      if (pid !== room.hostId) break;
      if (room.gameId === 'broken_tv') {
        const pace = ([40, 60, 90].includes(Number(data.paceSeconds)) ? Number(data.paceSeconds) : 60) as 40 | 60 | 90;
        const bt = createInitialBrokenTvState(room.players, pace);
        bt.phase = 'write';
        bt.roundDeadline = Date.now() + pace * 1000;
        room = { ...room, status: 'playing', brokenTv: bt };
      } else if (room.gameId === 'ism_hayawan') {
        const rounds = Math.max(1, Math.min(50, Number(data.totalRounds || room.totalRounds || 5)));
        const ism = createInitialIsmState(rounds, Boolean(room.isJudgeRoom), room.isJudgeRoom ? room.hostId : null);
        ism.phase = 'letter_spin';
        room = { ...room, status: 'playing', ismHayawan: ism };
      } else if (room.gameId === 'barrah_salfa') {
        // Players enter Barrah Salfa and vote on the topic/category inside the game
        room = startBarrahCategoryVote(room);
      } else if (room.gameId === 'mafia_no_hakam') {
        room = startMafiaOnlineRound(room);
      } else if (room.gameId === 'smart_detective') {
        const caseId = sanitizeText(
          String(data.selectedCaseId || room.selectedCaseId || PUBLIC_DETECTIVE_CASES[0].id),
          40
        );
        room = {
          ...room,
          status: 'playing',
          selectedCaseId: caseId,
          detective: createInitialDetectiveState(caseId),
        };
      }
      break;
    }
    case 'broken_tv_submit': {
      room = applyBrokenTvStepSubmission(room, pid, String(data.content || ''));
      break;
    }
    case 'broken_tv_react': {
      room = applyBrokenTvReaction(
        room,
        Number(data.chainIndex || 0),
        Number(data.stepIndex || 0),
        data.reaction as BrokenTvReactionType,
        pid
      );
      break;
    }
    case 'broken_tv_advance_reveal': {
      if (room.brokenTv && pid === room.hostId) {
        const bt = room.brokenTv;
        const chain = bt.chains[bt.revealChainIndex];
        if (chain && bt.revealStepIndex + 1 < chain.steps.length) {
          room = { ...room, brokenTv: { ...bt, revealStepIndex: bt.revealStepIndex + 1 } };
        } else if (bt.revealChainIndex + 1 < bt.chains.length) {
          room = { ...room, brokenTv: { ...bt, revealChainIndex: bt.revealChainIndex + 1, revealStepIndex: 0 } };
        } else {
          room = { ...room, brokenTv: { ...bt, phase: 'podium' } };
          legendsEngine.recordRoomMatchResult({
            room,
            gameId: 'broken_tv',
            matchKey: `btv_${room.code}_${room.createdAt}_${bt.totalSteps}`,
            winnerPlayerIds: pickTopScorerIds(room.players),
          });
        }
      }
      break;
    }
    case 'ism_hayawan_set_letter': {
      if (room.ismHayawan && pid === room.hostId) {
        const letter = String(data.letter || pickUnusedArabicLetter(room.ismHayawan.usedLetters));
        room = {
          ...room,
          ismHayawan: {
            ...room.ismHayawan,
            currentLetter: letter,
            usedLetters: [...room.ismHayawan.usedLetters, letter],
            phase: 'writing',
            stoppedByPlayerName: null,
            answersByPlayer: {},
            disputes: [],
          },
        };
      }
      break;
    }
    case 'ism_hayawan_sync_answers': {
      if (room.ismHayawan) {
        room = {
          ...room,
          ismHayawan: {
            ...room.ismHayawan,
            answersByPlayer: {
              ...room.ismHayawan.answersByPlayer,
              [pid]: data.answers as IsmPlayerAnswers,
            },
          },
        };
      }
      break;
    }
    case 'ism_hayawan_stop': {
      if (room.ismHayawan && room.ismHayawan.phase === 'writing') {
        const stopper = room.players.find((p) => p.id === pid);
        const mergedAnswers = {
          ...room.ismHayawan.answersByPlayer,
          ...(data.answers ? { [pid]: data.answers as IsmPlayerAnswers } : {}),
        };
        const stopperAnswers = mergedAnswers[pid];
        if (!areAllIsmFieldsFilled(stopperAnswers)) {
          return { room, error: 'أكمل كتابة جميع الخانات الـ 5 قبل الضغط على ستوب!' };
        }
        const updatedIsm: NonNullable<RoomState['ismHayawan']> = {
          ...room.ismHayawan,
          phase: 'scoring',
          stoppedByPlayerName: stopper?.name || 'أحد اللاعبين',
          answersByPlayer: mergedAnswers,
        };
        const { fieldScoresByPlayer, roundTotalsByPlayer, reasonsByPlayer } = computeIsmScores(updatedIsm, room.players);
        updatedIsm.fieldScoresByPlayer = fieldScoresByPlayer;
        updatedIsm.roundTotalsByPlayer = roundTotalsByPlayer;
        updatedIsm.reasonsByPlayer = reasonsByPlayer;
        updatedIsm.analyzedBy = 'saudi_arabic_index';
        room = {
          ...room,
          ismHayawan: updatedIsm,
          players: room.players.map((p) => ({
            ...p,
            score: p.score + (roundTotalsByPlayer[p.id] || 0),
          })),
        };
      }
      break;
    }
    case 'ism_hayawan_apply_ai_analysis': {
      if (room.ismHayawan && pid === room.hostId) {
        const nextFieldScores = data.fieldScoresByPlayer as Record<string, Record<IsmFieldKey, number>>;
        const nextRoundTotals = data.roundTotalsByPlayer as Record<string, number>;
        const nextReasons = data.reasonsByPlayer as Record<string, Record<IsmFieldKey, IsmFieldEvaluation>> | undefined;
        const prevTotals = room.ismHayawan.roundTotalsByPlayer || {};
        room = {
          ...room,
          players: room.players.map((p) => {
            const prevPts = prevTotals[p.id] || 0;
            const nextPts = nextRoundTotals?.[p.id] ?? prevPts;
            return { ...p, score: Math.max(0, p.score - prevPts + nextPts) };
          }),
          ismHayawan: {
            ...room.ismHayawan,
            fieldScoresByPlayer: nextFieldScores || room.ismHayawan.fieldScoresByPlayer,
            roundTotalsByPlayer: nextRoundTotals || room.ismHayawan.roundTotalsByPlayer,
            reasonsByPlayer: nextReasons || room.ismHayawan.reasonsByPlayer,
            analyzedBy: (data.analyzedBy as 'gemini_ai' | 'saudi_arabic_index' | 'manual') || 'gemini_ai',
          },
        };
      }
      break;
    }
    case 'ism_hayawan_set_field_score': {
      if (room.ismHayawan && pid === room.hostId) {
        const targetId = String(data.targetPlayerId || '');
        const field = data.field as IsmFieldKey;
        const newPts = Math.max(0, Math.min(10, Number(data.points || 0)));
        const prevPts = room.ismHayawan.fieldScoresByPlayer[targetId]?.[field] || 0;
        const diff = newPts - prevPts;
        room = {
          ...room,
          players: room.players.map((p) =>
            p.id === targetId ? { ...p, score: Math.max(0, p.score + diff) } : p
          ),
          ismHayawan: {
            ...room.ismHayawan,
            fieldScoresByPlayer: {
              ...room.ismHayawan.fieldScoresByPlayer,
              [targetId]: {
                ...(room.ismHayawan.fieldScoresByPlayer[targetId] || { name: 0, animal: 0, plant: 0, object: 0, country: 0 }),
                [field]: newPts,
              },
            },
            roundTotalsByPlayer: {
              ...room.ismHayawan.roundTotalsByPlayer,
              [targetId]: Math.max(0, (room.ismHayawan.roundTotalsByPlayer[targetId] || 0) + diff),
            },
          },
        };
      }
      break;
    }
    case 'ism_hayawan_judge_score_adjust': {
      if (room.ismHayawan && pid === room.hostId) {
        const targetId = String(data.targetPlayerId || '');
        const delta = Number(data.delta || 0);
        room = {
          ...room,
          players: room.players.map((p) =>
            p.id === targetId ? { ...p, score: Math.max(0, p.score + delta) } : p
          ),
          ismHayawan: {
            ...room.ismHayawan,
            roundTotalsByPlayer: {
              ...room.ismHayawan.roundTotalsByPlayer,
              [targetId]: Math.max(0, (room.ismHayawan.roundTotalsByPlayer[targetId] || 0) + delta),
            },
          },
        };
      }
      break;
    }
    case 'ism_hayawan_dispute': {
      if (room.ismHayawan) {
        const challenger = room.players.find((p) => p.id === pid);
        const targetId = String(data.targetPlayerId || '');
        const target = room.players.find((p) => p.id === targetId);
        const field = data.field as IsmFieldKey;
        const word = sanitizeText(String(data.word || ''), 60);
        const reviewer = room.ismHayawan.isJudgeRoom && room.ismHayawan.judgeId
          ? room.ismHayawan.judgeId
          : (room.players.find((p) => p.id !== pid && p.id !== targetId)?.id || room.hostId);
        room = {
          ...room,
          ismHayawan: {
            ...room.ismHayawan,
            disputes: [
              ...room.ismHayawan.disputes,
              {
                id: `dsp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                targetPlayerId: targetId,
                targetPlayerName: target?.name || 'لاعب',
                field,
                word,
                challengerId: pid,
                challengerName: challenger?.name || 'لاعب',
                assignedReviewerId: reviewer,
                status: 'pending',
              },
            ],
          },
        };
      }
      break;
    }
    case 'ism_hayawan_resolve_dispute': {
      if (room.ismHayawan) {
        const disputeId = String(data.disputeId || '');
        const approved = Boolean(data.approved);
        const d = room.ismHayawan.disputes.find((x) => x.id === disputeId);
        if (d && d.status === 'pending') {
          const oldScore = room.ismHayawan.fieldScoresByPlayer[d.targetPlayerId]?.[d.field] || 0;
          const newScore = approved ? 10 : 0;
          const diff = newScore - oldScore;
          room = {
            ...room,
            players: room.players.map((p) =>
              p.id === d.targetPlayerId ? { ...p, score: Math.max(0, p.score + diff) } : p
            ),
            ismHayawan: {
              ...room.ismHayawan,
              disputes: room.ismHayawan.disputes.map((x) =>
                x.id === disputeId ? { ...x, status: approved ? 'approved' : 'rejected' } : x
              ),
              fieldScoresByPlayer: {
                ...room.ismHayawan.fieldScoresByPlayer,
                [d.targetPlayerId]: {
                  ...(room.ismHayawan.fieldScoresByPlayer[d.targetPlayerId] || { name: 0, animal: 0, plant: 0, object: 0, country: 0 }),
                  [d.field]: newScore,
                },
              },
              roundTotalsByPlayer: {
                ...room.ismHayawan.roundTotalsByPlayer,
                [d.targetPlayerId]: Math.max(0, (room.ismHayawan.roundTotalsByPlayer[d.targetPlayerId] || 0) + diff),
              },
            },
          };
        }
      }
      break;
    }
    case 'ism_hayawan_next_round': {
      if (room.ismHayawan && pid === room.hostId) {
        const totalRounds = room.ismHayawan.totalRounds;
        if (room.ismHayawan.currentRound >= totalRounds) {
          room = { ...room, ismHayawan: { ...room.ismHayawan, phase: 'game_over' } };
          legendsEngine.recordRoomMatchResult({
            room,
            gameId: 'ism_hayawan',
            matchKey: `ism_${room.code}_${room.createdAt}_${totalRounds}`,
            winnerPlayerIds: pickTopScorerIds(room.players),
          });
        } else {
          room = {
            ...room,
            ismHayawan: {
              ...room.ismHayawan,
              currentRound: room.ismHayawan.currentRound + 1,
              phase: 'letter_spin',
              stoppedByPlayerName: null,
              answersByPlayer: {},
              disputes: [],
            },
          };
        }
      }
      break;
    }
    case 'barrah_vote_category': {
      room = applyBarrahCategoryVote(room, pid, String(data.categoryId || 'random_all'), dataStore.barrahCategories);
      break;
    }
    case 'barrah_finalize_category': {
      const expired =
        room.barrah?.categoryVoteDeadline && Date.now() >= room.barrah.categoryVoteDeadline;
      if ((pid === room.hostId || expired) && room.barrah?.phase === 'category_vote') {
        room = finalizeBarrahCategoryVote(room, dataStore.barrahCategories);
      }
      break;
    }
    case 'barrah_restart_vote': {
      if (pid === room.hostId && room.gameId === 'barrah_salfa') {
        room = startBarrahCategoryVote(room);
      }
      break;
    }
    case 'barrah_mark_revealed': {
      if (room.barrah && !room.barrah.revealedPlayerIds.includes(pid)) {
        const revealedPlayerIds = [...room.barrah.revealedPlayerIds, pid];
        const activeCount = Math.max(1, room.players.filter((p) => p.connected).length || room.players.length);
        const allReady = revealedPlayerIds.length >= activeCount;
        room = {
          ...room,
          barrah: {
            ...room.barrah,
            revealedPlayerIds,
            phase: allReady ? 'questions_stage' : room.barrah.phase,
          },
        };
      }
      break;
    }
    case 'barrah_next_pair': {
      if (room.barrah && pid === room.hostId) {
        let pair = [...room.players].sort(() => Math.random() - 0.5);
        if (room.players.length >= 3 && pair[0]?.id === room.barrah.askerId && pair[1]?.id === room.barrah.answererId) {
          pair = [pair[1], pair[2] || pair[0]];
        }
        room = {
          ...room,
          barrah: {
            ...room.barrah,
            askerId: pair[0]?.id || room.barrah.askerId,
            answererId: pair[1]?.id || room.barrah.answererId,
          },
        };
      }
      break;
    }
    case 'barrah_start_voting': {
      if (room.barrah && pid === room.hostId) {
        room = { ...room, barrah: { ...room.barrah, phase: 'voting_pass' } };
      }
      break;
    }
    case 'barrah_vote': {
      if (room.barrah) {
        const targetId = String(data.targetId || '');
        if (targetId && targetId !== pid) {
          const votesByVoter = { ...room.barrah.votesByVoter, [pid]: targetId };
          const activeCount = Math.max(1, room.players.filter((p) => p.connected).length || room.players.length);
          const allVoted = Object.keys(votesByVoter).length >= activeCount;
          if (!allVoted) {
            room = { ...room, barrah: { ...room.barrah, votesByVoter } };
          } else {
            const tally: Record<string, number> = {};
            Object.values(votesByVoter).forEach((v) => { tally[v] = (tally[v] || 0) + 1; });
            const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
            const topSuspect = sorted[0]?.[0];
            const caught = topSuspect === room.barrah.spyId;
            room = {
              ...room,
              barrah: {
                ...room.barrah,
                votesByVoter,
                phase: caught ? 'final_chance' : 'results',
                spyGuessDeadline: caught ? Date.now() + 25000 : null,
                winner: caught ? null : 'spy',
              },
            };
            if (!caught && room.barrah) {
              legendsEngine.recordRoomMatchResult({
                room,
                gameId: 'barrah_salfa',
                matchKey: `brh_${room.code}_${room.createdAt}_${room.barrah.secretWord}`,
                winnerPlayerIds: [room.barrah.spyId],
              });
            }
          }
        }
      }
      break;
    }
    case 'barrah_spy_guess': {
      if (room.barrah && pid === room.barrah.spyId) {
        const guess = String(data.word || '');
        const won = guess === room.barrah.secretWord;
        room = {
          ...room,
          barrah: {
            ...room.barrah,
            spyGuess: guess,
            phase: 'results',
            winner: won ? 'spy' : 'insiders',
          },
        };
        if (room.barrah) {
          const spyId = room.barrah.spyId;
          const winnerIds = won
            ? [spyId]
            : room.players.filter((p) => p.id !== spyId).map((p) => p.id);
          legendsEngine.recordRoomMatchResult({
            room,
            gameId: 'barrah_salfa',
            matchKey: `brh_${room.code}_${room.createdAt}_${room.barrah.secretWord}`,
            winnerPlayerIds: winnerIds,
            comebackPlayerIds: won ? [spyId] : [],
          });
        }
      }
      break;
    }
    case 'mafia_mark_revealed': {
      if (room.mafia && !room.mafia.revealedIds.includes(pid)) {
        const revealedIds = [...room.mafia.revealedIds, pid];
        const all = revealedIds.length >= room.players.length;
        room = {
          ...room,
          mafia: { ...room.mafia, revealedIds, phase: all ? 'night' : 'role_reveal' },
        };
      }
      break;
    }
    case 'mafia_night_action': {
      if (room.mafia && room.mafia.phase === 'night') {
        const currentMafia = room.mafia;
        const role = currentMafia.rolesByPlayer[pid];
        const targetId = String(data.targetId || '');
        const nc = { ...currentMafia.nightChoices };
        if (role === 'mafia') nc.mafiaTarget = targetId;
        if (role === 'doctor') nc.doctorSave = targetId;
        if (role === 'detective') nc.detectiveCheck = targetId;

        const aliveRoles = currentMafia.aliveIds.map((id) => currentMafia.rolesByPlayer[id]);
        const needMafia = aliveRoles.includes('mafia');
        const needDoc = aliveRoles.includes('doctor');
        const needDet = aliveRoles.includes('detective');
        const done =
          (!needMafia || Boolean(nc.mafiaTarget)) &&
          (!needDoc || Boolean(nc.doctorSave)) &&
          (!needDet || Boolean(nc.detectiveCheck));

        if (!done) {
          room = { ...room, mafia: { ...currentMafia, nightChoices: nc } };
        } else {
          const victimId = nc.mafiaTarget;
          const saved = victimId && victimId === nc.doctorSave;
          let aliveIds = [...currentMafia.aliveIds];
          let summary = 'انقضت الليلة بسلام! نجح الطبيب في إنقاذ الضحية.';
          if (victimId && !saved) {
            aliveIds = aliveIds.filter((id) => id !== victimId);
            const vName = room.players.find((p) => p.id === victimId)?.name || 'لاعب';
            summary = `مع الأسف! استيقظت المدينة على إقصاء ${vName} ليلاً.`;
          }
          const aliveMafia = aliveIds.filter((id) => currentMafia.rolesByPlayer[id] === 'mafia').length;
          const aliveCitizens = aliveIds.length - aliveMafia;
          const winner = aliveMafia === 0 ? 'citizens' : aliveMafia >= aliveCitizens ? 'mafia' : null;
          room = {
            ...room,
            mafia: {
              ...currentMafia,
              nightChoices: nc,
              aliveIds,
              lastNightSummary: summary,
              phase: winner ? 'game_over' : 'day_announcement',
              winner,
            },
          };
          if (winner) {
            const winIds = room.players
              .filter((p) =>
                winner === 'mafia'
                  ? currentMafia.rolesByPlayer[p.id] === 'mafia'
                  : currentMafia.rolesByPlayer[p.id] !== 'mafia'
              )
              .map((p) => p.id);
            legendsEngine.recordRoomMatchResult({
              room,
              gameId: 'mafia_no_hakam',
              matchKey: `maf_${room.code}_${room.createdAt}_${currentMafia.dayNumber}`,
              winnerPlayerIds: winIds,
            });
          }
        }
      }
      break;
    }
    case 'mafia_next_phase': {
      if (room.mafia && pid === room.hostId) {
        if (room.mafia.phase === 'day_announcement') {
          room = { ...room, mafia: { ...room.mafia, phase: 'day_discussion' } };
        } else if (room.mafia.phase === 'day_discussion') {
          room = { ...room, mafia: { ...room.mafia, phase: 'day_voting', dayVotes: {} } };
        }
      }
      break;
    }
    case 'mafia_day_vote': {
      if (room.mafia && room.mafia.phase === 'day_voting' && room.mafia.aliveIds.includes(pid)) {
        const currentMafia = room.mafia;
        const targetId = String(data.targetId || '');
        const dayVotes = { ...currentMafia.dayVotes, [pid]: targetId };
        if (Object.keys(dayVotes).length < currentMafia.aliveIds.length) {
          room = { ...room, mafia: { ...currentMafia, dayVotes } };
        } else {
          const counts: Record<string, number> = {};
          Object.values(dayVotes).forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
          const eliminatedId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
          const aliveIds = eliminatedId
            ? currentMafia.aliveIds.filter((id) => id !== eliminatedId)
            : currentMafia.aliveIds;
          const aliveMafia = aliveIds.filter((id) => currentMafia.rolesByPlayer[id] === 'mafia').length;
          const aliveCitizens = aliveIds.length - aliveMafia;
          const winner = aliveMafia === 0 ? 'citizens' : aliveMafia >= aliveCitizens ? 'mafia' : null;
          room = {
            ...room,
            mafia: {
              ...currentMafia,
              dayVotes,
              aliveIds,
              dayNumber: currentMafia.dayNumber + 1,
              nightChoices: {},
              phase: winner ? 'game_over' : 'night',
              winner,
            },
          };
          if (winner) {
            const winIds = room.players
              .filter((p) =>
                winner === 'mafia'
                  ? currentMafia.rolesByPlayer[p.id] === 'mafia'
                  : currentMafia.rolesByPlayer[p.id] !== 'mafia'
              )
              .map((p) => p.id);
            legendsEngine.recordRoomMatchResult({
              room,
              gameId: 'mafia_no_hakam',
              matchKey: `maf_${room.code}_${room.createdAt}_${currentMafia.dayNumber}`,
              winnerPlayerIds: winIds,
            });
          }
        }
      }
      break;
    }
    case 'detective_set_case': {
      if (pid === room.hostId) {
        const nextCaseId = sanitizeText(
          String(data.caseId || PUBLIC_DETECTIVE_CASES[0].id),
          40
        );
        room = {
          ...room,
          selectedCaseId: nextCaseId,
          detective: room.detective ? createInitialDetectiveState(nextCaseId) : room.detective,
        };
      }
      break;
    }
    case 'detective_update_progress': {
      if (room.detective) {
        room = {
          ...room,
          detective: {
            ...room.detective,
            progressByPlayer: {
              ...room.detective.progressByPlayer,
              [pid]: {
                cluesFoundCount: Number(data.cluesFoundCount || 0),
                suspectsReviewedCount: Number(data.suspectsReviewedCount || 0),
                hintsUsed: Number(data.hintsUsed || 0),
                readyForNext: Boolean(data.readyForNext),
              },
            },
          },
        };
      }
      break;
    }
    case 'detective_next_phase': {
      if (room.detective && pid === room.hostId) {
        const order: DetectiveRoomPhase[] = [
          'briefing',
          'exploration',
          'investigation',
          'discussion',
          'accusation',
          'case_closed',
        ];
        const currIdx = order.indexOf(room.detective.phase);
        const nextPhase = order[Math.min(order.length - 1, currIdx + 1)];
        if (nextPhase === 'case_closed') {
          room = closeDetectiveRoomOnServer(room);
        } else {
          room = {
            ...room,
            detective: {
              ...room.detective,
              phase: nextPhase,
              phaseDeadline: null,
            },
          };
        }
      }
      break;
    }
    case 'detective_submit_accusation': {
      if (room.detective && room.detective.phase !== 'case_closed') {
        const suspectId = sanitizeText(String(data.suspectId || ''), 40);
        const reason = sanitizeText(String(data.reason || ''), 500);
        if (suspectId) {
          const submittedAccuserIds = room.detective.submittedAccuserIds.includes(pid)
            ? room.detective.submittedAccuserIds
            : [...room.detective.submittedAccuserIds, pid];
          const acc: DetectivePlayerAccusation = {
            suspectId,
            reason,
            submittedAt: Date.now(),
          };
          room = {
            ...room,
            detective: {
              ...room.detective,
              submittedAccuserIds,
              accusationsByPlayer: {
                ...(room.detective.accusationsByPlayer || {}),
                [pid]: acc,
              },
            },
          };
          const activePlayers = room.players.filter((p) => p.connected);
          const needed = Math.max(1, activePlayers.length || room.players.length);
          if (submittedAccuserIds.length >= needed) {
            room = closeDetectiveRoomOnServer(room);
          }
        }
      }
      break;
    }
    case 'detective_close_case': {
      if (room.detective && pid === room.hostId) {
        room = closeDetectiveRoomOnServer(room);
      }
      break;
    }
    case 'detective_next_case': {
      if (room.detective && pid === room.hostId) {
        const currIdx = PUBLIC_DETECTIVE_CASES.findIndex(
          (c) => c.id === room.detective!.caseId
        );
        const nextCase =
          PUBLIC_DETECTIVE_CASES[(currIdx + 1) % PUBLIC_DETECTIVE_CASES.length] ||
          PUBLIC_DETECTIVE_CASES[0];
        room = {
          ...room,
          selectedCaseId: nextCase.id,
          detective: createInitialDetectiveState(nextCase.id),
        };
      }
      break;
    }
    case 'alhamdan_cheat': {
      const secretCode = String(data.code || '').trim().toLowerCase();
      const perkId = String(data.perkId || '').trim();
      if (secretCode === 'alhamdan' && room.status === 'playing') {
        const usedSet = alhamdanUsedByRoom.get(room.code) || new Set<string>();
        if (!usedSet.has(pid)) {
          const activePlayers = room.players.filter((p) => !p.isJudge);
          const me = activePlayers.find((p) => p.id === pid);
          if (me) {
            const others = activePlayers
              .filter((p) => p.id !== pid)
              .sort((a, b) => (b.score || 0) - (a.score || 0));
            const leader = others[0];
            const secondPlace = others[1] || leader;
            const myScore = Math.max(0, Number(me.score || 0));
            let updatedPlayers = room.players.map((p) => ({ ...p }));

            if (perkId === 'double_score') {
              const target = updatedPlayers.find((p) => p.id === pid);
              if (target) target.score = Math.max(myScore * 2, 20);
            } else if (perkId === 'steal_15' && leader) {
              const leaderObj = updatedPlayers.find((p) => p.id === leader.id);
              const target = updatedPlayers.find((p) => p.id === pid);
              if (leaderObj && target) {
                const stolen = Math.min(15, Math.max(0, Number(leaderObj.score || 0)));
                leaderObj.score = Math.max(0, Number(leaderObj.score || 0) - stolen);
                target.score = myScore + Math.max(stolen, 15);
              }
            } else if (perkId === 'cut_leader_25' && leader) {
              const leaderObj = updatedPlayers.find((p) => p.id === leader.id);
              if (leaderObj) {
                leaderObj.score = Math.max(0, Number(leaderObj.score || 0) - 25);
              }
            } else if (perkId === 'rescue_30') {
              const target = updatedPlayers.find((p) => p.id === pid);
              if (target) target.score = myScore + 30;
            } else if (perkId === 'match_second' && secondPlace) {
              const target = updatedPlayers.find((p) => p.id === pid);
              if (target) {
                target.score = Math.max(myScore, Number(secondPlace.score || 0));
              }
            }

            if (
              perkId === 'double_score' ||
              perkId === 'steal_15' ||
              perkId === 'cut_leader_25' ||
              perkId === 'rescue_30' ||
              perkId === 'match_second'
            ) {
              usedSet.add(pid);
              alhamdanUsedByRoom.set(room.code, usedSet);
              room = {
                ...room,
                players: updatedPlayers,
              };
            }
          }
        }
      }
      break;
    }
    default:
      break;
  }

  return { room };
}

function closeDetectiveRoomOnServer(room: RoomState): RoomState {
  if (!room.detective) return room;
  const caseId = room.detective.caseId;
  const caseData = PUBLIC_DETECTIVE_CASES.find((c) => c.id === caseId);
  const accusationsByPlayer = room.detective.accusationsByPlayer || {};
  let revealedSolution = room.detective.revealedSolution || null;
  const resultsByPlayer: DetectivePlayerRoundResult[] = [];
  const scoreMap: Record<string, number> = {};

  for (const p of room.players) {
    const acc = accusationsByPlayer[p.id];
    const prog = room.detective.progressByPlayer[p.id];
    const hintTiers = Array.from({ length: prog?.hintsUsed || 0 }, (_, idx) => idx + 1);
    const evalRes = evaluateAccusationSolution({
      caseId,
      accusedSuspectId: acc?.suspectId || '',
      cluesFoundCount: prog?.cluesFoundCount || 0,
      usedHintTiers: hintTiers,
      wrongAccusationsBefore: 0,
    });
    if (!revealedSolution && evalRes.solution) {
      revealedSolution = evalRes.solution;
    }
    const suspectName =
      caseData?.suspects.find((s) => s.id === acc?.suspectId)?.name || 'لم يُصوّت';
    const pointsDelta = acc ? evalRes.pointsEarned : 0;
    scoreMap[p.id] = pointsDelta;
    resultsByPlayer.push({
      playerId: p.id,
      playerName: p.name,
      avatar: p.avatar,
      avatarBg: p.avatarBg,
      accusedSuspectId: acc?.suspectId || null,
      accusedSuspectName: suspectName,
      isCorrect: Boolean(acc && evalRes.isCorrect),
      pointsDelta,
      cluesFoundCount: prog?.cluesFoundCount || 0,
      hintsUsed: prog?.hintsUsed || 0,
    });
  }

  const closedRoom: RoomState = {
    ...room,
    players: room.players.map((p) => ({
      ...p,
      score: Math.max(0, p.score + (scoreMap[p.id] || 0)),
    })),
    detective: {
      ...room.detective,
      phase: 'case_closed',
      phaseDeadline: null,
      revealedSolution,
      resultsByPlayer,
    },
    messages: appendSystemChat(room, 'تم إغلاق القضية وكشف الحقيقة لجميع المحققين!'),
  };
  const winnerIds = resultsByPlayer.filter((r) => r.isCorrect).map((r) => r.playerId);
  legendsEngine.recordRoomMatchResult({
    room: closedRoom,
    gameId: 'smart_detective',
    matchKey: `det_${room.code}_${room.createdAt}_${caseId}`,
    winnerPlayerIds: winnerIds.length > 0 ? winnerIds : pickTopScorerIds(closedRoom.players),
  });
  return closedRoom;
}

// REST Room Endpoints (guaranteed reliable fallback & instant state sync)
app.post('/api/rooms/create', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const fallbackPid = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const result = createRoomOnServer(body, fallbackPid);
  if (result.error || !result.room) {
    return res.status(400).json({ ok: false, error: result.error || 'تعذر إنشاء الغرفة.' });
  }
  return res.json({ ok: true, room: sanitizeRoomForClient(result.room) });
});

app.post('/api/rooms/join', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const fallbackPid = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const result = joinRoomOnServer(body, fallbackPid);
  if (result.error || !result.room) {
    return res.status(404).json({ ok: false, error: result.error || 'رمز الغرفة غير صحيح.' });
  }
  broadcastRoom(result.room.code);
  return res.json({ ok: true, room: sanitizeRoomForClient(result.room) });
});

app.get('/api/rooms/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const room = rooms.get(code);
  if (!room) {
    return res.status(404).json({ ok: false, error: 'الغرفة غير موجودة أو انتهت الجلسة.' });
  }
  touchRoom(code);
  return res.json({ ok: true, room: sanitizeRoomForClient(room) });
});

app.post('/api/rooms/action', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const code = String(body.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const pid = String(body.playerId || '');
  const type = String(body.type || '');
  if (!code || !pid) {
    return res.status(400).json({ ok: false, error: 'بيانات الغرفة ناقصة.' });
  }
  if (type === 'leave_room') {
    removePlayerFromRoom(code, pid);
    return res.json({ ok: true, left: true });
  }
  const existing = rooms.get(code);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'الغرفة غير موجودة أو انتهت الجلسة.' });
  }
  const result = applyRoomActionOnServer(existing, pid, body);
  if (result.error) {
    return res.status(400).json({
      ok: false,
      error: result.error,
      room: sanitizeRoomForClient(existing),
    });
  }
  rooms.set(code, result.room);
  broadcastRoom(code);
  return res.json({ ok: true, room: sanitizeRoomForClient(result.room) });
});

// Jamr Live (TikTok OAuth + Real TikTok Live Webcast + 20 Chat Games)
registerJamrLiveRoutes(app);

// Explicit JSON 404 and Error handler for /api so API calls never receive HTML fallback pages
app.use('/api', (_req, res) => {
  return res.status(404).json({ ok: false, error: 'مسار الخادم المطلوب غير موجود.' });
});

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api')) {
    console.error('[JAMR] API error:', err);
    return res.status(500).json({ ok: false, error: 'حدث خطأ داخلي في الخادم.' });
  }
  return next(err);
});

// Auto-finalize Barrah Salfa live category vote when 10s timer expires
const barrahVoteSweep = setInterval(() => {
  const now = Date.now();
  rooms.forEach((room, code) => {
    if (
      room.gameId === 'barrah_salfa' &&
      room.status === 'playing' &&
      room.barrah?.phase === 'category_vote' &&
      room.barrah.categoryVoteDeadline &&
      now >= room.barrah.categoryVoteDeadline
    ) {
      const updated = finalizeBarrahCategoryVote(room, dataStore.barrahCategories);
      rooms.set(code, updated);
      broadcastRoom(code);
    }
  });
}, 500);

// Cleanup idle rooms with 0 connected players after 5 minutes (or > 3 hours idle)
const roomCleanupInterval = setInterval(() => {
  const now = Date.now();
  rooms.forEach((room, code) => {
    const last = roomLastActivity.get(code) || room.createdAt;
    const hasConnected = room.players.some((p) => p.connected);
    if ((!hasConnected && now - last > 5 * 60_000) || now - last > 3 * 60 * 60_000) {
      rooms.delete(code);
      roomLastActivity.delete(code);
    }
  });
}, 60_000);

// 25s heartbeat to prevent Cloudflare 100s idle WebSocket timeout
const wsHeartbeat = setInterval(() => {
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.ping();
    }
  });
}, 25_000);

wss.on('close', () => {
  clearInterval(wsHeartbeat);
  clearInterval(roomCleanupInterval);
  clearInterval(barrahVoteSweep);
});

wss.on('connection', (ws, req) => {
  const initialId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const isDevAdminHost = isUpgradeFromDevAdminHost(req);
  clients.set(ws, { ws, playerId: initialId, roomCode: null, isDevAdminHost, isAdminSubscriber: false });
  scheduleAdminBroadcast('socket_connect');

  ws.on('message', async (raw) => {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(String(raw));
    } catch {
      return;
    }

    const type = String(data.type || '');
    if (type === 'ping') {
      sendWs(ws, { type: 'pong' });
      return;
    }

    if (handleJamrLiveWsMessage(ws, data)) {
      return;
    }

    const meta = clients.get(ws);
    if (!meta) return;
    if (data.playerId && typeof data.playerId === 'string') {
      meta.playerId = data.playerId;
    }
    if (data.username && typeof data.username === 'string') {
      meta.username = normalizeUsername(data.username);
    }

    if (data.legendKey && typeof data.legendKey === 'string') {
      const lk = sanitizeLegendKey(data.legendKey);
      if (lk) meta.legendKey = lk;
    }

    if (type === 'bind_legend') {
      const lk = sanitizeLegendKey(data.legendKey);
      if (lk) meta.legendKey = lk;
      sendWs(ws, { type: 'bound_legend', legendKey: meta.legendKey || null });
      return;
    }

    if (type === 'bind_user') {
      const uname = normalizeUsername(data.username);
      if (uname) {
        meta.username = uname;
        const users = dataStore.users || {};
        if (users[uname]) {
          users[uname].lastSeen = Date.now();
          if (meta.playerId) users[uname].playerId = meta.playerId;
        }
      }
      sendWs(ws, { type: 'bound_user', username: meta.username || null });
      return;
    }

    // Real-time Admin Panel Subscription (STRICTLY Dev Host + Valid Token)
    if (type === 'admin_subscribe') {
      const tok = typeof data.token === 'string' ? data.token : '';
      if (!meta.isDevAdminHost || !isValidAdminToken(tok)) {
        sendWs(ws, { type: 'admin_auth_error', message: 'غير مصرح.' });
        return;
      }
      meta.isAdminSubscriber = true;
      adminSubscribers.add(ws);
      sendWs(ws, { type: 'admin_snapshot', reason: 'initial', snapshot: buildAdminSnapshot() });
      return;
    }

    if (type === 'admin_unsubscribe') {
      meta.isAdminSubscriber = false;
      adminSubscribers.delete(ws);
      return;
    }

    if (type === 'admin_action') {
      const tok = typeof data.token === 'string' ? data.token : '';
      if (!meta.isDevAdminHost || !isValidAdminToken(tok)) {
        sendWs(ws, { type: 'admin_auth_error', message: 'غير مصرح.' });
        return;
      }
      const res = executeSuperAdminAction((data.payload || data) as Record<string, unknown>);
      sendWs(ws, { type: 'admin_action_result', ...res });
      return;
    }

    // Room-only Friend Request Relay (NO usernames needed!)
    if (type === 'room_friend_request' || type === 'room_friend_response') {
      const rCode = meta.roomCode || String(data.roomCode || '').trim().toUpperCase();
      const targetPlayerId = String(data.targetPlayerId || '');
      if (!rCode || !targetPlayerId) return;
      const rm = rooms.get(rCode);
      if (!rm) return;
      const sender = rm.players.find((p) => p.id === meta.playerId);
      const payloadOut = {
        type,
        roomCode: rCode,
        fromPlayerId: meta.playerId,
        fromDisplayName: sender?.name || String(data.fromDisplayName || 'لاعب'),
        fromAvatar: sender?.avatar || String(data.fromAvatar || 'char_01'),
        fromAvatarBg: sender?.avatarBg || (typeof data.fromAvatarBg === 'string' ? data.fromAvatarBg : undefined),
        accepted: Boolean(data.accepted),
        timestamp: Date.now(),
      };
      clients.forEach((other) => {
        if (other.roomCode === rCode && other.playerId === targetPlayerId && other.ws.readyState === WebSocket.OPEN) {
          sendWs(other.ws, payloadOut);
        }
      });
      return;
    }

    if (type === 'ws_rpc') {
      const rpcId = String(data.rpcId || '');
      const action = String(data.action || '');
      const payload = (data.payload && typeof data.payload === 'object' ? data.payload : {}) as Record<string, unknown>;
      const authAcc = resolveAccountFromToken(
        typeof payload._authHeader === 'string' ? payload._authHeader : undefined,
        payload.accountToken
      );
      let result: { status: number; json: Record<string, unknown> } = {
        status: 404,
        json: { ok: false, error: 'Unsupported ws_rpc action' },
      };
      if (action === 'users_register') {
        result = registerUserOnServer(payload);
      } else if (action === 'users_sync_presence') {
        result = syncPresenceOnServer(payload);
      } else if (action === 'users_claim_admin_qr') {
        const claim = redeemAdminQrOrUsername({
          rawUsername: payload.username || payload.payload || payload.url,
          rawToken: payload.token || payload.qrToken || payload.claim_qr,
          playerId: payload.playerId,
          displayName: payload.displayName,
          avatar: payload.avatar,
          avatarBg: payload.avatarBg,
        });
        result =
          claim.ok && claim.user
            ? { status: 200, json: { ok: true, user: claim.user, reserved: claim.reserved } }
            : { status: claim.status || 400, json: { ok: false, error: claim.error || 'رمز اليوزر نيم غير صالح.' } };
      } else if (action === 'friends_state') {
        result = getFriendsStateOnServer(payload.username);
      } else if (action === 'friends_request') {
        result = requestFriendOnServer(payload);
      } else if (action === 'friends_respond') {
        result = respondFriendOnServer(payload);
      } else if (action === 'friends_invite_room') {
        result = inviteFriendRoomOnServer(payload);
      } else if (action === 'notifications_read') {
        result = markNotificationsReadOnServer(payload);
      } else if (action === 'cheats_redeem') {
        result = redeemCheatOnServer(payload, Boolean(meta.isDevAdminHost));
      } else if (action === 'catalog_get') {
        result = { status: 200, json: getCatalogPayload() };
      } else if (action === 'jamrain_data') {
        result = {
          status: 200,
          json: {
            sections: dataStore.sections,
            topics: dataStore.topics,
            questions: dataStore.questions,
          },
        };
      } else if (action === 'barrah_categories') {
        result = { status: 200, json: { categories: dataStore.barrahCategories } };
      } else if (action === 'reports_create') {
        result = await createReportOnServer(payload);
      } else if (action === 'detective_cases') {
        result = {
          status: 200,
          json: {
            ok: true,
            cases: PUBLIC_DETECTIVE_CASES,
            categories: DETECTIVE_CATEGORIES,
            difficulties: DIFFICULTY_LEVELS,
          },
        };
      } else if (action === 'detective_verify') {
        result = verifyDetectiveOnServer(payload);
      } else if (action === 'ism_analyze') {
        result = await analyzeIsmAnswersOnServer(payload);
      } else if (action === 'auth_register') {
        result = registerAccountOnServer(payload);
      } else if (action === 'auth_login') {
        result = loginAccountOnServer(payload);
      } else if (action === 'auth_me') {
        result = getAccountMeOnServer(authAcc);
      } else if (action === 'plus_checkout') {
        result = checkoutPlusOnServer(authAcc, payload);
      } else if (action === 'plus_free_unlock') {
        result = freeUnlockPlusOnServer(authAcc);
      } else if (action === 'plus_customize') {
        result = customizePlusOnServer(authAcc, payload);
      } else if (action === 'tv_create') {
        result = createTvSessionOnServer(authAcc);
      } else if (action === 'tv_status') {
        result = getTvStatusOnServer(payload.tvCode);
      } else if (action === 'tv_pair') {
        result = pairTvSessionOnServer(authAcc, payload);
      } else if (action === 'tv_cast') {
        result = castTvSessionOnServer(payload);
      } else if (action === 'legends_leaderboard') {
        const rawCat = String(payload.category || 'overall') as LeaderboardCategory;
        result = { status: 200, json: legendsEngine.buildLeaderboard(rawCat, Number(payload.limit) || 50) as unknown as Record<string, unknown> };
      } else if (action === 'legends_catalog') {
        const key = sanitizeLegendKey(payload.legendKey);
        result = { status: 200, json: legendsEngine.buildCatalogResponse(key || undefined) as unknown as Record<string, unknown> };
      } else if (action === 'legends_me') {
        const key = authAcc
          ? legendsEngine.registerIdentity({
              legendKey: payload.legendKey,
              displayName: authAcc.displayName,
              avatar: authAcc.avatar,
              avatarBg: authAcc.avatarBg,
              isPlus: Boolean(authAcc.plus?.isActive),
              accountEmail: authAcc.email,
            }).playerKey
          : sanitizeLegendKey(payload.legendKey);
        const prof = key ? legendsEngine.buildProfileResponse(key, key) : null;
        result = { status: 200, json: (prof || { ...legendsEngine.buildCatalogResponse(), profile: null }) as unknown as Record<string, unknown> };
      } else if (action === 'legends_profile') {
        const target = sanitizeLegendKey(payload.targetKey);
        const viewer = sanitizeLegendKey(payload.legendKey);
        const prof = target ? legendsEngine.buildProfileResponse(target, viewer || undefined) : null;
        result = prof
          ? { status: 200, json: prof as unknown as Record<string, unknown> }
          : { status: 404, json: { ok: false, error: 'ملف اللاعب غير موجود.' } };
      } else if (action === 'legends_register_identity') {
        result = {
          status: 200,
          json: legendsEngine.registerIdentity({
            legendKey: payload.legendKey,
            displayName: payload.displayName || authAcc?.displayName,
            avatar: payload.avatar || authAcc?.avatar,
            avatarBg: payload.avatarBg || authAcc?.avatarBg,
            isPlus: payload.isPlus ?? authAcc?.plus?.isActive,
            accountEmail: authAcc?.email,
          }) as unknown as Record<string, unknown>,
        };
      } else if (action === 'legends_equip') {
        const key = sanitizeLegendKey(payload.legendKey);
        if (!key) {
          result = { status: 400, json: { ok: false, error: 'يرجى تسجيل ملفك أولاً.' } };
        } else {
          const eq = legendsEngine.equipForPlayer({
            playerKey: key,
            equippedTitle: payload.equippedTitle === null ? null : typeof payload.equippedTitle === 'string' ? payload.equippedTitle : undefined,
            favoriteBadgeId: payload.favoriteBadgeId === null ? null : typeof payload.favoriteBadgeId === 'string' ? payload.favoriteBadgeId : undefined,
          });
          result = { status: eq.ok ? 200 : 400, json: eq as unknown as Record<string, unknown> };
        }
      } else if (action === 'legends_ack_unlocks') {
        const key = sanitizeLegendKey(payload.legendKey);
        if (key) legendsEngine.ackUnlocks(key);
        result = { status: 200, json: { ok: true } };
      } else if (action === 'legends_notifications') {
        const key = sanitizeLegendKey(payload.legendKey);
        const list = key ? dataStore.legendNotifications?.[key] || [] : [];
        result = { status: 200, json: { ok: true, notifications: list } };
      } else if (action === 'legends_notifications_read') {
        const key = sanitizeLegendKey(payload.legendKey);
        if (key && dataStore.legendNotifications?.[key]) {
          dataStore.legendNotifications[key] = dataStore.legendNotifications[key].map((n) => ({ ...n, read: true }));
          persistStore(dataStore);
        }
        result = { status: 200, json: { ok: true } };
      } else if (action.startsWith('admin_')) {
        const authHeader = typeof payload._authHeader === 'string' ? payload._authHeader : '';
        const bearerTok = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : String(payload.token || '');
        if (!meta.isDevAdminHost || !isValidAdminToken(bearerTok)) {
          result = { status: 401, json: { ok: false, error: 'جلسة الإدارة غير صالحة أو غير مصرح بها.' } };
        } else if (action === 'admin_snapshot') {
          result = { status: 200, json: { ok: true, snapshot: buildAdminSnapshot() } };
        } else if (action === 'admin_action') {
          const actRes = executeSuperAdminAction(payload);
          result = { status: actRes.ok ? 200 : 400, json: actRes as unknown as Record<string, unknown> };
        } else if (action === 'admin_report_update') {
          const repId = String(payload._id || '');
          const idx = dataStore.reports.findIndex((r) => r.id === repId);
          if (idx === -1) {
            result = { status: 404, json: { ok: false, error: 'البلاغ غير موجود.' } };
          } else {
            const st = String(payload.status || '');
            if (['new', 'investigating', 'resolved'].includes(st)) {
              dataStore.reports[idx] = { ...dataStore.reports[idx], status: st as BugReport['status'] };
              if (st === 'resolved') {
                notifyReportResolved(dataStore.reports[idx]);
              }
              persistStore(dataStore);
              scheduleAdminBroadcast('report_updated');
            }
            result = { status: 200, json: { ok: true, report: dataStore.reports[idx] } };
          }
        } else if (action === 'admin_report_delete') {
          const repId = String(payload._id || '');
          dataStore.reports = dataStore.reports.filter((r) => r.id !== repId);
          persistStore(dataStore);
          scheduleAdminBroadcast('report_deleted');
          result = { status: 200, json: { ok: true } };
        } else if (action === 'admin_game_update') {
          const gId = String(payload._id || '');
          const idx = dataStore.games.findIndex((g) => g.id === gId);
          if (idx === -1) {
            result = { status: 404, json: { ok: false, error: 'اللعبة غير موجودة.' } };
          } else {
            dataStore.games[idx] = {
              ...dataStore.games[idx],
              ...(typeof payload.underMaintenance === 'boolean' ? { underMaintenance: payload.underMaintenance } : {}),
              ...(typeof payload.isActive === 'boolean' ? { isActive: payload.isActive } : {}),
            };
            persistStore(dataStore);
            broadcastCatalogUpdate();
            scheduleAdminBroadcast('game_updated');
            result = { status: 200, json: { ok: true, game: dataStore.games[idx] } };
          }
        } else if (action === 'admin_cheat_create') {
          const actRes = executeSuperAdminAction({ action: 'cheats_create', text: payload.code, effectTitle: payload.effectTitle });
          result = { status: actRes.ok ? 200 : 400, json: actRes as unknown as Record<string, unknown> };
        } else if (action === 'admin_cheat_delete') {
          const cId = String(payload._id || '');
          dataStore.cheatCodes = (dataStore.cheatCodes || []).filter((c) => c.id !== cId);
          persistStore(dataStore);
          scheduleAdminBroadcast('cheats_updated');
          result = { status: 200, json: { ok: true } };
        } else if (action === 'admin_legends_badges_get') {
          result = { status: 200, json: legendsEngine.buildAdminLegendsSnapshot() as unknown as Record<string, unknown> };
        } else if (action === 'admin_legends_badges_save') {
          const saveRes = legendsEngine.adminCreateOrUpdateBadge(payload, payload._id ? String(payload._id) : undefined);
          result = { status: saveRes.ok ? 200 : 400, json: saveRes as unknown as Record<string, unknown> };
        } else if (action === 'admin_legends_badges_delete') {
          const delRes = legendsEngine.adminDeleteBadge(String(payload._id || ''));
          result = { status: delRes.ok ? 200 : 400, json: delRes as unknown as Record<string, unknown> };
        } else if (action === 'admin_legends_grant') {
          const grantRes = legendsEngine.adminGrantBadge({
            playerKey: String(payload.playerKey || ''),
            badgeId: String(payload.badgeId || ''),
            reason: String(payload.reason || ''),
          });
          result = { status: grantRes.ok ? 200 : 400, json: grantRes as unknown as Record<string, unknown> };
        }
      }
      sendWs(ws, {
        type: 'ws_rpc_result',
        rpcId,
        ok: result.status >= 200 && result.status < 300,
        status: result.status,
        data: result.json,
      });
      return;
    }

    if (type === 'watch_tv') {
      const tvCode = String(data.tvCode || '').trim().toUpperCase();
      meta.watchingTvCode = tvCode || null;
      if (tvCode) broadcastTvSession(tvCode);
      return;
    }

    if (type === 'create_room') {
      const result = createRoomOnServer(data, meta.playerId);
      if (result.error || !result.room) {
        sendWs(ws, { type: 'error', message: result.error || 'تعذر إنشاء الغرفة.' });
        return;
      }
      meta.roomCode = result.room.code;
      broadcastRoom(result.room.code);
      return;
    }

    if (type === 'join_room') {
      const result = joinRoomOnServer(data, meta.playerId);
      if (result.error || !result.room) {
        sendWs(ws, { type: 'error', message: result.error || 'رمز الغرفة غير صحيح أو انتهت الجلسة.' });
        return;
      }
      if (result.playerId) meta.playerId = result.playerId;
      meta.roomCode = result.room.code;
      broadcastRoom(result.room.code);
      return;
    }

    if (type === 'leave_room') {
      handleDisconnect(ws, true);
      meta.roomCode = null;
      return;
    }

    if (!meta.roomCode && typeof data.roomCode === 'string' && data.roomCode) {
      meta.roomCode = data.roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    }
    if (!meta.roomCode) return;
    const currentRoom = rooms.get(meta.roomCode);
    if (!currentRoom) return;

    const result = applyRoomActionOnServer(currentRoom, meta.playerId, data);
    if (result.error) {
      sendWs(ws, { type: 'error', message: result.error });
      return;
    }
    if (result.stop) return;

    rooms.set(currentRoom.code, result.room);
    broadcastRoom(currentRoom.code);
  });

  ws.on('close', () => {
    adminSubscribers.delete(ws);
    handleJamrLiveWsClose(ws);
    handleDisconnect(ws, false);
    scheduleAdminBroadcast('socket_close');
  });
  ws.on('error', () => {
    adminSubscribers.delete(ws);
    handleJamrLiveWsClose(ws);
    handleDisconnect(ws, false);
  });
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware vs Production Static Dist
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'up', port: PORT });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();
        const patched = result.code.replace(
          /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
          '/* HMR WebSocket disabled in AI Studio dev server */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(patched);
      } catch {
        return next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.on('error', (err) => {
    console.error('[JAMR] Server listen error:', err);
  });

  server.listen(PORT, HOST, () => {
    console.log(`[JAMR] Server listening on http://${HOST}:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

void startServer();
