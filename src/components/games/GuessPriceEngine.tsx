import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Award,
  Check,
  ChevronLeft,
  ExternalLink,
  Eye,
  ImageOff,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trophy,
  Users,
  User,
} from 'lucide-react';
import {
  GUESS_CATEGORIES,
  GUESS_CATEGORY_MAP,
  GUESS_STORE_MAP,
  GUESS_STORES,
  GuessCategoryId,
  GuessPriceProduct,
  GuessStoreId,
  buildStoreProductUrl,
} from '../../data/guessPriceCatalog';
import { GUESS_PRICE_REAL_SNAPSHOT } from '../../data/guessPriceRealSnapshot';
import { SoundFX } from '../../utils/soundFx';
import { apiFetchJson } from '../../utils/apiClient';

const STORES_CYCLE: GuessStoreId[] = ['amazon', 'noon', 'aliexpress', 'shein', 'haraj'];

function mapSnapshotProducts(
  categoryFilter: GuessCategoryId | 'all',
  storeFilter: GuessStoreId | 'all'
): GuessPriceProduct[] {
  const filtered =
    categoryFilter === 'all'
      ? GUESS_PRICE_REAL_SNAPSHOT
      : GUESS_PRICE_REAL_SNAPSHOT.filter((p) => p.category === categoryFilter);
  const source = filtered.length > 0 ? filtered : GUESS_PRICE_REAL_SNAPSHOT;
  return source.map((p, idx) => {
    const resolvedStore: GuessStoreId =
      storeFilter !== 'all'
        ? storeFilter
        : GUESS_STORE_MAP[p.storeId as GuessStoreId]
          ? (p.storeId as GuessStoreId)
          : STORES_CYCLE[idx % STORES_CYCLE.length];
    const brandName = p.brand || 'منتج أصلي';
    const searchQuery =
      brandName &&
      brandName !== 'منتج أصلي' &&
      brandName !== 'منتج عالمي' &&
      !p.title.toLowerCase().includes(brandName.toLowerCase())
        ? `${brandName} ${p.title}`
        : p.title;
    return {
      id: p.id,
      storeId: resolvedStore,
      categoryId: (GUESS_CATEGORY_MAP[p.category as GuessCategoryId]
        ? p.category
        : 'home') as GuessCategoryId,
      title: p.title,
      modelKey: `${brandName} ${p.title}`.trim().toLowerCase(),
      brand: brandName,
      priceSar: Number(p.priceSar) || 120,
      specs:
        Array.isArray(p.specs) && p.specs.length > 0
          ? p.specs
          : ['منتج متاح عبر المتجر الإلكتروني'],
      condition: p.condition || 'جديد',
      imageUrl: p.image,
      fallbackImageUrl: p.image,
      productUrl: buildStoreProductUrl(resolvedStore, searchQuery),
      cityOrSeller: GUESS_STORE_MAP[resolvedStore].name,
      isLive: true,
    };
  });
}

const USED_IDS_STORAGE_KEY = 'jamr_guess_price_seen_real_v3';
const USED_MODELS_STORAGE_KEY = 'jamr_guess_price_seen_models_real_v3';

type PlayMode = 'teams2' | 'teams3' | 'solo';

interface Participant {
  id: string;
  name: string;
  score: number;
}

const PARTICIPANT_ACCENTS = [
  'border-orange-400 bg-orange-50 text-orange-800',
  'border-teal-400 bg-teal-50 text-teal-800',
  'border-violet-400 bg-violet-50 text-violet-800',
  'border-rose-400 bg-rose-50 text-rose-800',
  'border-amber-400 bg-amber-50 text-amber-900',
  'border-sky-400 bg-sky-50 text-sky-800',
  'border-emerald-400 bg-emerald-50 text-emerald-800',
  'border-fuchsia-400 bg-fuchsia-50 text-fuchsia-800',
  'border-indigo-400 bg-indigo-50 text-indigo-800',
  'border-lime-500 bg-lime-50 text-lime-800',
];

function loadStringSet(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveStringSet(key: string, ids: Set<string>, limit: number) {
  try {
    const arr = Array.from(ids).slice(-limit);
    window.localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // ignore quota errors
  }
}

function formatSar(amount: number): string {
  return `${new Intl.NumberFormat('en-US').format(Math.round(amount))} ر.س`;
}

function normalizeArabicDigits(val: string): string {
  return val
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\d.]/g, '');
}

interface GuessPriceEngineProps {
  onExit: () => void;
}

