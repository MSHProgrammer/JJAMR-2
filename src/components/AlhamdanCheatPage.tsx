import React, { useState } from 'react';
import {
  KeyRound,
  Zap,
  ShieldAlert,
  TrendingDown,
  Gift,
  Scale,
  Ban,
  Lock,
  Trash2,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { SoundFX } from '../utils/soundFx';

export type AlhamdanPerkId =
  | 'double_score'
  | 'steal_15'
  | 'cut_leader_25'
  | 'rescue_30'
  | 'match_second';

interface PerkOption {
  id: AlhamdanPerkId;
  title: string;
  description: string;
  badge: string;
  icon: React.FC<{ className?: string }>;
}

const ALHAMDAN_PERKS: PerkOption[] = [
  {
    id: 'double_score',
    title: 'تدبيل النقاط (×2)',
    description: 'يضاعف نقاطك الحالية فوراً (ولو كنت صفر يعطيك 20 نقطة مباشرة).',
    badge: 'مضاعفة',
    icon: Zap,
  },
  {
    id: 'steal_15',
    title: 'سرقة 15 نقطة من المتصدر',
    description: 'يسحب حتى 15 نقطة من صاحب المركز الأول ويضيفها لحسابك سراً.',
    badge: 'سرقة',
    icon: ShieldAlert,
  },
  {
    id: 'cut_leader_25',
    title: 'خصم 25 نقطة من المتصدر',
    description: 'يرجّع المتصدر للخلف بـ 25 نقطة لتشتعل المنافسة من جديد.',
    badge: 'تعطيل',
    icon: TrendingDown,
  },
  {
    id: 'rescue_30',
    title: 'بونص الإنقاذ (+30 نقطة)',
    description: 'قفزة فورية تمنحك 30 نقطة إضافية وتعيدك مباشرة للسباق.',
    badge: '+30',
    icon: Gift,
  },
  {
    id: 'match_second',
    title: 'خلط الموازين (تساوي مع الوصيف)',
    description: 'يرفع نقاطك فوراً لتتعادل مع المركز الثاني (أو الأول في المواجهة الثنائية).',
    badge: 'توازن',
    icon: Scale,
  },
];

interface AlhamdanCheatPageProps {
  myScore: number;
  leaderName: string;
  leaderScore: number;
  myRank: number;
  totalPlayers: number;
  onSelectPerk: (perkId: AlhamdanPerkId) => void;
  onSkip: () => void;
  onRemoveCode?: () => void;
}

export const AlhamdanCheatPage: React.FC<AlhamdanCheatPageProps> = ({
  myScore,
  leaderName,
  leaderScore,
  myRank,
  totalPlayers,
  onSelectPerk,
  onSkip,
  onRemoveCode,
}) => {
  const [selectedId, setSelectedId] = useState<AlhamdanPerkId | null>(null);

  const handleChoose = (perk: PerkOption) => {
    if (selectedId) return;
    setSelectedId(perk.id);
    SoundFX.playWin();
    confetti({
      particleCount: 85,
      spread: 80,
      origin: { y: 0.55 },
      colors: ['#F5C451', '#FDE68A', '#B92222', '#FFF4E6'],
    });
    window.setTimeout(() => {
      onSelectPerk(perk.id);
    }, 380);
  };

  const handleDecline = () => {
    SoundFX.playClick();
    onSkip();
  };

  return (
    <div
      className="fixed inset-0 z-[120] overflow-y-auto bg-gradient-to-br from-[#240407] via-[#4A0A10] to-[#1A0305] p-4 sm:p-6 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="كود سري alhamdan"
    >
      <div className="w-full max-w-3xl rounded-3xl bg-[#32070B]/95 border-2 border-[#F5C451]/70 shadow-[0_30px_90px_-15px_rgba(0,0,0,0.8)] overflow-hidden my-auto">
        {/* Secret Header */}
        <div className="relative px-6 py-6 bg-gradient-to-l from-[#7C1212] via-[#9E1A1A] to-[#B92222] border-b border-[#F5C451]/40 text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#240407]/80 border border-[#F5C451]/60 text-[#FDE68A] text-xs font-black tracking-wide">
            <Lock className="w-3.5 h-3.5" />
            <span>كود سري — خاص بالأونلاين فقط</span>
            <KeyRound className="w-3.5 h-3.5" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">
            غرفة الإنقاذ السرية <span className="text-[#FDE68A] font-mono">alhamdan</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#FFF4E6]/90 font-readex max-w-xl mx-auto leading-relaxed">
            وضعك في المباراة متأخر وشبه خسران! اختر طريقة غش واحدة فقط لتطبيقها فوراً ثم العودة للمباراة.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-[#240407]/70 border border-[#F5C451]/35 text-[#FFF4E6]">
              مركزك الحالي: <strong className="text-[#FDE68A] tabular-nums">{myRank}</strong> من{' '}
              <strong className="tabular-nums">{totalPlayers}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-[#240407]/70 border border-[#F5C451]/35 text-[#FFF4E6]">
              نقاطك: <strong className="text-[#FDE68A] tabular-nums">{myScore}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-[#240407]/70 border border-[#F5C451]/35 text-[#FFF4E6]">
              المتصدر ({leaderName}): <strong className="text-[#FDE68A] tabular-nums">{leaderScore}</strong>
            </span>
          </div>
        </div>

        {/* 5 Secret Cheat Perks */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {ALHAMDAN_PERKS.map((perk) => {
              const Icon = perk.icon;
              const isPicked = selectedId === perk.id;
              return (
                <button
                  key={perk.id}
                  type="button"
                  disabled={selectedId !== null}
                  onClick={() => handleChoose(perk)}
                  className={`text-right rounded-2xl p-4 border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
                    isPicked
                      ? 'bg-[#F5C451] border-white text-[#2A0508] scale-[0.98]'
                      : 'bg-[#460B11] hover:bg-[#5E1017] border-[#F5C451]/45 hover:border-[#FDE68A] text-white'
                  } disabled:opacity-70`}
                >
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                      isPicked
                        ? 'bg-[#2A0508] text-[#FDE68A] border-[#2A0508]'
                        : 'bg-[#240407] text-[#FDE68A] border-[#F5C451]/50'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-black ${isPicked ? 'text-[#2A0508]' : 'text-white'}`}>
                        {perk.title}
                      </span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-md shrink-0 ${
                          isPicked
                            ? 'bg-[#2A0508]/20 text-[#2A0508]'
                            : 'bg-[#F5C451]/20 text-[#FDE68A] border border-[#F5C451]/40'
                        }`}
                      >
                        {perk.badge}
                      </span>
                    </div>
                    <p
                      className={`text-xs font-readex leading-relaxed ${
                        isPicked ? 'text-[#3B0A0D]' : 'text-[#FFF4E6]/85'
                      }`}
                    >
                      {perk.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 6th Option: Do Nothing + Permanent Remove Code Option */}
          <div className="pt-3 border-t border-[#F5C451]/25 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-[11px] font-bold text-[#FDE68A]/80">
              ملاحظة: هذا كود سري يعمل مرة واحدة فقط لكل مباراة أونلاين.
            </span>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 w-full sm:w-auto">
              {onRemoveCode && (
                <button
                  type="button"
                  disabled={selectedId !== null}
                  onClick={() => {
                    SoundFX.playClick();
                    onRemoveCode();
                  }}
                  className="px-4 py-3 rounded-xl bg-rose-700/80 hover:bg-rose-600 border border-rose-400/50 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف الكود (عدم استعماله)</span>
                </button>
              )}
              <button
                type="button"
                disabled={selectedId !== null}
                onClick={handleDecline}
                className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/30 text-[#FFF4E6] font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
              >
                <Ban className="w-4 h-4" />
                <span>ما أبي شي</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
