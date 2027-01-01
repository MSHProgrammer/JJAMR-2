import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  X,
  BarChart3,
  Gamepad2,
  KeyRound,
  AlertTriangle,
  Crown,
  GraduationCap,
  Radio,
  Sparkles,
  RotateCcw,
  Wrench,
  Check,
  Power,
  Plus,
  Trash2,
} from 'lucide-react';
import { GameConfig } from '../types/jamr';
import { apiFetchJson } from '../utils/apiClient';
import { SoundFX } from '../utils/soundFx';
import { getGameIconImage } from '../data/gameIcons';

interface AdminStats {
  gamesCount?: number;
  topicsCount?: number;
  questionsCount?: number;
  reportsCount?: number;
  cheatCodesCount?: number;
  liveRoomsCount?: number;
  connectedPlayers?: number;
}

interface AdminReport {
  id: string;
  gameId?: string;
  gameTitle?: string;
  reporterName?: string;
  category?: string;
  description?: string;
  status?: string;
  createdAt?: number;
}

interface AdminCheat {
  id: string;
  code: string;
  effectId: number;
  effectTitle: string;
  enabled: boolean;
  usageCount?: number;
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
  const [tab, setTab] = useState<'perks' | 'games' | 'reports' | 'cheats'>('perks');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [cheats, setCheats] = useState<AdminCheat[]>([]);
  const [notice, setNotice] = useState('');
  const [newCheatCode, setNewCheatCode] = useState('');
  const [newCheatTitle, setNewCheatTitle] = useState('');
  const [loading, setLoading] = useState(false);

