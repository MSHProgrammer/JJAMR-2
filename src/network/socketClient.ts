import { AppNotification, BarrahCategory, JamrPlusStatus, PlusGlowConfig, RoomState } from '../types/jamr';
import { LocalRoomCoordinator } from './LocalRoomCoordinator';
import { isPlusActive, loadPlusStatus } from '../utils/plusManager';
import { getStoredLegendKey, UnlockedBadgeNotification } from '../utils/legendsClient';

export type SocketStatus = 'disconnected' | 'connecting' | 'connected' | 'p2p';

export interface SocketCallbacks {
  onRoomState: (room: RoomState) => void;
  onStatusChange: (status: SocketStatus, isP2P: boolean) => void;
  onError: (msg: string) => void;
  onKicked: () => void;
  onVoiceSignal?: (payload: Record<string, unknown>) => void;
  onNotification?: (notif: AppNotification, targetUsername?: string) => void;
  onCatalogUpdated?: () => void;
  onRoomFriendEvent?: (payload: {
    type: 'room_friend_request' | 'room_friend_response';
    roomCode: string;
    fromPlayerId: string;
    fromDisplayName: string;
    fromAvatar: string;
    fromAvatarBg?: string;
    accepted?: boolean;
  }) => void;
  onAdminEffect?: (effect: Record<string, unknown>) => void;
  onBadgesUnlocked?: (badges: UnlockedBadgeNotification[]) => void;
}

const STATIC_HOST_SUFFIXES = ['pages.dev', 'netlify.app', 'github.io'];

export function getOrCreateSessionPlayerId(): string {
  try {
    const existing = window.sessionStorage.getItem('jamr_player_id');
    if (existing) return existing;
    const fresh = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage.setItem('jamr_player_id', fresh);
    return fresh;
  } catch {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }
}

