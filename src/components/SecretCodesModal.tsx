import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { KeyRound, Sparkles, X, CheckCircle2, Trash2 } from 'lucide-react';
import { SoundFX } from '../utils/soundFx';
import { apiFetchJson } from '../utils/apiClient';
import { getStoredLegendKey } from '../utils/legendsClient';
import { loadLocalCheatCodes } from '../utils/localFallbackStore';
import { CHEAT_EFFECTS_CATALOG } from '../data/cheatCodesCatalog';

export interface ActiveCheatEntry {
  code: string;
  effectId: number;
  title: string;
  badge: string;
  description: string;
  activatedAt: number;
}

const CHEATS_STORAGE_KEY = 'jamr_active_cheats_v1';
const PLUS_SECRET_CODES = new Set(['pls1', 'pls']);
const EDU_SECRET_CODE = 'edu';
const LIVE_SECRET_CODE = 'live';
const GALAXY_SECRET_CODE = 'galaxy';
const WHJ_SECRET_CODE = 'whj';
const HACKER_SECRET_CODE = '1010';
const MOUSE_SECRET_CODE = 'mouse';
const ALHAMDAN_SECRET_CODE = 'alhamdan';

function normalizeCodeInput(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

export function loadActiveCheats(): ActiveCheatEntry[] {
  try {
    const raw = window.localStorage.getItem(CHEATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveActiveCheats(list: ActiveCheatEntry[]): void {
  try {
    window.localStorage.setItem(CHEATS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

interface SecretCodesModalProps {
  onUnlockPlus?: () => void;
  onActivateEduMode?: () => void;
  onActivateLiveMode?: () => void;
  onActivateGalaxyMode?: () => void;
  onActivateWhjMode?: () => void;
  onActivateHackerMode?: () => void;
  onActivateMouseMode?: () => void;
  onActivateAlhamdanMode?: () => void;
  alhamdanArmed?: boolean;
  onRemoveAlhamdanMode?: () => void;
  onUnlockAdmin?: (token: string | null) => void;
  onTropheUnlocked?: (newlyUnlocked: unknown[], playerKey?: string) => void;
  onCheatActivated?: (cheats: ActiveCheatEntry[]) => void;
  onClose: () => void;
}

export const SecretCodesModal: React.FC<SecretCodesModalProps> = ({
  onUnlockPlus,
  onActivateEduMode,
  onActivateLiveMode,
  onActivateGalaxyMode,
  onActivateWhjMode,
  onActivateHackerMode,
  onActivateMouseMode,
  onActivateAlhamdanMode,
  alhamdanArmed = false,
  onRemoveAlhamdanMode,
  onUnlockAdmin,
  onTropheUnlocked,
  onCheatActivated,
  onClose,
}) => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [activeCheats, setActiveCheats] = useState<ActiveCheatEntry[]>(() => loadActiveCheats());

  const activateCheatLocally = (
    cheatCode: string,
    effectId: number,
    effectTitle: string,
    description: string,
    badge: string
  ) => {
    SoundFX.playCorrect();
    confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
    const nextEntry: ActiveCheatEntry = {
      code: cheatCode.toUpperCase(),
      effectId,
      title: effectTitle,
      badge: badge || '',
      description: description || '',
      activatedAt: Date.now(),
    };
    const updated = [
      nextEntry,
      ...activeCheats.filter((c) => c.effectId !== nextEntry.effectId),
    ].slice(0, 20);
    setActiveCheats(updated);
    saveActiveCheats(updated);
    onCheatActivated?.(updated);
    setSuccessMsg(`تم تفعيل كود «${nextEntry.code}»: ${nextEntry.title}!`);
    setCode('');
  };

  const triggerPlusSecretUnlock = () => {
    SoundFX.playCorrect();
    confetti({ particleCount: 95, spread: 80, origin: { y: 0.6 } });
    setError('');
    setCode('');
    setSuccessMsg('تم تفعيل جميع الميزات الإضافية بنجاح!');
    onUnlockPlus?.();
  };

  const triggerEduModeActivation = () => {
    SoundFX.playCorrect();
    confetti({
      particleCount: 85,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#16A34A', '#10B981', '#22C55E', '#BBF7D0'],
    });
    setError('');
    setCode('');
    setSuccessMsg('تم تفعيل الوضع التعليمي وتغيير مظهر المنصة إلى الأخضر!');
    onActivateEduMode?.();
  };

  const triggerLiveModeActivation = () => {
    SoundFX.playWin();
    confetti({
      particleCount: 95,
      spread: 80,
      origin: { y: 0.6 },
      colors: ['#FF0050', '#00F2EA', '#111118', '#FFFFFF'],
    });
    setError('');
    setCode('');
    setSuccessMsg('تم فتح نظام جَمْر لايف للبث المباشر!');
    onActivateLiveMode?.();
  };

  const triggerGalaxyModeActivation = () => {
    SoundFX.playWin();
    confetti({
      particleCount: 110,
      spread: 90,
      origin: { y: 0.55 },
      colors: ['#8B5CF6', '#22D3EE', '#D946EF', '#FFFFFF'],
    });
    setError('');
    setCode('');
    setSuccessMsg('تم تفعيل وضع المجرة الفضائي!');
    onActivateGalaxyMode?.();
  };

  const triggerAdminUnlock = (token: string | null) => {
    SoundFX.playWin();
    confetti({
      particleCount: 100,
      spread: 85,
      origin: { y: 0.6 },
      colors: ['#F59E0B', '#FBBF24', '#FFFFFF', '#1E1409'],
    });
    setError('');
    setCode('');
    setSuccessMsg('تم تفعيل صلاحيات ومزايا الأدمن!');
    onUnlockAdmin?.(token);
  };

  const triggerWhjModeActivation = () => {
    SoundFX.playWin();
    confetti({
      particleCount: 95,
      spread: 85,
      origin: { y: 0.6 },
      colors: ['#F5C96A', '#FF4FA3', '#7CF6FF', '#FFFFFF'],
    });
    setError('');
    setCode('');
    setSuccessMsg('تم فتح لعبة وهج (WHJ)!');
    onActivateWhjMode?.();
  };

  const triggerHackerModeActivation = () => {
    SoundFX.playWin();
    confetti({
      particleCount: 90,
      spread: 85,
      origin: { y: 0.6 },
      colors: ['#00FF41', '#00C853', '#D9FFE2', '#021205'],
    });
    setError('');
    setCode('');
    setSuccessMsg('تم اختراق النظام... وضع الهكر 1010 مفعّل!');
    onActivateHackerMode?.();
  };

  const triggerMouseModeActivation = () => {
    SoundFX.playCorrect();
    confetti({
      particleCount: 75,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#F97316', '#FB923C', '#9A3412', '#FFEDD5'],
    });
    setError('');
    setCode('');
    setSuccessMsg('تم تفعيل الماوس البرتقالي الافتراضي لتجربة الذيل!');
    onActivateMouseMode?.();
  };

  const triggerAlhamdanModeActivation = () => {
    SoundFX.playWin();
    confetti({
      particleCount: 95,
      spread: 85,
      origin: { y: 0.55 },
      colors: ['#F5C451', '#FDE68A', '#B92222', '#240407'],
    });
    setError('');
    setCode('');
    setSuccessMsg('كود سري (alhamdan): تم تفعيل فرصة الإنقاذ الأخيرة للأونلاين فقط!');
    onActivateAlhamdanMode?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('أدخل الكود السري أولاً.');
      return;
    }
    setLoading(true);
    setError('');
    setSuccessMsg('');

    const lower = normalizeCodeInput(trimmed);

    if (PLUS_SECRET_CODES.has(lower)) {
      setLoading(false);
      triggerPlusSecretUnlock();
      return;
    }

    if (lower === EDU_SECRET_CODE) {
      setLoading(false);
      triggerEduModeActivation();
      return;
    }

    if (lower === LIVE_SECRET_CODE) {
      setLoading(false);
      triggerLiveModeActivation();
      return;
    }

    if (lower === GALAXY_SECRET_CODE) {
      setLoading(false);
      triggerGalaxyModeActivation();
      return;
    }

    if (lower === WHJ_SECRET_CODE) {
      setLoading(false);
      triggerWhjModeActivation();
      return;
    }

    if (lower === HACKER_SECRET_CODE) {
      setLoading(false);
      triggerHackerModeActivation();
      return;
    }

    if (lower === MOUSE_SECRET_CODE) {
      setLoading(false);
      triggerMouseModeActivation();
      return;
    }

    if (lower === ALHAMDAN_SECRET_CODE) {
      setLoading(false);
      triggerAlhamdanModeActivation();
      return;
    }

    const result = await apiFetchJson<{
      ok?: boolean;
      kind?: 'plus_unlock' | 'edu_mode' | 'live_mode' | 'galaxy_mode' | 'whj_mode' | 'hacker_mode' | 'mouse_mode' | 'alhamdan_mode' | 'trophe_mode' | 'admin_unlock' | 'cheat';
      token?: string;
      playerKey?: string;
      newlyUnlocked?: unknown[];
      message?: string;
      error?: string;
      cheat?: { code?: string };
      effect?: { id?: number; title?: string; badge?: string; description?: string };
    }>(
      '/api/cheats/redeem',
      {
        method: 'POST',
        body: JSON.stringify({ code: trimmed, legendKey: getStoredLegendKey() || undefined }),
      },
      { unlockStorageOnGesture: true }
    );

    setLoading(false);

    if (!result.isHtmlOrStatic && !result.networkError && result.data) {
      const json = result.data;
      if (!result.ok || !json.ok) {
        SoundFX.playWrong();
        setError(String(json.error || 'الكود السري غير صحيح أو معطّل.'));
        return;
      }

      if (json.kind === 'plus_unlock') {
        triggerPlusSecretUnlock();
        return;
      }

      if (json.kind === 'edu_mode') {
        triggerEduModeActivation();
        return;
      }

      if (json.kind === 'live_mode') {
        triggerLiveModeActivation();
        return;
      }

      if (json.kind === 'galaxy_mode') {
        triggerGalaxyModeActivation();
        return;
      }

      if (json.kind === 'whj_mode') {
        triggerWhjModeActivation();
        return;
      }

      if (json.kind === 'hacker_mode') {
        triggerHackerModeActivation();
        return;
      }

      if (json.kind === 'mouse_mode') {
        triggerMouseModeActivation();
        return;
      }

      if (json.kind === 'alhamdan_mode') {
        triggerAlhamdanModeActivation();
        return;
      }

      if (json.kind === 'admin_unlock') {
        triggerAdminUnlock(typeof json.token === 'string' ? json.token : null);
        return;
      }

      if (json.kind === 'trophe_mode') {
        SoundFX.playWin();
        confetti({
          particleCount: 140,
          spread: 100,
          origin: { y: 0.5 },
          colors: ['#F5C451', '#FDE68A', '#B92222', '#FFFFFF'],
        });
        setError('');
        setCode('');
        setSuccessMsg(String(json.message || 'تم فتح جميع الإنجازات والشارات وكشف طريقة الحصول عليها!'));
        onTropheUnlocked?.(Array.isArray(json.newlyUnlocked) ? json.newlyUnlocked : [], json.playerKey);
        return;
      }

      if (json.kind === 'cheat' && json.effect) {
        activateCheatLocally(
          String(json.cheat?.code || trimmed),
          Number(json.effect.id || 1),
          String(json.effect.title || 'ميزة سرية'),
          String(json.effect.description || ''),
          ''
        );
        return;
      }
    }

    // Local cheat fallback (admin code is strictly verified server-side only)
    const localCheats = loadLocalCheatCodes();
    const localMatch = localCheats.find(
      (c) => c.enabled && c.code.trim().toUpperCase() === trimmed.toUpperCase()
    );
    if (localMatch) {
      const eff = CHEAT_EFFECTS_CATALOG.find((x) => x.id === localMatch.effectId);
      activateCheatLocally(
        localMatch.code,
        localMatch.effectId,
        eff?.title || localMatch.effectTitle,
        eff?.description || localMatch.description || '',
        ''
      );
      return;
    }

    SoundFX.playWrong();
    setError('الكود السري غير صحيح أو معطّل.');
  };

  const clearCheats = () => {
    SoundFX.playClick();
    setActiveCheats([]);
    saveActiveCheats([]);
    onCheatActivated?.([]);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#23140E]/55 backdrop-blur-md p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white border-2 border-amber-300 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-200 bg-[#FFF8EE]">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-orange-500" />
            <h2 className="text-lg font-black text-[#23140E]">أكواد سرية</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white hover:bg-amber-100 border border-amber-200 text-[#5A3E32] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-[#5A3E32] font-readex leading-relaxed">
            أدخل الكود السري لتفعيل مزايا وإضافات خاصة داخل المنصة.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="text"
              autoFocus
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError('');
              }}
              placeholder="اكتب الكود هنا..."
              className="w-full rounded-xl bg-[#FFF8EE] border-2 border-amber-200 px-4 py-3 text-center text-base font-black tracking-wider text-[#23140E] focus:outline-none focus:border-orange-500"
            />

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 text-center">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs font-black text-emerald-800 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-l from-orange-500 via-red-500 to-amber-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? 'جاري التحقق...' : 'تفعيل الكود الآن'}</span>
            </button>
          </form>

          {alhamdanArmed && onRemoveAlhamdanMode && (
            <div className="rounded-2xl bg-[#3B0A0D] border-2 border-[#F5C451]/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-black text-[#FDE68A]">
                  كود سري مفعّل: <span className="font-mono">alhamdan</span>
                </div>
                <div className="text-[11px] font-bold text-[#FFF4E6]/85 mt-0.5">
                  يعمل عند الاقتراب من الخسارة داخل الأونلاين فقط
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  onRemoveAlhamdanMode();
                  setSuccessMsg('تم حذف كود alhamdan وإيقاف استخدامه.');
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف الكود (عدم استعماله)</span>
              </button>
            </div>
          )}

          {activeCheats.length > 0 && (
            <div className="pt-3 border-t border-amber-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-orange-700">
                  الأكواد المفعّلة حالياً ({activeCheats.length})
                </span>
                <button
                  type="button"
                  onClick={clearCheats}
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>تعطيل الكل</span>
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {activeCheats.map((c) => (
                  <div
                    key={`${c.code}_${c.effectId}`}
                    className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-[#23140E] truncate">{c.title}</div>
                      <div className="text-[10px] text-[#6B4E40] truncate">{c.description}</div>
                    </div>
                    <span className="text-[10px] font-mono font-black bg-white border border-amber-200 px-2 py-0.5 rounded-md text-orange-700 shrink-0">
                      {c.code}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
