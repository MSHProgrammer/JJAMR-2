import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  X,
  BarChart3,
  Gamepad2,
  KeyRound,
  AlertTriangle,
  Crown,
  Sparkles,
  Wrench,
  Check,
  Power,
  Plus,
  Trash2,
  Radio,
  Eye,
  Users,
  Zap,
  Tv,
  UserX,
  Ban,
  Megaphone,
  Search,
  Lock,
  Unlock,
  Activity,
  Award,
  RefreshCw,
} from 'lucide-react';
import { GameConfig, RoomState } from '../types/jamr';
import { apiFetchJson } from '../utils/apiClient';
import { SoundFX } from '../utils/soundFx';
import { getGameIconImage } from '../data/gameIcons';
import { getWebSocketUrl } from '../network/socketClient';
import {
  ADMIN_POWER_CATEGORIES,
  ADMIN_SUPER_POWERS,
  AdminPowerCategory,
  AdminSuperPower,
} from '../data/adminSuperPowers';
import { CharacterAvatar } from './CharacterAvatar';
import { AdminBadgesManager } from './legends/AdminBadgesManager';

interface AdminStats {
  liveRoomsCount?: number;
  connectedPlayers?: number;
  gamesCount?: number;
  topicsCount?: number;
  questionsCount?: number;
  reportsNew?: number;
  reportsTotal?: number;
  accountsCount?: number;
  cheatCodesCount?: number;
  bannedCount?: number;
  globalMaintenance?: boolean;
  onlineSockets?: number;
}

interface AdminReport {
  id: string;
  type?: string;
  gameId?: string;
  gameTitle?: string;
  reporterName?: string;
  contact?: string;
  description?: string;
  status?: string;
  createdAt?: string | number;
}

interface AdminCheat {
  id: string;
  code: string;
  effectId: number;
  effectTitle: string;
  enabled: boolean;
  usageCount?: number;
}

interface AdminAccount {
  id: string;
  email: string;
  displayName: string;
  avatar?: string;
  avatarBg?: string;
  isPlus?: boolean;
  isBanned?: boolean;
  createdAt?: number;
  lastLoginAt?: number;
}

interface LiveRoomSummary extends RoomState {
  gameTitle?: string;
  hostName?: string;
  playersCount?: number;
  messagesCount?: number;
}

interface AdminAuditEntry {
  id: string;
  text: string;
  kind: string;
  timestamp: number;
}

interface AdminSnapshot {
  stats: AdminStats;
  rooms: LiveRoomSummary[];
  reports: AdminReport[];
  accounts: AdminAccount[];
  cheats: AdminCheat[];
  games: GameConfig[];
  bannedEmails: string[];
  bannedPlayerIds: string[];
  auditLog: AdminAuditEntry[];
  updatedAt: number;
}

interface AdminPerksModalProps {
  adminToken: string | null;
  games: GameConfig[];
  hasPlus: boolean;
  eduMode: boolean;
  galaxyMode: boolean;
  liveUnlocked: boolean;
  onTogglePlus: () => void;
  onToggleEdu: () => void;
  onToggleGalaxy: () => void;
  onToggleLive: () => void;
  onResetJamrainHistory: () => void;
  onCatalogUpdated: () => void;
  onDisableAdmin: () => void;
  onClose: () => void;
}

