import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Ban,
  CheckCircle2,
  Crown,
  ExternalLink,
  Eye,
  Flame,
  Gift,
  Heart,
  Link2,
  Lock,
  Megaphone,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Unlock,
  UserMinus,
  Users,
  Video,
  VideoOff,
  Volume2,
  Zap,
} from 'lucide-react';
import { apiFetchJson } from '../utils/apiClient';
import { SoundFX } from '../utils/soundFx';
import { LIVE_GAMES_CATALOG, getLiveGameById } from '../data/jamrLiveGames';
import { ALL_JAMRAIN_TOPIC_SPECS } from '../data/jamrain100Topics';
import type { LiveGameId, LivePlayer, LiveSessionState, TikTokUserProfile } from '../types/jamrLive';

interface JamrLiveStudioProps {
  hostPlayerId: string;
  overlayLiveId?: string;
  onExit: () => void;
}

const SOUND_EFFECTS: Array<{ id: string; label: string; emoji: string }> = [
  { id: 'horn', label: 'بوق البث', emoji: '📣' },
  { id: 'applause', label: 'تصفيق', emoji: '👏' },
  { id: 'correct', label: 'صح!', emoji: '✅' },
  { id: 'suspense', label: 'تشويق', emoji: '🚨' },
];

function playStudioSound(soundId: string): void {
  try {
    if (soundId === 'correct') {
      SoundFX.playCorrect();
      return;
    }
    if (soundId === 'win' || soundId === 'gift') {
      SoundFX.playWin();
      return;
    }
    if (soundId === 'join' || soundId === 'next' || soundId === 'reveal') {
      SoundFX.playTileSelect();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    if (soundId === 'horn') {
      [440, 554.37, 659.25].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.46);
      });
    } else if (soundId === 'suspense') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.linearRampToValueAtTime(620, now + 0.5);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.55);
    } else {
      // applause noise burst
      const bufferSize = ctx.sampleRate * 0.6;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.25));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const gain = ctx.createGain();
      gain.gain.value = 0.22;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    }
  } catch {
    // ignore Web Audio block errors
  }
}

