import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Check,
  Gift,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Trash2,
  X,
} from 'lucide-react';
import {
  BadgeConditionType,
  BadgeDefinition,
  BadgeIconKey,
  BadgeRarity,
  CONDITION_LABELS,
  LegendAwardLog,
  RARITY_META,
  RARITY_ORDER,
} from '../../shared/legendsRules';
import { apiFetchJson } from '../../utils/apiClient';
import { formatArabicDate } from '../../utils/legendsClient';
import { SoundFX } from '../../utils/soundFx';
import { LegendBadgeVisual } from './LegendBadgeVisual';

interface AdminBadgeRow extends BadgeDefinition {
  earnedCount: number;
}

interface AdminPlayerRow {
  playerKey: string;
  displayName: string;
  wins: number;
  losses: number;
  matchesPlayed: number;
  totalPoints: number;
  badgeCount: number;
  equippedTitle: string | null;
}

interface AdminBadgesManagerProps {
  adminToken: string | null;
}

const ICON_OPTIONS: BadgeIconKey[] = [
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

const EMPTY_FORM: Partial<BadgeDefinition> = {
  name: '',
  description: '',
  hint: '',
  rarity: 'common',
  isSecret: false,
  secretLabel: '؟؟؟',
  iconKey: 'medal',
  category: 'عام',
  conditionType: 'wins',
  threshold: 1,
  pointsReward: 100,
  unlocksTitle: '',
  enabled: true,
};

export const AdminBadgesManager: React.FC<AdminBadgesManagerProps> = ({ adminToken }) => {
  const [subTab, setSubTab] = useState<'catalog' | 'grant' | 'log'>('catalog');
  const [badges, setBadges] = useState<AdminBadgeRow[]>([]);
  const [players, setPlayers] = useState<AdminPlayerRow[]>([]);
  const [logs, setLogs] = useState<LegendAwardLog[]>([]);
  const [stats, setStats] = useState({ totalBadges: 0, knownCount: 0, secretCount: 0, enabledCount: 0, totalProfiles: 0, totalAwards: 0 });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<BadgeDefinition>>(EMPTY_FORM);

  // Manual Grant State
  const [grantPlayerKey, setGrantPlayerKey] = useState('');
  const [grantBadgeId, setGrantBadgeId] = useState('');
  const [grantReason, setGrantReason] = useState('');

  const authHeaders = useCallback((): Record<string, string> => {
    return adminToken ? { Authorization: `Bearer ${adminToken}` } : {};
  }, [adminToken]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3200);
  };

  const applySnapshot = (snap: {
    badges?: AdminBadgeRow[];
    players?: AdminPlayerRow[];
    awardLog?: LegendAwardLog[];
    stats?: typeof stats;
  }) => {
    if (Array.isArray(snap.badges)) setBadges(snap.badges);
    if (Array.isArray(snap.players)) {
      setPlayers(snap.players);
      if (!grantPlayerKey && snap.players[0]) setGrantPlayerKey(snap.players[0].playerKey);
    }
    if (Array.isArray(snap.awardLog)) setLogs(snap.awardLog);
    if (snap.stats) setStats(snap.stats);
    if (!grantBadgeId && Array.isArray(snap.badges) && snap.badges[0]) {
      setGrantBadgeId(snap.badges[0].id);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await apiFetchJson<{
      ok?: boolean;
      badges?: AdminBadgeRow[];
      players?: AdminPlayerRow[];
      awardLog?: LegendAwardLog[];
      stats?: typeof stats;
    }>('/api/admin/legends/badges', { headers: authHeaders() });
    setLoading(false);
    if (res.ok && res.data?.ok) {
      applySnapshot(res.data);
    }
  }, [authHeaders]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    SoundFX.playClick();
    const url = editingId
      ? `/api/admin/legends/badges/${encodeURIComponent(editingId)}`
      : '/api/admin/legends/badges';
    const method = editingId ? 'PUT' : 'POST';
    const res = await apiFetchJson<{
      ok?: boolean;
      error?: string;
      snapshot?: Parameters<typeof applySnapshot>[0];
    }>(url, {
      method,
      headers: authHeaders(),
      body: JSON.stringify(form),
    });
    if (res.ok && res.data?.ok) {
      if (res.data.snapshot) applySnapshot(res.data.snapshot);
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      showNotice(editingId ? 'تم تحديث الشارة بنجاح.' : 'تم إنشاء الشارة الجديدة بنجاح.');
    } else {
      showNotice(res.data?.error || 'تعذر حفظ الشارة.');
    }
  };

  const handleToggleEnabled = async (b: AdminBadgeRow) => {
    SoundFX.playClick();
    const res = await apiFetchJson<{
      ok?: boolean;
      snapshot?: Parameters<typeof applySnapshot>[0];
    }>(`/api/admin/legends/badges/${encodeURIComponent(b.id)}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ ...b, enabled: !b.enabled }),
    });
    if (res.ok && res.data?.ok && res.data.snapshot) {
      applySnapshot(res.data.snapshot);
      showNotice(!b.enabled ? `تم تفعيل «${b.name}».` : `تم تعطيل «${b.name}».`);
    }
  };

  const handleDelete = async (b: AdminBadgeRow) => {
    SoundFX.playClick();
    const res = await apiFetchJson<{
      ok?: boolean;
      snapshot?: Parameters<typeof applySnapshot>[0];
    }>(`/api/admin/legends/badges/${encodeURIComponent(b.id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok && res.data?.ok && res.data.snapshot) {
      applySnapshot(res.data.snapshot);
      showNotice(`تم حذف شارة «${b.name}».`);
    }
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantPlayerKey || !grantBadgeId || !grantReason.trim()) {
      showNotice('اختر اللاعب والشارة واكتب سبب المنح.');
      return;
    }
    SoundFX.playClick();
    const res = await apiFetchJson<{
      ok?: boolean;
      error?: string;
      snapshot?: Parameters<typeof applySnapshot>[0];
    }>('/api/admin/legends/grant', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        playerKey: grantPlayerKey,
        badgeId: grantBadgeId,
        reason: grantReason.trim(),
      }),
    });
    if (res.ok && res.data?.ok) {
      if (res.data.snapshot) applySnapshot(res.data.snapshot);
      setGrantReason('');
      showNotice('تم منح الشارة للاعب وتسجيلها في السجل بنجاح!');
    } else {
      showNotice(res.data?.error || 'تعذر منح الشارة.');
    }
  };

  return (
    <div className="space-y-4 text-white">
      {/* Header Metrics */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
        {[
          { label: 'إجمالي الشارات', value: stats.totalBadges },
          { label: 'معروفة', value: stats.knownCount },
          { label: 'سرية', value: stats.secretCount },
          { label: 'مفعّلة', value: stats.enabledCount },
          { label: 'اللاعبون', value: stats.totalProfiles },
          { label: 'عمليات المنح', value: stats.totalAwards },
        ].map((c) => (
          <div key={c.label} className="rounded-xl bg-[#3B0A0D]/70 border border-[#F5C451]/20 p-2">
            <div className="text-base font-black text-[#FDE68A] tabular-nums">{c.value}</div>
            <div className="text-[10px] font-bold text-white/70">{c.label}</div>
          </div>
        ))}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'catalog', label: 'الشارات والشروط', icon: Award },
            { id: 'grant', label: 'منح يدوي للاعب', icon: Gift },
            { id: 'log', label: `سجل المنح (${logs.length})`, icon: ScrollText },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer ${
                  subTab === t.id
                    ? 'bg-[#F5C451] text-[#240407]'
                    : 'bg-white/10 text-white/80 hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
              setShowForm(true);
              setSubTab('catalog');
            }}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إنشاء شارة</span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            title="تحديث"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3.5 py-2 text-xs font-black text-emerald-200 text-center">
          {notice}
        </div>
      )}

      {/* Create / Edit Badge Form */}
      {showForm && (
        <form
          onSubmit={handleSaveForm}
          className="rounded-2xl bg-[#2A080C] border border-[#F5C451]/45 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-[#FDE68A]">
              {editingId ? 'تعديل الشارة' : 'إنشاء شارة جديدة'}
            </h4>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1.5 rounded-lg bg-white/10 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-white/75">اسم الشارة</span>
              <input
                type="text"
                required
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-white/75">الندرة</span>
              <select
                value={form.rarity || 'common'}
                onChange={(e) => {
                  const r = e.target.value as BadgeRarity;
                  setForm({ ...form, rarity: r, isSecret: r === 'secret' ? true : form.isSecret });
                }}
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
              >
                {RARITY_ORDER.map((r) => (
                  <option key={r} value={r} className="bg-[#1F070A]">
                    {RARITY_META[r].labelAr} ({RARITY_META[r].labelEn})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-bold text-white/75">الأيقونة</span>
              <select
                value={form.iconKey || 'medal'}
                onChange={(e) => setForm({ ...form, iconKey: e.target.value as BadgeIconKey })}
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
              >
                {ICON_OPTIONS.map((ic) => (
                  <option key={ic} value={ic} className="bg-[#1F070A]">
                    {ic}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-bold text-white/75">شرط الحصول</span>
              <select
                value={form.conditionType || 'wins'}
                onChange={(e) => setForm({ ...form, conditionType: e.target.value as BadgeConditionType })}
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
              >
                {(Object.keys(CONDITION_LABELS) as BadgeConditionType[]).map((c) => (
                  <option key={c} value={c} className="bg-[#1F070A]">
                    {CONDITION_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-bold text-white/75">القيمة المطلوبة (Threshold)</span>
              <input
                type="number"
                min={1}
                value={form.threshold || 1}
                onChange={(e) => setForm({ ...form, threshold: Number(e.target.value) })}
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-white/75">مكافأة النقاط</span>
              <input
                type="number"
                min={0}
                value={form.pointsReward ?? 100}
                onChange={(e) => setForm({ ...form, pointsReward: Number(e.target.value) })}
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold tabular-nums"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-white/75">وصف الشارة</span>
              <input
                type="text"
                value={form.description || ''}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-white/75">اللقب المفتوح (اختياري)</span>
              <input
                type="text"
                value={form.unlocksTitle || ''}
                onChange={(e) => setForm({ ...form, unlocksTitle: e.target.value })}
                placeholder="مثال: الأسطورة"
                className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
              />
            </label>

            {form.isSecret ? (
              <label className="space-y-1">
                <span className="font-bold text-rose-300">الاسم الغامض قبل الكشف</span>
                <input
                  type="text"
                  value={form.secretLabel || '؟؟؟'}
                  onChange={(e) => setForm({ ...form, secretLabel: e.target.value })}
                  className="w-full rounded-xl bg-black/40 border border-rose-500/40 px-3 py-2 text-white font-bold"
                />
              </label>
            ) : (
              <label className="space-y-1">
                <span className="font-bold text-white/75">تلميح الشرط</span>
                <input
                  type="text"
                  value={form.hint || ''}
                  onChange={(e) => setForm({ ...form, hint: e.target.value })}
                  className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
                />
              </label>
            )}

            <label className="flex items-center gap-2 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.isSecret)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    isSecret: e.target.checked,
                    rarity: e.target.checked ? 'secret' : form.rarity === 'secret' ? 'rare' : form.rarity,
                  })
                }
                className="w-4 h-4 accent-rose-500"
              />
              <span className="font-black text-rose-300">شارة سرية (تخفي الشروط)</span>
            </label>

            <label className="flex items-center gap-2 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled !== false}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
              <span className="font-black text-emerald-300">مفعّلة</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#F5C451] text-[#240407] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>حفظ الشارة</span>
            </button>
          </div>
        </form>
      )}

      {subTab === 'catalog' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {badges.map((b) => {
            const meta = RARITY_META[b.rarity] || RARITY_META.common;
            return (
              <div
                key={b.id}
                className={`rounded-2xl p-3 border flex items-center gap-3 ${
                  b.enabled ? 'bg-[#26070B] border-white/15' : 'bg-black/30 border-white/10 opacity-60'
                }`}
              >
                <LegendBadgeVisual rarity={b.rarity} iconKey={b.iconKey} size={50} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-white truncate">{b.name}</span>
                    {b.isSecret && (
                      <span className="text-[10px] font-bold text-rose-300">· سرية</span>
                    )}
                    <span className="text-[10px] font-bold" style={{ color: meta.secondary }}>
                      · {meta.labelAr}
                    </span>
                  </div>
                  <div className="text-[11px] text-white/65 truncate">
                    {CONDITION_LABELS[b.conditionType]} ({b.threshold}) · {b.earnedCount} لاعب حصل عليها
                  </div>
                  {b.unlocksTitle && (
                    <div className="text-[10px] font-bold text-[#FDE68A]">لقب: {b.unlocksTitle}</div>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleEnabled(b)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                      b.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/60'
                    }`}
                  >
                    {b.enabled ? 'مفعّلة' : 'معطّلة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(b.id);
                      setForm(b);
                      setShowForm(true);
                    }}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#FDE68A] cursor-pointer"
                    title="تعديل"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(b)}
                    className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'grant' && (
        <form
          onSubmit={handleGrant}
          className="rounded-2xl bg-[#26070B] border border-[#F5C451]/30 p-4 space-y-3"
        >
          <h4 className="text-sm font-black text-[#FDE68A]">منح شارة للاعب يدوياً مع تسجيل السبب</h4>
          {players.length === 0 ? (
            <p className="text-xs text-white/65">لا يوجد لاعبون مسجّلون بعد في أساطير جمر.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-white/75">اختر اللاعب</span>
                <select
                  value={grantPlayerKey}
                  onChange={(e) => setGrantPlayerKey(e.target.value)}
                  className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
                >
                  {players.map((p) => (
                    <option key={p.playerKey} value={p.playerKey} className="bg-[#1F070A]">
                      {p.displayName} ({p.totalPoints} نقطة · {p.badgeCount} شارة)
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-white/75">اختر الشارة</span>
                <select
                  value={grantBadgeId}
                  onChange={(e) => setGrantBadgeId(e.target.value)}
                  className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
                >
                  {badges.map((b) => (
                    <option key={b.id} value={b.id} className="bg-[#1F070A]">
                      {b.name} ({RARITY_META[b.rarity].labelAr}{b.isSecret ? ' · سرية' : ''})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-white/75">سبب المنح (إلزامي ويُحفظ في السجل)</span>
                <input
                  type="text"
                  required
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder="مثال: فائز ببطولة المجلس الرسمية"
                  className="w-full rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-white font-bold"
                />
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={players.length === 0}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#F5C451] to-[#F59E0B] text-[#240407] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Gift className="w-4 h-4" />
            <span>منح الشارة الآن</span>
          </button>
        </form>
      )}

      {subTab === 'log' && (
        <div className="rounded-2xl bg-[#26070B] border border-white/15 divide-y divide-white/10 max-h-96 overflow-y-auto">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-xs font-bold text-white/60">
              لم يتم منح أي شارات بعد.
            </div>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-black text-white">
                    {entry.playerName}{' '}
                    <span className="text-white/50 font-bold">حصل على</span>{' '}
                    <span style={{ color: RARITY_META[entry.rarity]?.secondary || '#FDE68A' }}>
                      {entry.badgeName}
                    </span>
                  </div>
                  <div className="text-[11px] text-white/65">
                    {entry.source === 'admin' ? 'منح إداري' : 'تحقيق تلقائي'} · {entry.reason}
                  </div>
                </div>
                <span className="text-[11px] text-white/50 tabular-nums shrink-0">
                  {formatArabicDate(entry.earnedAt)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