export const AdminPerksModal: React.FC<AdminPerksModalProps> = ({
  adminToken,
  games,
  hasPlus,
  eduMode,
  galaxyMode,
  liveUnlocked,
  onTogglePlus,
  onToggleEdu,
  onToggleGalaxy,
  onToggleLive,
  onResetJamrainHistory,
  onCatalogUpdated,
  onDisableAdmin,
  onClose,
}) => {
  const [tab, setTab] = useState<'rooms' | 'powers' | 'accounts' | 'reports' | 'games' | 'cheats' | 'legends' | 'audit'>('rooms');
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [wsLive, setWsLive] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'ok' | 'err'>('ok');
  const [selectedRoomCode, setSelectedRoomCode] = useState<string>('');
  const [perspectivePlayerId, setPerspectivePlayerId] = useState<'tv' | string>('tv');
  const [customText, setCustomText] = useState('');
  const [powerCategory, setPowerCategory] = useState<AdminPowerCategory | 'all'>('all');
  const [powerSearch, setPowerSearch] = useState('');
  const [newCheatCode, setNewCheatCode] = useState('');
  const [newCheatTitle, setNewCheatTitle] = useState('');
  const [accountRenameId, setAccountRenameId] = useState<string | null>(null);
  const [accountRenameVal, setAccountRenameVal] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const wsSubscribedRef = useRef(false);

  const authHeaders: Record<string, string> = adminToken
    ? { Authorization: `Bearer ${adminToken}` }
    : {};

  const showNotice = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setNoticeKind(kind);
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3800);
  };

  const fetchSnapshotHttp = async (silent = false) => {
    if (!adminToken) {
      setLoadingInitial(false);
      setSyncError('لا توجد جلسة أدمن نشطة. أغلق اللوحة وأعد إدخال كود الأدمن.');
      return;
    }
    const res = await apiFetchJson<{ ok?: boolean; snapshot?: AdminSnapshot; error?: string }>(
      '/api/admin/snapshot',
      { headers: authHeaders }
    );
    setLoadingInitial(false);
    if (res.ok && res.data?.snapshot) {
      setSnapshot(res.data.snapshot);
      setSyncError('');
      return;
    }
    if (!silent) {
      setSyncError(
        res.data?.error ||
          (res.status === 401
            ? 'انتهت جلسة الأدمن. أعد إدخال الكود السري 2983746501.'
            : 'تعذّر جلب بيانات لوحة الإدارة من الخادم. اضغط «تحديث الآن» للمحاولة مجدداً.')
      );
    }
  };

  // Real-time WebSocket live feed subscription + reliable HTTP polling fallback
  useEffect(() => {
    if (!adminToken) {
      setLoadingInitial(false);
      setSyncError('لا توجد جلسة أدمن نشطة.');
      return;
    }

    setLoadingInitial(true);
    setSyncError('');
    void fetchSnapshotHttp(false);

    let closed = false;
    let reconnectTimer: number | null = null;

    const connectWs = () => {
      if (closed) return;
      wsSubscribedRef.current = false;
      try {
        const ws = new WebSocket(getWebSocketUrl());
        wsRef.current = ws;
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'admin_subscribe', token: adminToken }));
        };
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data));
            if (msg?.type === 'admin_snapshot' && msg.snapshot) {
              wsSubscribedRef.current = true;
              setWsLive(true);
              setSyncError('');
              setLoadingInitial(false);
              setSnapshot(msg.snapshot as AdminSnapshot);
            } else if (msg?.type === 'admin_action_result') {
              if (msg.snapshot) setSnapshot(msg.snapshot as AdminSnapshot);
              if (msg.message) showNotice(String(msg.message), msg.ok === false ? 'err' : 'ok');
            } else if (msg?.type === 'admin_auth_error') {
              wsSubscribedRef.current = false;
              setWsLive(false);
              setSyncError(String(msg.message || 'تم رفض صلاحية البث المباشر للأدمن.'));
            }
          } catch {
            // ignore
          }
        };
        ws.onclose = () => {
          wsSubscribedRef.current = false;
          setWsLive(false);
          if (!closed) {
            reconnectTimer = window.setTimeout(connectWs, 2500);
          }
        };
        ws.onerror = () => {
          wsSubscribedRef.current = false;
          setWsLive(false);
        };
      } catch {
        wsSubscribedRef.current = false;
        setWsLive(false);
      }
    };
    connectWs();

    // Poll every 4s if WebSocket subscription is not live, so reports & rooms always update
    const pollTimer = window.setInterval(() => {
      if (!wsSubscribedRef.current) {
        void fetchSnapshotHttp(true);
      }
    }, 4000);

    return () => {
      closed = true;
      wsSubscribedRef.current = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(pollTimer);
      try {
        wsRef.current?.send(JSON.stringify({ type: 'admin_unsubscribe' }));
        wsRef.current?.close();
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  const liveRooms = snapshot?.rooms || [];
  const activeRoom = liveRooms.find((r) => r.code === selectedRoomCode) || liveRooms[0] || null;

  useEffect(() => {
    if (!selectedRoomCode && liveRooms.length > 0) {
      setSelectedRoomCode(liveRooms[0].code);
    } else if (selectedRoomCode && !liveRooms.some((r) => r.code === selectedRoomCode)) {
      setSelectedRoomCode(liveRooms[0]?.code || '');
      setPerspectivePlayerId('tv');
    }
  }, [liveRooms, selectedRoomCode]);

  const runAction = async (payload: Record<string, unknown>) => {
    if (!adminToken) {
      showNotice('جلسة الأدمن غير متصلة بالخادم.', 'err');
      return;
    }
    SoundFX.playClick();
    // Always execute via apiFetchJson (HTTP with automatic ws_rpc fallback) so we get
    // guaranteed response feedback and an updated snapshot immediately.
    const res = await apiFetchJson<{ ok?: boolean; message?: string; error?: string; snapshot?: AdminSnapshot }>(
      '/api/admin/action',
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      }
    );
    if (res.data?.snapshot) {
      setSnapshot(res.data.snapshot);
      setSyncError('');
    }
    if (res.ok && res.data?.ok !== false) {
      showNotice(res.data?.message || 'تم التنفيذ بنجاح!', 'ok');
    } else {
      showNotice(res.data?.message || res.data?.error || 'تعذر تنفيذ الأمر.', 'err');
    }
  };

  const triggerPower = (p: AdminSuperPower) => {
    if (p.action === 'client') {
      SoundFX.playClick();
      if (p.clientToggle === 'plus') onTogglePlus();
      else if (p.clientToggle === 'galaxy') onToggleGalaxy();
      else if (p.clientToggle === 'edu') onToggleEdu();
      else if (p.clientToggle === 'live') onToggleLive();
      else if (p.clientToggle === 'jamrain_reset') onResetJamrainHistory();
      showNotice(`تم تنفيذ: ${p.label}`);
      return;
    }
    const roomCode = activeRoom?.code;
    if (p.needsRoom && !roomCode) {
      showNotice('لا توجد غرفة محددة! اختر غرفة نشطة من تبويب «الغرف الحية».');
      return;
    }
    const targetPlayerId =
      perspectivePlayerId !== 'tv'
        ? perspectivePlayerId
        : activeRoom?.players[0]?.id;

    if (p.needsTarget && !targetPlayerId) {
      showNotice('اختر لاعباً من المنظور أولاً!');
      return;
    }

    void runAction({
      action: p.action,
      roomCode,
      targetPlayerId: p.needsTarget ? targetPlayerId : undefined,
      text: customText.trim() || p.text,
      value: p.value,
      gameId: p.gameId,
    });
  };

  const filteredPowers = useMemo(() => {
    return ADMIN_SUPER_POWERS.filter((p) => {
      if (powerCategory !== 'all' && p.category !== powerCategory) return false;
      if (powerSearch.trim() && !p.label.includes(powerSearch.trim())) return false;
      return true;
    });
  }, [powerCategory, powerSearch]);

  const handleToggleGameMaintenance = async (game: GameConfig) => {
    SoundFX.playClick();
    const nextMaint = !game.underMaintenance;
    const res = await apiFetchJson(`/api/admin/games/${game.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ underMaintenance: nextMaint, isActive: !nextMaint }),
    });
    if (res.ok) {
      onCatalogUpdated();
      showNotice(nextMaint ? `تم وضع ${game.title} تحت الصيانة.` : `تم تفعيل ${game.title}.`);
      void apiFetchJson<{ snapshot?: AdminSnapshot }>('/api/admin/snapshot', { headers: authHeaders }).then(
        (r) => r.data?.snapshot && setSnapshot(r.data.snapshot)
      );
    }
  };

  const handleResolveReport = async (id: string) => {
    SoundFX.playClick();
    const res = await apiFetchJson(`/api/admin/reports/${id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ status: 'resolved' }),
    });
    if (res.ok) {
      setSnapshot((prev) =>
        prev ? { ...prev, reports: prev.reports.map((r) => (r.id === id ? { ...r, status: 'resolved' } : r)) } : prev
      );
      showNotice('تم إغلاق البلاغ.');
    }
  };

  const handleDeleteReport = async (id: string) => {
    SoundFX.playClick();
    await apiFetchJson(`/api/admin/reports/${id}`, { method: 'DELETE', headers: authHeaders });
    setSnapshot((prev) =>
      prev ? { ...prev, reports: prev.reports.filter((r) => r.id !== id) } : prev
    );
    showNotice('تم حذف البلاغ.');
  };

  const handleAddCheat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheatCode.trim()) return;
    SoundFX.playClick();
    const res = await apiFetchJson('/api/admin/cheats', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        code: newCheatCode.trim().toUpperCase(),
        effectId: 1,
        effectTitle: newCheatTitle.trim() || 'ميزة أدمن خاصة',
        enabled: true,
      }),
    });
    if (res.ok) {
      setNewCheatCode('');
      setNewCheatTitle('');
      showNotice('تم إنشاء الكود.');
    }
  };

  const handleDeleteCheat = async (id: string) => {
    SoundFX.playClick();
    await apiFetchJson(`/api/admin/cheats/${id}`, { method: 'DELETE', headers: authHeaders });
    setSnapshot((prev) =>
      prev ? { ...prev, cheats: prev.cheats.filter((c) => c.id !== id) } : prev
    );
  };

  const stats = snapshot?.stats;
  const reports = snapshot?.reports || [];
  const accounts = snapshot?.accounts || [];
  const cheats = snapshot?.cheats || [];
  const auditLog = snapshot?.auditLog || [];
  const unreadReports = reports.filter((r) => r.status !== 'resolved').length;
  const focusedPlayer =
    activeRoom && perspectivePlayerId !== 'tv'
      ? activeRoom.players.find((p) => p.id === perspectivePlayerId) || null
      : null;

  return (
    <div className="fixed inset-0 z-[120] w-screen h-screen bg-[#14090A] flex flex-col overflow-hidden text-[#FFF4E6]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-gradient-to-l from-[#3B0A0D] via-[#5C1014] to-[#240407] border-b border-[#F5C451]/40 shrink-0">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-[#F5C451]" />
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base sm:text-xl font-black text-white">لوحة القيادة الفائقة للأدمن</h2>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[10px] font-black border ${
                    wsLive
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                      : syncError
                        ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                        : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                  }`}
                >
                  {wsLive ? 'بث مباشر' : syncError ? 'غير متصل' : 'مزامنة تلقائية'}
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#FDE68A]/80">
                130 صلاحية فائقة • إدارة الشارات والبلاغات والغرف • محصور ببيئة التطوير
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                void fetchSnapshotHttp(false);
              }}
              className="px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer border bg-white/10 text-[#FFF4E6] border-[#F5C451]/35 hover:bg-white/20 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingInitial ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={() => void runAction({ action: 'system_maintenance_toggle' })}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer border ${
                stats?.globalMaintenance
                  ? 'bg-rose-600 text-white border-rose-300'
                  : 'bg-white/10 text-[#FDE68A] border-[#F5C451]/40 hover:bg-white/20'
              }`}
            >
              {stats?.globalMaintenance ? 'إيقاف الصيانة الشاملة' : 'صيانة شاملة'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              title="إغلاق لوحة الأدمن"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Counters Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 px-4 py-2 bg-[#240407] border-b border-[#F5C451]/25 shrink-0 text-center">
          {[
            { label: 'غرف نشطة', value: stats?.liveRoomsCount ?? liveRooms.length },
            { label: 'لاعبون بالغرف', value: stats?.connectedPlayers ?? 0 },
            { label: 'متصلون الآن', value: stats?.onlineSockets ?? 0 },
            { label: 'حسابات مسجلة', value: stats?.accountsCount ?? accounts.length },
            { label: 'بلاغات جديدة', value: unreadReports },
            { label: 'صلاحيات جاهزة', value: ADMIN_SUPER_POWERS.length },
          ].map((c) => (
            <div key={c.label} className="rounded-xl bg-[#3B0A0D]/80 border border-[#F5C451]/20 py-1.5 px-2">
              <div className="text-base sm:text-lg font-black text-[#FDE68A] tabular-nums">{c.value}</div>
              <div className="text-[10px] font-bold text-[#FFF4E6]/75">{c.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-[#F5C451]/25 bg-[#2A090B] overflow-x-auto shrink-0">
          {[
            { id: 'rooms', label: `الغرف والمراقبة (${liveRooms.length})`, icon: Tv },
            { id: 'powers', label: `الصلاحيات الفائقة (130)`, icon: Zap },
            { id: 'accounts', label: `الحسابات (${accounts.length})`, icon: Users },
            { id: 'reports', label: `البلاغات (${unreadReports})`, icon: AlertTriangle },
            { id: 'legends', label: 'إدارة الشارات', icon: Award },
            { id: 'games', label: 'الألعاب', icon: Gamepad2 },
            { id: 'cheats', label: 'الأكواد', icon: KeyRound },
            { id: 'audit', label: `السجل المباشر (${auditLog.length})`, icon: Activity },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setTab(t.id as typeof tab);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                  tab === t.id
                    ? 'bg-gradient-to-l from-[#F5C451] to-[#F59E0B] text-[#240407] shadow-sm'
                    : 'bg-white/5 text-[#FFF4E6]/85 border border-[#F5C451]/20 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {syncError && (
          <div className="mx-4 mt-2.5 rounded-xl bg-rose-500/20 border border-rose-400/60 px-4 py-2.5 text-xs font-black text-rose-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => void fetchSnapshotHttp(false)}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {notice && (
          <div
            className={`mx-4 mt-2.5 rounded-xl border px-3.5 py-2 text-xs font-black text-center shrink-0 ${
              noticeKind === 'err'
                ? 'bg-rose-500/20 border-rose-400/60 text-rose-100'
                : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
            }`}
          >
            {notice}
          </div>
        )}

        {/* Quick Global Message Bar */}
        <div className="px-4 py-2 bg-[#1F080A] border-b border-[#F5C451]/20 flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="اكتب رسالة / اسم جديد / إعلان للتنفيذ المباشر..."
            className="flex-1 min-w-[200px] rounded-xl bg-[#2F0D10] border border-[#F5C451]/35 px-3 py-1.5 text-xs font-bold text-white placeholder:text-white/45 focus:outline-none focus:border-[#F5C451]"
          />
          <button
            type="button"
            disabled={!activeRoom}
            onClick={() =>
              void runAction({
                action: 'room_announce_enter',
                roomCode: activeRoom?.code,
                text: customText.trim() || 'دخل الأدمن إلى الغرفة الآن!',
              })
            }
            className="px-3 py-1.5 rounded-xl bg-[#B92222] hover:bg-[#DC2626] border border-[#F5C451]/60 text-[#FDE68A] text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>إعلان دخول الأدمن</span>
          </button>
          <button
            type="button"
            onClick={() =>
              void runAction({
                action: 'rooms_announce_all',
                text: customText.trim() || 'تنبيه عام من الأدمن لجميع الغرف!',
              })
            }
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-[#F5C451]/40 text-[#FDE68A] text-[11px] font-black cursor-pointer"
          >
            تعميم لكل الغرف
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {/* LIVE ROOMS & TV / PLAYER PERSPECTIVE MONITOR */}
          {tab === 'rooms' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Rooms list */}
              <div className="lg:col-span-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-black text-[#FDE68A]">
                  <span>الغرف النشطة ({liveRooms.length})</span>
                  <button
                    type="button"
                    onClick={() => void runAction({ action: 'rooms_flush_empty' })}
                    className="text-[10px] px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                  >
                    تنظيف الفارغ
                  </button>
                </div>

                {liveRooms.length === 0 ? (
                  <div className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/25 p-6 text-center text-xs text-white/70">
                    لا توجد غرف نشطة الآن. أول ما يفتح لاعب غرفة ستظهر هنا لحظياً!
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                    {liveRooms.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => {
                          setSelectedRoomCode(r.code);
                          setPerspectivePlayerId('tv');
                        }}
                        className={`w-full text-right rounded-2xl p-3 border-2 transition cursor-pointer ${
                          activeRoom?.code === r.code
                            ? 'bg-[#5C1014] border-[#F5C451] shadow-lg'
                            : 'bg-[#2A090B] border-[#F5C451]/20 hover:border-[#F5C451]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-black text-sm text-[#FDE68A]">{r.code}</span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-black/30 text-white">
                            {r.status === 'playing' ? 'يلعبون' : 'انتظار'}
                          </span>
                        </div>
                        <div className="text-xs font-black text-white mt-1">{r.gameTitle || r.gameId}</div>
                        <div className="text-[10px] font-bold text-white/70 mt-0.5 flex items-center justify-between">
                          <span>المضيف: {r.hostName}</span>
                          <span>{r.players.length} لاعبين • {r.messages.length} رسالة</span>
                        </div>
                        {(r.isLocked || r.frozen || r.chatMuted) && (
                          <div className="flex gap-1 mt-1.5 text-[10px] font-black">
                            {r.isLocked && <span className="px-1.5 py-0.5 rounded bg-rose-600/80">مقفلة</span>}
                            {r.frozen && <span className="px-1.5 py-0.5 rounded bg-cyan-600/80">مجمدة</span>}
                            {r.chatMuted && <span className="px-1.5 py-0.5 rounded bg-amber-600/80">مكتومة</span>}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* TV & Player Perspective Live Monitor */}
              <div className="lg:col-span-8 space-y-3">
                {!activeRoom ? (
                  <div className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/25 p-10 text-center text-xs text-white/70">
                    اختر غرفة من القائمة لمراقبتها بالبث الحي والتحكم بها من أي منظور.
                  </div>
                ) : (
                  <>
                    {/* Perspective Switcher */}
                    <div className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/35 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-black text-[#FDE68A] flex items-center gap-1.5">
                          <Eye className="w-4 h-4" />
                          <span>مراقبة غرفة {activeRoom.code} ({activeRoom.gameTitle})</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void runAction({ action: activeRoom.isLocked ? 'room_unlock' : 'room_lock', roomCode: activeRoom.code })}
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            {activeRoom.isLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            <span>{activeRoom.isLocked ? 'فتح' : 'قفل'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void runAction({ action: 'room_destroy', roomCode: activeRoom.code })}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black cursor-pointer"
                          >
                            تدمير الغرفة
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPerspectivePlayerId('tv')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1 cursor-pointer ${
                            perspectivePlayerId === 'tv'
                              ? 'bg-[#F5C451] text-[#240407]'
                              : 'bg-black/30 text-white/85 border border-white/10'
                          }`}
                        >
                          <Tv className="w-3.5 h-3.5" />
                          <span>المنظور العام (تلفزيون)</span>
                        </button>
                        {activeRoom.players.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPerspectivePlayerId(p.id)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer ${
                              perspectivePlayerId === p.id
                                ? 'bg-cyan-400 text-[#0B1220]'
                                : 'bg-black/30 text-white/85 border border-white/10 hover:border-[#F5C451]/50'
                            }`}
                          >
                            منظور: {p.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Unredacted Secret Game State */}
                    <div className="rounded-2xl bg-[#1F0709] border border-[#F5C451]/30 p-3.5 space-y-2 text-xs">
                      <div className="font-black text-[#FDE68A]">
                        {focusedPlayer ? `منظور اللاعب: ${focusedPlayer.name}` : 'المنظور العام الكامل (كشف كل الأسرار)'}
                      </div>

                      {activeRoom.barrah && (
                        <div className="rounded-xl bg-black/30 p-2.5 border border-teal-500/40 space-y-1">
                          <div>المرحلة: <span className="font-black text-teal-300">{activeRoom.barrah.phase}</span></div>
                          <div>السالفة السرية: <span className="font-black text-[#FDE68A]">{activeRoom.barrah.secretWord}</span></div>
                          <div>
                            اللي برا السالفة:{' '}
                            <span className="font-black text-rose-400">
                              {activeRoom.players.find((x) => x.id === activeRoom.barrah?.spyId)?.name || '?'}
                            </span>
                          </div>
                          {focusedPlayer && (
                            <div className="font-black text-cyan-300">
                              ما يراه {focusedPlayer.name}:{' '}
                              {activeRoom.barrah.spyId === focusedPlayer.id ? 'أنت برا السالفة!' : `السالفة هي: ${activeRoom.barrah.secretWord}`}
                            </div>
                          )}
                        </div>
                      )}

                      {activeRoom.mafia && (
                        <div className="rounded-xl bg-black/30 p-2.5 border border-rose-500/40 space-y-1">
                          <div>المرحلة: <span className="font-black text-rose-300">{activeRoom.mafia.phase} — يوم {activeRoom.mafia.dayNumber}</span></div>
                          <div className="flex flex-wrap gap-1.5">
                            {activeRoom.players.map((p) => (
                              <span key={p.id} className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-bold">
                                {p.name}: {activeRoom.mafia?.rolesByPlayer[p.id] || 'citizen'}
                                {!activeRoom.mafia?.aliveIds.includes(p.id) ? ' (ميت)' : ''}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {activeRoom.ismHayawan && (
                        <div className="rounded-xl bg-black/30 p-2.5 border border-amber-500/40 space-y-1">
                          <div>الحرف الحالي: <span className="font-black text-[#FDE68A] text-base">{activeRoom.ismHayawan.currentLetter}</span> — المرحلة: {activeRoom.ismHayawan.phase}</div>
                        </div>
                      )}

                      {activeRoom.brokenTv && (
                        <div className="rounded-xl bg-black/30 p-2.5 border border-purple-500/40 space-y-1">
                          <div>المرحلة: {activeRoom.brokenTv.phase} — الخطوة {activeRoom.brokenTv.currentStep}/{activeRoom.brokenTv.totalSteps}</div>
                          <div>عدد السلاسل: {activeRoom.brokenTv.chains.length}</div>
                        </div>
                      )}

                      {activeRoom.detective && (
                        <div className="rounded-xl bg-black/30 p-2.5 border border-amber-500/40 space-y-1">
                          <div>القضية: {activeRoom.detective.caseId} — المرحلة: {activeRoom.detective.phase}</div>
                          <div>اللاعبون المتتبعون: {Object.keys(activeRoom.detective.progressByPlayer || {}).length}</div>
                        </div>
                      )}

                      {/* Player quick controls when inspecting a specific player or TV players grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {(focusedPlayer ? [focusedPlayer] : activeRoom.players).map((p) => (
                          <div key={p.id} className="rounded-xl bg-[#2F0D10] border border-[#F5C451]/25 p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <CharacterAvatar avatarId={p.avatar} backgroundColor={p.avatarBg} size={30} interactive={false} />
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-white truncate flex items-center gap-1">
                                    <span>{p.name}</span>
                                    {p.isHost && <Crown className="w-3 h-3 text-amber-400" />}
                                  </div>
                                  <div className="text-[10px] text-[#FDE68A] font-bold">
                                    النقاط: {p.score} • {p.connected ? 'متصل' : 'منقطع'}
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              <button
                                type="button"
                                onClick={() => void runAction({ action: 'player_corrupt_name', roomCode: activeRoom.code, targetPlayerId: p.id })}
                                className="px-2 py-1 rounded bg-purple-600/80 text-[10px] font-black cursor-pointer"
                              >
                                تخريب اسمه
                              </button>
                              <button
                                type="button"
                                onClick={() => void runAction({ action: 'player_rename', roomCode: activeRoom.code, targetPlayerId: p.id, text: customText.trim() || 'مخترَق' })}
                                className="px-2 py-1 rounded bg-indigo-600/80 text-[10px] font-black cursor-pointer"
                              >
                                تغيير اسم
                              </button>
                              <button
                                type="button"
                                onClick={() => void runAction({ action: 'player_score_add', roomCode: activeRoom.code, targetPlayerId: p.id, value: 100 })}
                                className="px-2 py-1 rounded bg-emerald-600/80 text-[10px] font-black cursor-pointer"
                              >
                                +100
                              </button>
                              <button
                                type="button"
                                onClick={() => void runAction({ action: 'player_score_set', roomCode: activeRoom.code, targetPlayerId: p.id, value: 0 })}
                                className="px-2 py-1 rounded bg-amber-600/80 text-[10px] font-black cursor-pointer"
                              >
                                تصفير
                              </button>
                              <button
                                type="button"
                                onClick={() => void runAction({ action: 'room_say_as_player', roomCode: activeRoom.code, targetPlayerId: p.id, text: customText.trim() || 'أنا برا السالفة!' })}
                                className="px-2 py-1 rounded bg-teal-600/80 text-[10px] font-black cursor-pointer"
                              >
                                تكلّم باسمه
                              </button>
                              <button
                                type="button"
                                onClick={() => void runAction({ action: 'player_kick', roomCode: activeRoom.code, targetPlayerId: p.id })}
                                className="px-2 py-1 rounded bg-rose-600 text-[10px] font-black inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <UserX className="w-3 h-3" /> طرد
                              </button>
                              <button
                                type="button"
                                onClick={() => void runAction({ action: 'player_ban', roomCode: activeRoom.code, targetPlayerId: p.id })}
                                className="px-2 py-1 rounded bg-red-900 border border-rose-400/50 text-[10px] font-black inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <Ban className="w-3 h-3" /> حظر
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Quick Pranks right inside Monitor */}
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                        {[
                          { label: 'هز الشاشة', a: 'shake' },
                          { label: 'قلب الشاشة', a: 'flip' },
                          { label: 'عكس ألوان', a: 'invert' },
                          { label: 'غليتش', a: 'glitch' },
                          { label: 'سواد 5ث', a: 'blackout' },
                          { label: 'انقطاع وهمي', a: 'fake_disconnect' },
                          { label: 'كونفيتي', a: 'confetti_bomb' },
                          { label: 'مسح المقالب', a: 'clear_effects' },
                        ].map((b) => (
                          <button
                            key={b.a}
                            type="button"
                            onClick={() =>
                              void runAction({
                                action: b.a,
                                roomCode: activeRoom.code,
                                targetPlayerId: perspectivePlayerId !== 'tv' ? perspectivePlayerId : undefined,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#5C1014] hover:bg-[#7C1212] border border-[#F5C451]/40 text-[#FDE68A] text-[10px] font-black cursor-pointer"
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>

                      {/* Live Room Chat Preview */}
                      <div className="rounded-xl bg-black/40 border border-white/10 p-2.5 max-h-36 overflow-y-auto space-y-1">
                        <div className="text-[10px] font-black text-white/60 mb-1">البث المباشر لدردشة الغرفة ({activeRoom.messages.length})</div>
                        {activeRoom.messages.slice(-15).map((m) => (
                          <div key={m.id} className={`text-[11px] ${m.isSystem ? 'text-[#FDE68A] font-bold' : 'text-white/90'}`}>
                            {!m.isSystem && <span className="font-black text-cyan-300">{m.senderName}: </span>}
                            <span>{m.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 130 SUPER POWERS */}
          {tab === 'powers' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-white/50 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={powerSearch}
                    onChange={(e) => setPowerSearch(e.target.value)}
                    placeholder="ابحث داخل 130 صلاحية أدمن..."
                    className="w-full rounded-xl bg-[#2A090B] border border-[#F5C451]/35 pr-9 pl-3 py-2 text-xs font-bold text-white placeholder:text-white/45"
                  />
                </div>
                <span className="text-xs font-black text-[#FDE68A]">
                  الغرفة المستهدفة: {activeRoom ? activeRoom.code : 'لا توجد غرفة نشطة'}
                  {focusedPlayer ? ` • اللاعب: ${focusedPlayer.name}` : ' • الكل'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ADMIN_POWER_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setPowerCategory(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer ${
                      powerCategory === c.id
                        ? 'bg-[#F5C451] text-[#240407]'
                        : 'bg-[#2A090B] text-white/80 border border-[#F5C451]/25'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {filteredPowers.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => triggerPower(p)}
                    className={`p-3 rounded-xl border text-right text-[11px] font-black transition cursor-pointer hover:scale-[1.01] ${
                      p.danger
                        ? 'bg-rose-950/75 border-rose-500/50 text-rose-200 hover:bg-rose-900'
                        : 'bg-[#2F0D10] border-[#F5C451]/30 text-[#FFF4E6] hover:bg-[#5C1014] hover:border-[#F5C451]'
                    }`}
                  >
                    <div className="text-[9px] font-mono opacity-60 mb-0.5">#{idx + 1}</div>
                    <div>{p.label}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ACCOUNTS MANAGEMENT */}
          {tab === 'accounts' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-2 justify-between items-center">
                <div className="text-xs font-black text-[#FDE68A]">الحسابات المسجلة ({accounts.length})</div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void runAction({ action: 'accounts_clear_all_bans' })}
                    className="px-3 py-1.5 rounded-xl bg-white/10 text-[11px] font-black cursor-pointer"
                  >
                    فك كل الحظر
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction({ action: 'accounts_delete_inactive' })}
                    className="px-3 py-1.5 rounded-xl bg-rose-700 text-white text-[11px] font-black cursor-pointer"
                  >
                    حذف الخاملة
                  </button>
                </div>
              </div>

              {accounts.length === 0 ? (
                <div className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/25 p-8 text-center text-xs text-white/70">
                  لا توجد حسابات مسجلة حالياً.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {accounts.map((acc) => (
                    <div key={acc.email} className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/30 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CharacterAvatar avatarId={acc.avatar || 'char_01'} backgroundColor={acc.avatarBg} size={36} interactive={false} />
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white truncate flex items-center gap-1">
                              <span>{acc.displayName}</span>
                              {acc.isPlus && <Crown className="w-3.5 h-3.5 text-[#F5C451]" />}
                              {acc.isBanned && <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-600">محظور</span>}
                            </div>
                            <div className="text-[10px] font-mono text-white/70 truncate">{acc.email}</div>
                          </div>
                        </div>
                      </div>

                      {accountRenameId === acc.email ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={accountRenameVal}
                            onChange={(e) => setAccountRenameVal(e.target.value)}
                            placeholder="الاسم الجديد"
                            className="flex-1 rounded-lg bg-black/40 border border-[#F5C451]/40 px-2 py-1 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void runAction({ action: 'account_rename', email: acc.email, text: accountRenameVal });
                              setAccountRenameId(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-[10px] font-black cursor-pointer"
                          >
                            حفظ
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAccountRenameId(acc.email);
                              setAccountRenameVal(acc.displayName);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/10 text-[10px] font-black cursor-pointer"
                          >
                            تغيير الاسم
                          </button>
                          <button
                            type="button"
                            onClick={() => void runAction({ action: 'account_toggle_plus', email: acc.email })}
                            className="px-2.5 py-1 rounded-lg bg-amber-600/80 text-[10px] font-black cursor-pointer"
                          >
                            {acc.isPlus ? 'سحب بلس' : 'منح بلس'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void runAction({ action: 'account_ban', email: acc.email })}
                            className="px-2.5 py-1 rounded-lg bg-orange-700 text-[10px] font-black cursor-pointer"
                          >
                            {acc.isBanned ? 'فك الحظر' : 'حظر'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void runAction({ action: 'account_delete', email: acc.email })}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> حذف نهائي
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LIVE REPORTS */}
          {tab === 'reports' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-[#FDE68A]">تصل هنا فورياً بمجرد إرسال أي بلاغ! ({reports.length})</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void runAction({ action: 'reports_resolve_all' })}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-[10px] font-black cursor-pointer"
                  >
                    إغلاق الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction({ action: 'reports_wipe_all' })}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-[10px] font-black cursor-pointer"
                  >
                    مسح الكل
                  </button>
                </div>
              </div>

              {reports.length === 0 ? (
                <div className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/25 p-8 text-center text-xs text-white/70">
                  لا توجد بلاغات حالياً.
                </div>
              ) : (
                reports.map((r) => (
                  <div key={r.id} className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/30 p-3.5 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-black text-[#FDE68A] flex flex-wrap items-center gap-2">
                        <span>[{r.type || 'بلاغ'}] {r.gameTitle || r.gameId || 'عام'} — {r.reporterName || 'مجهول'}</span>
                        {r.createdAt && (
                          <span className="text-[10px] font-mono text-white/55">
                            {new Date(r.createdAt).toLocaleString('ar-SA')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-white font-readex whitespace-pre-wrap">{r.description}</div>
                      {r.contact && <div className="text-[10px] text-cyan-300 font-mono">تواصل: {r.contact}</div>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {r.status !== 'resolved' ? (
                        <button
                          type="button"
                          onClick={() => void handleResolveReport(r.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3 h-3" /> إغلاق
                        </button>
                      ) : (
                        <span className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-black">مغلق</span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteReport(r.id)}
                        className="p-1.5 rounded-lg bg-rose-600/80 text-white cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* GAMES */}
          {tab === 'games' && (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void runAction({ action: 'games_activate_all' })}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-xs font-black cursor-pointer"
                >
                  تفعيل كل الألعاب
                </button>
                <button
                  type="button"
                  onClick={() => void runAction({ action: 'games_maintenance_all' })}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 text-xs font-black cursor-pointer"
                >
                  صيانة كل الألعاب
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {games.map((g) => (
                  <div key={g.id} className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {(() => {
                        const iconImg = getGameIconImage(g);
                        return iconImg ? (
                          <img src={iconImg} alt={g.title} className="w-9 h-9 rounded-xl object-cover bg-[#240407] shrink-0" />
                        ) : (
                          <span className="text-xl">{g.icon}</span>
                        );
                      })()}
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate">{g.title}</div>
                        <div className="text-[10px] text-white/70">{g.underMaintenance ? 'تحت الصيانة' : 'متاحة'}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleGameMaintenance(g)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1 cursor-pointer ${
                        g.underMaintenance ? 'bg-emerald-500 text-white' : 'bg-[#F5C451] text-[#240407]'
                      }`}
                    >
                      <Wrench className="w-3 h-3" /> {g.underMaintenance ? 'تفعيل' : 'صيانة'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CHEATS */}
          {tab === 'cheats' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#2A090B] border border-[#F5C451]/30 p-3 text-xs flex flex-wrap gap-2">
                {['pls1', 'edu', 'live', 'Galaxy', 'whj', '1010', 'mouse', 'alhamdan', 'trophe', '2983746501'].map((c) => (
                  <span key={c} className="px-2 py-0.5 rounded bg-black/40 border border-[#F5C451]/40 font-mono font-black text-[#FDE68A]">
                    {c}
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddCheat} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newCheatCode}
                  onChange={(e) => setNewCheatCode(e.target.value)}
                  placeholder="الكود الجديد"
                  className="flex-1 min-w-[120px] rounded-xl bg-[#2A090B] border border-[#F5C451]/35 px-3 py-2 text-xs font-black text-white"
                />
                <input
                  type="text"
                  value={newCheatTitle}
                  onChange={(e) => setNewCheatTitle(e.target.value)}
                  placeholder="وصف الميزة"
                  className="flex-1 min-w-[160px] rounded-xl bg-[#2A090B] border border-[#F5C451]/35 px-3 py-2 text-xs font-bold text-white"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#F5C451] text-[#240407] text-xs font-black inline-flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> إضافة
                </button>
              </form>
              <div className="space-y-1.5">
                {cheats.map((c) => (
                  <div key={c.id} className="rounded-xl bg-[#2A090B] border border-[#F5C451]/25 px-3 py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono font-black text-[#FDE68A]">{c.code}</span>
                      <span className="mx-2 text-white/50">—</span>
                      <span>{c.effectTitle}</span>
                    </div>
                    <button type="button" onClick={() => void handleDeleteCheat(c.id)} className="text-rose-400 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LIVE AUDIT LOG */}
          {tab === 'audit' && (
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-[#FDE68A]">سجل الأحداث المباشر</span>
                <button
                  type="button"
                  onClick={() => void runAction({ action: 'audit_clear' })}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-[10px] font-black cursor-pointer"
                >
                  مسح السجل
                </button>
              </div>
              {auditLog.length === 0 ? (
                <div className="rounded-2xl bg-[#2A090B] p-8 text-center text-xs text-white/60">لا توجد أحداث بعد.</div>
              ) : (
                auditLog.map((a) => (
                  <div key={a.id} className="rounded-xl bg-[#2A090B] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-white/90">{a.text}</span>
                    <span className="text-[10px] font-mono text-white/50 shrink-0">
                      {new Date(a.timestamp).toLocaleTimeString('ar-SA')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
          {/* LEGENDS BADGES ADMIN MANAGER */}
          {tab === 'legends' && (
            <AdminBadgesManager adminToken={adminToken} />
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-[#F5C451]/30 bg-[#240407] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                onDisableAdmin();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-rose-900/70 hover:bg-rose-800 border border-rose-500/40 text-rose-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              <span>إيقاف وضع الأدمن</span>
            </button>
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold text-[#FDE68A]/75">
              <Sparkles className="w-3 h-3" /> {hasPlus ? 'بلس مفعّل' : ''} {galaxyMode ? '• مجرة' : ''} {eduMode ? '• تعليمي' : ''} {liveUnlocked ? '• لايف' : ''}
              <BarChart3 className="w-3 h-3 mr-1" /> <Radio className="w-3 h-3" />
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 rounded-xl bg-[#F5C451] text-[#240407] text-xs font-black cursor-pointer"
          >
            إغلاق
          </button>
        </div>
    </div>
  );
};