function getOrCreateStableLiveId(overlayId?: string): string {
  if (overlayId) return overlayId.toUpperCase();
  try {
    const existing = window.sessionStorage.getItem('jamr_live_session_id');
    if (existing) return existing;
    const fresh = `JL${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    window.sessionStorage.setItem('jamr_live_session_id', fresh);
    return fresh;
  } catch {
    return `JL${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }
}

export const JamrLiveStudio: React.FC<JamrLiveStudioProps> = ({
  hostPlayerId,
  overlayLiveId,
  onExit,
}) => {
  const liveId = useMemo(() => getOrCreateStableLiveId(overlayLiveId), [overlayLiveId]);
  const isOverlayView = Boolean(overlayLiveId);

  const [session, setSession] = useState<LiveSessionState | null>(null);
  const [tiktokSessionToken, setTiktokSessionToken] = useState<string>('');
  const [tiktokHandleInput, setTiktokHandleInput] = useState<string>('');
  const [authStatusMsg, setAuthStatusMsg] = useState<string>('');
  const [oauthSetupInfo, setOauthSetupInfo] = useState<{
    invalidClientKey?: boolean;
    keyHint?: string;
    devRedirectUri?: string;
    sharedRedirectUri?: string;
    error?: string;
  } | null>(null);
  const [connectingLive, setConnectingLive] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [activeControlTab, setActiveControlTab] = useState<'games' | 'controls' | 'players'>('games');
  const [announcementDraft, setAnnouncementDraft] = useState('');
  const [joinKeywordDraft, setJoinKeywordDraft] = useState('العب');

  // WebRTC Broadcast Media Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const [localCameraOn, setLocalCameraOn] = useState(false);
  const [localMicOn, setLocalMicOn] = useState(true);
  const [localScreenOn, setLocalScreenOn] = useState(false);
  const [mediaError, setMediaError] = useState('');

  const lastConfettiNonceRef = useRef<number>(0);
  const lastSoundNonceRef = useRef<number>(0);

  // Sync live countdown display every 250ms
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  // Initialize Live session + check existing HttpOnly TikTok session
  const loadInitialSession = useCallback(async () => {
    const res = await apiFetchJson<{ ok?: boolean; session?: LiveSessionState }>(
      isOverlayView ? `/api/live/session/${encodeURIComponent(liveId)}` : '/api/live/session',
      isOverlayView
        ? { method: 'GET' }
        : {
            method: 'POST',
            headers: tiktokSessionToken ? { Authorization: `Bearer ${tiktokSessionToken}` } : undefined,
            body: JSON.stringify({ liveId, hostPlayerId }),
          }
    );
    if (res.ok && res.data?.ok && res.data.session) {
      setSession(res.data.session);
      setAnnouncementDraft(res.data.session.controls.pinnedAnnouncement || '');
      setJoinKeywordDraft(res.data.session.controls.joinKeyword || 'العب');
      if (res.data.session.tiktokRoomUsername || res.data.session.tiktokUser?.username) {
        setTiktokHandleInput(res.data.session.tiktokRoomUsername || res.data.session.tiktokUser?.username || '');
      }
    }
  }, [hostPlayerId, isOverlayView, liveId, tiktokSessionToken]);

  useEffect(() => {
    void loadInitialSession();
  }, [loadInitialSession]);

  // WebSocket real-time state subscription
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    let pingTimer: number | null = null;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'watch_live', liveId }));
      pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20_000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === 'live_state' && msg.session) {
          const next = msg.session as LiveSessionState;
          setSession(next);
          if (next.controls.confettiNonce > lastConfettiNonceRef.current || msg.fx?.confetti) {
            lastConfettiNonceRef.current = next.controls.confettiNonce;
            confetti({
              particleCount: 85,
              spread: 80,
              origin: { y: 0.65 },
              colors: ['#FF0050', '#00F2EA', '#FFFFFF', '#FBBF24'],
            });
          }
          if (next.controls.soundTrigger && next.controls.soundTrigger.nonce > lastSoundNonceRef.current) {
            lastSoundNonceRef.current = next.controls.soundTrigger.nonce;
            playStudioSound(next.controls.soundTrigger.id);
          } else if (msg.fx?.sound) {
            playStudioSound(String(msg.fx.sound));
          }
        }
      } catch {
        // ignore parse issues
      }
    };

    return () => {
      if (pingTimer) clearInterval(pingTimer);
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  }, [liveId]);

  // Listen for TikTok OAuth popup callback postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'TIKTOK_OAUTH_SUCCESS' && data.ok) {
        const tok = String(data.sessionToken || '');
        const user = data.user as TikTokUserProfile | undefined;
        if (tok) setTiktokSessionToken(tok);
        if (user) {
          setTiktokHandleInput(user.username || '');
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  tiktokUser: user,
                  tiktokRoomUsername: user.username || prev.tiktokRoomUsername,
                }
              : prev
          );
          setAuthStatusMsg(`تم ربط حساب تيك توك بنجاح: ${user.displayName}`);
          setOauthSetupInfo(null);
          SoundFX.playCorrect();
        }
        void loadInitialSession();
      } else if (data.type === 'TIKTOK_OAUTH_ERROR') {
        setAuthStatusMsg(String(data.error || 'تعذر إكمال ربط حساب تيك توك.'));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [loadInitialSession]);

  // Cleanup camera/screen streams on unmount
  useEffect(() => {
    return () => {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const sendControl = useCallback(
    async (control: string, extra: Record<string, unknown> = {}) => {
      const res = await apiFetchJson<{ ok?: boolean; session?: LiveSessionState }>('/api/live/control', {
        method: 'POST',
        headers: tiktokSessionToken ? { Authorization: `Bearer ${tiktokSessionToken}` } : undefined,
        body: JSON.stringify({ liveId, control, ...extra }),
      });
      if (res.ok && res.data?.ok && res.data.session) {
        setSession(res.data.session);
      }
    },
    [liveId, tiktokSessionToken]
  );

  // Start real TikTok OAuth popup directly to external TikTok OAuth URL
  const handleStartTikTokOAuth = async () => {
    setAuthStatusMsg('');
    setOauthSetupInfo(null);
    const res = await apiFetchJson<{
      ok?: boolean;
      configured?: boolean;
      invalidClientKey?: boolean;
      keyHint?: string;
      url?: string;
      redirectUri?: string;
      devRedirectUri?: string;
      sharedRedirectUri?: string;
      error?: string;
    }>(`/api/tiktok/auth-url?liveId=${encodeURIComponent(liveId)}`);

    if (!res.ok || !res.data) {
      setAuthStatusMsg('تعذر الوصول لخادم ربط تيك توك.');
      return;
    }

    if (!res.data.configured || !res.data.url || res.data.invalidClientKey) {
      setOauthSetupInfo({
        invalidClientKey: res.data.invalidClientKey,
        keyHint: res.data.keyHint,
        devRedirectUri: res.data.devRedirectUri,
        sharedRedirectUri: res.data.sharedRedirectUri,
        error: res.data.error,
      });
      return;
    }

    const popup = window.open(
      res.data.url,
      'jamr_tiktok_oauth',
      'width=540,height=720,menubar=no,toolbar=no,location=yes,resizable=yes,scrollbars=yes'
    );
    if (!popup) {
      setAuthStatusMsg('المتصفح منع النافذة المنبثقة — يرجى السماح بالنوافذ المنبثقة لإكمال تسجيل دخول تيك توك.');
    }
  };

  const handleDisconnectTikTokOAuth = async () => {
    await apiFetchJson('/api/tiktok/disconnect', {
      method: 'POST',
      headers: tiktokSessionToken ? { Authorization: `Bearer ${tiktokSessionToken}` } : undefined,
      body: JSON.stringify({ liveId }),
    });
    setTiktokSessionToken('');
    setAuthStatusMsg('تم فصل حساب تيك توك.');
    void loadInitialSession();
  };

  const handleConnectLiveRoom = async () => {
    setConnectingLive(true);
    setAuthStatusMsg('');
    const res = await apiFetchJson<{ ok?: boolean; error?: string; session?: LiveSessionState }>('/api/live/connect', {
      method: 'POST',
      headers: tiktokSessionToken ? { Authorization: `Bearer ${tiktokSessionToken}` } : undefined,
      body: JSON.stringify({
        liveId,
        hostPlayerId,
        tiktokUsername: tiktokHandleInput,
      }),
    });
    setConnectingLive(false);
    if (res.data?.session) setSession(res.data.session);
    if (!res.ok || !res.data?.ok) {
      setAuthStatusMsg(String(res.data?.error || 'تعذر الاتصال ببث تيك توك المباشر.'));
    } else {
      SoundFX.playWin();
    }
  };

  const handleDisconnectLiveRoom = async () => {
    await apiFetchJson('/api/live/disconnect', {
      method: 'POST',
      body: JSON.stringify({ liveId }),
    });
    void loadInitialSession();
  };

  // Real Camera & Microphone WebRTC Capture inside site
  const toggleCamera = async () => {
    setMediaError('');
    if (localCameraOn) {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setLocalCameraOn(false);
      void sendControl('set_media_flags', { cameraActive: false, micActive: false });
      return;
    }
    try {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
        setLocalScreenOn(false);
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: localMicOn });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setLocalCameraOn(true);
      void sendControl('set_media_flags', { cameraActive: true, screenShareActive: false, micActive: localMicOn });
    } catch {
      setMediaError('تعذر الوصول للكاميرا أو الميكروفون — تحقق من أذونات المتصفح.');
    }
  };

  const toggleMic = () => {
    const nextMic = !localMicOn;
    setLocalMicOn(nextMic);
    mediaStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = nextMic;
    });
    void sendControl('set_media_flags', { micActive: nextMic });
  };

  const toggleScreenShare = async () => {
    setMediaError('');
    if (localScreenOn) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = mediaStreamRef.current;
      setLocalScreenOn(false);
      void sendControl('set_media_flags', { screenShareActive: false });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      screenStreamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => {
        setLocalScreenOn(false);
        void sendControl('set_media_flags', { screenShareActive: false });
      };
      setLocalScreenOn(true);
      void sendControl('set_media_flags', { screenShareActive: true });
    } catch {
      setMediaError('تم إلغاء مشاركة الشاشة أو المتصفح لا يدعمها.');
    }
  };

  const openObsOverlayWindow = () => {
    const url = `${window.location.origin}/?liveOverlay=${encodeURIComponent(liveId)}`;
    window.open(url, `jamr_live_overlay_${liveId}`, 'width=1280,height=720');
  };

  const sortedPlayers = useMemo(() => {
    if (!session) return [];
    return [...session.players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  }, [session]);

  const currentGame = useMemo(
    () => getLiveGameById(session?.currentGameId || 'fast_answer'),
    [session?.currentGameId]
  );

  const roundRemainingSec = useMemo(() => {
    const r = session?.round;
    if (!r) return 0;
    if (r.phase === 'reveal') return 0;
    if (r.pausedRemainingMs != null) return Math.ceil(r.pausedRemainingMs / 1000);
    return Math.max(0, Math.ceil((r.endsAt - nowTick) / 1000));
  }, [session?.round, nowTick]);

  const spotlightPlayer: LivePlayer | null = useMemo(() => {
    if (!session?.controls.spotlightPlayerId) return null;
    return session.players.find((p) => p.uniqueId === session.controls.spotlightPlayerId) || null;
  }, [session]);

  const round = session?.round || null;
  const controls = session?.controls;

  const renderPlayerAvatar = (p: { avatarUrl?: string; nickname: string }, sizeCls = 'w-9 h-9') => {
    if (p.avatarUrl) {
      return (
        <img
          src={p.avatarUrl}
          alt={p.nickname}
          referrerPolicy="no-referrer"
          className={`${sizeCls} rounded-full object-cover border border-zinc-700 shrink-0 bg-zinc-900`}
        />
      );
    }
    return (
      <div
        className={`${sizeCls} rounded-full bg-gradient-to-br from-[#FF0050] to-[#00F2EA] text-white font-black text-xs flex items-center justify-center shrink-0`}
      >
        {(p.nickname || 'م').slice(0, 1)}
      </div>
    );
  };

  return (
    <div className={`min-h-screen bg-[#050507] text-zinc-100 ${isOverlayView ? 'p-4' : 'px-3 sm:px-6 py-4'}`}>
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* Top Obsidian Broadcast Bar */}
        {!isOverlayView && (
          <div className="rounded-2xl bg-[#0B0B10] border border-zinc-800/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#FF0050] to-rose-700 flex items-center justify-center shadow-lg shadow-[#FF0050]/25">
                <Radio className="w-6 h-6 text-white animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">جَمْر لايف</h1>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-wider ${
                      session?.tiktokConnectionStatus === 'connected'
                        ? 'bg-[#FF0050] text-white'
                        : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                    }`}
                  >
                    {session?.tiktokConnectionStatus === 'connected' ? 'LIVE متصل الآن 🔴' : 'جاهز للبث'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  {controls?.autoJoinOnAnswer !== false
                    ? `الشات يلتقط الإجابات مباشرة أو عبر «${controls?.joinKeyword || 'العب'}»`
                    : `كلمة دخول المتابعين في الشات: «${controls?.joinKeyword || 'العب'}»`}{' '}
                  • <span className="text-[#00F2EA] font-black">{sortedPlayers.length}</span> مشارك
                </p>
              </div>
            </div>

            {/* Live Stream Telemetry & Quick Broadcast Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-[#12121A] border border-zinc-800 text-xs font-bold">
                <span className="flex items-center gap-1 text-zinc-200 tabular-nums">
                  <Eye className="w-3.5 h-3.5 text-[#00F2EA]" />
                  {session?.stats.viewerCount || 0}
                </span>
                <span className="flex items-center gap-1 text-rose-400 tabular-nums">
                  <Heart className="w-3.5 h-3.5" />
                  {session?.stats.likeCount || 0}
                </span>
                <span className="flex items-center gap-1 text-amber-400 tabular-nums">
                  <Gift className="w-3.5 h-3.5" />
                  {session?.stats.totalGiftsDiamonds || 0}
                </span>
              </div>

              <button
                type="button"
                onClick={toggleCamera}
                className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer transition ${
                  localCameraOn
                    ? 'bg-[#FF0050] border-[#FF0050] text-white'
                    : 'bg-[#12121A] border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                {localCameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span>{localCameraOn ? 'إيقاف الكاميرا' : 'فتح الكاميرا'}</span>
              </button>

              <button
                type="button"
                onClick={toggleMic}
                className={`p-2 rounded-xl border cursor-pointer transition ${
                  localMicOn
                    ? 'bg-[#12121A] border-zinc-800 text-[#00F2EA]'
                    : 'bg-rose-950/60 border-rose-800 text-rose-300'
                }`}
                title="كتم / تفعيل الميكروفون"
              >
                {localMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={toggleScreenShare}
                className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer transition ${
                  localScreenOn
                    ? 'bg-[#00F2EA] border-[#00F2EA] text-black'
                    : 'bg-[#12121A] border-zinc-800 text-zinc-200 hover:border-zinc-600'
                }`}
              >
                {localScreenOn ? <Monitor className="w-4 h-4" /> : <MonitorOff className="w-4 h-4" />}
                <span className="hidden md:inline">مشاركة الشاشة</span>
              </button>

              <button
                type="button"
                onClick={openObsOverlayWindow}
                className="px-3 py-2 rounded-xl bg-[#12121A] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                title="افتح نافذة البث الصافية لـ TikTok Live Studio أو OBS"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#00F2EA]" />
                <span className="hidden sm:inline">نافذة OBS</span>
              </button>

              <button
                type="button"
                onClick={onExit}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-black cursor-pointer"
              >
                خروج للرئيسية
              </button>
            </div>
          </div>
        )}

        {/* Real TikTok Account Link & Live Stream Connection Strip */}
        {!isOverlayView && (
          <div className="rounded-2xl bg-[#0B0B10] border border-zinc-800 p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {session?.tiktokUser ? (
                <div className="flex items-center gap-3">
                  {renderPlayerAvatar(
                    { avatarUrl: session.tiktokUser.avatarUrl, nickname: session.tiktokUser.displayName },
                    'w-12 h-12'
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-white">{session.tiktokUser.displayName}</span>
                      <span className="text-[11px] font-bold text-[#00F2EA] bg-[#00F2EA]/10 border border-[#00F2EA]/30 px-2 py-0.5 rounded-md">
                        حساب تيك توك موثّق ✓
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400">
                      {session.tiktokUser.username ? `@${session.tiktokUser.username}` : 'أدخل @يوزر البث أدناه لربط الشات الحي'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-xl">
                    🎵
                  </div>
                  <div>
                    <div className="text-sm font-black text-white">الخطوة 1: اربط حسابك الحقيقي في تيك توك</div>
                    <div className="text-xs text-zinc-400">
                      سجّل دخولك عبر TikTok Login لتتمكن من فتح البث وربط شات المتابعين مباشرة
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {!session?.tiktokUser ? (
                  <button
                    type="button"
                    onClick={handleStartTikTokOAuth}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#FF0050] to-[#00F2EA] text-white font-black text-xs flex items-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Link2 className="w-4 h-4" />
                    <span>ربط حساب تيك توك الحقيقي (TikTok Login)</span>
                  </button>
                ) : (
                  <>
                    <div className="flex items-center bg-[#050507] border border-zinc-800 rounded-xl px-3 py-1.5">
                      <span className="text-zinc-500 text-xs font-mono ml-1">@</span>
                      <input
                        type="text"
                        value={tiktokHandleInput}
                        onChange={(e) => setTiktokHandleInput(e.target.value)}
                        placeholder="يوزر حسابك في تيك توك"
                        className="bg-transparent text-white text-xs font-bold w-40 focus:outline-none"
                      />
                    </div>

                    {session.tiktokConnectionStatus === 'connected' ? (
                      <button
                        type="button"
                        onClick={handleDisconnectLiveRoom}
                        className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
                      >
                        قطع اتصال شات البث
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={connectingLive}
                        onClick={handleConnectLiveRoom}
                        className="px-4 py-2.5 rounded-xl bg-[#FF0050] hover:bg-rose-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Radio className="w-4 h-4" />
                        <span>{connectingLive ? 'جاري الاتصال بالشات...' : 'بدء البث وربط الشات الحي 🔴'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleDisconnectTikTokOAuth}
                      className="px-3 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 text-xs font-bold cursor-pointer"
                    >
                      فصل الحساب
                    </button>
                  </>
                )}
              </div>
            </div>

            {(authStatusMsg || session?.tiktokError || mediaError) && (
              <div className="rounded-xl bg-rose-950/50 border border-rose-800/80 px-3.5 py-2 text-xs font-bold text-rose-200">
                {mediaError || authStatusMsg || session?.tiktokError}
              </div>
            )}

            {oauthSetupInfo && (
              <div className="rounded-xl bg-zinc-950 border border-amber-500/50 p-3.5 text-xs space-y-2 text-zinc-300">
                <div className="font-black text-amber-400">
                  {oauthSetupInfo.invalidClientKey
                    ? `⚠️ سبب خطأ تيك توك (client_key): قيمة TIKTOK_CLIENT_KEY المضبوطة حالياً هي ${oauthSetupInfo.keyHint || 'غير صالحة'} وليست مفتاح تطبيق تيك توك حقيقي.`
                    : 'لإتمام الربط الحقيقي بتيك توك، أضف مفاتيح التطبيق في Secrets داخل المنصة:'}
                </div>
                {oauthSetupInfo.error && <div className="text-rose-300 font-bold">{oauthSetupInfo.error}</div>}
                <div className="text-zinc-300 leading-relaxed">
                  1) افتح <span className="text-[#00F2EA] font-mono">developers.tiktok.com</span> ← أنشئ تطبيقاً وفعّل{' '}
                  <span className="font-bold text-white">Login Kit (Web)</span>.<br />
                  2) انسخ <code className="text-[#00F2EA] font-mono">Client Key</code> (نص طويل مثل <code className="font-mono">aw...</code>) و{' '}
                  <code className="text-[#00F2EA] font-mono">Client Secret</code> وضعهما في Secrets باسم{' '}
                  <code className="text-[#00F2EA] font-mono">TIKTOK_CLIENT_KEY</code> و{' '}
                  <code className="text-[#00F2EA] font-mono">TIKTOK_CLIENT_SECRET</code>.<br />
                  3) أضف روابط Redirect URI التالية حرفياً داخل إعدادات Login Kit في بوابة تيك توك:
                </div>
                {oauthSetupInfo.devRedirectUri && (
                  <div className="text-[11px] font-mono text-zinc-400 break-all bg-black/50 p-2 rounded-lg border border-zinc-800">
                    Dev Redirect URI: {oauthSetupInfo.devRedirectUri}
                  </div>
                )}
                {oauthSetupInfo.sharedRedirectUri && (
                  <div className="text-[11px] font-mono text-zinc-400 break-all bg-black/50 p-2 rounded-lg border border-zinc-800">
                    Shared Redirect URI: {oauthSetupInfo.sharedRedirectUri}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Main 3-Column Obsidian Broadcast Stage */}
        <div className={`grid gap-4 ${isOverlayView || controls?.cleanOverlayMode ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-12'}`}>
          {/* Right Column: Game Selector + 24 Host Controls (hidden in clean overlay mode) */}
          {!isOverlayView && !controls?.cleanOverlayMode && (
            <div className="xl:col-span-4 rounded-2xl bg-[#0B0B10] border border-zinc-800 flex flex-col overflow-hidden max-h-[760px]">
              <div className="grid grid-cols-3 border-b border-zinc-800 bg-[#08080C]">
                {[
                  { id: 'games', label: '20 لعبة 🎮' },
                  { id: 'controls', label: 'التحكمات (24) 🎛️' },
                  { id: 'players', label: `اللاعبون (${sortedPlayers.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveControlTab(tab.id as 'games' | 'controls' | 'players')}
                    className={`py-3 text-xs font-black transition cursor-pointer ${
                      activeControlTab === tab.id
                        ? 'bg-[#14141F] text-[#00F2EA] border-b-2 border-[#00F2EA]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-3 overflow-y-auto space-y-3 flex-1">
                {activeControlTab === 'games' && (
                  <div className="space-y-3">
                    {/* Jamrain Question Bank Selector for Live Trivia/Questions */}
                    <div className="rounded-xl bg-[#12121A] border border-zinc-800 p-3 space-y-1.5">
                      <label className="text-[11px] font-black text-[#00F2EA] block">
                        بنك أسئلة المسابقات في اللايف ({ALL_JAMRAIN_TOPIC_SPECS.length} موضوع):
                      </label>
                      <select
                        value={controls?.selectedJamrainTopicId || 'default'}
                        onChange={(e) => void sendControl('set_jamrain_topic', { topicId: e.target.value })}
                        className="w-full bg-[#050507] border border-zinc-700 rounded-lg px-2.5 py-2 text-xs font-bold text-white focus:outline-none focus:border-[#00F2EA]"
                      >
                        <option value="default">أسئلة جَمْر لايف السريعة (افتراضي)</option>
                        <option value="jamrain_all">🔥 عشوائي من كل مواضيع جَمْرَيْن ({ALL_JAMRAIN_TOPIC_SPECS.length} موضوع)</option>
                        {ALL_JAMRAIN_TOPIC_SPECS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.icon} {t.name} ({t.category})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                      {LIVE_GAMES_CATALOG.map((g, i) => {
                        const active = session?.currentGameId === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => void sendControl('select_game', { gameId: g.id })}
                            className={`text-right rounded-xl p-3 border transition cursor-pointer flex items-start gap-2.5 ${
                              active
                                ? 'bg-gradient-to-l from-[#FF0050]/20 to-[#14141F] border-[#FF0050] shadow-md'
                                : 'bg-[#111118] border-zinc-800/80 hover:border-zinc-600'
                            }`}
                          >
                            <span className="text-2xl shrink-0">{g.icon}</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-black text-white truncate">
                                  {i + 1}. {g.title}
                                </span>
                                <span className="text-[10px] font-bold text-[#00F2EA] shrink-0">{g.shortTag}</span>
                              </div>
                              <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">{g.description}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeControlTab === 'controls' && controls && (
                  <div className="space-y-3 text-xs">
                    {/* Quick Action Grid */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void sendControl('toggle_lobby_lock')}
                        className={`p-2.5 rounded-xl border font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                          controls.lobbyLocked
                            ? 'bg-rose-950/60 border-rose-700 text-rose-200'
                            : 'bg-[#12121A] border-zinc-800 text-emerald-300'
                        }`}
                      >
                        {controls.lobbyLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        <span>{controls.lobbyLocked ? 'الدخول مقفل' : 'الدخول مفتوح'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void sendControl('toggle_auto_next')}
                        className={`p-2.5 rounded-xl border font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                          controls.autoNext
                            ? 'bg-[#00F2EA]/15 border-[#00F2EA]/60 text-[#00F2EA]'
                            : 'bg-[#12121A] border-zinc-800 text-zinc-400'
                        }`}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{controls.autoNext ? 'انتقال تلقائي: يعمل' : 'انتقال يدوي'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void sendControl('toggle_gift_perks')}
                        className={`p-2.5 rounded-xl border font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                          controls.giftPerksEnabled
                            ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                            : 'bg-[#12121A] border-zinc-800 text-zinc-400'
                        }`}
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>مكافآت الهدايا: {controls.giftPerksEnabled ? 'مفعل' : 'متوقف'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void sendControl('toggle_clean_overlay')}
                        className="p-2.5 rounded-xl bg-[#12121A] hover:bg-zinc-800 border border-zinc-800 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#00F2EA]" />
                        <span>تركيز الشاشة الكاملة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void sendControl('toggle_auto_join_on_answer')}
                        className={`col-span-2 p-2.5 rounded-xl border font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                          controls.autoJoinOnAnswer !== false
                            ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                            : 'bg-[#12121A] border-zinc-800 text-zinc-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {controls.autoJoinOnAnswer !== false
                            ? 'الإجابة المباشرة من كل الشات: مفعل (بدون الحاجة لكتابة العب)'
                            : 'الإجابة للمنضمين بكلمة الدخول فقط'}
                        </span>
                      </button>
                    </div>

                    {/* Points Multiplier */}
                    <div className="rounded-xl bg-[#12121A] border border-zinc-800 p-3 space-y-2">
                      <div className="font-black text-zinc-300 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        <span>مضاعف النقاط المباشر</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([1, 2, 3] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => void sendControl('set_multiplier', { multiplier: m })}
                            className={`py-2 rounded-lg font-black cursor-pointer border ${
                              controls.pointsMultiplier === m
                                ? 'bg-[#FF0050] border-[#FF0050] text-white'
                                : 'bg-[#08080C] border-zinc-800 text-zinc-400'
                            }`}
                          >
                            ×{m}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Custom Join Keyword */}
                    <div className="rounded-xl bg-[#12121A] border border-zinc-800 p-3 space-y-2">
                      <div className="font-black text-zinc-300">كلمة الانضمام في الشات</div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={joinKeywordDraft}
                          onChange={(e) => setJoinKeywordDraft(e.target.value)}
                          className="flex-1 bg-[#050507] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white font-bold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void sendControl('set_join_keyword', { keyword: joinKeywordDraft })}
                          className="px-3 py-1.5 rounded-lg bg-[#00F2EA] text-black font-black cursor-pointer"
                        >
                          حفظ
                        </button>
                      </div>
                    </div>

                    {/* Chat Filter & Max Players & Cooldown */}
                    <div className="rounded-xl bg-[#12121A] border border-zinc-800 p-3 space-y-2.5">
                      <div className="font-black text-zinc-300">فلتر مشاركة الشات</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'all', label: 'الجميع' },
                          { id: 'followers', label: 'المتابعون' },
                          { id: 'vip', label: 'الـ VIP فقط' },
                        ].map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => void sendControl('set_chat_filter', { mode: f.id })}
                            className={`py-1.5 rounded-lg font-black border cursor-pointer ${
                              controls.chatFilterMode === f.id
                                ? 'bg-[#00F2EA] border-[#00F2EA] text-black'
                                : 'bg-[#050507] border-zinc-800 text-zinc-400'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <label className="space-y-1">
                          <span className="text-[11px] text-zinc-400 block">
                            الحد الأقصى ({controls.maxPlayers})
                          </span>
                          <input
                            type="range"
                            min={10}
                            max={300}
                            step={10}
                            value={controls.maxPlayers}
                            onChange={(e) => void sendControl('set_max_players', { maxPlayers: Number(e.target.value) })}
                            className="w-full accent-[#FF0050]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-zinc-400 block">
                            مدة الجولة ({controls.roundDurationSec}ث)
                          </span>
                          <input
                            type="range"
                            min={10}
                            max={60}
                            step={5}
                            value={controls.roundDurationSec}
                            onChange={(e) => void sendControl('set_round_duration', { seconds: Number(e.target.value) })}
                            className="w-full accent-[#00F2EA]"
                          />
                        </label>
                      </div>

                      <label className="space-y-1 block">
                        <span className="text-[11px] text-zinc-400 block">
                          حماية السبام ({(controls.spamCooldownMs / 1000).toFixed(1)} ثانية بين الرسائل)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={5000}
                          step={500}
                          value={controls.spamCooldownMs}
                          onChange={(e) => void sendControl('set_spam_cooldown', { cooldownMs: Number(e.target.value) })}
                          className="w-full accent-amber-400"
                        />
                      </label>
                    </div>

                    {/* Pinned Announcement */}
                    <div className="rounded-xl bg-[#12121A] border border-zinc-800 p-3 space-y-2">
                      <div className="font-black text-zinc-300 flex items-center gap-1.5">
                        <Megaphone className="w-3.5 h-3.5 text-[#00F2EA]" />
                        <span>شريط الإعلان المثبت على البث</span>
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={announcementDraft}
                          onChange={(e) => setAnnouncementDraft(e.target.value)}
                          placeholder="اكتب رسالة تظهر للجمهور..."
                          className="flex-1 bg-[#050507] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void sendControl('set_announcement', { text: announcementDraft })}
                          className="px-3 py-1.5 rounded-lg bg-[#FF0050] text-white font-black cursor-pointer"
                        >
                          تثبيت
                        </button>
                      </div>
                    </div>

                    {/* Soundboard & Confetti */}
                    <div className="rounded-xl bg-[#12121A] border border-zinc-800 p-3 space-y-2">
                      <div className="font-black text-zinc-300 flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-rose-400" />
                        <span>لوحة المؤثرات الصوتية والاحتفال</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {SOUND_EFFECTS.map((sfx) => (
                          <button
                            key={sfx.id}
                            type="button"
                            onClick={() => {
                              playStudioSound(sfx.id);
                              void sendControl('trigger_sound', { soundId: sfx.id });
                            }}
                            className="py-2 px-2 rounded-lg bg-[#050507] hover:bg-zinc-900 border border-zinc-800 text-zinc-200 font-bold cursor-pointer"
                          >
                            {sfx.emoji} {sfx.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void sendControl('trigger_confetti')}
                        className="w-full py-2 rounded-lg bg-gradient-to-l from-[#FF0050] to-amber-500 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>إطلاق كونفيتي احتفالي 🎉</span>
                      </button>
                    </div>

                    {/* Reset / Clear Lobby / Banned List */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void sendControl('reset_scores')}
                        className="py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-black flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>تصفير النقاط</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendControl('clear_lobby')}
                        className="py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-800 text-rose-200 font-black flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>تفريغ الغرفة</span>
                      </button>
                    </div>

                    {controls.bannedUsers.length > 0 && (
                      <div className="rounded-xl bg-rose-950/30 border border-rose-900/60 p-2.5 space-y-1.5">
                        <div className="text-[11px] font-black text-rose-300 flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>قائمة المحظورين ({controls.bannedUsers.length})</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {controls.bannedUsers.map((uid) => (
                            <button
                              key={uid}
                              type="button"
                              onClick={() => void sendControl('unban_player', { uniqueId: uid })}
                              className="px-2 py-1 rounded bg-rose-950 border border-rose-800 text-[10px] text-rose-200 cursor-pointer"
                              title="اضغط لإلغاء الحظر"
                            >
                              @{uid} ✕
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeControlTab === 'players' && (
                  <div className="space-y-2">
                    {sortedPlayers.length === 0 ? (
                      <div className="text-center py-10 text-xs text-zinc-500">
                        {controls?.autoJoinOnAnswer !== false
                          ? `بانتظار إجابة المتابعين مباشرة في الشات أو كتابة «${controls?.joinKeyword || 'العب'}»...`
                          : `بانتظار كتابة المتابعين كلمة «${controls?.joinKeyword || 'العب'}» في شات تيك توك...`}
                      </div>
                    ) : (
                      sortedPlayers.map((p, idx) => (
                        <div
                          key={p.uniqueId}
                          className="rounded-xl bg-[#111118] border border-zinc-800 p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] font-mono font-black text-zinc-500 w-5">#{idx + 1}</span>
                            {renderPlayerAvatar(p, 'w-8 h-8')}
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white truncate flex items-center gap-1">
                                <span>{p.nickname}</span>
                                {p.isVip && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                              </div>
                              <div className="text-[10px] text-zinc-400 truncate">
                                @{p.uniqueId} • {p.score} نقطة
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void sendControl('adjust_score', { uniqueId: p.uniqueId, delta: 5 })}
                              className="px-1.5 py-1 rounded bg-emerald-950 border border-emerald-800 text-[10px] font-black text-emerald-300 cursor-pointer"
                              title="+5 نقاط"
                            >
                              +5
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendControl('adjust_score', { uniqueId: p.uniqueId, delta: -5 })}
                              className="px-1.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-black text-zinc-300 cursor-pointer"
                              title="-5 نقاط"
                            >
                              -5
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendControl('set_spotlight', { uniqueId: p.uniqueId })}
                              className={`p-1 rounded border cursor-pointer ${
                                controls?.spotlightPlayerId === p.uniqueId
                                  ? 'bg-amber-500 border-amber-400 text-black'
                                  : 'bg-zinc-900 border-zinc-800 text-amber-400'
                              }`}
                              title="تسليط الضوء"
                            >
                              <Star className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendControl('toggle_vip', { uniqueId: p.uniqueId })}
                              className={`p-1 rounded border cursor-pointer ${
                                p.isVip
                                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                              }`}
                              title="منح / سحب VIP"
                            >
                              <Crown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendControl('kick_player', { uniqueId: p.uniqueId })}
                              className="p-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-rose-400 cursor-pointer"
                              title="طرد من الجولة"
                            >
                              <UserMinus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendControl('ban_player', { uniqueId: p.uniqueId })}
                              className="p-1 rounded bg-rose-950/60 border border-rose-900 text-rose-400 cursor-pointer"
                              title="حظر من البث"
                            >
                              <Ban className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Center Main Broadcast Stage + Live Camera Feed */}
          <div className={`${isOverlayView || controls?.cleanOverlayMode ? 'col-span-1' : 'xl:col-span-5'} space-y-4`}>
            <div className="rounded-3xl bg-[#0B0B10] border border-zinc-800 overflow-hidden shadow-2xl relative">
              {/* Optional Live Camera / Screen Preview Layer */}
              {(localCameraOn || localScreenOn) && (
                <div className="relative w-full h-56 bg-black border-b border-zinc-800">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#FF0050] text-white text-[11px] font-black flex items-center gap-1.5 shadow">
                    <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                    <span>{localScreenOn ? 'مشاركة الشاشة مباشرة' : 'الكاميرا مباشرة'}</span>
                  </div>
                </div>
              )}

              {/* Active Game Header & Host Round Transport */}
              <div className="p-4 sm:p-5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-[#08080D]">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">{currentGame.icon}</span>
                  <div>
                    <div className="text-sm sm:text-base font-black text-white">{currentGame.title}</div>
                    <div className="text-[11px] text-[#00F2EA] font-bold">{currentGame.chatInstruction}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {round && (
                    <div
                      className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-black tabular-nums ${
                        round.phase === 'reveal'
                          ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                          : roundRemainingSec <= 5
                            ? 'bg-rose-950 border-rose-600 text-rose-300 animate-pulse'
                            : 'bg-[#13131E] border-zinc-700 text-white'
                      }`}
                    >
                      {round.phase === 'reveal'
                        ? 'النتيجة'
                        : round.pausedRemainingMs != null
                          ? `متوقف ${roundRemainingSec}ث`
                          : `${roundRemainingSec}ث`}
                    </div>
                  )}

                  {!isOverlayView && controls?.cleanOverlayMode && (
                    <button
                      type="button"
                      onClick={() => void sendControl('toggle_clean_overlay')}
                      className="px-2.5 py-1.5 rounded-xl bg-zinc-800 text-xs font-black text-zinc-200 cursor-pointer"
                    >
                      إظهار التحكمات
                    </button>
                  )}
                </div>
              </div>

              {/* Game Prompt Arena */}
              <div className="p-5 sm:p-6 space-y-5 min-h-[340px] flex flex-col justify-between bg-gradient-to-b from-[#0C0C13] to-[#060609]">
                {spotlightPlayer && (
                  <div className="rounded-2xl bg-gradient-to-l from-amber-500/20 via-[#FF0050]/15 to-[#00F2EA]/15 border border-amber-400/50 p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      {renderPlayerAvatar(spotlightPlayer, 'w-10 h-10')}
                      <div>
                        <div className="text-[11px] font-black text-amber-300">نجم البث الآن ✨</div>
                        <div className="text-sm font-black text-white">
                          {spotlightPlayer.nickname} (@{spotlightPlayer.uniqueId})
                        </div>
                      </div>
                    </div>
                    <span className="text-sm font-black text-[#00F2EA]">{spotlightPlayer.score} نقطة</span>
                  </div>
                )}

                {!round ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 py-8">
                    <div className="text-5xl">{currentGame.icon}</div>
                    <div className="space-y-1.5 max-w-md">
                      <h2 className="text-xl font-black text-white">مستعد لبدء «{currentGame.title}»؟</h2>
                      <p className="text-xs text-zinc-400 leading-relaxed">{currentGame.description}</p>
                    </div>
                    {!isOverlayView && (
                      <button
                        type="button"
                        onClick={() => void sendControl('start_round')}
                        className="px-6 py-3 rounded-2xl bg-gradient-to-l from-[#FF0050] to-rose-600 text-white font-black text-sm flex items-center gap-2 shadow-xl shadow-[#FF0050]/25 cursor-pointer"
                      >
                        <Play className="w-4 h-4" />
                        <span>ابدأ الجولة الأولى الآن</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-bold">جولة #{round.roundNumber}</span>
                      {controls && controls.pointsMultiplier > 1 && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-300 font-black">
                          مضاعف النقاط ×{controls.pointsMultiplier}
                        </span>
                      )}
                    </div>

                    {round.promptImage && (
                      <div className="rounded-2xl bg-white border border-zinc-800 p-3 flex items-center justify-center shadow-lg">
                        <img
                          src={round.promptImage}
                          alt="صورة السؤال"
                          className="max-h-48 sm:max-h-56 max-w-full object-contain rounded-xl"
                        />
                      </div>
                    )}

                    {round.promptVisual && (
                      <div className="rounded-2xl bg-[#12121C] border border-zinc-800 py-5 px-4 text-center">
                        <div className="text-4xl sm:text-5xl font-black tracking-widest text-white select-none">
                          {round.promptVisual}
                        </div>
                      </div>
                    )}

                    <div className="text-center space-y-2">
                      <h2 className="text-lg sm:text-2xl font-black text-white leading-snug">{round.promptTitle}</h2>
                      {round.hintText && round.phase === 'active' && (
                        <p className="text-xs text-zinc-400">تلميح: {round.hintText}</p>
                      )}
                    </div>

                    {/* Multiple-Choice Options / Voting Bars */}
                    {round.options && round.options.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {round.options.map((opt, i) => {
                          const totalVotes = Object.keys(round.votesByPlayer).length;
                          const voteCount = Object.values(round.votesByPlayer).filter(
                            (v) => v === String(i) || (round.gameId === 'true_false' && v === (i === 0 ? 'true' : 'false'))
                          ).length;
                          const pct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
                          const isCorrect =
                            round.phase === 'reveal' &&
                            (round.acceptedAnswers[0] === String(i) ||
                              (round.gameId === 'true_false' && round.acceptedAnswers[0] === (i === 0 ? 'true' : 'false')));

                          return (
                            <div
                              key={opt}
                              className={`relative overflow-hidden rounded-xl border p-3 text-xs font-black flex items-center justify-between ${
                                isCorrect
                                  ? 'bg-emerald-950/70 border-emerald-500 text-emerald-200'
                                  : 'bg-[#12121B] border-zinc-800 text-zinc-100'
                              }`}
                            >
                              <div
                                className="absolute inset-y-0 right-0 bg-[#00F2EA]/12 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                              <span className="relative z-10">
                                <span className="text-[#00F2EA] ml-1.5">{i + 1})</span>
                                {opt}
                              </span>
                              <span className="relative z-10 font-mono text-[11px] text-zinc-400">
                                {voteCount} ({pct}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Team Tug of War Meter */}
                    {round.gameId === 'team_tug' && (
                      <div className="space-y-2 rounded-2xl bg-[#12121B] border border-zinc-800 p-4">
                        <div className="flex justify-between text-xs font-black">
                          <span className="text-[#FF0050]">🔥 فريق النار ({round.teamAScore || 0})</span>
                          <span className="text-[#00F2EA]">❄️ فريق الثلج ({round.teamBScore || 0})</span>
                        </div>
                        <div className="h-4 w-full rounded-full bg-zinc-900 overflow-hidden flex border border-zinc-800">
                          {(() => {
                            const a = round.teamAScore || 0;
                            const b = round.teamBScore || 0;
                            const total = a + b || 2;
                            const aPct = Math.round(((a + (a + b === 0 ? 1 : 0)) / total) * 100);
                            return (
                              <>
                                <div className="h-full bg-[#FF0050] transition-all" style={{ width: `${aPct}%` }} />
                                <div className="h-full bg-[#00F2EA] transition-all flex-1" />
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    {/* Hot Bomb Holder Spotlight */}
                    {round.gameId === 'hot_bomb' && round.phase === 'active' && (
                      <div className="rounded-2xl bg-rose-950/40 border border-rose-700/70 p-4 flex items-center justify-between">
                        {(() => {
                          const holder = sortedPlayers.find((p) => p.uniqueId === round.bombHolderId);
                          return holder ? (
                            <div className="flex items-center gap-3">
                              {renderPlayerAvatar(holder, 'w-11 h-11')}
                              <div>
                                <div className="text-xs font-black text-rose-300">القنبلة الآن في يد:</div>
                                <div className="text-sm font-black text-white">
                                  {holder.nickname} (@{holder.uniqueId})
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="text-xs text-zinc-400">بانتظار مشارك يكتب «العب» أو «تمرير»...</div>
                          );
                        })()}
                        <span className="text-3xl animate-bounce">💣</span>
                      </div>
                    )}

                    {/* Boss Raid Health Bar */}
                    {round.gameId === 'boss_raid' && (
                      <div className="space-y-2 rounded-2xl bg-[#12121B] border border-zinc-800 p-4">
                        <div className="flex justify-between text-xs font-black">
                          <span className="text-rose-400">🐉 طاقة زعيم البث</span>
                          <span className="text-white tabular-nums">
                            {round.bossHp ?? 0} / {round.bossMaxHp ?? 500} HP
                          </span>
                        </div>
                        <div className="h-4 w-full rounded-full bg-zinc-900 overflow-hidden border border-zinc-800">
                          <div
                            className="h-full bg-gradient-to-l from-[#FF0050] to-amber-500 transition-all"
                            style={{
                              width: `${Math.round(((round.bossHp ?? 0) / (round.bossMaxHp || 500)) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Giveaway Wheel Result & Spin Button */}
                    {round.gameId === 'wheel_giveaway' && (
                      <div className="rounded-2xl bg-[#12121B] border border-zinc-800 p-4 text-center space-y-3">
                        {round.wheelWinner ? (
                          <div className="flex flex-col items-center gap-2">
                            {renderPlayerAvatar(round.wheelWinner, 'w-16 h-16')}
                            <div className="text-base font-black text-[#00F2EA]">
                              🎉 الفائز: {round.wheelWinner.nickname} (@{round.wheelWinner.uniqueId})
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-zinc-400">
                            المشتركون في السحب: <span className="text-white font-black">{sortedPlayers.length}</span> متابعاً
                          </div>
                        )}
                        {!isOverlayView && (
                          <button
                            type="button"
                            onClick={() => void sendControl('spin_wheel')}
                            className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#FF0050] to-[#00F2EA] text-white font-black text-xs cursor-pointer"
                          >
                            🎡 تدوير عجلة الحظ الآن!
                          </button>
                        )}
                      </div>
                    )}

                    {/* Round Reveal Banner & Winners */}
                    {round.phase === 'reveal' && round.revealAnswerLabel && (
                      <div className="rounded-2xl bg-emerald-950/60 border border-emerald-600/70 p-3.5 text-center space-y-1">
                        <div className="text-[11px] font-black text-emerald-300 flex items-center justify-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>الإجابة / النتيجة</span>
                        </div>
                        <div className="text-sm sm:text-base font-black text-white">{round.revealAnswerLabel}</div>
                      </div>
                    )}

                    {round.winnersThisRound.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {round.winnersThisRound.slice(0, 5).map((w) => (
                          <div
                            key={`${w.uniqueId}_${w.points}`}
                            className="flex items-center gap-1.5 rounded-xl bg-[#14141F] border border-emerald-700/60 px-2.5 py-1.5 text-xs"
                          >
                            {renderPlayerAvatar(w, 'w-6 h-6')}
                            <span className="font-black text-white">{w.nickname}</span>
                            <span className="text-emerald-400 font-black">+{w.points}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Host Round Controls Dock */}
                {!isOverlayView && round && (
                  <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void sendControl('pause_toggle')}
                      className="px-3 py-2 rounded-xl bg-[#13131E] hover:bg-zinc-800 border border-zinc-700 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      {round.pausedRemainingMs != null ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                      <span>{round.pausedRemainingMs != null ? 'استئناف' : 'إيقاف مؤقت'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void sendControl('add_time', { seconds: 15 })}
                      className="px-3 py-2 rounded-xl bg-[#13131E] hover:bg-zinc-800 border border-zinc-700 text-xs font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#00F2EA]" />
                      <span>+15ث</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void sendControl('reveal_now')}
                      className="px-3 py-2 rounded-xl bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700 text-emerald-200 text-xs font-black cursor-pointer"
                    >
                      كشف الإجابة
                    </button>

                    <button
                      type="button"
                      onClick={() => void sendControl('next_round')}
                      className="px-4 py-2 rounded-xl bg-[#FF0050] hover:bg-rose-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>السؤال التالي</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Pinned Announcement Ticker */}
              {controls?.pinnedAnnouncement && (
                <div className="bg-[#050507] border-t border-zinc-800 px-4 py-2.5 flex items-center gap-2 text-xs">
                  <Flame className="w-4 h-4 text-[#FF0050] shrink-0" />
                  <span className="font-bold text-zinc-200 truncate">{controls.pinnedAnnouncement}</span>
                </div>
              )}
            </div>
          </div>

          {/* Left Column: Live Leaderboard + Live TikTok Chat Stream */}
          {!isOverlayView && !controls?.cleanOverlayMode && (
            <div className="xl:col-span-3 flex flex-col gap-4 max-h-[760px]">
              {/* Top Leaderboard */}
              <div className="rounded-2xl bg-[#0B0B10] border border-zinc-800 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-white">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>صدارة المتابعين</span>
                  </div>
                  <span className="text-[11px] font-bold text-zinc-400 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {sortedPlayers.length}
                  </span>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {sortedPlayers.length === 0 ? (
                    <div className="text-[11px] text-zinc-500 text-center py-4">
                      {controls?.autoJoinOnAnswer !== false
                        ? `لا يوجد متنافسون بعد — أي إجابة في الشات أو كتابة «${controls?.joinKeyword || 'العب'}» تدخل تلقائياً`
                        : `لا يوجد متنافسون بعد — اطلب من الشات كتابة «${controls?.joinKeyword || 'العب'}»`}
                    </div>
                  ) : (
                    sortedPlayers.slice(0, 10).map((p, idx) => (
                      <div
                        key={p.uniqueId}
                        className={`rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 border ${
                          idx === 0
                            ? 'bg-amber-500/10 border-amber-500/40'
                            : 'bg-[#111118] border-zinc-800/80'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-black text-zinc-400 w-4">{idx + 1}</span>
                          {renderPlayerAvatar(p, 'w-7 h-7')}
                          <span className="text-xs font-bold text-white truncate">{p.nickname}</span>
                        </div>
                        <span className="text-xs font-black text-[#00F2EA] tabular-nums">{p.score}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Real-Time TikTok Chat & Events Feed */}
              <div className="rounded-2xl bg-[#0B0B10] border border-zinc-800 p-3.5 flex-1 flex flex-col min-h-[280px] overflow-hidden">
                <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                  <span className="text-xs font-black text-white">شات البث المباشر 💬</span>
                  <span className="text-[10px] font-bold text-[#00F2EA]">تحديث فوري</span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 py-2.5">
                  {(!session?.chatMessages || session.chatMessages.length === 0) ? (
                    <div className="text-center py-8 text-[11px] text-zinc-500">
                      سيظهر هنا شات المتابعين لحظة بلحظة بمجرد الاتصال ببثك المباشر على تيك توك.
                    </div>
                  ) : (
                    session.chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl px-2.5 py-2 text-xs flex items-start gap-2 border ${
                          m.kind === 'gift'
                            ? 'bg-amber-950/40 border-amber-700/60'
                            : m.kind === 'answer'
                              ? 'bg-emerald-950/40 border-emerald-700/60'
                              : m.kind === 'join'
                                ? 'bg-[#00F2EA]/10 border-[#00F2EA]/40'
                                : 'bg-[#111118] border-zinc-800/70'
                        }`}
                      >
                        {renderPlayerAvatar(m, 'w-7 h-7')}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-black text-zinc-200 truncate text-[11px]">{m.nickname}</span>
                            {m.pointsAwarded ? (
                              <span className="text-[10px] font-black text-emerald-400">+{m.pointsAwarded}</span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-zinc-300 break-words">{m.comment}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
