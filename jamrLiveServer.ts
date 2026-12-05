import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import { WebSocket } from 'ws';
import { TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';
import { sanitizeText } from './src/utils/arabicNormalize.ts';
import type { LiveSessionState, TikTokUserProfile } from './src/types/jamrLive.ts';
import { LIVE_GAMES_CATALOG } from './src/data/jamrLiveGames.ts';
import {
  appendLiveFeed,
  applyHostControlToLiveSession,
  applyTikTokGiftToLiveSession,
  createInitialLiveSession,
  finalizeLiveRound,
  processIncomingTikTokChat,
  serializeLiveStateForClient,
} from './src/shared/jamrLiveEngine.ts';

interface OAuthStateEntry {
  codeVerifier: string;
  liveId?: string;
  origin: string;
  createdAt: number;
}

interface TikTokServerSession {
  token: string;
  accessToken: string;
  profile: TikTokUserProfile;
  expiresAt: number;
}

export const DEV_TIKTOK_CALLBACK_URL =
  'https://ais-dev-r3lwqicu4lal4o5lp6pzam-546090154039.europe-west2.run.app/auth/tiktok/callback';
export const SHARED_TIKTOK_CALLBACK_URL =
  'https://ais-pre-r3lwqicu4lal4o5lp6pzam-546090154039.europe-west2.run.app/auth/tiktok/callback';

const oauthStateMap = new Map<string, OAuthStateEntry>();
const tiktokSessions = new Map<string, TikTokServerSession>();
const liveSessions = new Map<string, LiveSessionState>();
const activeTikTokConnections = new Map<string, TikTokLiveConnection>();
const liveSubscribers = new Map<WebSocket, string>(); // ws -> liveId

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie || '';
  const out: Record<string, string> = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx <= 0) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  });
  return out;
}