  const authHeaders: Record<string, string> = adminToken
    ? { Authorization: `Bearer ${adminToken}` }
    : {};

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 2800);
  };

  const loadAdminData = async () => {
    if (!adminToken) return;
    setLoading(true);
    const [statsRes, reportsRes, cheatsRes] = await Promise.all([
      apiFetchJson<AdminStats>('/api/admin/stats', { headers: authHeaders }),
      apiFetchJson<{ reports?: AdminReport[] }>('/api/admin/reports', { headers: authHeaders }),
      apiFetchJson<{ cheatCodes?: AdminCheat[] }>('/api/admin/cheats', { headers: authHeaders }),
    ]);
    if (statsRes.ok && statsRes.data) setStats(statsRes.data);
    if (reportsRes.ok && Array.isArray(reportsRes.data?.reports)) setReports(reportsRes.data.reports);
    if (cheatsRes.ok && Array.isArray(cheatsRes.data?.cheatCodes)) setCheats(cheatsRes.data.cheatCodes);
    setLoading(false);
  };

  useEffect(() => {
    void loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  const handleToggleGameMaintenance = async (game: GameConfig) => {
    if (!adminToken) {
      showNotice('تحتاج الاتصال بالسيرفر لتعديل حالة الألعاب.');
      return;
    }
    SoundFX.playClick();
    const nextMaint = !game.underMaintenance;
    const res = await apiFetchJson(`/api/admin/games/${game.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ underMaintenance: nextMaint, isActive: !nextMaint }),
    });
    if (res.ok) {
      onCatalogUpdated();
      showNotice(nextMaint ? `تم وضع ${game.title} تحت الصيانة.` : `تم تفعيل ${game.title} للجميع.`);
      void loadAdminData();
    } else {
      showNotice('تعذر تحديث حالة اللعبة.');
    }
  };

  const handleResolveReport = async (id: string) => {
    if (!adminToken) return;
    SoundFX.playClick();
    const res = await apiFetchJson(`/api/admin/reports/${id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ status: 'resolved' }),
    });
    if (res.ok) {
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'resolved' } : r)));
      showNotice('تم إغلاق البلاغ.');
    }
  };

  const handleAddCheat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !newCheatCode.trim()) return;
    SoundFX.playClick();
    const res = await apiFetchJson<{ cheat?: AdminCheat }>('/api/admin/cheats', {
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
      showNotice('تم إنشاء الكود بنجاح.');
      void loadAdminData();
    } else {
      showNotice('تعذر إنشاء الكود.');
    }
  };

  const handleDeleteCheat = async (id: string) => {
    if (!adminToken) return;
    SoundFX.playClick();
    const res = await apiFetchJson(`/api/admin/cheats/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setCheats((prev) => prev.filter((c) => c.id !== id));
      showNotice('تم حذف الكود.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl rounded-3xl bg-white border-2 border-amber-400 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-l from-[#1E1409] via-[#2C1B0D] to-[#110C06] text-amber-300 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-amber-400" />
            <div>
              <h2 className="text-lg font-black text-white">لوحة مزايا الأدمن (admin1029)</h2>
              <p className="text-[11px] font-bold text-amber-200/80">
                تحكم فوري بالمزايا والألعاب والأكواد والبلاغات
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-amber-200 bg-[#FFF8EE] overflow-x-auto shrink-0">
          {[
            { id: 'perks', label: 'المزايا والإحصائيات', icon: BarChart3 },
            { id: 'games', label: 'الألعاب', icon: Gamepad2 },
            { id: 'reports', label: `البلاغات (${reports.filter((r) => r.status !== 'resolved').length})`, icon: AlertTriangle },
            { id: 'cheats', label: 'الأكواد', icon: KeyRound },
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
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                  tab === t.id
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-white text-[#5A3E32] border border-amber-200 hover:bg-amber-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="mx-5 mt-3 rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2 text-xs font-black text-emerald-800 text-center">
            {notice}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {tab === 'perks' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'الألعاب', value: stats?.gamesCount ?? games.length },
                  { label: 'المواضيع', value: stats?.topicsCount ?? 122 },
                  { label: 'الغرف النشطة', value: stats?.liveRoomsCount ?? 0 },
                  { label: 'اللاعبون الآن', value: stats?.connectedPlayers ?? 0 },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-2xl bg-[#FFF8EE] border border-amber-200 p-3.5 text-center"
                  >
                    <div className="text-2xl font-black text-[#23140E] tabular-nums">{card.value}</div>
                    <div className="text-[11px] font-bold text-[#6B4E40] mt-0.5">{card.label}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-black text-[#23140E]">تبديل سريع للمزايا والأوضاع</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      onTogglePlus();
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-right flex items-center justify-between cursor-pointer ${
                      hasPlus
                        ? 'bg-amber-50 border-amber-400 text-[#23140E]'
                        : 'bg-white border-amber-200 text-[#5A3E32]'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-black">
                      <Crown className="w-4 h-4 text-amber-500" />
                      <span>مزايا بلس (pls1)</span>
                    </span>
                    <span className="text-[11px] font-black">{hasPlus ? 'مفعّل' : 'متوقف'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      onToggleGalaxy();
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-right flex items-center justify-between cursor-pointer ${
                      galaxyMode
                        ? 'bg-violet-950 border-cyan-400 text-white'
                        : 'bg-white border-amber-200 text-[#5A3E32]'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-black">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      <span>وضع المجرة الفضائي (Galaxy)</span>
                    </span>
                    <span className="text-[11px] font-black">{galaxyMode ? 'مفعّل' : 'متوقف'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      onToggleEdu();
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-right flex items-center justify-between cursor-pointer ${
                      eduMode
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : 'bg-white border-amber-200 text-[#5A3E32]'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-black">
                      <GraduationCap className="w-4 h-4 text-emerald-600" />
                      <span>الوضع التعليمي (edu)</span>
                    </span>
                    <span className="text-[11px] font-black">{eduMode ? 'مفعّل' : 'متوقف'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      onToggleLive();
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-right flex items-center justify-between cursor-pointer ${
                      liveUnlocked
                        ? 'bg-zinc-900 border-rose-500 text-white'
                        : 'bg-white border-amber-200 text-[#5A3E32]'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-black">
                      <Radio className="w-4 h-4 text-rose-500" />
                      <span>نظام جمر لايف (live)</span>
                    </span>
                    <span className="text-[11px] font-black">{liveUnlocked ? 'مفعّل' : 'متوقف'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    onResetJamrainHistory();
                    showNotice('تم تصفير سجل أسئلة جمرين المستخدمة.');
                  }}
                  className="w-full p-3 rounded-2xl bg-[#FFF8EE] hover:bg-amber-100 border border-amber-300 text-[#23140E] text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-orange-600" />
                  <span>تصفير سجل أسئلة جمرين المستخدمة</span>
                </button>
              </div>
            </>
          )}

          {tab === 'games' && (
            <div className="space-y-2.5">
              {games.map((g) => (
                <div
                  key={g.id}
                  className="rounded-2xl bg-[#FFF8EE] border border-amber-200 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {(() => {
                      const iconImg = getGameIconImage(g);
                      return iconImg ? (
                        <img
                          src={iconImg}
                          alt={g.title}
                          className="w-10 h-10 rounded-xl object-cover bg-[#240407] shrink-0"
                        />
                      ) : (
                        <span className="text-2xl shrink-0">{g.icon}</span>
                      );
                    })()}
                    <div className="min-w-0">
                      <div className="text-sm font-black text-[#23140E] truncate">{g.title}</div>
                      <div className="text-[11px] font-bold text-[#6B4E40]">
                        {g.underMaintenance ? 'تحت الصيانة' : 'متاحة للجميع'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleGameMaintenance(g)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer shrink-0 ${
                      g.underMaintenance
                        ? 'bg-emerald-500 text-white'
                        : 'bg-amber-400 text-[#23140E]'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>{g.underMaintenance ? 'تفعيل' : 'صيانة'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-2.5">
              {loading && <div className="text-center text-xs font-bold text-[#6B4E40]">جاري التحميل...</div>}
              {!loading && reports.length === 0 && (
                <div className="text-center py-8 text-xs font-bold text-[#6B4E40]">لا توجد بلاغات حالياً.</div>
              )}
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl bg-[#FFF8EE] border border-amber-200 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-black text-[#23140E]">
                      {r.gameTitle || r.gameId || 'عام'} — {r.reporterName || 'مجهول'}
                    </div>
                    <div className="text-xs text-[#5A3E32] font-readex">{r.description}</div>
                  </div>
                  {r.status === 'resolved' ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                      مغلق
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleResolveReport(r.id)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Check className="w-3 h-3" />
                      <span>إغلاق</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'cheats' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs font-bold text-[#5A3E32] space-y-1">
                <div>الأكواد الأساسية الثابتة في النظام:</div>
                <div className="font-mono text-[#23140E] flex flex-wrap gap-2 pt-1">
                  <span className="px-2 py-0.5 rounded bg-white border border-amber-200">pls1 (بلس)</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-amber-200">edu (تعليمي)</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-amber-200">live (جمر لايف)</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-amber-200">Galaxy (فضائي)</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-amber-200">admin1029 (أدمن)</span>
                </div>
              </div>

              <form onSubmit={handleAddCheat} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newCheatCode}
                  onChange={(e) => setNewCheatCode(e.target.value)}
                  placeholder="الكود الجديد"
                  className="flex-1 min-w-[120px] rounded-xl bg-[#FFF8EE] border border-amber-300 px-3 py-2 text-xs font-black text-[#23140E]"
                />
                <input
                  type="text"
                  value={newCheatTitle}
                  onChange={(e) => setNewCheatTitle(e.target.value)}
                  placeholder="وصف الميزة"
                  className="flex-1 min-w-[160px] rounded-xl bg-[#FFF8EE] border border-amber-300 px-3 py-2 text-xs font-bold text-[#23140E]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة</span>
                </button>
              </form>

              <div className="space-y-2">
                {cheats.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#FFF8EE] border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-black text-orange-700">{c.code}</span>
                      <span className="mx-2 text-[#6B4E40]">—</span>
                      <span className="font-bold text-[#23140E]">{c.effectTitle}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCheat(c.id)}
                      className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-amber-200 bg-[#FFF8EE] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              SoundFX.playClick();
              onDisableAdmin();
            }}
            className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Power className="w-3.5 h-3.5" />
            <span>إيقاف وضع الأدمن</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-orange-500 text-white text-xs font-black cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
