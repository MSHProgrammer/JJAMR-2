import React, { useState } from 'react';
import {
  Flame,
  Smartphone,
  Globe,
  KeyRound,
  Users,
  Clock,
  Wrench,
  Pencil,
  Check,
  Play,
  ArrowLeft,
  Sparkles,
  Crown,
  Tv,
  Camera,
  Trophy,
  Award,
} from 'lucide-react';
import { motion } from 'motion/react';
import { GameConfig, JamrPlusStatus } from '../types/jamr';
import { SoundFX } from '../utils/soundFx';
import { FestiveHeroArtwork } from './FestiveDecor';
import { CharacterAvatar } from './CharacterAvatar';
import { useCharacterReaction } from '../context/CharacterReactionContext';
import {
  AVATAR_BG_PRESETS,
  CHARACTER_AVATARS,
  CHARACTERS_ENABLED,
  resolveCharacterAvatar,
} from '../data/characterAvatars';
import { isPlusActive } from '../utils/plusManager';
import { PlayerNameWithPlus } from './PlusBadge';
import { EduModeHub } from './EduModeHub';
import { getGameIconImage } from '../data/gameIcons';

interface HomeScreenProps {
  games: GameConfig[];
  playerName: string;
  playerAvatar: string;
  playerAvatarBg: string;
  plusStatus: JamrPlusStatus;
  onUpdatePlayerName: (name: string) => void;
  onUpdatePlayerAvatar: (avatarId: string) => void;
  onUpdatePlayerAvatarBg: (bg: string) => void;
  onOpenAvatarCropper?: () => void;
  onOpenPlusModal: () => void;
  onOpenTvCast: () => void;
  onSelectOfflineGame: (game: GameConfig) => void;
  onSelectOnlineCreate: (gameId?: string) => void;
  onSelectOnlineJoin: () => void;
  onShowMaintenance: (game: GameConfig) => void;
  eduMode?: boolean;
  galaxyMode?: boolean;
  onOpenLegends?: () => void;
  onOpenMyLegendProfile?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  games,
  playerName,
  playerAvatar,
  playerAvatarBg,
  plusStatus,
  onUpdatePlayerName,
  onUpdatePlayerAvatar,
  onUpdatePlayerAvatarBg,
  onOpenAvatarCropper,
  onOpenPlusModal,
  onOpenTvCast,
  onSelectOfflineGame,
  onSelectOnlineCreate,
  onSelectOnlineJoin,
  onShowMaintenance,
  eduMode = false,
  galaxyMode = false,
  onOpenLegends,
  onOpenMyLegendProfile,
}) => {
  const [filter, setFilter] = useState<'all' | 'offline' | 'online'>('all');
  const [editingHeroName, setEditingHeroName] = useState(false);
  const [showAvatarDrawer, setShowAvatarDrawer] = useState(false);
  const [draftName, setDraftName] = useState(playerName);
  const [modePickerGame, setModePickerGame] = useState<GameConfig | null>(null);

  const { mood, bubbleText, reactionKey, triggerReaction } = useCharacterReaction();
  const avatarInfo = resolveCharacterAvatar(playerAvatar);
  const hasPlus = isPlusActive(plusStatus);

  const filteredGames = games.filter((g) => {
    if (filter === 'offline') return g.supportsOffline;
    if (filter === 'online') return g.supportsOnline;
    return true;
  });

  const handleCardClick = (game: GameConfig) => {
    SoundFX.playClick();
    if (game.underMaintenance || !game.isActive) {
      triggerReaction('shocked', 'تحت الصيانة', 2000);
      onShowMaintenance(game);
      return;
    }
    triggerReaction('picking_game', `اخترنا ${game.title}!`, 2400);
    if (game.supportsOffline && game.supportsOnline) {
      setModePickerGame(game);
      return;
    }
    if (game.supportsOffline) {
      onSelectOfflineGame(game);
    } else if (game.supportsOnline) {
      onSelectOnlineCreate(game.id);
    }
  };

  const commitHeroName = () => {
    const cleaned = draftName.trim().slice(0, 15);
    if (cleaned.length >= 1) {
      onUpdatePlayerName(cleaned);
      triggerReaction('excited', `حياك يا ${cleaned}!`, 2200);
    } else {
      setDraftName(playerName);
    }
    setEditingHeroName(false);
    SoundFX.playClick();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-10">
      {/* Joyful Festive Hero Banner */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-bl from-[#FFF1D6] via-[#FFF9EE] to-[#FFE7D4] border-2 border-amber-200/90 p-6 sm:p-10 shadow-[0_18px_45px_-20px_rgba(249,115,22,0.3)]">
        <div className="absolute -left-20 -top-20 w-72 h-72 rounded-full bg-amber-300/25 blur-3xl pointer-events-none" />
        <div className="absolute -right-20 -bottom-24 w-80 h-80 rounded-full bg-orange-400/20 blur-3xl pointer-events-none" />
        {hasPlus && plusStatus.heroParticles && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <span className="absolute top-6 left-12 text-amber-400/70 text-lg animate-pulse">✦</span>
            <span className="absolute top-14 right-1/3 text-orange-400/60 text-sm animate-bounce">✧</span>
            <span className="absolute bottom-8 left-1/4 text-amber-500/60 text-base animate-pulse">✦</span>
          </div>
        )}

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 border border-orange-200 text-xs sm:text-sm font-black text-orange-700 shadow-xs">
              <Flame className="w-4 h-4 text-orange-500" />
              <span>مجانية بالكامل 100% · بدون تسجيل · أونلاين وأوفلاين</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            </div>

            <div className="flex items-center gap-4">
              {CHARACTERS_ENABLED && (
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playTileSelect();
                    setShowAvatarDrawer((v) => !v);
                    triggerReaction('excited', 'شخصيتك جاهزة!', 1800);
                  }}
                  title="اضغط لتغيير شخصيتك وخلفية صورتك"
                  className="cursor-pointer shrink-0 focus:outline-none"
                >
                  <CharacterAvatar
                    avatarId={playerAvatar}
                    backgroundColor={playerAvatarBg}
                    size={74}
                    mood={mood}
                    reactionKey={reactionKey}
                    bubbleText={bubbleText}
                    showBubble
                    isPlus={hasPlus}
                    plusGlow={hasPlus ? plusStatus.glow : undefined}
                    plusFrame={hasPlus ? plusStatus.avatarFrame : undefined}
                    plusAnimation={hasPlus ? plusStatus.avatarAnimation : undefined}
                  />
                </button>
              )}
              <div className="space-y-1 min-w-0">
                <h1 className="text-3xl sm:text-5xl font-black text-[#23140E] leading-tight [text-wrap:balance]">
                  حيّاك يا{' '}
                  <span className="inline-flex items-center gap-2 flex-wrap align-middle">
                    <PlayerNameWithPlus
                      name={playerName}
                      isPlus={hasPlus}
                      plusGlow={hasPlus ? plusStatus.glow : undefined}
                      nameClassName="text-transparent bg-clip-text bg-gradient-to-l from-orange-600 via-red-500 to-amber-500"
                    />
                  </span>
                  ، جاهز تولّع جمعتكم؟
                </h1>
                {hasPlus && plusStatus.profileTitle && (
                  <p className="text-xs font-black text-amber-700">
                    {plusStatus.profileTitle}
                  </p>
                )}
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#5A3E32] font-readex leading-relaxed">
              منصة جَمْر تجمع أمتع الألعاب الجماعية العربية في مكان واحد بأجواء احتفالية — سواء كنتم حول جهاز واحد في المجلس أو كل واحد من جواله أونلاين!
            </p>

            {/* Quick Name & Character Editor + Plus & TV Cast */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              {editingHeroName ? (
                <div className="flex items-center gap-2 bg-white border-2 border-orange-400 rounded-xl px-3 py-1.5 shadow-sm">
                  <input
                    type="text"
                    maxLength={15}
                    autoFocus
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && commitHeroName()}
                    className="bg-transparent text-[#23140E] text-sm font-bold focus:outline-none w-36"
                  />
                  <button
                    onClick={commitHeroName}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black cursor-pointer flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>حفظ</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setDraftName(playerName);
                    setEditingHeroName(true);
                    SoundFX.playClick();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-amber-50 border border-amber-200 text-xs sm:text-sm font-extrabold text-[#23140E] cursor-pointer shadow-xs transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-orange-500" />
                  <span>تغيير اسمك: {playerName}</span>
                </button>
              )}

              {CHARACTERS_ENABLED && (
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setShowAvatarDrawer((v) => !v);
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-50 border border-amber-200 text-xs sm:text-sm font-extrabold text-orange-700 cursor-pointer shadow-xs transition-colors"
                >
                  <CharacterAvatar
                    avatarId={playerAvatar}
                    backgroundColor={playerAvatarBg}
                    size={24}
                    interactive={false}
                  />
                  <span>تغيير الشخصية والخلفية</span>
                </button>
              )}

              {hasPlus && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      onOpenPlusModal();
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-l from-[#1C140A] to-[#0F0A06] border border-amber-400/70 text-amber-300 text-xs sm:text-sm font-black cursor-pointer shadow-sm hover:brightness-110 transition"
                  >
                    <Crown className="w-4 h-4 text-amber-400" />
                    <span>تخصيص الألوان والأنميشن</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      onOpenTvCast();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-50 border border-amber-200 text-xs sm:text-sm font-extrabold text-[#23140E] cursor-pointer shadow-xs transition-colors"
                  >
                    <Tv className="w-4 h-4 text-orange-500" />
                    <span>العرض على التلفاز</span>
                  </button>
                </>
              )}
            </div>

            {CHARACTERS_ENABLED && showAvatarDrawer && (
              <div className="p-4 rounded-2xl bg-white/95 border-2 border-amber-300 shadow-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-[#23140E]">
                  <span>اختر شخصيتك الكرتونية:</span>
                  <div className="flex items-center gap-2">
                    {hasPlus && onOpenAvatarCropper && (
                      <button
                        type="button"
                        onClick={onOpenAvatarCropper}
                        className="px-3 py-1 rounded-full bg-gradient-to-l from-orange-500 to-amber-500 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>صورة من الاستوديو (قص دائري)</span>
                      </button>
                    )}
                    <span className="text-orange-600">{avatarInfo.tagline}</span>
                  </div>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-8 gap-2 max-h-56 overflow-y-auto p-1">
                  {CHARACTER_AVATARS.filter((char) => hasPlus || !char.isPlusOnly).map((char) => {
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => {
                          SoundFX.playTileSelect();
                          onUpdatePlayerAvatar(char.id);
                          triggerReaction('excited', 'تم اختيار شخصيتك!', 2200);
                        }}
                        title={char.tagline}
                        className={`relative flex items-center justify-center p-1.5 rounded-xl cursor-pointer transition-all ${
                          playerAvatar === char.id
                            ? 'bg-amber-50 ring-2 ring-orange-500 scale-105'
                            : 'hover:bg-[#FFF8EE]'
                        }`}
                      >
                        <CharacterAvatar
                          avatarId={char.id}
                          backgroundColor={playerAvatarBg}
                          size={42}
                          interactive={false}
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2.5 border-t border-amber-100 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-[#5A3E32]">خلفية الصورة:</span>
                  {AVATAR_BG_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        SoundFX.playClick();
                        onUpdatePlayerAvatarBg(preset.id);
                      }}
                      title={preset.label}
                      style={{ background: preset.background }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        playerAvatarBg === preset.id
                          ? 'border-[#23140E] scale-115 ring-2 ring-orange-400'
                          : 'border-white shadow-xs hover:scale-110'
                      }`}
                    />
                  ))}
                  <label
                    title="لون مخصص"
                    className="w-7 h-7 rounded-full border-2 border-amber-300 bg-white flex items-center justify-center text-xs font-black cursor-pointer shadow-xs"
                  >
                    +
                    <input
                      type="color"
                      value={playerAvatarBg.startsWith('#') ? playerAvatarBg : '#F97316'}
                      onChange={(e) => onUpdatePlayerAvatarBg(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Festive Hero SVG Illustration */}
          <div className="shrink-0">
            <FestiveHeroArtwork galaxyMode={galaxyMode} />
          </div>
        </div>
      </section>

      {/* 3 Mode Selector Cards (hidden when Educational Mode removes all games) */}
      {!eduMode && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.button
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => {
              SoundFX.playTileSelect();
              triggerReaction('picking_game', 'يلا أوفلاين!', 2200);
              setFilter('offline');
              const firstOffline = games.find((g) => g.supportsOffline && g.isActive && !g.underMaintenance);
              if (firstOffline) onSelectOfflineGame(firstOffline);
            }}
            className="text-right group rounded-2xl bg-white hover:bg-[#FFFDF9] border-2 border-amber-200/80 hover:border-amber-400 p-5 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white shadow-md shadow-amber-500/20 shrink-0">
                <Smartphone className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#23140E]">اللعب أوفلاين (جهاز واحد)</h2>
                <p className="text-xs text-[#6B4E40] font-readex mt-1">مرّر الجوال أو اعرض الشاشة في المجلس</p>
              </div>
            </div>
            <ArrowLeft className="w-5 h-5 text-amber-400 group-hover:text-orange-600 transition-colors shrink-0" />
          </motion.button>

          <motion.button
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => {
              SoundFX.playTileSelect();
              triggerReaction('picking_game', 'غرفة أونلاين!', 2200);
              onSelectOnlineCreate('broken_tv');
            }}
            className="text-right group rounded-2xl bg-white hover:bg-[#FFFDF9] border-2 border-orange-200/80 hover:border-orange-400 p-5 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center text-white shadow-md shadow-orange-500/20 shrink-0">
                <Globe className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#23140E]">إنشاء غرفة أونلاين</h2>
                <p className="text-xs text-[#6B4E40] font-readex mt-1">أنشئ غرفة فورية وشارك الرابط مع ربعك</p>
              </div>
            </div>
            <ArrowLeft className="w-5 h-5 text-orange-400 group-hover:text-red-600 transition-colors shrink-0" />
          </motion.button>

          <motion.button
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => {
              SoundFX.playTileSelect();
              triggerReaction('excited', 'ندخل برمز الدعوة!', 2200);
              onSelectOnlineJoin();
            }}
            className="text-right group rounded-2xl bg-white hover:bg-[#FFFDF9] border-2 border-teal-200/80 hover:border-teal-400 p-5 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center text-white shadow-md shadow-teal-500/20 shrink-0">
                <KeyRound className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#23140E]">الانضمام لغرفة برمز الدعوة</h2>
                <p className="text-xs text-[#6B4E40] font-readex mt-1">أدخل كود الـ 6 خانات وادخل الجلسة فوراً</p>
              </div>
            </div>
            <ArrowLeft className="w-5 h-5 text-teal-400 group-hover:text-teal-600 transition-colors shrink-0" />
          </motion.button>
        </section>
      )}

      {/* Educational Mode Hub or Standard Games Grid */}
      {eduMode ? (
        <EduModeHub />
      ) : (
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-[#23140E]">اختر لعبتك وابدأ التحدي</h2>
            <p className="text-xs sm:text-sm text-[#6B4E40] font-readex mt-1">
              جميع الألعاب متاحة مجاناً بدون إعلانات أو حدود زمنية
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-white border border-amber-200 shadow-xs">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'offline', label: 'أوفلاين' },
              { id: 'online', label: 'أونلاين' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  SoundFX.playClick();
                  setFilter(tab.id as 'all' | 'offline' | 'online');
                }}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-gradient-to-l from-orange-500 to-amber-500 text-white shadow-sm'
                    : 'text-[#5A3E32] hover:bg-amber-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredGames.map((game) => {
            const locked = game.underMaintenance || !game.isActive;
            return (
              <motion.div
                key={game.id}
                whileHover={locked ? undefined : { y: -4 }}
                onClick={() => handleCardClick(game)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && handleCardClick(game)}
                className={`group relative rounded-3xl bg-gradient-to-b from-[#B92222] via-[#9E1A1A] to-[#7C1212] border-2 transition-all duration-200 overflow-hidden flex flex-col justify-between cursor-pointer ${
                  locked
                    ? 'border-[#F5C451]/40 opacity-85 hover:border-[#F5C451]/70 shadow-md'
                    : 'border-[#F5C451]/55 hover:border-[#FDE68A] shadow-[0_14px_32px_-14px_rgba(124,18,18,0.55)] hover:shadow-[0_20px_42px_-12px_rgba(185,34,34,0.65)]'
                }`}
              >
                {/* Visual Top Header */}
                <div className="relative h-36 bg-gradient-to-br from-[#680D12] via-[#8F1616] to-[#B92222] p-5 flex items-center justify-between overflow-hidden border-b border-[#F5C451]/25">
                  <div className="absolute -top-10 -left-10 w-36 h-36 rounded-full bg-[#F5C451]/15 blur-2xl pointer-events-none" />
                  <div className="absolute -bottom-8 -right-8 w-28 h-28 rounded-full bg-[#EF4136]/25 blur-xl pointer-events-none" />
                  {(() => {
                    const iconImg = getGameIconImage(game);
                    return (
                      <div
                        className={`relative z-10 w-20 h-20 rounded-2xl border-2 shadow-lg flex items-center justify-center overflow-hidden shrink-0 ${
                          iconImg
                            ? 'bg-[#240407] border-[#F5C451]/70 shadow-black/35'
                            : 'bg-[#FFF4E6] border-[#FDE68A]'
                        }`}
                      >
                        {iconImg ? (
                          <img
                            src={iconImg}
                            alt={game.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-5xl select-none">{game.icon}</span>
                        )}
                      </div>
                    );
                  })()}

                  <div className="relative z-10 flex flex-col items-end gap-1.5">
                    {locked ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FDE68A] text-[#3B0A0D] text-xs font-black shadow">
                        <Wrench className="w-3.5 h-3.5" />
                        <span>تحت التعديل والصيانة</span>
                      </span>
                    ) : (
                      <span className="text-xs font-black text-[#FFF4E6] bg-[#3B0A0D]/55 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-[#F5C451]/45 shadow-xs">
                        {game.tags[0] || game.category}
                      </span>
                    )}
                  </div>
                </div>

                {/* Body */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-black text-[#FFFFFF] group-hover:text-[#FDE68A] transition-colors">
                        {game.title}
                      </h3>
                      <span className="text-xs font-extrabold text-[#FDE68A] bg-[#4A0D10]/55 px-2.5 py-1 rounded-lg border border-[#F5C451]/35 shrink-0">
                        {game.category}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-[#FDE68A]">{game.subtitle}</p>
                    <p className="text-xs sm:text-sm text-[#FFF4E6]/90 font-readex leading-relaxed line-clamp-2">
                      {game.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#F5C451]/25 space-y-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#FFF4E6]/90">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#FDE68A]" />
                        <span className="tabular-nums">{game.minPlayers}–{game.maxPlayers}</span> لاعب
                      </span>
                      <span aria-hidden="true" className="text-[#F5C451]/60">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#FDE68A]" />
                        {game.duration}
                      </span>
                      <span aria-hidden="true" className="text-[#F5C451]/60">·</span>
                      <span>{game.difficulty}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-[#FDE68A]/90">
                        {game.supportsOffline && game.supportsOnline
                          ? 'أوفلاين + أونلاين'
                          : game.supportsOffline
                            ? 'أوفلاين (جهاز واحد)'
                            : game.supportsOnline
                              ? 'أونلاين فقط'
                              : 'مغلقة للصيانة'}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-black px-4 py-2 rounded-xl shadow-sm transition-all ${
                          locked
                            ? 'bg-[#4A0D10]/70 text-[#FDE68A] border border-[#F5C451]/40'
                            : 'bg-gradient-to-l from-[#F5C451] to-[#FDE68A] text-[#5B0E11] group-hover:from-[#FDE68A] group-hover:to-[#FFFFFF] shadow-black/20'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{locked ? 'قريباً' : 'العب الآن'}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>
      )}

      {/* Mode Choice Modal for dual-mode games */}
      {modePickerGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#23140E]/45 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-amber-300 p-6 shadow-2xl space-y-5">
            <div className="text-center space-y-2">
              {(() => {
                const iconImg = getGameIconImage(modePickerGame);
                return iconImg ? (
                  <div className="w-20 h-20 mx-auto rounded-2xl overflow-hidden bg-[#240407] shadow-md border-2 border-amber-200">
                    <img
                      src={iconImg}
                      alt={modePickerGame.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="text-5xl">{modePickerGame.icon}</div>
                );
              })()}
              <h3 className="text-2xl font-black text-[#23140E]">{modePickerGame.title}</h3>
              <p className="text-sm text-[#5A3E32] font-readex">كيف تحبون تلعبون هذه اللعبة الآن؟</p>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => {
                  const g = modePickerGame;
                  setModePickerGame(null);
                  SoundFX.playTileSelect();
                  onSelectOfflineGame(g);
                }}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-gradient-to-l from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-black cursor-pointer shadow-md"
              >
                <div className="flex items-center gap-3">
                  <Smartphone className="w-5 h-5" />
                  <div className="text-right">
                    <div className="text-base">أوفلاين على هذا الجهاز</div>
                    <div className="text-xs font-bold text-amber-100">مثالية للجلسة والمجلس</div>
                  </div>
                </div>
                <ArrowLeft className="w-5 h-5" />
              </button>

              <button
                onClick={() => {
                  const gid = modePickerGame.id;
                  setModePickerGame(null);
                  SoundFX.playTileSelect();
                  onSelectOnlineCreate(gid);
                }}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-[#FFF8EE] hover:bg-amber-50 border-2 border-amber-200 text-[#23140E] font-black cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Globe className="w-5 h-5 text-orange-500" />
                  <div className="text-right">
                    <div className="text-base">إنشاء غرفة أونلاين</div>
                    <div className="text-xs text-[#6B4E40] font-normal">كل لاعب من جواله برابط دعوة</div>
                  </div>
                </div>
                <ArrowLeft className="w-5 h-5 text-orange-500" />
              </button>
            </div>

            <button
              onClick={() => setModePickerGame(null)}
              className="w-full py-2.5 text-xs font-bold text-[#7C5D4F] hover:text-[#23140E] cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
