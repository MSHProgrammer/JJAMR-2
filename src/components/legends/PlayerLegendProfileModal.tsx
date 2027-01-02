import React, { useEffect, useState } from 'react';
import { Award, Check, Crown, Flame, Lock, Shield, Star, X } from 'lucide-react';
import { RARITY_META } from '../../shared/legendsRules';
import {
  ClientBadgeView,
  equipLegendItem,
  fetchLegendProfile,
  formatArabicDate,
  PlayerLegendProfileResponse,
} from '../../utils/legendsClient';
import { CharacterAvatar } from '../CharacterAvatar';
import { SoundFX } from '../../utils/soundFx';
import { LegendBadgeVisual } from './LegendBadgeVisual';

interface PlayerLegendProfileModalProps {
  playerKey: string;
  accountToken?: string | null;
  onProfileUpdated?: (profile: PlayerLegendProfileResponse) => void;
  onClose: () => void;
}

export const PlayerLegendProfileModal: React.FC<PlayerLegendProfileModalProps> = ({
  playerKey,
  accountToken,
  onProfileUpdated,
  onClose,
}) => {
  const [data, setData] = useState<PlayerLegendProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingEquip, setSavingEquip] = useState(false);
  const [toast, setToast] = useState('');
  const [tab, setTab] = useState<'earned' | 'titles' | 'all'>('earned');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void fetchLegendProfile(playerKey, accountToken).then((res) => {
      if (!active) return;
      setLoading(false);
      if (!res?.player) {
        setError('تعذر العثور على ملف اللاعب حالياً.');
        return;
      }
      setData(res);
    });
    return () => {
      active = false;
    };
  }, [playerKey, accountToken]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  const handleEquipTitle = async (title: string | null) => {
    if (!data?.isOwner || savingEquip) return;
    setSavingEquip(true);
    SoundFX.playClick();
    const res = await equipLegendItem({ equippedTitle: title, accountToken });
    setSavingEquip(false);
    if (res.ok && res.profile) {
      setData(res.profile);
      onProfileUpdated?.(res.profile);
      showToast(title ? `تم اعتماد لقب «${title}» في الغرف.` : 'تم إزالة اللقب.');
    } else {
      showToast(res.error || 'تعذر حفظ اللقب.');
    }
  };

  const handleEquipFavoriteBadge = async (badgeId: string | null) => {
    if (!data?.isOwner || savingEquip) return;
    setSavingEquip(true);
    SoundFX.playClick();
    const res = await equipLegendItem({ favoriteBadgeId: badgeId, accountToken });
    setSavingEquip(false);
    if (res.ok && res.profile) {
      setData(res.profile);
      onProfileUpdated?.(res.profile);
      showToast(badgeId ? 'تم تحديث شارتك المفضلة بجانب اسمك.' : 'تم إلغاء الشارة المفضلة.');
    } else {
      showToast(res.error || 'تعذر حفظ الشارة.');
    }
  };

  const player = data?.player;
  const earned = data?.earnedBadges || [];
  const catalog = data?.catalogBadges || [];
  const knownLocked = catalog.filter((b) => !b.isSecret && !b.unlocked);
  const secretCatalog = catalog.filter((b) => b.isSecret);

  const renderBadgeCard = (b: ClientBadgeView, allowFavorite = false) => {
    const meta = RARITY_META[b.rarity] || RARITY_META.common;
    const isFav = player?.favoriteBadgeId === b.id;
    const isMaskedSecret = b.isSecret && !b.unlocked;

    return (
      <div
        key={b.id}
        className={`relative rounded-2xl p-3.5 border transition-colors flex flex-col items-center text-center gap-2 ${
          b.unlocked
            ? 'bg-[#26070B]/95'
            : 'bg-[#180507]/85 opacity-85'
        }`}
        style={{
          borderColor: b.unlocked ? meta.secondary : 'rgba(245, 196, 81, 0.16)',
        }}
      >
        {allowFavorite && b.unlocked && data?.isOwner && (
          <button
            type="button"
            disabled={savingEquip}
            onClick={() => handleEquipFavoriteBadge(isFav ? null : b.id)}
            title={isFav ? 'الشارة المفضلة الحالية' : 'عرضها بجانب اسمك'}
            className={`absolute top-2.5 left-2.5 p-1.5 rounded-lg cursor-pointer transition-colors ${
              isFav
                ? 'bg-[#F5C451] text-[#240407]'
                : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
          </button>
        )}

        <LegendBadgeVisual
          rarity={b.rarity}
          iconKey={b.iconKey}
          size={68}
          locked={!b.unlocked}
          isSecret={b.isSecret}
        />

        <div className="space-y-0.5 min-w-0 w-full">
          <div className="text-xs font-black text-white truncate">
            {isMaskedSecret ? b.name : b.name}
          </div>
          <div className="text-[10px] font-bold" style={{ color: meta.secondary }}>
            {meta.labelAr}
            {!isMaskedSecret && b.unlocked && b.earnedAt && (
              <>
                {' '}
                · <span className="text-white/60">{formatArabicDate(b.earnedAt)}</span>
              </>
            )}
          </div>
        </div>

        <p className="text-[11px] text-white/70 font-readex leading-snug line-clamp-2">
          {b.description}
        </p>

        {!isMaskedSecret && b.unlocked && b.hint && (
          <div className="text-[10px] font-bold text-[#FDE68A]/85 leading-snug pt-0.5">
            الطريقة: {b.hint}
          </div>
        )}

        {!b.isSecret && !b.unlocked && typeof b.threshold === 'number' && (
          <div className="w-full pt-1 space-y-1">
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${b.progressPct || 0}%`,
                  background: `linear-gradient(90deg, ${meta.primary}, ${meta.secondary})`,
                }}
              />
            </div>
            <div className="text-[10px] font-bold text-white/60 tabular-nums">
              {b.currentValue || 0} / {b.threshold}
            </div>
          </div>
        )}

        {isMaskedSecret && (
          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300/80 pt-0.5">
            <Lock className="w-3 h-3" />
            <span>شرط مخفي</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[110] w-screen h-screen bg-gradient-to-b from-[#2A060B] via-[#1C0407] to-[#140305] flex flex-col overflow-hidden text-white">
        {/* Top Close Strip */}
        <div className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-[#F5C451]/25 bg-[#1B0407]/90 shrink-0">
          <div className="flex items-center gap-2.5 text-base font-black text-[#FDE68A]">
            <Shield className="w-5 h-5" />
            <span>ملف إنجازاتي — أساطير جمر</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إغلاق</span>
          </button>
        </div>

        {loading ? (
          <div className="p-14 text-center text-sm font-bold text-white/70">
            جاري تحميل ملف اللاعب وشاراته...
          </div>
        ) : error || !player ? (
          <div className="p-14 text-center text-sm font-bold text-rose-300">{error || 'غير متاح'}</div>
        ) : (
          <div className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-6">
            {toast && (
              <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-4 py-2 text-xs font-black text-emerald-200 text-center">
                {toast}
              </div>
            )}

            {/* Profile Hero */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-5 border-b border-white/10">
              <div className="flex items-center gap-4 min-w-0">
                <CharacterAvatar
                  avatarId={player.avatar}
                  backgroundColor={player.avatarBg}
                  size={74}
                  isPlus={player.isPlus}
                  interactive={false}
                />
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {player.favoriteBadge && (
                      <LegendBadgeVisual
                        rarity={player.favoriteBadge.rarity}
                        iconKey={player.favoriteBadge.iconKey}
                        size={30}
                      />
                    )}
                    <h2 className="text-2xl font-black text-white truncate">
                      {player.displayName}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#FDE68A] font-bold">
                    {player.equippedTitle ? (
                      <span className="inline-flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5" />
                        {player.equippedTitle}
                      </span>
                    ) : (
                      <span className="text-white/55">بدون لقب معيّن</span>
                    )}
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span className="text-white/70 tabular-nums">
                      إنجازات {player.earnedCount} / {player.totalBadges} ({player.completionPct}%)
                    </span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span className="text-rose-300 tabular-nums">
                      سرية مكتشفة: {player.secretEarned} / {player.secretTotal}
                    </span>
                  </div>
                </div>
              </div>

              {player.rarestBadge && (
                <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-white/5 border border-[#F5C451]/25 shrink-0">
                  <LegendBadgeVisual
                    rarity={player.rarestBadge.rarity}
                    iconKey={player.rarestBadge.iconKey}
                    size={46}
                  />
                  <div className="text-right">
                    <div className="text-[10px] font-bold text-white/60">أندر شارة</div>
                    <div className="text-xs font-black text-[#FDE68A]">{player.rarestBadge.name}</div>
                    <div className="text-[10px] font-bold" style={{ color: RARITY_META[player.rarestBadge.rarity].secondary }}>
                      {RARITY_META[player.rarestBadge.rarity].labelAr}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {[
                { label: 'إجمالي النقاط', value: player.totalPoints.toLocaleString('ar-SA') },
                { label: 'الانتصارات', value: player.wins },
                { label: 'الهزائم', value: player.losses },
                { label: 'المباريات', value: player.matchesPlayed },
                { label: 'أفضل سلسلة', value: player.bestStreak },
                { label: 'أكثر لعبة', value: player.mostPlayedGame?.title || '—' },
              ].map((st) => (
                <div
                  key={st.label}
                  className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 text-center"
                >
                  <div className="text-base sm:text-lg font-black text-[#FDE68A] tabular-nums truncate">
                    {st.value}
                  </div>
                  <div className="text-[11px] font-bold text-white/60 mt-0.5">{st.label}</div>
                </div>
              ))}
            </div>

            {/* Completion Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-white/80">نسبة إكمال الإنجازات</span>
                <span className="text-[#FDE68A] tabular-nums">{player.completionPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#F5C451] via-[#EF4136] to-[#B92222] transition-all duration-300"
                  style={{ width: `${player.completionPct}%` }}
                />
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white/[0.05] w-fit">
              {[
                { id: 'earned', label: `الشارات المكتسبة (${earned.length})` },
                { id: 'titles', label: `الألقاب (${player.unlockedTitles.length})` },
                { id: 'all', label: 'كل الشارات' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setTab(t.id as typeof tab);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-black whitespace-nowrap cursor-pointer transition-colors ${
                    tab === t.id
                      ? 'bg-gradient-to-l from-[#F5C451] to-[#F59E0B] text-[#240407]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'earned' && (
              <div className="space-y-3">
                {data?.isOwner && earned.length > 0 && (
                  <p className="text-[11px] text-white/65 font-readex">
                    اضغط على أيقونة النجمة أعلى أي شارة مكتسبة لاختيارها وعرضها بجانب اسمك داخل الغرف.
                  </p>
                )}
                {earned.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center space-y-2">
                    <Award className="w-8 h-8 text-[#F5C451]/60 mx-auto" />
                    <p className="text-sm font-bold text-white/75">
                      لم يحصل اللاعب على أي شارة بعد.
                    </p>
                    <p className="text-xs text-white/50">
                      ابدأ اللعب في الغرف الأونلاين لتحقيق أول انتصار وفتح أول شارة!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {earned.map((b) => renderBadgeCard(b, true))}
                  </div>
                )}
              </div>
            )}

            {tab === 'titles' && (
              <div className="space-y-3">
                {player.unlockedTitles.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm font-bold text-white/65">
                    لا توجد ألقاب مفتوحة بعد. افتح الشارات النادرة والأسطورية والسرية لكسب ألقاب تظهر بجانب اسمك!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {data?.isOwner && (
                      <button
                        type="button"
                        disabled={savingEquip}
                        onClick={() => handleEquipTitle(null)}
                        className={`p-3.5 rounded-2xl border text-right flex items-center justify-between cursor-pointer transition-colors ${
                          !player.equippedTitle
                            ? 'bg-[#F5C451]/15 border-[#F5C451] text-[#FDE68A]'
                            : 'bg-white/[0.03] border-white/10 text-white/70 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="text-sm font-black">بدون لقب</span>
                        {!player.equippedTitle && <Check className="w-4 h-4" />}
                      </button>
                    )}
                    {player.unlockedTitles.map((title) => {
                      const active = player.equippedTitle === title;
                      return (
                        <button
                          key={title}
                          type="button"
                          disabled={!data?.isOwner || savingEquip}
                          onClick={() => handleEquipTitle(title)}
                          className={`p-3.5 rounded-2xl border text-right flex items-center justify-between transition-colors ${
                            data?.isOwner ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            active
                              ? 'bg-[#F5C451]/15 border-[#F5C451] text-[#FDE68A]'
                              : 'bg-white/[0.03] border-white/10 text-white hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 text-sm font-black">
                            <Crown className="w-4 h-4 text-[#F5C451]" />
                            {title}
                          </span>
                          {active && <Check className="w-4 h-4 text-[#FDE68A]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'all' && (
              <div className="space-y-6">
                {knownLocked.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black text-[#FDE68A]">
                      <Flame className="w-4 h-4" />
                      <span>شارات معروفة قيد التحقيق ({knownLocked.length})</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {knownLocked.map((b) => renderBadgeCard(b, false))}
                    </div>
                  </div>
                )}
                {secretCatalog.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black text-rose-300">
                      <Lock className="w-4 h-4" />
                      <span>الشارات السرية ({player.secretEarned} / {player.secretTotal})</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {secretCatalog.map((b) => renderBadgeCard(b, true))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
    </div>
  );
};
