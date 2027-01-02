import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Crown,
  Flame,
  Lock,
  Medal,
  RefreshCw,
  Shield,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { RARITY_META } from '../../shared/legendsRules';
import {
  ClientBadgeView,
  fetchLegendCatalog,
  fetchLegendsLeaderboard,
  LeaderboardCategory,
  LeaderboardEntry,
  LeaderboardResponse,
} from '../../utils/legendsClient';
import { CharacterAvatar } from '../CharacterAvatar';
import { SoundFX } from '../../utils/soundFx';
import { LegendBadgeVisual } from './LegendBadgeVisual';

interface LegendsPageProps {
  myLegendKey: string;
  accountToken?: string | null;
  onOpenProfile: (playerKey: string) => void;
  onBack: () => void;
}

const LEADERBOARD_TABS: Array<{ id: LeaderboardCategory; label: string }> = [
  { id: 'overall', label: 'أفضل اللاعبين إجمالاً' },
  { id: 'wins', label: 'الأكثر فوزاً' },
  { id: 'matches', label: 'الأكثر لعباً' },
  { id: 'rarest', label: 'أصحاب أندر الشارات' },
  { id: 'weekly', label: 'أفضل الأسبوع' },
  { id: 'monthly', label: 'أفضل الشهر' },
];