export const GuessPriceEngine: React.FC<GuessPriceEngineProps> = ({ onExit }) => {
  const [phase, setPhase] = useState<'setup' | 'play' | 'victory'>('setup');

  // Setup choices
  const [storeFilter, setStoreFilter] = useState<GuessStoreId | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<GuessCategoryId | 'all'>('all');
  const [playMode, setPlayMode] = useState<PlayMode>('teams2');
  const [soloCount, setSoloCount] = useState<number>(4);
  const [roundCount, setRoundCount] = useState<number>(8);
  const [namesDraft, setNamesDraft] = useState<string[]>(Array.from({ length: 10 }, () => ''));

  // Active match state
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [deck, setDeck] = useState<GuessPriceProduct[]>([]);
  const [roundIdx, setRoundIdx] = useState<number>(0);
  const [guesses, setGuesses] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<boolean>(false);
  const [roundWinnerPicked, setRoundWinnerPicked] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [imgLoading, setImgLoading] = useState<boolean>(true);
  const [usingFallbackImg, setUsingFallbackImg] = useState<boolean>(false);
  const [liveProducts, setLiveProducts] = useState<GuessPriceProduct[]>(() =>
    mapSnapshotProducts('all', 'all')
  );
  const [liveLoading, setLiveLoading] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string>('');

  const requiredParticipantCount =
    playMode === 'teams2' ? 2 : playMode === 'teams3' ? 3 : soloCount;

  const activeDraftSlice = namesDraft.slice(0, requiredParticipantCount);
  const allNamesFilled = activeDraftSlice.every((n) => n.trim().length > 0);

  // Seed instantly from real verified snapshot, then refresh from live server (never blocks the player!)
  useEffect(() => {
    let cancelled = false;
    const instantSnapshot = mapSnapshotProducts(categoryFilter, storeFilter);
    setLiveProducts(instantSnapshot);
    setLiveError('');
    setLiveLoading(true);
    const catParam = categoryFilter === 'all' ? 'all' : categoryFilter;
    const storeParam = storeFilter === 'all' ? 'all' : storeFilter;
    void apiFetchJson<{
      ok?: boolean;
      products?: Array<{
        id: string;
        title: string;
        brand?: string;
        category: string;
        storeId?: string;
        priceSar: number;
        image?: string;
        directImage?: string;
        productUrl?: string;
        specs?: string[];
        condition?: string;
      }>;
    }>(
      `/api/guess-price/live?category=${encodeURIComponent(catParam)}&store=${encodeURIComponent(storeParam)}&limit=200`
    ).then((res) => {
      if (cancelled) return;
      setLiveLoading(false);
      if (!res.ok || !res.data?.ok || !Array.isArray(res.data.products)) {
        // Keep instant verified snapshot silently so the player can always play!
        return;
      }
      const normalized: GuessPriceProduct[] = res.data.products
        .filter((p) => (typeof p.image === 'string' && p.image.length > 0) || (typeof p.directImage === 'string' && p.directImage.length > 0))
        .map((p, idx) => {
          const resolvedStore: GuessStoreId =
            storeFilter !== 'all'
              ? storeFilter
              : p.storeId && GUESS_STORE_MAP[p.storeId as GuessStoreId]
                ? (p.storeId as GuessStoreId)
                : STORES_CYCLE[idx % STORES_CYCLE.length];
          const brandName = p.brand || 'منتج أصلي';
          const searchQuery =
            brandName &&
            brandName !== 'منتج أصلي' &&
            brandName !== 'منتج عالمي' &&
            !p.title.toLowerCase().includes(brandName.toLowerCase())
              ? `${brandName} ${p.title}`
              : p.title;
          const directUrl = p.directImage && p.directImage.startsWith('https://')
            ? p.directImage
            : p.image && p.image.startsWith('https://')
              ? p.image
              : undefined;
          return {
            id: p.id,
            storeId: resolvedStore,
            categoryId: (GUESS_CATEGORY_MAP[p.category as GuessCategoryId]
              ? p.category
              : 'home') as GuessCategoryId,
            title: p.title,
            modelKey: `${brandName} ${p.title}`.trim().toLowerCase(),
            brand: brandName,
            priceSar: Number(p.priceSar) || 120,
            specs:
              Array.isArray(p.specs) && p.specs.length > 0
                ? p.specs
                : ['منتج متاح عبر المتجر الإلكتروني'],
            condition: p.condition || 'جديد',
            imageUrl: directUrl || p.image,
            fallbackImageUrl: directUrl,
            productUrl: p.productUrl || buildStoreProductUrl(resolvedStore, searchQuery),
            cityOrSeller: GUESS_STORE_MAP[resolvedStore].name,
            isLive: true,
          };
        });
      if (normalized.length > 0) {
        setLiveProducts(normalized);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [categoryFilter, storeFilter]);

  const currentProduct = deck[roundIdx] || null;
  const currentStore = currentProduct ? GUESS_STORE_MAP[currentProduct.storeId] : null;
  const currentCategory = currentProduct ? GUESS_CATEGORY_MAP[currentProduct.categoryId] : null;

  useEffect(() => {
    setImgFailed(false);
    setImgLoading(true);
    setUsingFallbackImg(false);
    // Preload next product's real image so switching rounds feels instant
    const nextImg = deck[roundIdx + 1]?.imageUrl;
    if (nextImg) {
      const preload = new Image();
      preload.src = nextImg;
    }
  }, [currentProduct?.id, deck, roundIdx]);

  const canStart = allNamesFilled && liveProducts.length > 0;

  const startGame = () => {
    if (!canStart) return;
    SoundFX.playTileSelect();

    const list: Participant[] = activeDraftSlice.map((name, i) => ({
      id: `p_${i}`,
      name: name.trim(),
      score: 0,
    }));

    const seenIds = loadStringSet(USED_IDS_STORAGE_KEY);
    const seenModels = loadStringSet(USED_MODELS_STORAGE_KEY);

    // Shuffle real-photo products and prefer unseen items first — zero duplicates, zero wrong images
    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const fresh = shuffle(
      liveProducts.filter((p) => !seenIds.has(p.id) && !seenModels.has(p.modelKey))
    );
    const remainder = shuffle(
      liveProducts.filter((p) => seenIds.has(p.id) || seenModels.has(p.modelKey))
    );

    const chosen: GuessPriceProduct[] = [];
    const usedIds = new Set<string>();
    const targetRounds = Math.min(roundCount, liveProducts.length);

    for (const item of [...fresh, ...remainder]) {
      if (chosen.length >= targetRounds) break;
      if (usedIds.has(item.id)) continue;
      usedIds.add(item.id);
      chosen.push(item);
    }

    chosen.forEach((item) => {
      seenIds.add(item.id);
      seenModels.add(item.modelKey);
    });
    saveStringSet(USED_IDS_STORAGE_KEY, seenIds, 500);
    saveStringSet(USED_MODELS_STORAGE_KEY, seenModels, 300);

    setParticipants(list);
    setDeck(chosen);
    setRoundIdx(0);
    setGuesses({});
    setRevealed(false);
    setRoundWinnerPicked(null);
    setPhase('play');
  };

  // Compute closest guesser when revealed
  const closestInfo = useMemo(() => {
    if (!currentProduct || !revealed) return null;
    const valid = participants
      .map((p) => {
        const num = Number(normalizeArabicDigits(guesses[p.id] || ''));
        if (!Number.isFinite(num) || num <= 0) return null;
        return { id: p.id, name: p.name, guess: num, diff: Math.abs(num - currentProduct.priceSar) };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (valid.length === 0) return null;
    valid.sort((a, b) => a.diff - b.diff);
    return {
      bestDiff: valid[0].diff,
      winnerIds: valid.filter((v) => v.diff === valid[0].diff).map((v) => v.id),
      details: valid,
    };
  }, [currentProduct, revealed, participants, guesses]);

  const handleRevealPrice = () => {
    if (!currentProduct || revealed) return;
    SoundFX.playWin();
    confetti({ particleCount: 70, spread: 70, origin: { y: 0.55 } });
    setRevealed(true);
  };

  const awardRoundPoint = (participantId: string | 'none') => {
    if (roundWinnerPicked !== null) return;
    if (participantId === 'none') {
      SoundFX.playWrong();
      setRoundWinnerPicked('none');
      return;
    }
    SoundFX.playCorrect();
    confetti({ particleCount: 55, spread: 65, origin: { y: 0.65 } });
    setParticipants((prev) =>
      prev.map((p) => (p.id === participantId ? { ...p, score: p.score + 1 } : p))
    );
    setRoundWinnerPicked(participantId);
  };

  const adjustScoreManual = (participantId: string, delta: number) => {
    SoundFX.playClick();
    setParticipants((prev) =>
      prev.map((p) => (p.id === participantId ? { ...p, score: p.score + delta } : p))
    );
  };

  const goNextRound = () => {
    SoundFX.playClick();
    if (roundIdx + 1 >= deck.length) {
      SoundFX.playVictory();
      void confetti({ particleCount: 120, spread: 90, origin: { y: 0.55 } });
      setPhase('victory');
      return;
    }
    setRoundIdx((i) => i + 1);
    setGuesses({});
    setRevealed(false);
    setRoundWinnerPicked(null);
  };

  const rankedParticipants = useMemo(
    () => [...participants].sort((a, b) => b.score - a.score),
    [participants]
  );

  const topScore = rankedParticipants[0]?.score ?? 0;
  const tiedWinners = rankedParticipants.filter((p) => p.score === topScore);

  const resolvedProductUrl = currentProduct
    ? currentProduct.productUrl ||
      buildStoreProductUrl(currentProduct.storeId, currentProduct.title)
    : undefined;

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border-2 border-amber-200 px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              SoundFX.playClick();
              onExit();
            }}
            className="p-2 rounded-xl bg-[#FFF8EE] hover:bg-amber-100 border border-amber-200 text-[#23140E] cursor-pointer"
            title="العودة للرئيسية"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg sm:text-2xl font-black text-[#23140E]">خمّن السعر</h1>
            <p className="text-[11px] sm:text-xs font-bold text-[#6B4E40]">
              اعرف سعر المنتج من مواصفاته وصورته واختر الأقرب للإجابة
            </p>
          </div>
        </div>
        {phase === 'play' && (
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-orange-800 text-xs font-black tabular-nums">
              الجولة {roundIdx + 1} / {deck.length}
            </span>
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setPhase('setup');
              }}
              className="px-3 py-1.5 rounded-xl bg-[#FFF8EE] hover:bg-amber-100 border border-amber-200 text-[#23140E] text-xs font-black cursor-pointer"
            >
              إعدادات
            </button>
          </div>
        )}
      </div>

      {/* SETUP PHASE */}
      {phase === 'setup' && (
        <div className="space-y-5">
          {/* STEP 1: Store Picker (5 stores + All) */}
          <div className="rounded-3xl bg-white border-2 border-amber-200 p-4 sm:p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#23140E]">
                <span className="w-6 h-6 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <Store className="w-4 h-4 text-orange-500" />
                <span>اختر المتجر</span>
              </div>
              <span className="text-[11px] font-bold text-[#6B4E40]">
                {storeFilter === 'all' ? 'الكل' : GUESS_STORE_MAP[storeFilter].name}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setStoreFilter('all');
                }}
                className={`relative p-3 rounded-2xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[96px] gap-1.5 ${
                  storeFilter === 'all'
                    ? 'bg-amber-50 border-orange-500 ring-2 ring-orange-200 shadow-md'
                    : 'bg-[#FFFBF5] hover:bg-amber-50/70 text-[#23140E] border-amber-200'
                }`}
              >
                {storeFilter === 'all' && (
                  <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-xs">
                    <Check className="w-3 h-3" />
                  </span>
                )}
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-xs">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="text-xs font-black text-[#23140E]">كل المتاجر</div>
              </button>
              {GUESS_STORES.map((s) => {
                const selected = storeFilter === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      setStoreFilter(s.id);
                    }}
                    className={`relative p-3 rounded-2xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[96px] gap-2 ${
                      selected
                        ? 'bg-amber-50 border-orange-500 ring-2 ring-orange-200 shadow-md'
                        : 'bg-[#FFFBF5] hover:bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    {selected && (
                      <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-xs">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                    {s.logoSrc ? (
                      <div className="h-10 w-full flex items-center justify-center px-1">
                        <img
                          src={s.logoSrc}
                          alt={s.name}
                          className="max-h-9 max-w-[110px] w-auto h-auto object-contain"
                        />
                      </div>
                    ) : (
                      <div className={`h-9 px-3 rounded-xl inline-flex items-center justify-center text-xs font-black shadow-xs ${s.badgeClass}`}>
                        {s.shortName}
                      </div>
                    )}
                    <div className={`text-[11px] font-black truncate max-w-full ${selected ? 'text-orange-700' : 'text-[#5A3E32]'}`}>
                      {s.shortName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: Category / Type Picker (10 categories + All) */}
          <div className="rounded-3xl bg-white border-2 border-amber-200 p-4 sm:p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#23140E]">
                <span className="w-6 h-6 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                  2
                </span>
                <Tag className="w-4 h-4 text-orange-500" />
                <span>اختر النوع / الموضوع</span>
              </div>
              <span className="text-[11px] font-bold text-[#6B4E40]">
                {categoryFilter === 'all' ? 'الكل' : GUESS_CATEGORY_MAP[categoryFilter].shortName}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setCategoryFilter('all');
                }}
                className={`relative rounded-2xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center min-h-[112px] gap-2 p-3 ${
                  categoryFilter === 'all'
                    ? 'bg-amber-50 border-orange-500 ring-2 ring-orange-200 shadow-md'
                    : 'bg-[#FFFBF5] hover:bg-amber-50/70 text-[#23140E] border-amber-200'
                }`}
              >
                {categoryFilter === 'all' && (
                  <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-xs">
                    <Check className="w-3 h-3" />
                  </span>
                )}
                <div className="w-11 h-11 rounded-2xl bg-[#23140E] text-amber-300 flex items-center justify-center shadow-xs">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <span className="text-xs font-black text-[#23140E]">كل المواضيع</span>
              </button>
              {GUESS_CATEGORIES.map((cat) => {
                const selected = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      setCategoryFilter(cat.id);
                    }}
                    className={`relative rounded-2xl border-2 overflow-hidden transition-all cursor-pointer flex flex-col min-h-[112px] ${
                      selected
                        ? 'bg-amber-50 border-orange-500 ring-2 ring-orange-200 shadow-md scale-[1.02]'
                        : 'bg-[#FFFBF5] border-amber-200 hover:border-orange-400 hover:bg-amber-50/60'
                    }`}
                  >
                    {selected && (
                      <span className="absolute top-2 left-2 z-10 w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-xs">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                    <div className="flex-1 w-full flex items-center justify-center p-2.5 h-[80px]">
                      <img
                        src={cat.iconSrc}
                        alt={cat.name}
                        className="max-h-[64px] max-w-full w-auto h-auto object-contain drop-shadow-xs"
                      />
                    </div>
                    <div
                      className={`px-2 py-1.5 text-[11px] font-black truncate text-center ${
                        selected ? 'bg-orange-500 text-white' : 'text-[#23140E]'
                      }`}
                    >
                      {cat.shortName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 3 Header */}
          <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#23140E] px-1 pt-1">
            <span className="w-6 h-6 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center shrink-0">
              3
            </span>
            <span>نظام اللعب والجولات والأسماء</span>
          </div>

          {/* Mode + Rounds */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-3xl bg-white border-2 border-amber-200 p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#23140E]">
                <Users className="w-4 h-4 text-orange-500" />
                <span>نظام اللعب</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'teams2' as PlayMode, label: 'فريقان' },
                  { id: 'teams3' as PlayMode, label: '3 فرق' },
                  { id: 'solo' as PlayMode, label: 'كل شخص لحاله' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      setPlayMode(m.id);
                    }}
                    className={`py-2.5 px-2 rounded-xl border-2 text-xs font-black cursor-pointer transition-all ${
                      playMode === m.id
                        ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                        : 'bg-[#FFF8EE] text-[#23140E] border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {playMode === 'solo' && (
                <div className="flex items-center justify-between pt-2 border-t border-amber-100">
                  <span className="text-xs font-bold text-[#5A3E32]">عدد اللاعبين</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSoloCount((c) => Math.max(2, c - 1))}
                      className="w-8 h-8 rounded-lg bg-[#FFF8EE] border border-amber-200 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center font-black tabular-nums text-sm">{soloCount}</span>
                    <button
                      type="button"
                      onClick={() => setSoloCount((c) => Math.min(10, c + 1))}
                      className="w-8 h-8 rounded-lg bg-[#FFF8EE] border border-amber-200 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white border-2 border-amber-200 p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#23140E]">
                <ShoppingBag className="w-4 h-4 text-orange-500" />
                <span>عدد الجولات</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[5, 8, 10, 15].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      setRoundCount(cnt);
                    }}
                    className={`py-2.5 rounded-xl border-2 text-sm font-black tabular-nums cursor-pointer transition-all ${
                      roundCount === cnt
                        ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                        : 'bg-[#FFF8EE] text-[#23140E] border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
              <p className="text-[11px] font-bold text-[#6B4E40]">
                يظهر كل منتج مع مواصفاته الكاملة وصورته دون السعر، ثم تكشف السعر الحقيقي بضغطة زر.
              </p>
            </div>
          </div>

          {/* Mandatory Participant Names */}
          <div className="rounded-3xl bg-white border-2 border-amber-200 p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#23140E]">
              {playMode === 'solo' ? (
                <User className="w-4 h-4 text-orange-500" />
              ) : (
                <Users className="w-4 h-4 text-orange-500" />
              )}
              <span>
                {playMode === 'solo' ? 'أسماء اللاعبين (مطلوبة قبل البدء)' : 'أسماء الفرق (مطلوبة قبل البدء)'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeDraftSlice.map((val, idx) => (
                <div key={idx} className="space-y-1">
                  <label className="text-[11px] font-bold text-[#6B4E40]">
                    {playMode === 'solo' ? `اللاعب ${idx + 1}` : `الفريق ${idx + 1}`}
                  </label>
                  <input
                    type="text"
                    maxLength={22}
                    value={val}
                    onChange={(e) => {
                      const next = [...namesDraft];
                      next[idx] = e.target.value;
                      setNamesDraft(next);
                    }}
                    placeholder={playMode === 'solo' ? `اكتب اسم اللاعب ${idx + 1}...` : `اكتب اسم الفريق ${idx + 1}...`}
                    className={`w-full rounded-xl bg-[#FFFBF5] border-2 px-3.5 py-2.5 text-sm font-black text-[#23140E] focus:outline-none ${
                      val.trim() ? 'border-emerald-500' : 'border-rose-300 focus:border-orange-500'
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>

          {liveError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-bold text-rose-700 text-center">
              {liveError}
            </div>
          )}

          <button
            type="button"
            disabled={!canStart}
            onClick={startGame}
            className={`w-full py-4 rounded-2xl font-black text-base sm:text-lg shadow-lg transition-all inline-flex items-center justify-center gap-2 ${
              canStart
                ? 'bg-gradient-to-l from-orange-500 via-red-500 to-amber-500 text-white cursor-pointer hover:opacity-95'
                : 'bg-slate-200 text-slate-600 border-2 border-rose-300 cursor-not-allowed'
            }`}
          >
            {liveLoading && liveProducts.length === 0 && <Loader2 className="w-5 h-5 animate-spin" />}
            <span>
              {!allNamesFilled
                ? playMode === 'solo'
                  ? 'أدخل أسماء جميع اللاعبين أولاً'
                  : 'أدخل أسماء جميع الفرق أولاً'
                : 'ابدأ تحدي خمّن السعر'}
            </span>
          </button>
        </div>
      )}

      {/* PLAY PHASE */}
      {phase === 'play' && currentProduct && currentStore && currentCategory && (
        <div className="space-y-5">
          {/* Product Showcase Card */}
          <div className="rounded-3xl bg-white border-2 border-amber-300 shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
            {/* Image Column — strictly real matching product image */}
            <div className="md:col-span-6 bg-[#FFF8EE] p-4 sm:p-6 flex items-center justify-center relative min-h-[290px]">
              {currentProduct.imageUrl && !imgFailed ? (
                <>
                  {imgLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FFF8EE]">
                      <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                      <span className="text-xs font-bold text-[#6B4E40]">جارٍ تحميل صورة المنتج...</span>
                    </div>
                  )}
                  <img
                    src={
                      usingFallbackImg && currentProduct.fallbackImageUrl
                        ? currentProduct.fallbackImageUrl
                        : currentProduct.imageUrl
                    }
                    alt={currentProduct.title}
                    referrerPolicy="no-referrer"
                    onLoad={() => setImgLoading(false)}
                    onError={() => {
                      if (
                        !usingFallbackImg &&
                        currentProduct.fallbackImageUrl &&
                        currentProduct.fallbackImageUrl !== currentProduct.imageUrl
                      ) {
                        setUsingFallbackImg(true);
                        return;
                      }
                      setImgLoading(false);
                      setImgFailed(true);
                    }}
                    className={`max-h-[340px] w-full object-contain rounded-2xl drop-shadow-sm transition-opacity duration-200 ${
                      imgLoading ? 'opacity-0' : 'opacity-100'
                    }`}
                  />
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-center px-6 py-8 rounded-2xl border-2 border-dashed border-amber-300 bg-[#FFFBF5]">
                  <ImageOff className="w-10 h-10 text-amber-500" />
                  <div className="text-sm font-black text-[#23140E]">تعذّر تحميل صورة هذا المنتج</div>
                  <div className="text-xs font-bold text-[#6B4E40]">
                    يمكنك معاينة المنتج مباشرة من الرابط بجانب المواصفات
                  </div>
                </div>
              )}
              {currentStore.logoSrc ? (
                <div className="absolute top-4 right-4 px-3 py-1.5 rounded-full bg-[#FFFBF5]/95 backdrop-blur border border-amber-200 shadow-sm flex items-center justify-center">
                  <img
                    src={currentStore.logoSrc}
                    alt={currentStore.name}
                    className="h-5 w-auto max-w-[96px] object-contain"
                  />
                </div>
              ) : (
                <span
                  className={`absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-black shadow ${currentStore.badgeClass}`}
                >
                  {currentStore.name}
                </span>
              )}
              <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-amber-200 text-[#23140E] text-[11px] font-black shadow-xs">
                <img src={currentCategory.iconSrc} alt="" className="w-4 h-4 object-contain" />
                <span>{currentCategory.shortName}</span>
              </span>
            </div>

            {/* Info & Reveal Column */}
            <div className="md:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-orange-800 text-[11px] font-black">
                      {currentProduct.condition}
                    </span>
                    {currentProduct.cityOrSeller && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#FFF8EE] border border-amber-200 text-[#5A3E32] text-[11px] font-bold">
                        {currentProduct.cityOrSeller}
                      </span>
                    )}
                  </div>
                  {resolvedProductUrl && !revealed && (
                    <a
                      href={resolvedProductUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFBF5] hover:bg-amber-50 border border-amber-300 text-[#5A3E32] text-[11px] font-black transition-colors"
                      title="قد يظهر السعر عند فتح رابط المتجر"
                    >
                      <ExternalLink className="w-3 h-3 text-orange-500" />
                      <span>رابط المنتج</span>
                    </a>
                  )}
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-[#23140E] leading-snug" dir="auto">
                  {currentProduct.title}
                </h2>

                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-black text-orange-700">المواصفات:</div>
                  <ul className="space-y-1.5">
                    {currentProduct.specs.map((sp, i) => (
                      <li
                        key={i}
                        className="rounded-xl bg-[#FFFBF5] border border-amber-100 px-3 py-2 text-xs sm:text-sm font-bold text-[#4A3240] flex items-start gap-2"
                      >
                        <Check className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                        <span dir="auto">{sp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Price Box / Reveal Trigger */}
              {!revealed ? (
                <div className="pt-2 space-y-2.5">
                  <div className="rounded-2xl bg-[#FFF3DF] border-2 border-dashed border-amber-400 p-4 text-center">
                    <div className="text-xs font-bold text-[#7C5D4F]">السعر مخفي حالياً</div>
                    <div className="text-2xl sm:text-3xl font-black text-orange-600 tracking-widest mt-0.5">
                      ؟؟؟ ر.س
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRevealPrice}
                    className="w-full py-4 rounded-2xl bg-gradient-to-l from-orange-500 via-red-500 to-amber-500 text-white font-black text-base sm:text-lg shadow-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Eye className="w-5 h-5" />
                    <span>اكشف السعر</span>
                  </button>
                </div>
              ) : (
                <div className="pt-2 space-y-3">
                  <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-500 p-4 text-center shadow-sm">
                    <div className="text-xs font-black text-emerald-700">السعر الحقيقي</div>
                    <div className="text-3xl sm:text-4xl font-black text-[#052E16] tabular-nums mt-1">
                      {formatSar(currentProduct.priceSar)}
                    </div>
                    {closestInfo && (
                      <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-black">
                        <Award className="w-3.5 h-3.5" />
                        <span>
                          الأقرب:{' '}
                          {closestInfo.winnerIds
                            .map((id) => participants.find((p) => p.id === id)?.name)
                            .filter(Boolean)
                            .join(' و ')}
                          {' '}(فارق {formatSar(closestInfo.bestDiff)})
                        </span>
                      </div>
                    )}
                  </div>
                  {resolvedProductUrl && (
                    <a
                      href={resolvedProductUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3 px-4 rounded-2xl bg-[#FFFBF5] hover:bg-amber-50 border-2 border-amber-300 text-[#23140E] font-black text-sm inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4 text-orange-500" />
                      <span>عرض المنتج في {currentStore.shortName}</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Optional Guesses Panel (Before Reveal) or Pick Winner Panel (After Reveal) */}
          <div className="rounded-3xl bg-white border-2 border-amber-200 p-4 sm:p-5 shadow-sm space-y-4">
            <h3 className="text-sm sm:text-base font-black text-[#23140E]">
              {!revealed
                ? 'توقعات الفرق / اللاعبين (اختياري قبل الكشف)'
                : 'اختر الفائز بهذه الجولة'}
            </h3>

            {!revealed ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {participants.map((p, idx) => (
                  <div
                    key={p.id}
                    className={`rounded-2xl border-2 p-3 space-y-2 ${PARTICIPANT_ACCENTS[idx % PARTICIPANT_ACCENTS.length]}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-sm truncate">{p.name}</span>
                      <span className="text-xs font-black tabular-nums bg-white/80 px-2 py-0.5 rounded-lg">
                        {p.score} نقطة
                      </span>
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={guesses[p.id] || ''}
                      onChange={(e) =>
                        setGuesses((prev) => ({
                          ...prev,
                          [p.id]: e.target.value,
                        }))
                      }
                      placeholder="التوقع بالريال..."
                      className="w-full rounded-xl bg-white border border-amber-300 px-3 py-2 text-sm font-black text-[#23140E] tabular-nums focus:outline-none focus:border-orange-500"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {participants.map((p, idx) => {
                    const isClosest = closestInfo?.winnerIds.includes(p.id);
                    const isPickedWinner = roundWinnerPicked === p.id;
                    const guessInfo = closestInfo?.details.find((d) => d.id === p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={roundWinnerPicked !== null}
                        onClick={() => awardRoundPoint(p.id)}
                        className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer disabled:cursor-default ${
                          isPickedWinner
                            ? 'bg-emerald-500 text-white border-emerald-600 shadow-md'
                            : isClosest
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 hover:bg-emerald-100'
                              : `${PARTICIPANT_ACCENTS[idx % PARTICIPANT_ACCENTS.length]} hover:opacity-90`
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-sm truncate">{p.name}</span>
                          {isPickedWinner ? (
                            <span className="text-xs font-black bg-white/25 px-2 py-0.5 rounded-lg">
                              +1 فاز
                            </span>
                          ) : isClosest ? (
                            <span className="text-[11px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-lg">
                              الأقرب
                            </span>
                          ) : null}
                        </div>
                        {guessInfo && (
                          <div className={`text-xs font-bold mt-1 tabular-nums ${isPickedWinner ? 'text-emerald-50' : 'opacity-80'}`}>
                            التوقع: {formatSar(guessInfo.guess)} (فارق {formatSar(guessInfo.diff)})
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    disabled={roundWinnerPicked !== null}
                    onClick={() => awardRoundPoint('none')}
                    className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-black cursor-pointer disabled:opacity-45"
                  >
                    لا أحد / تعادل
                  </button>

                  <button
                    type="button"
                    onClick={goNextRound}
                    className="px-6 py-3 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 text-white font-black text-sm inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span>{roundIdx + 1 >= deck.length ? 'عرض النتائج النهائية' : 'المنتج التالي'}</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Scoreboard with Manual +/- Adjustments */}
          <div className="rounded-2xl bg-white border-2 border-amber-200 p-3.5 shadow-sm flex flex-wrap items-center justify-center sm:justify-between gap-2.5">
            {participants.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${PARTICIPANT_ACCENTS[idx % PARTICIPANT_ACCENTS.length]}`}
              >
                <span className="font-black text-xs max-w-[110px] truncate">{p.name}</span>
                <button
                  type="button"
                  onClick={() => adjustScoreManual(p.id, -1)}
                  className="w-6 h-6 rounded-lg bg-white border border-amber-200 text-rose-600 flex items-center justify-center cursor-pointer"
                  title="خصم نقطة"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-black text-sm tabular-nums min-w-[20px] text-center">
                  {p.score}
                </span>
                <button
                  type="button"
                  onClick={() => adjustScoreManual(p.id, 1)}
                  className="w-6 h-6 rounded-lg bg-white border border-amber-200 text-emerald-700 flex items-center justify-center cursor-pointer"
                  title="إضافة نقطة"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VICTORY PODIUM */}
      {phase === 'victory' && (
        <div className="max-w-2xl mx-auto rounded-3xl bg-white border-2 border-amber-300 p-6 sm:p-8 text-center space-y-6 shadow-xl">
          <Trophy className="w-16 h-16 text-amber-500 mx-auto" />
          <h2 className="text-2xl sm:text-3xl font-black text-[#23140E]">
            {tiedWinners.length > 1
              ? `تعادل في الصدارة: ${tiedWinners.map((w) => w.name).join(' و ')}`
              : `الفائز: ${rankedParticipants[0]?.name}`}
          </h2>

          <div className="space-y-2.5">
            {rankedParticipants.map((p, idx) => (
              <div
                key={p.id}
                className={`p-4 rounded-2xl border-2 flex items-center justify-between gap-3 ${
                  idx === 0
                    ? 'bg-amber-50 border-amber-400'
                    : 'bg-[#FFFBF5] border-amber-200'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-orange-500 text-white text-xs font-black flex items-center justify-center tabular-nums shrink-0">
                    {idx + 1}
                  </span>
                  <span className="font-black text-base text-[#23140E] truncate">{p.name}</span>
                </div>
                <span className="text-2xl font-black text-orange-600 tabular-nums shrink-0">
                  {p.score} نقطة
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={startGame}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-l from-orange-500 to-amber-500 text-white font-black text-sm inline-flex items-center gap-2 cursor-pointer shadow-md"
            >
              <RotateCcw className="w-4 h-4" />
              <span>جولة جديدة بنفس الإعدادات</span>
            </button>
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setPhase('setup');
              }}
              className="px-6 py-3.5 rounded-2xl bg-[#FFF8EE] hover:bg-amber-100 border border-amber-200 text-[#23140E] font-black text-sm cursor-pointer"
            >
              تغيير المتجر أو الموضوع
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