export function getWebSocketUrl(): string {
  if (typeof window === 'undefined') return '';
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_WS_URL;
  if (envUrl) return envUrl;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class JamrSocketClient {
  private ws: WebSocket | null = null;
  private p2p: LocalRoomCoordinator | null = null;
  private callbacks: SocketCallbacks;
  private isP2PMode = false;
  private backendAvailable = true;
  private heartbeatTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private pollTimer: number | null = null;
  private connectPromise: Promise<boolean> | null = null;
  private manualClose = false;
  private currentRoomCode: string | null = null;
  private lastKnownName = '';
  private lastKnownAvatar = 'char_01';
  private lastKnownAvatarBg = 'lavender';
  private lastKnownUsername = '';
  private playerId: string;
  private categories: BarrahCategory[] = [];
  private voiceListeners = new Set<(payload: Record<string, unknown>) => void>();
  private pendingWsActions: Array<Record<string, unknown>> = [];

  constructor(callbacks: SocketCallbacks) {
    this.callbacks = callbacks;
    this.playerId = getOrCreateSessionPlayerId();
    try {
      this.lastKnownUsername = window.localStorage.getItem('jamr_username') || '';
    } catch {
      // ignore
    }
  }

  public getPlayerId(): string {
    return this.playerId;
  }

  public isP2P(): boolean {
    return this.isP2PMode;
  }

  public onVoiceSignal(listener: (payload: Record<string, unknown>) => void): () => void {
    this.voiceListeners.add(listener);
    return () => {
      this.voiceListeners.delete(listener);
    };
  }

  public bindUser(username: string) {
    this.lastKnownUsername = username;
    if (username) {
      this.sendWsRaw({ type: 'bind_user', username });
    }
  }

  public setCategories(cats: BarrahCategory[]) {
    this.categories = cats;
    this.p2p?.setCategories(cats);
  }

  private shouldForceP2P(): boolean {
    if (typeof window === 'undefined') return false;
    const host = window.location.hostname.toLowerCase();
    return STATIC_HOST_SUFFIXES.some((s) => host.endsWith(s));
  }

  private getWsUrl(): string {
    return getWebSocketUrl();
  }

  public async connect(): Promise<boolean> {
    this.manualClose = false;

    if (this.shouldForceP2P()) {
      this.activateP2P();
      return true;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.callbacks.onStatusChange('connected', false);
      return true;
    }

    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.callbacks.onStatusChange('connecting', false);

    this.connectPromise = new Promise<boolean>((resolve) => {
      let settled = false;
      let handshakeTimer: number | null = null;

      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (handshakeTimer) {
          clearTimeout(handshakeTimer);
          handshakeTimer = null;
        }
        this.connectPromise = null;
        resolve(ok);
      };

      const url = this.getWsUrl();
      try {
        const ws = new WebSocket(url);
        this.ws = ws;

        // Give Cloud Run / reverse proxies up to 4.5s without killing HTTP fallback
        handshakeTimer = window.setTimeout(() => {
          if (!settled) {
            if (!this.backendAvailable) {
              this.activateP2P();
            } else if (this.currentRoomCode) {
              this.startFallbackPoll();
            }
            finish(false);
          }
        }, 4500);

        ws.onopen = () => {
          this.isP2PMode = false;
          this.backendAvailable = true;
          this.callbacks.onStatusChange('connected', false);
          this.startHeartbeat();
          this.stopFallbackPoll();

          if (this.lastKnownUsername) {
            this.sendWsRaw({ type: 'bind_user', username: this.lastKnownUsername });
          }

          const lk = getStoredLegendKey();
          if (lk) {
            this.sendWsRaw({ type: 'bind_legend', legendKey: lk });
          }

          // Bind WebSocket socket meta to current room if user already created/joined via REST
          if (this.currentRoomCode) {
            this.sendWsRaw({
              type: 'join_room',
              roomCode: this.currentRoomCode,
              existingPlayerId: this.playerId,
              legendKey: lk || undefined,
              playerName: this.lastKnownName || 'لاعب',
              avatar: this.lastKnownAvatar || 'char_01',
              avatarBg: this.lastKnownAvatarBg || 'lavender',
            });
          } else {
            // Silently check if there was a saved room in sessionStorage
            try {
              const savedRoom = window.sessionStorage.getItem('jamr_active_room');
              const savedName = window.localStorage.getItem('jamr_player_name');
              const savedAvatar = window.localStorage.getItem('jamr_player_avatar') || 'char_01';
              const savedAvatarBg = window.localStorage.getItem('jamr_player_avatar_bg') || 'lavender';
              if (savedRoom && savedName) {
                void this.trySilentRestoreRoom(savedRoom, savedName, savedAvatar, savedAvatarBg);
              }
            } catch {
              // ignore
            }
          }

          // Flush any queued room actions that arrived while WS was connecting
          if (this.pendingWsActions.length > 0) {
            const queued = [...this.pendingWsActions];
            this.pendingWsActions = [];
            queued.forEach((act) => {
              this.sendWsRaw(act);
            });
          }

          finish(true);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(String(event.data));
            this.handleIncoming(data);
          } catch {
            // ignore malformed JSON
          }
        };

        ws.onclose = () => {
          this.stopHeartbeat();
          if (this.ws === ws) this.ws = null;
          if (!settled) {
            finish(false);
          }
          if (!this.manualClose && !this.isP2PMode) {
            if (this.currentRoomCode) {
              this.callbacks.onStatusChange('connecting', false);
              this.startFallbackPoll();
              this.scheduleReconnect();
            } else {
              this.callbacks.onStatusChange('disconnected', false);
            }
          }
        };

        ws.onerror = () => {
          // Handled via onclose / REST fallback
        };
      } catch {
        finish(false);
      }
    });

    return this.connectPromise;
  }

  private async trySilentRestoreRoom(roomCode: string, playerName: string, avatar: string, avatarBg?: string) {
    try {
      const checkRes = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!checkRes.ok) {
        this.clearSavedRoom();
        return;
      }
      const data = await checkRes.json();
      if (data?.ok && data.room) {
        await this.joinRoom({ roomCode, playerName, avatar, avatarBg, silentNotFound: true });
      } else {
        this.clearSavedRoom();
      }
    } catch {
      // ignore silent restore failures
    }
  }

  private activateP2P() {
    this.isP2PMode = true;
    this.stopFallbackPoll();
    if (!this.p2p) {
      this.p2p = new LocalRoomCoordinator((payload) => this.handleIncoming(payload));
      this.p2p.setCategories(this.categories);
    }
    this.callbacks.onStatusChange('p2p', true);
  }

  private sendWsRaw(payload: Record<string, unknown>): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const lk = getStoredLegendKey();
      this.ws.send(JSON.stringify({ ...payload, playerId: this.playerId, legendKey: lk || undefined }));
      return true;
    }
    return false;
  }

  private bindRoomState(room: RoomState) {
    this.isP2PMode = false;
    this.backendAvailable = true;
    this.currentRoomCode = room.code;
    try {
      window.sessionStorage.setItem('jamr_active_room', room.code);
    } catch {
      // ignore
    }
    this.callbacks.onRoomState(room);

    // Ensure live WebSocket is connected and subscribed to this room for instant push updates
    const plusNow = loadPlusStatus();
    const plusOk = isPlusActive(plusNow);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.callbacks.onStatusChange('connected', false);
      this.stopFallbackPoll();
      this.sendWsRaw({
        type: 'join_room',
        roomCode: room.code,
        existingPlayerId: this.playerId,
        playerName: this.lastKnownName || 'لاعب',
        avatar: this.lastKnownAvatar || 'char_01',
        avatarBg: this.lastKnownAvatarBg || 'lavender',
        isPlus: plusOk,
        plusGlow: plusOk ? plusNow.glow : undefined,
        plusTitle: plusOk ? plusNow.profileTitle : undefined,
        plusFrame: plusOk ? plusNow.avatarFrame : undefined,
        plusAnimation: plusOk ? plusNow.avatarAnimation : undefined,
      });
    } else {
      this.startFallbackPoll();
      void this.connect();
    }
  }

  private handleIncoming(data: Record<string, unknown>) {
    const type = String(data.type || '');
    if (type === 'pong') return;
    if (type === 'room_state' && data.room) {
      const room = data.room as RoomState;
      this.currentRoomCode = room.code;
      try {
        window.sessionStorage.setItem('jamr_active_room', room.code);
      } catch {
        // ignore
      }
      this.callbacks.onRoomState(room);
    } else if (type === 'error') {
      this.callbacks.onError(String(data.message || 'حدث خطأ في الغرفة'));
    } else if (type === 'kicked') {
      this.clearSavedRoom();
      this.stopFallbackPoll();
      this.callbacks.onKicked();
    } else if (type === 'voice_signal') {
      this.callbacks.onVoiceSignal?.(data);
      this.voiceListeners.forEach((cb) => cb(data));
    } else if (type === 'notification' && data.notification) {
      this.callbacks.onNotification?.(
        data.notification as AppNotification,
        typeof data.targetUsername === 'string' ? data.targetUsername : undefined
      );
    } else if (type === 'catalog_updated') {
      this.callbacks.onCatalogUpdated?.();
    } else if (type === 'room_friend_request' || type === 'room_friend_response') {
      this.callbacks.onRoomFriendEvent?.(data as {
        type: 'room_friend_request' | 'room_friend_response';
        roomCode: string;
        fromPlayerId: string;
        fromDisplayName: string;
        fromAvatar: string;
        fromAvatarBg?: string;
        accepted?: boolean;
      });
    } else if (type === 'admin_effect') {
      this.callbacks.onAdminEffect?.(data);
    } else if (type === 'badge_unlocked' && Array.isArray(data.badges)) {
      this.callbacks.onBadgesUnlocked?.(data.badges as UnlockedBadgeNotification[]);
      try {
        window.dispatchEvent(new CustomEvent('jamr:badges_unlocked', { detail: data.badges }));
      } catch {
        // ignore
      }
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startFallbackPoll() {
    if (this.pollTimer || this.manualClose || this.isP2PMode || !this.currentRoomCode) return;
    this.pollTimer = window.setInterval(async () => {
      if (!this.currentRoomCode || this.manualClose || this.isP2PMode) {
        this.stopFallbackPoll();
        return;
      }
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.stopFallbackPoll();
        return;
      }
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(this.currentRoomCode)}`, {
          cache: 'no-store',
          credentials: 'include',
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.ok && data.room) {
            this.callbacks.onRoomState(data.room as RoomState);
          }
        }
      } catch {
        // keep polling quietly
      }
    }, 1200);
  }

  private stopFallbackPoll() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.manualClose) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, 2000);
  }

  public clearSavedRoom() {
    this.currentRoomCode = null;
    this.stopFallbackPoll();
    try {
      window.sessionStorage.removeItem('jamr_active_room');
    } catch {
      // ignore
    }
  }

  public async createRoom(params: {
    playerName: string;
    avatar: string;
    avatarBg?: string;
    gameId: string;
    totalRounds?: number;
    isJudgeRoom?: boolean;
    selectedCaseId?: string;
    isPlus?: boolean;
    plusGlow?: PlusGlowConfig;
    plusTitle?: string;
    plusFrame?: JamrPlusStatus['avatarFrame'];
    plusAnimation?: string;
  }) {
    this.lastKnownName = params.playerName;
    this.lastKnownAvatar = params.avatar;
    this.lastKnownAvatarBg = params.avatarBg || 'lavender';
    const plusNow = loadPlusStatus();
    const plusOk = params.isPlus ?? isPlusActive(plusNow);
    const enrichedParams = {
      ...params,
      isPlus: plusOk,
      plusGlow: plusOk ? (params.plusGlow ?? plusNow.glow) : undefined,
      plusTitle: plusOk ? (params.plusTitle ?? plusNow.profileTitle) : undefined,
      plusFrame: plusOk ? (params.plusFrame ?? plusNow.avatarFrame) : undefined,
      plusAnimation: plusOk ? (params.plusAnimation ?? plusNow.avatarAnimation) : undefined,
    };

    if (this.shouldForceP2P()) {
      this.activateP2P();
      this.p2p?.createRoom({ ...enrichedParams, playerId: this.playerId });
      return;
    }

    try {
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: this.playerId,
          legendKey: getStoredLegendKey() || undefined,
          ...enrichedParams,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (res.ok && data?.ok && data.room) {
          this.bindRoomState(data.room as RoomState);
          return;
        }
        this.callbacks.onError(String(data?.error || 'تعذر إنشاء الغرفة.'));
        return;
      }
    } catch {
      // Fall through to WS / P2P if HTTP endpoint is unreachable
    }

    // Secondary attempt over WebSocket (await handshake if not yet open)
    if (this.sendWsRaw({ type: 'create_room', ...enrichedParams })) {
      return;
    }
    const wsOk = await this.connect();
    if (wsOk && this.sendWsRaw({ type: 'create_room', ...enrichedParams })) {
      return;
    }

    // Final fallback on static hosts without backend server
    this.backendAvailable = false;
    this.activateP2P();
    this.p2p?.createRoom({ ...enrichedParams, playerId: this.playerId });
  }

  public async joinRoom(params: {
    roomCode: string;
    playerName: string;
    avatar: string;
    avatarBg?: string;
    silentNotFound?: boolean;
    isPlus?: boolean;
    plusGlow?: PlusGlowConfig;
    plusTitle?: string;
    plusFrame?: JamrPlusStatus['avatarFrame'];
    plusAnimation?: string;
  }) {
    const cleanCode = params.roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    this.lastKnownName = params.playerName;
    this.lastKnownAvatar = params.avatar;
    this.lastKnownAvatarBg = params.avatarBg || 'lavender';
    const plusNow = loadPlusStatus();
    const plusOk = params.isPlus ?? isPlusActive(plusNow);
    const resolvedGlow = plusOk ? (params.plusGlow ?? plusNow.glow) : undefined;
    const resolvedTitle = plusOk ? (params.plusTitle ?? plusNow.profileTitle) : undefined;
    const resolvedFrame = plusOk ? (params.plusFrame ?? plusNow.avatarFrame) : undefined;
    const resolvedAnimation = plusOk ? (params.plusAnimation ?? plusNow.avatarAnimation) : undefined;

    if (this.shouldForceP2P()) {
      this.activateP2P();
      this.p2p?.joinRoom({
        roomCode: cleanCode,
        playerName: params.playerName,
        avatar: params.avatar,
        avatarBg: params.avatarBg,
        playerId: this.playerId,
      });
      return;
    }

    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode: cleanCode,
          existingPlayerId: this.playerId,
          legendKey: getStoredLegendKey() || undefined,
          playerName: params.playerName,
          avatar: params.avatar,
          avatarBg: params.avatarBg,
          isPlus: plusOk,
          plusGlow: resolvedGlow,
          plusTitle: resolvedTitle,
          plusFrame: resolvedFrame,
          plusAnimation: resolvedAnimation,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (res.ok && data?.ok && data.room) {
          this.bindRoomState(data.room as RoomState);
          return;
        }
        this.clearSavedRoom();
        if (!params.silentNotFound) {
          this.callbacks.onError(String(data?.error || 'رمز الغرفة غير صحيح أو انتهت الجلسة.'));
        }
        return;
      }
    } catch {
      // Fall through if backend unreachable
    }

    const joinWsPayload = {
      type: 'join_room',
      roomCode: cleanCode,
      existingPlayerId: this.playerId,
      playerName: params.playerName,
      avatar: params.avatar,
      avatarBg: params.avatarBg,
      isPlus: plusOk,
      plusGlow: resolvedGlow,
      plusTitle: resolvedTitle,
      plusFrame: resolvedFrame,
      plusAnimation: resolvedAnimation,
    };
    if (this.sendWsRaw(joinWsPayload)) {
      return;
    }
    const wsOk = await this.connect();
    if (wsOk && this.sendWsRaw(joinWsPayload)) {
      return;
    }

    this.backendAvailable = false;
    this.activateP2P();
    this.p2p?.joinRoom({
      roomCode: cleanCode,
      playerName: params.playerName,
      avatar: params.avatar,
      avatarBg: params.avatarBg,
      playerId: this.playerId,
    });
  }

  public send(payload: Record<string, unknown>) {
    if (this.isP2PMode && this.p2p) {
      this.p2p.sendAction({ ...payload, playerId: this.playerId });
      return;
    }

    const enriched = {
      ...payload,
      playerId: this.playerId,
      roomCode: payload.roomCode || this.currentRoomCode,
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(enriched));
      return;
    }

    // Try HTTP REST action AND queue for WebSocket reconnect if iframe blocks HTTP
    if (enriched.roomCode) {
      void this.sendActionViaHttpOrWs(enriched);
    }
  }

  private async sendActionViaHttpOrWs(payload: Record<string, unknown>) {
    try {
      const res = await fetch('/api/rooms/action', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (res.ok && data?.ok && data.room) {
          this.callbacks.onRoomState(data.room as RoomState);
        } else if (data?.error) {
          this.callbacks.onError(String(data.error));
        }
        return;
      }
    } catch {
      // Fall through to WebSocket retry
    }

    if (this.sendWsRaw(payload)) return;
    this.pendingWsActions.push(payload);
    if (this.pendingWsActions.length > 25) {
      this.pendingWsActions.shift();
    }
    void this.connect();
  }

  private async sendActionViaHttp(payload: Record<string, unknown>) {
    await this.sendActionViaHttpOrWs(payload);
  }

  public leaveRoom() {
    const code = this.currentRoomCode;
    this.clearSavedRoom();
    if (this.isP2PMode && this.p2p) {
      this.p2p.cleanup();
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_room', playerId: this.playerId, roomCode: code }));
    } else if (code) {
      void this.sendActionViaHttp({ type: 'leave_room', playerId: this.playerId, roomCode: code });
    }
  }

  public destroy() {
    this.manualClose = true;
    this.stopHeartbeat();
    this.stopFallbackPoll();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.p2p?.cleanup();
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
  }
}