function resolveAppOrigin(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function getTikTokCredentials(): {
  clientKey: string;
  clientSecret: string;
  configured: boolean;
  invalidClientKey: boolean;
  keyHint: string;
} {
  const clientKey = (process.env.TIKTOK_CLIENT_KEY || '').trim().replace(/^['"]|['"]$/g, '').trim();
  const clientSecret = (process.env.TIKTOK_CLIENT_SECRET || '').trim().replace(/^['"]|['"]$/g, '').trim();
  const looksNumericOnly = /^\d+$/.test(clientKey);
  const validKeyFormat = /^[a-zA-Z0-9_-]{12,}$/.test(clientKey) && !looksNumericOnly;
  return {
    clientKey,
    clientSecret,
    configured: Boolean(clientKey && clientSecret),
    invalidClientKey: Boolean(clientKey && !validKeyFormat),
    keyHint: clientKey ? `${clientKey.slice(0, 2)}*** (${clientKey.length} خانة)` : 'غير موجود',
  };
}

function resolveTikTokSessionFromReq(req: Request): TikTokServerSession | null {
  const cookies = parseCookies(req);
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const token = bearer || cookies.jamr_tt_sid || '';
  if (!token) return null;
  const sess = tiktokSessions.get(token);
  if (!sess || Date.now() > sess.expiresAt) {
    if (token) tiktokSessions.delete(token);
    return null;
  }
  return sess;
}

function getOrCreateLiveSession(liveIdRaw: string, hostPlayerIdRaw?: string): LiveSessionState {
  const cleanId =
    String(liveIdRaw || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 20) || `LIVE${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const existing = liveSessions.get(cleanId);
  if (existing) return existing;
  const created = createInitialLiveSession(cleanId, sanitizeText(String(hostPlayerIdRaw || 'host'), 60));
  liveSessions.set(cleanId, created);
  return created;
}

function broadcastLiveState(liveId: string, extra?: { sound?: string; confetti?: boolean }): void {
  const sess = liveSessions.get(liveId);
  if (!sess) return;
  const payload = JSON.stringify({
    type: 'live_state',
    session: serializeLiveStateForClient(sess),
    fx: extra || null,
  });
  liveSubscribers.forEach((subLiveId, ws) => {
    if (subLiveId === liveId && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
}

async function disconnectTikTokWebcast(liveId: string): Promise<void> {
  const existing = activeTikTokConnections.get(liveId);
  if (existing) {
    try {
      await existing.disconnect();
    } catch {
      // ignore disconnect cleanup errors
    }
    activeTikTokConnections.delete(liveId);
  }
}

function extractUserFields(rawUser: unknown): { uniqueId: string; nickname: string; avatarUrl: string; isFollower: boolean } {
  const u = (rawUser && typeof rawUser === 'object' ? rawUser : {}) as Record<string, unknown>;
  const uniqueId = String(u.displayId || u.uniqueId || u.userId || u.id || '').trim();
  const nickname = String(u.nickname || uniqueId || 'متابع').trim();
  const avatarThumb = (u.avatarThumb && typeof u.avatarThumb === 'object' ? u.avatarThumb : {}) as Record<string, unknown>;
  const avatarMed = (u.avatarMedium && typeof u.avatarMedium === 'object' ? u.avatarMedium : {}) as Record<string, unknown>;
  const pp = (u.profilePicture && typeof u.profilePicture === 'object' ? u.profilePicture : {}) as Record<string, unknown>;
  const thumbList = Array.isArray(avatarThumb.urlList) ? avatarThumb.urlList : [];
  const medList = Array.isArray(avatarMed.urlList) ? avatarMed.urlList : [];
  const ppList = Array.isArray(pp.url) ? pp.url : Array.isArray(pp.urls) ? pp.urls : [];
  const firstAvatar = thumbList[0] || medList[0] || ppList[0];
  const avatarUrl = typeof firstAvatar === 'string' ? firstAvatar : '';
  const followInfo = (u.followInfo && typeof u.followInfo === 'object' ? u.followInfo : {}) as Record<string, unknown>;
  const followStatus = Number(followInfo.followStatus || 0);
  return {
    uniqueId,
    nickname,
    avatarUrl,
    isFollower: followStatus > 0,
  };
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function safeJsonForInlineScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function registerJamrLiveRoutes(app: Express): void {
  // 1) TikTok OAuth 2.0 URL Generator
  app.get('/api/tiktok/auth-url', (req: Request, res: Response) => {
    const { clientKey, configured, invalidClientKey, keyHint } = getTikTokCredentials();
    const origin = resolveAppOrigin(req);
    const redirectUri = `${origin}/auth/tiktok/callback`;
    const liveId = String(req.query.liveId || '').trim().toUpperCase();

    if (!configured || invalidClientKey) {
      return res.json({
        ok: false,
        configured: false,
        invalidClientKey,
        keyHint,
        redirectUri,
        devRedirectUri: DEV_TIKTOK_CALLBACK_URL,
        sharedRedirectUri: SHARED_TIKTOK_CALLBACK_URL,
        error: invalidClientKey
          ? `قيمة TIKTOK_CLIENT_KEY الحالية غير صالحة (${keyHint}). يرفض تيك توك المفاتيح الرقمية أو القصيرة (مثل 1100321). ضع الـ Client Key الحقيقي من لوحة مطوري تيك توك developers.tiktok.com.`
          : 'لم يتم ضبط مفاتيح TikTok API (TIKTOK_CLIENT_KEY و TIKTOK_CLIENT_SECRET) في إعدادات الخادم بعد.',
      });
    }

    const now = Date.now();
    // Clean stale states older than 10 min
    oauthStateMap.forEach((v, k) => {
      if (now - v.createdAt > 10 * 60_000) oauthStateMap.delete(k);
    });

    const state = toBase64Url(crypto.randomBytes(24));
    const codeVerifier = toBase64Url(crypto.randomBytes(48));
    const codeChallenge = toBase64Url(crypto.createHash('sha256').update(codeVerifier).digest());

    oauthStateMap.set(state, {
      codeVerifier,
      liveId: liveId || undefined,
      origin,
      createdAt: now,
    });

    const scope =
      process.env.TIKTOK_INCLUDE_PROFILE_SCOPE === 'true'
        ? 'user.info.basic,user.info.profile'
        : 'user.info.basic';

    const params = new URLSearchParams({
      client_key: clientKey,
      response_type: 'code',
      scope,
      redirect_uri: redirectUri,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return res.json({
      ok: true,
      configured: true,
      url: `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`,
      redirectUri,
    });
  });

  // 2) TikTok OAuth Callback (must handle both with and without trailing slash)
  app.get(['/auth/tiktok/callback', '/auth/tiktok/callback/'], async (req: Request, res: Response) => {
    const errorParam = String(req.query.error || '').trim();
    const errorDesc = String(req.query.error_description || '').trim();
    const code = String(req.query.code || '').trim();
    const state = String(req.query.state || '').trim();

    const renderCallbackHtml = (payload: Record<string, unknown>) => {
      const safeData = safeJsonForInlineScript(payload);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(`<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><title>ربط تيك توك - جَمْر لايف</title></head>
<body style="background:#050507;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;">
  <div style="padding:24px;border:1px solid #27272a;border-radius:16px;background:#0e0e14;max-width:380px;">
    <h2 style="margin:0 0 8px 0;">${payload.ok ? 'تم ربط حساب تيك توك بنجاح' : 'تعذر إتمام ربط تيك توك'}</h2>
    <p style="font-size:13px;color:#a1a1aa;margin:0;">${payload.ok ? 'يتم إغلاق هذه النافذة تلقائياً...' : String(payload.error || 'يرجى المحاولة مرة أخرى.')}</p>
  </div>
  <script>
    (function () {
      var data = ${safeData};
      try {
        if (window.opener) {
          window.opener.postMessage(data, '*');
        }
      } catch (e) {}
      setTimeout(function () { window.close(); }, 350);
    })();
  </script>
</body>
</html>`);
    };

    if (errorParam || !code || !state) {
      return renderCallbackHtml({
        type: 'TIKTOK_OAUTH_ERROR',
        ok: false,
        error: errorDesc || errorParam || 'تم إلغاء التفويض أو رمز الاستجابة غير مكتمل.',
      });
    }

    const storedState = oauthStateMap.get(state);
    oauthStateMap.delete(state);
    if (!storedState || Date.now() - storedState.createdAt > 10 * 60_000) {
      return renderCallbackHtml({
        type: 'TIKTOK_OAUTH_ERROR',
        ok: false,
        error: 'انتهت صلاحية جلسة التحقق (State غير صالح).',
      });
    }

    const { clientKey, clientSecret, configured } = getTikTokCredentials();
    if (!configured) {
      return renderCallbackHtml({
        type: 'TIKTOK_OAUTH_ERROR',
        ok: false,
        error: 'مفاتيح TikTok غير مضبوطة على الخادم.',
      });
    }

    try {
      const redirectUri = `${storedState.origin}/auth/tiktok/callback`;
      const tokenBody = new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
        code_verifier: storedState.codeVerifier,
      });

      const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      });
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as Record<string, unknown>;
      const accessToken = String(tokenJson.access_token || '');
      if (!tokenRes.ok || !accessToken) {
        return renderCallbackHtml({
          type: 'TIKTOK_OAUTH_ERROR',
          ok: false,
          error: String(tokenJson.error_description || tokenJson.error || 'فشل تبديل رمز تيك توك.'),
        });
      }

      // Fetch real TikTok user info (fallback gracefully if user.info.profile wasn't approved)
      let userData: Record<string, unknown> = {};
      for (const fields of [
        'open_id,union_id,avatar_url,display_name,username',
        'open_id,union_id,avatar_url,display_name',
      ]) {
        const userRes = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const userJson = (await userRes.json().catch(() => ({}))) as Record<string, unknown>;
        const u = (userJson.data as Record<string, unknown> | undefined)?.user as Record<string, unknown> | undefined;
        if (userRes.ok && u) {
          userData = u;
          break;
        }
      }

      const openId = String(userData.open_id || tokenJson.open_id || '');
      const displayName = String(userData.display_name || 'صاحب بث تيك توك').trim();
      const username = String(userData.username || '').trim().replace(/^@/, '');
      const avatarUrl = String(userData.avatar_url || '');

      const profile: TikTokUserProfile = {
        openId,
        unionId: userData.union_id ? String(userData.union_id) : undefined,
        username,
        displayName,
        avatarUrl,
        linkedAt: Date.now(),
      };

      const sessionToken = toBase64Url(crypto.randomBytes(32));
      tiktokSessions.set(sessionToken, {
        token: sessionToken,
        accessToken,
        profile,
        expiresAt: Date.now() + 24 * 60 * 60_000,
      });

      if (storedState.liveId) {
        const live = getOrCreateLiveSession(storedState.liveId);
        live.tiktokUser = profile;
        if (profile.username) {
          live.tiktokRoomUsername = profile.username;
        }
        live.eventsFeed = appendLiveFeed(
          live.eventsFeed,
          `تم ربط حساب تيك توك الحقيقي: ${profile.displayName}${profile.username ? ` (@${profile.username})` : ''}`,
          'control'
        );
        live.updatedAt = Date.now();
        broadcastLiveState(live.liveId);
      }

      res.cookie('jamr_tt_sid', sessionToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        partitioned: true,
        maxAge: 24 * 60 * 60 * 1000,
        path: '/',
      });

      return renderCallbackHtml({
        type: 'TIKTOK_OAUTH_SUCCESS',
        ok: true,
        sessionToken,
        user: profile,
      });
    } catch (err) {
      return renderCallbackHtml({
        type: 'TIKTOK_OAUTH_ERROR',
        ok: false,
        error: err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بخوادم تيك توك.',
      });
    }
  });

  // 3) Read current TikTok linked profile safely (never exposing OAuth accessToken)
  app.get('/api/tiktok/me', (req: Request, res: Response) => {
    const sess = resolveTikTokSessionFromReq(req);
    const { configured } = getTikTokCredentials();
    if (!sess) {
      return res.json({ ok: true, connected: false, configured, user: null });
    }
    return res.json({ ok: true, connected: true, configured, user: sess.profile });
  });

  // 4) Disconnect TikTok OAuth session
  app.post('/api/tiktok/disconnect', async (req: Request, res: Response) => {
    const sess = resolveTikTokSessionFromReq(req);
    if (sess) {
      tiktokSessions.delete(sess.token);
    }
    const liveId = String(req.body?.liveId || '').trim().toUpperCase();
    if (liveId && liveSessions.has(liveId)) {
      await disconnectTikTokWebcast(liveId);
      const live = liveSessions.get(liveId)!;
      live.tiktokUser = null;
      live.tiktokConnectionStatus = 'disconnected';
      live.tiktokRoomUsername = '';
      live.isLiveOnAir = live.controls.cameraActive || live.controls.screenShareActive;
      live.eventsFeed = appendLiveFeed(live.eventsFeed, 'تم فصل ربط حساب تيك توك.', 'control');
      broadcastLiveState(liveId);
    }
    res.clearCookie('jamr_tt_sid', { path: '/', sameSite: 'none', secure: true });
    return res.json({ ok: true });
  });

  // 5) Create / Fetch Jamr Live Session
  app.post('/api/live/session', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const liveId = String(body.liveId || '').trim().toUpperCase();
    const hostPlayerId = String(body.hostPlayerId || 'host');
    const sess = getOrCreateLiveSession(liveId, hostPlayerId);
    const oauthSess = resolveTikTokSessionFromReq(req);
    if (oauthSess && !sess.tiktokUser) {
      sess.tiktokUser = oauthSess.profile;
      if (oauthSess.profile.username && !sess.tiktokRoomUsername) {
        sess.tiktokRoomUsername = oauthSess.profile.username;
      }
    }
    return res.json({
      ok: true,
      games: LIVE_GAMES_CATALOG,
      session: serializeLiveStateForClient(sess),
    });
  });

  app.get('/api/live/session/:liveId', (req: Request, res: Response) => {
    const liveId = String(req.params.liveId || '').trim().toUpperCase();
    const sess = liveSessions.get(liveId);
    if (!sess) {
      return res.status(404).json({ ok: false, error: 'جلسة جَمْر لايف غير موجودة.' });
    }
    return res.json({
      ok: true,
      games: LIVE_GAMES_CATALOG,
      session: serializeLiveStateForClient(sess),
    });
  });

  // 6) Connect Real TikTok Live Chat Room via tiktok-live-connector
  app.post('/api/live/connect', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const liveId = String(body.liveId || '').trim().toUpperCase();
    if (!liveId) {
      return res.status(400).json({ ok: false, error: 'معرف جلسة البث مطلوب.' });
    }

    const oauthSess = resolveTikTokSessionFromReq(req);
    const live = getOrCreateLiveSession(liveId, String(body.hostPlayerId || 'host'));
    if (oauthSess && !live.tiktokUser) {
      live.tiktokUser = oauthSess.profile;
    }

    if (!live.tiktokUser && !oauthSess) {
      return res.status(401).json({
        ok: false,
        error: 'يجب ربط حسابك بتيك توك أولاً عبر تسجيل الدخول الحقيقي قبل فتح ربط شات البث.',
      });
    }

    const rawHandle = String(body.tiktokUsername || live.tiktokUser?.username || live.tiktokRoomUsername || '')
      .trim()
      .replace(/^@+/, '')
      .replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '')
      .split(/[/?#]/)[0]
      .trim();

    if (!rawHandle) {
      return res.status(400).json({
        ok: false,
        error: 'أدخل اسم مستخدم حسابك في تيك توك (@username) الفاتح للبث المباشر.',
      });
    }

    await disconnectTikTokWebcast(live.liveId);
    live.tiktokRoomUsername = rawHandle;
    live.tiktokConnectionStatus = 'connecting';
    live.tiktokError = '';
    broadcastLiveState(live.liveId);

    const connection = new TikTokLiveConnection(rawHandle, {
      processInitialData: false,
      enableExtendedGiftInfo: true,
      fetchRoomInfoOnConnect: true,
    });
    activeTikTokConnections.set(live.liveId, connection);

    connection.on(WebcastEvent.CHAT, (data) => {
      const current = liveSessions.get(live.liveId);
      if (!current) return;
      const raw = data as unknown as Record<string, unknown>;
      const u = extractUserFields(data.user);
      const comment = String(data.content || raw.comment || '').trim();
      if (!u.uniqueId || !comment) return;
      const processed = processIncomingTikTokChat(current, {
        uniqueId: u.uniqueId,
        nickname: u.nickname,
        avatarUrl: u.avatarUrl,
        comment,
        isFollower: u.isFollower,
      });
      liveSessions.set(live.liveId, processed.state);
      broadcastLiveState(live.liveId, {
        sound: processed.soundToTrigger,
        confetti: processed.triggerConfetti,
      });
    });

    connection.on(WebcastEvent.GIFT, (data) => {
      const current = liveSessions.get(live.liveId);
      if (!current) return;
      const raw = data as unknown as Record<string, unknown>;
      const legacyDetails = raw.giftDetails as Record<string, unknown> | undefined;
      // Wait for repeatEnd on streakable gifts to avoid duplicate scoring
      if (data.gift?.combo && Number(data.repeatEnd) === 0 && Number(data.repeatCount) > 1) {
        return;
      }
      const u = extractUserFields(data.user);
      const giftName = String(data.gift?.name || legacyDetails?.giftName || `هدية #${data.giftId || 1}`);
      const diamondCount = Number(data.gift?.diamondCount || legacyDetails?.diamondCount || 1);
      const updated = applyTikTokGiftToLiveSession(current, {
        uniqueId: u.uniqueId,
        nickname: u.nickname,
        avatarUrl: u.avatarUrl,
        giftName,
        repeatCount: Number(data.repeatCount || 1),
        diamondCount,
      });
      liveSessions.set(live.liveId, updated);
      broadcastLiveState(live.liveId, { sound: 'gift', confetti: diamondCount >= 20 });
    });

    connection.on(WebcastEvent.LIKE, (data) => {
      const current = liveSessions.get(live.liveId);
      if (!current) return;
      const raw = data as unknown as Record<string, unknown>;
      const totalVal = Number(data.total || raw.totalLikeCount || 0);
      const deltaVal = Number(data.count || raw.likeCount || 1);
      const nextLikes = Math.max(current.stats.likeCount, totalVal || current.stats.likeCount + deltaVal);
      if (nextLikes !== current.stats.likeCount) {
        current.stats.likeCount = nextLikes;
        broadcastLiveState(live.liveId);
      }
    });

    connection.on(WebcastEvent.ROOM_USER, (data) => {
      const current = liveSessions.get(live.liveId);
      if (!current) return;
      const raw = data as unknown as Record<string, unknown>;
      const nextViewers = Number(data.total || data.totalUser || raw.viewerCount || current.stats.viewerCount || 0);
      current.stats.viewerCount = nextViewers;
      broadcastLiveState(live.liveId);
    });

    connection.on(WebcastEvent.MEMBER, (data) => {
      const current = liveSessions.get(live.liveId);
      if (!current) return;
      const u = extractUserFields(data.user);
      if (u.nickname) {
        current.eventsFeed = appendLiveFeed(current.eventsFeed, `👀 دخل @${u.uniqueId} إلى البث`, 'join');
        broadcastLiveState(live.liveId);
      }
    });

    connection.on(WebcastEvent.STREAM_END, () => {
      const current = liveSessions.get(live.liveId);
      if (!current) return;
      current.tiktokConnectionStatus = 'disconnected';
      current.isLiveOnAir = current.controls.cameraActive || current.controls.screenShareActive;
      current.eventsFeed = appendLiveFeed(current.eventsFeed, 'انتهى بث تيك توك المباشر.', 'alert');
      broadcastLiveState(live.liveId);
    });

    try {
      const state = await connection.connect();
      live.tiktokConnectionStatus = 'connected';
      live.isLiveOnAir = true;
      live.tiktokError = '';
      if (state?.roomInfo && typeof state.roomInfo === 'object') {
        const info = state.roomInfo as Record<string, unknown>;
        if (typeof info.title === 'string') live.stats.roomTitle = info.title;
        if (typeof info.user_count === 'number') live.stats.viewerCount = info.user_count;
      }
      live.eventsFeed = appendLiveFeed(live.eventsFeed, `🔴 تم الاتصال الحي بشات بث @${rawHandle}!`, 'control');
      broadcastLiveState(live.liveId);
      return res.json({ ok: true, session: serializeLiveStateForClient(live) });
    } catch (err) {
      activeTikTokConnections.delete(live.liveId);
      const rawMsg = err instanceof Error ? err.message : String(err || 'Connection failed');
      const isOffline =
        (err && typeof err === 'object' && err.constructor?.name === 'UserOfflineError') ||
        /offline|LIVE has ended|not currently live/i.test(rawMsg);
      live.tiktokConnectionStatus = 'error';
      live.tiktokError = isOffline
        ? `الحساب @${rawHandle} ليس فاتحاً بثاً مباشراً على تيك توك حالياً. افتح البث أولاً في تيك توك ثم اضغط اتصال.`
        : `تعذر الاتصال بغرفة بث @${rawHandle}: ${rawMsg}`;
      live.eventsFeed = appendLiveFeed(live.eventsFeed, live.tiktokError, 'alert');
      broadcastLiveState(live.liveId);
      return res.status(400).json({
        ok: false,
        error: live.tiktokError,
        session: serializeLiveStateForClient(live),
      });
    }
  });

  app.post('/api/live/disconnect', async (req: Request, res: Response) => {
    const liveId = String(req.body?.liveId || '').trim().toUpperCase();
    if (!liveId) return res.status(400).json({ ok: false });
    await disconnectTikTokWebcast(liveId);
    const live = liveSessions.get(liveId);
    if (live) {
      live.tiktokConnectionStatus = 'disconnected';
      live.tiktokError = '';
      live.isLiveOnAir = live.controls.cameraActive || live.controls.screenShareActive;
      live.eventsFeed = appendLiveFeed(live.eventsFeed, 'تم إيقاف ربط شات تيك توك المباشر.', 'control');
      broadcastLiveState(liveId);
    }
    return res.json({ ok: true, session: live ? serializeLiveStateForClient(live) : null });
  });

  // 7) Host Broadcast Controls (24 real controls)
  app.post('/api/live/control', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const liveId = String(body.liveId || '').trim().toUpperCase();
    const live = liveSessions.get(liveId);
    if (!live) {
      return res.status(404).json({ ok: false, error: 'جلسة البث غير موجودة.' });
    }
    const updated = applyHostControlToLiveSession(live, body);
    liveSessions.set(liveId, updated);
    const fxSound = updated.controls.soundTrigger?.id;
    broadcastLiveState(liveId, {
      sound: fxSound,
      confetti: updated.controls.confettiNonce !== live.controls.confettiNonce,
    });
    return res.json({ ok: true, session: serializeLiveStateForClient(updated) });
  });

  // 1-second sweep for active round countdowns & autoNext progression
  setInterval(() => {
    const now = Date.now();
    liveSessions.forEach((sess, liveId) => {
      if (!sess.round) return;
      if (sess.round.phase === 'active' && sess.round.pausedRemainingMs == null && now >= sess.round.endsAt) {
        const finalized = finalizeLiveRound(sess);
        liveSessions.set(liveId, finalized);
        broadcastLiveState(liveId, { sound: 'reveal' });
      } else if (
        sess.round.phase === 'reveal' &&
        sess.controls.autoNext &&
        sess.round.gameId !== 'wheel_giveaway' &&
        now - sess.round.endsAt >= 4800
      ) {
        const nextSess = applyHostControlToLiveSession(sess, { control: 'next_round' });
        liveSessions.set(liveId, nextSess);
        broadcastLiveState(liveId, { sound: 'next' });
      } else if (
        sess.round.gameId === 'memory_code' &&
        sess.round.memoryHiddenAt &&
        Math.abs(now - sess.round.memoryHiddenAt) < 1100
      ) {
        // Push update right when memory_code masks itself
        broadcastLiveState(liveId);
      }
    });
  }, 1000);
}

export function handleJamrLiveWsMessage(ws: WebSocket, data: Record<string, unknown>): boolean {
  const type = String(data.type || '');
  if (type === 'watch_live') {
    const liveId = String(data.liveId || '').trim().toUpperCase();
    if (liveId) {
      liveSubscribers.set(ws, liveId);
      const sess = liveSessions.get(liveId);
      if (sess && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'live_state', session: serializeLiveStateForClient(sess), fx: null }));
      }
    }
    return true;
  }
  if (type === 'live_control') {
    const liveId = String(data.liveId || '').trim().toUpperCase();
    const sess = liveSessions.get(liveId);
    if (sess) {
      const updated = applyHostControlToLiveSession(sess, data);
      liveSessions.set(liveId, updated);
      broadcastLiveState(liveId, {
        sound: updated.controls.soundTrigger?.id,
        confetti: updated.controls.confettiNonce !== sess.controls.confettiNonce,
      });
    }
    return true;
  }
  return false;
}

export function handleJamrLiveWsClose(ws: WebSocket): void {
  liveSubscribers.delete(ws);
}