export const LegendsPage: React.FC<LegendsPageProps> = ({
  myLegendKey,
  accountToken,
  onOpenProfile,
  onBack,
}) => {
  const [section, setSection] = useState<'leaderboard' | 'badges'>('leaderboard');
  const [category, setCategory] = useState<LeaderboardCategory>('overall');
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [catalog, setCatalog] = useState<{
    knownBadges: ClientBadgeView[];
    secretBadges: ClientBadgeView[];
    totalKnown: number;
    totalSecret: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadBoard = useCallback(async (cat: LeaderboardCategory) => {
    setLoading(true);
    setError('');
    const data = await fetchLegendsLeaderboard(cat, 50);
    setLoading(false);
    if (!data) {
      setError('تعذر تحميل لوحة أساطير جمر حالياً.');
      return;
    }
    setBoard(data);
  }, []);

  const loadCatalog = useCallback(async () => {
    const data = await fetchLegendCatalog(accountToken);
    if (data) setCatalog(data);
  }, [accountToken]);

  useEffect(() => {
    void loadBoard(category);
  }, [category, loadBoard]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const entries = board?.entries || [];
  const top3 = entries.slice(0, 3);
  const restEntries = entries.slice(3);

  const getPrimaryMetric = (e: LeaderboardEntry): { value: string; label: string } => {
    switch (category) {
      case 'wins':
        return { value: e.wins.toLocaleString('ar-SA'), label: 'انتصار' };
      case 'matches':
        return { value: e.matchesPlayed.toLocaleString('ar-SA'), label: 'مباراة' };
      case 'rarest':
        return { value: e.rarityScore.toLocaleString('ar-SA'), label: 'قوة الندرة' };
      case 'weekly':
        return { value: e.weeklyPoints.toLocaleString('ar-SA'), label: 'نقطة هذا الأسبوع' };
      case 'monthly':
        return { value: e.monthlyPoints.toLocaleString('ar-SA'), label: 'نقطة هذا الشهر' };
      case 'overall':
      default:
        return { value: e.totalPoints.toLocaleString('ar-SA'), label: 'نقطة' };
    }
  };

  // Visual podium ordering: [2nd, 1st, 3rd] in RTL becomes right=2nd, center=1st, left=3rd
  const podiumSlots = [
    { rank: 2, entry: top3[1], height: 'sm:pt-8', accent: '#CBD5E1', label: 'المركز الثاني' },
    { rank: 1, entry: top3[0], height: 'sm:pt-0', accent: '#F5C451', label: 'المركز الأول' },
    { rank: 3, entry: top3[2], height: 'sm:pt-12', accent: '#D97706', label: 'المركز الثالث' },
  ];

  const renderBadgeCatalogCard = (b: ClientBadgeView) => {
    const meta = RARITY_META[b.rarity] || RARITY_META.common;
    const isMasked = b.isSecret && !b.unlocked;
    return (
      <div
        key={b.id}
        className={`rounded-2xl p-4 border flex flex-col gap-3 transition-colors ${
          b.unlocked
            ? 'bg-[#2A070C]'
            : 'bg-[#190407]'
        }`}
        style={{
          borderColor: b.unlocked ? meta.secondary : 'rgba(245, 196, 81, 0.16)',
        }}
      >
        <div className="flex items-start gap-3">
          <LegendBadgeVisual
            rarity={b.rarity}
            iconKey={b.iconKey}
            size={64}
            locked={!b.unlocked}
            isSecret={b.isSecret}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white truncate">{b.name}</h3>
            </div>
            <div className="text-[11px] font-bold" style={{ color: meta.secondary }}>
              {meta.labelAr}
              {!isMasked && b.unlocked && (
                <>
                  {' '}
                  · <span className="text-emerald-300">مكتسبة</span>
                </>
              )}
              {typeof b.earnedCount === 'number' && (
                <>
                  {' '}
                  · <span className="text-white/50 tabular-nums">{b.earnedCount} لاعب</span>
                </>
              )}
            </div>
            {!isMasked && b.unlocksTitle && (
              <div className="text-[11px] font-bold text-[#FDE68A]">
                يفتح لقب: {b.unlocksTitle}
              </div>
            )}
          </div>
        </div>

        <p className="text-xs text-white/75 font-readex leading-relaxed">
          {b.description}
        </p>

        {!b.isSecret && typeof b.threshold === 'number' && (
          <div className="space-y-1.5 mt-auto pt-1">
            <div className="flex items-center justify-between text-[11px] font-bold text-white/60">
              <span>{b.hint || 'تقدمك'}</span>
              <span className="tabular-nums text-[#FDE68A]">
                {b.currentValue || 0} / {b.threshold}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${b.progressPct || 0}%`,
                  background: `linear-gradient(90deg, ${meta.primary}, ${meta.secondary})`,
                }}
              />
            </div>
          </div>
        )}

        {isMasked && (
          <div className="mt-auto pt-1 flex items-center gap-1.5 text-[11px] font-bold text-rose-300/80">
            <Lock className="w-3.5 h-3.5" />
            <span>الشروط والتقدم مخفيان تماماً</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-8">
      {/* Luxury Crimson & Gold Hero */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-bl from-[#3D0A10] via-[#260509] to-[#170204] border border-[#F5C451]/40 p-6 sm:p-10 text-white shadow-[0_24px_60px_-20px_rgba(124,18,18,0.65)]">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                onBack();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FDE68A]/85 hover:text-[#FDE68A] cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة للرئيسية</span>
            </button>

            <h1 className="text-3xl sm:text-5xl font-black leading-tight [text-wrap:balance]">
              أساطير جَمْر{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-l from-[#FEF08A] via-[#F5C451] to-[#F59E0B]">
                JAMR LEGENDS
              </span>
            </h1>

            <p className="text-sm sm:text-base text-[#FFF4E6]/80 font-readex leading-relaxed">
              قاعة العظماء المرتبطة مباشرة بنتائج المباريات الحقيقية — تنافس على الصدارة، اجمع الشارات النادرة، واكتشف الأوسمة السرية المخبأة داخل جَمْر.
            </p>

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-white/75 pt-1 tabular-nums">
              <span>{board?.totalPlayers ?? 0} لاعب مسجّل</span>
              <span aria-hidden="true" className="text-[#F5C451]/50">·</span>
              <span>{board?.knownBadgesCount ?? 15} شارة معروفة</span>
              <span aria-hidden="true" className="text-[#F5C451]/50">·</span>
              <span className="text-rose-300">{board?.secretBadgesCount ?? 5} شارة سرية</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {myLegendKey && (
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  onOpenProfile(myLegendKey);
                }}
                className="px-5 py-3 rounded-xl bg-gradient-to-l from-[#F5C451] to-[#F59E0B] text-[#240407] font-black text-sm inline-flex items-center gap-2 cursor-pointer shadow-lg hover:brightness-105 transition"
              >
                <UserCheck className="w-4 h-4" />
                <span>ملفي وشاراتي وألقابي</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                void loadBoard(category);
                void loadCatalog();
              }}
              className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>
        </div>
      </section>

      {/* Primary Section Switch: Leaderboard vs Badge Catalog */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-[#240509] border border-[#F5C451]/30">
          <button
            type="button"
            onClick={() => {
              SoundFX.playClick();
              setSection('leaderboard');
            }}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              section === 'leaderboard'
                ? 'bg-gradient-to-l from-[#F5C451] to-[#F59E0B] text-[#240407]'
                : 'text-white/80 hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>لوحة المتصدرين</span>
          </button>
          <button
            type="button"
            onClick={() => {
              SoundFX.playClick();
              setSection('badges');
            }}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              section === 'badges'
                ? 'bg-gradient-to-l from-[#F5C451] to-[#F59E0B] text-[#240407]'
                : 'text-white/80 hover:text-white'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>موسوعة الشارات</span>
          </button>
        </div>

        {section === 'leaderboard' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            {LEADERBOARD_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setCategory(t.id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  category === t.id
                    ? 'bg-[#B92222] border-[#F5C451]/70 text-[#FEF08A]'
                    : 'bg-white border-amber-200 text-[#2A0E0E] hover:bg-amber-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {section === 'leaderboard' ? (
        loading ? (
          <div className="rounded-3xl bg-[#220509] border border-[#F5C451]/25 p-16 text-center text-sm font-bold text-white/75">
            جاري تحديث لوحة أساطير جمر...
          </div>
        ) : error ? (
          <div className="rounded-3xl bg-[#220509] border border-rose-500/40 p-12 text-center text-sm font-bold text-rose-300">
            {error}
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-3xl bg-[#220509] border border-[#F5C451]/25 p-14 text-center text-white space-y-3">
            <Crown className="w-10 h-10 text-[#F5C451]/60 mx-auto" />
            <h2 className="text-xl font-black text-[#FDE68A]">الساحة تنتظر أسطورتها الأولى</h2>
            <p className="text-sm text-white/70 font-readex max-w-md mx-auto">
              تُحتسب هذه اللوحة فقط من المباريات الفعلية التي تكتمل داخل غرف جَمْر الأونلاين. ابدأ مباراة الآن وتصدّر الترتيب!
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Top 3 Podium */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              {podiumSlots.map((slot) => {
                const entry = slot.entry;
                if (!entry) return <div key={slot.rank} className="hidden sm:block" />;
                const metric = getPrimaryMetric(entry);
                const isFirst = slot.rank === 1;
                return (
                  <motion.button
                    key={entry.playerKey}
                    type="button"
                    whileHover={{ y: -4 }}
                    onClick={() => {
                      SoundFX.playClick();
                      onOpenProfile(entry.playerKey);
                    }}
                    className={`w-full text-center rounded-3xl p-5 sm:p-6 border flex flex-col items-center gap-3 cursor-pointer transition-shadow ${
                      isFirst
                        ? 'bg-gradient-to-b from-[#451112] via-[#2B070B] to-[#1A0406] border-[#F5C451] shadow-[0_20px_50px_-15px_rgba(245,196,81,0.35)] order-first sm:order-none'
                        : 'bg-gradient-to-b from-[#2B070B] to-[#190406] border-white/15'
                    } ${slot.height}`}
                  >
                    <div className="inline-flex items-center gap-1.5 text-xs font-black" style={{ color: slot.accent }}>
                      {isFirst ? <Crown className="w-5 h-5" /> : <Medal className="w-4 h-4" />}
                      <span>{slot.label}</span>
                    </div>

                    <div className="relative">
                      <CharacterAvatar
                        avatarId={entry.avatar}
                        backgroundColor={entry.avatarBg}
                        size={isFirst ? 86 : 68}
                        isPlus={entry.isPlus}
                        interactive={false}
                      />
                      {entry.favoriteBadge && (
                        <div className="absolute -bottom-2 -left-2">
                          <LegendBadgeVisual
                            rarity={entry.favoriteBadge.rarity}
                            iconKey={entry.favoriteBadge.iconKey}
                            size={34}
                          />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 min-w-0 w-full">
                      <div className="text-lg font-black text-white truncate">{entry.displayName}</div>
                      {entry.equippedTitle && (
                        <div className="text-xs font-bold text-[#FDE68A] truncate">
                          {entry.equippedTitle}
                        </div>
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <div className="text-2xl font-black text-[#FDE68A] tabular-nums">{metric.value}</div>
                      <div className="text-[11px] font-bold text-white/60">{metric.label}</div>
                    </div>

                    <div className="flex items-center justify-center gap-2 text-[11px] font-bold text-white/70 tabular-nums">
                      <span>{entry.wins} فوز</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.matchesPlayed} مباراة</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.badgeCount} شارة</span>
                    </div>

                    {entry.topBadges.length > 0 && (
                      <div className="flex items-center justify-center gap-1 pt-1">
                        {entry.topBadges.map((b) => (
                          <LegendBadgeVisual
                            key={b.id}
                            rarity={b.rarity}
                            iconKey={b.iconKey}
                            size={28}
                          />
                        ))}
                      </div>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Rest of Leaderboard Table */}
            {restEntries.length > 0 && (
              <div className="rounded-3xl bg-[#1E0407] border border-[#F5C451]/25 overflow-hidden">
                <div className="divide-y divide-white/10">
                  {restEntries.map((entry) => {
                    const metric = getPrimaryMetric(entry);
                    const isMe = entry.playerKey === myLegendKey;
                    return (
                      <button
                        key={entry.playerKey}
                        type="button"
                        onClick={() => {
                          SoundFX.playClick();
                          onOpenProfile(entry.playerKey);
                        }}
                        className={`w-full px-4 sm:px-6 py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 text-right cursor-pointer transition-colors ${
                          isMe ? 'bg-[#F5C451]/10' : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="w-8 text-center text-sm font-black text-[#FDE68A] tabular-nums shrink-0">
                            #{entry.rank}
                          </span>
                          <CharacterAvatar
                            avatarId={entry.avatar}
                            backgroundColor={entry.avatarBg}
                            size={44}
                            isPlus={entry.isPlus}
                            interactive={false}
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              {entry.favoriteBadge && (
                                <LegendBadgeVisual
                                  rarity={entry.favoriteBadge.rarity}
                                  iconKey={entry.favoriteBadge.iconKey}
                                  size={24}
                                />
                              )}
                              <span className="text-sm font-black text-white truncate">
                                {entry.displayName}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-white/60 flex flex-wrap items-center gap-1.5">
                              {entry.equippedTitle && (
                                <>
                                  <span className="text-[#FDE68A]">{entry.equippedTitle}</span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="tabular-nums">
                                {entry.wins} ف / {entry.losses} خ · {entry.matchesPlayed} مباراة
                              </span>
                              {entry.mostPlayedGame && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{entry.mostPlayedGame.title}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="hidden md:flex items-center gap-1">
                            {entry.topBadges.slice(0, 3).map((b) => (
                              <LegendBadgeVisual
                                key={b.id}
                                rarity={b.rarity}
                                iconKey={b.iconKey}
                                size={26}
                              />
                            ))}
                          </div>
                          <div className="text-left min-w-[82px]">
                            <div className="text-base font-black text-[#FDE68A] tabular-nums">
                              {metric.value}
                            </div>
                            <div className="text-[10px] font-bold text-white/55">{metric.label}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        /* Badge Catalog View (75% Known + 25% Secret) */
        <div className="space-y-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-lg font-black text-[#2A0E0E]">
              <Flame className="w-5 h-5 text-[#B92222]" />
              <span>الشارات المعروفة ({catalog?.totalKnown ?? 0})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(catalog?.knownBadges || []).map(renderBadgeCatalogCard)}
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-amber-200/80">
            <div className="flex items-center gap-2 text-lg font-black text-[#2A0E0E]">
              <Shield className="w-5 h-5 text-rose-700" />
              <span>الشارات السرية ({catalog?.totalSecret ?? 0})</span>
            </div>
            <p className="text-xs sm:text-sm text-[#5A3E32] font-readex">
              لا تظهر شروط أو تقدم هذه الشارات — تُكتشف فقط عند تحقيق إنجازات نادرة وغير معتادة داخل جَمْر.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(catalog?.secretBadges || []).map(renderBadgeCatalogCard)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
