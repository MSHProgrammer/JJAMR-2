import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Check,
  Flame,
  Lightbulb,
  Lock,
  Minus,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { Question, Section, Topic } from '../../types/jamr';
import { SoundFX } from '../../utils/soundFx';
import { CharacterAvatar } from '../CharacterAvatar';
import { useCharacterReaction } from '../../context/CharacterReactionContext';

interface JamrainEngineProps {
  playerAvatar?: string;
  sections: Section[];
  topics: Topic[];
  questions: Question[];
  onQuestionsAdded?: (added: Question[]) => void;
  onExit: () => void;
}

interface LifelinesState {
  friend: boolean; // +30s
  twoAnswers: boolean; // 2 attempts
  pit: boolean; // double & deduct
}

type DifficultyMode = 'normal' | 'legendary';

const USED_QUESTIONS_STORAGE_KEY = 'jamr_jamrain_used_qids_v1';
const PLAY_COUNT_STORAGE_KEY = 'jamr_jamrain_play_count_v1';

function loadUsedQuestionHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(USED_QUESTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveUsedQuestionHistory(ids: string[]) {
  try {
    window.localStorage.setItem(USED_QUESTIONS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore quota errors
  }
}

function loadSavedPlayCount(): number {
  try {
    const raw = window.localStorage.getItem(PLAY_COUNT_STORAGE_KEY);
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 && n <= 8 ? n : 0;
  } catch {
    return 0;
  }
}

function savePlayCount(val: number) {
  try {
    window.localStorage.setItem(PLAY_COUNT_STORAGE_KEY, String(val));
  } catch {
    // ignore storage errors
  }
}

function getHintCost(points: 200 | 400 | 600): number {
  if (points === 200) return 50;
  if (points === 400) return 150;
  return 250;
}

const JamrainIllustration: React.FC<{ topic: Topic }> = ({ topic }) => {
  const customImg = topic.customImage || topic.coverImage;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [customImg]);

  if (customImg && !imgError) {
    const isTransparentLogo = customImg.endsWith('.png') && customImg.includes('/assets/jamrain/');
    const isFootballLegends = topic.id === 'top_football_legends';
    return (
      <div
        className={`relative w-full h-full overflow-hidden ${
          isTransparentLogo
            ? `bg-gradient-to-br from-[#FFF9EE] via-white to-[#FFF3DF] flex items-center justify-center ${
                isFootballLegends ? 'p-0' : 'p-1.5 sm:p-2'
              }`
            : 'bg-[#FFF3DF]'
        }`}
      >
        <img
          src={customImg}
          alt={topic.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`w-full h-full transition-transform duration-300 ${
            isFootballLegends
              ? 'object-contain scale-[1.38] sm:scale-[1.48] group-hover:scale-[1.52] drop-shadow-xs'
              : isTransparentLogo
                ? 'object-contain group-hover:scale-105 drop-shadow-xs'
                : 'object-cover object-center group-hover:scale-105'
          }`}
        />
      </div>
    );
  }
  return (
    <div className="relative w-full h-full flex items-center justify-center bg-[#FFF3DF] overflow-hidden select-none">
      <svg viewBox="0 0 200 130" className="absolute inset-0 w-full h-full opacity-55" aria-hidden="true">
        <circle cx="100" cy="65" r="46" fill="#ffffff" />
        <path
          d="M100 5 L108 35 M100 125 L92 95 M20 65 L52 65 M180 65 L148 65 M40 20 L65 42 M160 110 L135 88 M160 20 L135 42 M40 110 L65 88"
          stroke="#FDBA74"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
      <span className="relative z-10 text-3xl sm:text-5xl drop-shadow-sm">
        {topic.icon || '🔥'}
      </span>
    </div>
  );
};

export const JamrainEngine: React.FC<JamrainEngineProps> = ({
  playerAvatar,
  sections,
  topics,
  questions,
  onExit,
}) => {
  const { mood, bubbleText, reactionKey, triggerReaction } = useCharacterReaction();
  const [phase, setPhase] = useState<'pick_topics' | 'board' | 'victory'>('pick_topics');

  // Teams (must be named explicitly by user before playing)
  const [team1Name, setTeam1Name] = useState('');
  const [team2Name, setTeam2Name] = useState('');
  const [editingTeam, setEditingTeam] = useState<1 | 2 | null>(null);
  const [editingScoreTeam, setEditingScoreTeam] = useState<1 | 2 | null>(null);
  const [scoreDraft, setScoreDraft] = useState('');
  const [team1Score, setTeam1Score] = useState(0);
  const [team2Score, setTeam2Score] = useState(0);
  const [activeTurn, setActiveTurn] = useState<1 | 2>(1);

  // Lifelines
  const [t1Lifelines, setT1Lifelines] = useState<LifelinesState>({ friend: true, twoAnswers: true, pit: true });
  const [t2Lifelines, setT2Lifelines] = useState<LifelinesState>({ friend: true, twoAnswers: true, pit: true });

  // Difficulty & Play-count offset
  const [difficultyMode, setDifficultyMode] = useState<DifficultyMode>('normal');
  const [playCountOffset, setPlayCountOffset] = useState<number>(() => loadSavedPlayCount());
  const [showQuestionsOffsetModal, setShowQuestionsOffsetModal] = useState(false);

  // Topic picking (3 slots Team 1 + 3 slots Team 2)
  const [team1Slots, setTeam1Slots] = useState<Array<Topic | null>>([null, null, null]);
  const [team2Slots, setTeam2Slots] = useState<Array<Topic | null>>([null, null, null]);
  const [activeSlotPtr, setActiveSlotPtr] = useState<{ team: 1 | 2; index: number }>({ team: 1, index: 0 });
  const [stagedTopic, setStagedTopic] = useState<Topic | null>(null);
  const [catFilter, setCatFilter] = useState('الكل');
  const [searchQuery, setSearchQuery] = useState('');

  // Board state: keyed by board slot (`slot_${slotIdx}_${points}_${side}`) so swapping a topic deducts played slots on the new topic
  const [usedTiles, setUsedTiles] = useState<Record<string, 1 | 2 | 'none'>>({});
  const [usedQuestionHistory, setUsedQuestionHistory] = useState<string[]>(() => loadUsedQuestionHistory());
  const [activeTile, setActiveTile] = useState<{
    tileKey: string;
    slotIdx: number;
    topic: Topic;
    points: 200 | 400 | 600;
    question: Question;
  } | null>(null);
  const [modalStep, setModalStep] = useState<'question' | 'answer' | 'decide'>('question');
  const [timer, setTimer] = useState(60);
  const [showHint, setShowHint] = useState(false);
  const [hintDeductionNotice, setHintDeductionNotice] = useState<string | null>(null);
  const [pitActive, setPitActive] = useState(false);
  const [twoAnswersActive, setTwoAnswersActive] = useState(false);

  const allQuestions = useMemo(() => {
    const seen = new Set<string>();
    const combined: Question[] = [];
    for (const q of questions) {
      if (q && q.id && !seen.has(q.id)) {
        seen.add(q.id);
        combined.push(q);
      }
    }
    return combined;
  }, [questions]);

  const selectedIds = useMemo(() => {
    const ids = new Set<string>();
    team1Slots.forEach((t) => t && ids.add(t.id));
    team2Slots.forEach((t) => t && ids.add(t.id));
    return ids;
  }, [team1Slots, team2Slots]);

  const allSixPicked = team1Slots.every(Boolean) && team2Slots.every(Boolean);
  const bothTeamNamesReady = team1Name.trim().length > 0 && team2Name.trim().length > 0;
  const isGameInProgress = phase === 'board' || Object.keys(usedTiles).length > 0;
  const sixSlots = useMemo(
    () =>
      [...team1Slots, ...team2Slots].map((topic, slotIdx) => ({
        slotIdx,
        topic,
      })),
    [team1Slots, team2Slots]
  );

  const filteredTopics = useMemo(() => {
    return topics.filter((t) => {
      const catOk = catFilter === 'الكل' || t.category === catFilter;
      const qOk =
        !searchQuery.trim() ||
        t.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        t.category.toLowerCase().includes(searchQuery.trim().toLowerCase());
      return catOk && qOk;
    });
  }, [topics, catFilter, searchQuery]);

  // Persist used question history across games
  useEffect(() => {
    saveUsedQuestionHistory(usedQuestionHistory);
  }, [usedQuestionHistory]);

  // Persist play-count question offset
  useEffect(() => {
    savePlayCount(playCountOffset);
  }, [playCountOffset]);

  // Countdown inside Question Overlay
  useEffect(() => {
    if (!activeTile || modalStep !== 'question') return;
    const id = window.setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        if (prev <= 5) SoundFX.playTick(true);
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [activeTile, modalStep]);

  // Check if all 36 tiles used
  useEffect(() => {
    if (phase === 'board' && Object.keys(usedTiles).length >= 36) {
      SoundFX.playVictory();
      void confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 } });
      triggerReaction('win', 'أبطال جَمْرَيْن! 🏆', 3600);
      setPhase('victory');
    }
  }, [usedTiles, phase, triggerReaction]);

  const confirmStagedTopic = (topicToLock?: Topic) => {
    const chosen = topicToLock || stagedTopic;
    if (!chosen || selectedIds.has(chosen.id)) return;
    SoundFX.playCorrect();

    if (activeSlotPtr.team === 1) {
      const next = [...team1Slots];
      next[activeSlotPtr.index] = chosen;
      setTeam1Slots(next);
      if (activeSlotPtr.index < 2) {
        setActiveSlotPtr({ team: 1, index: activeSlotPtr.index + 1 });
      } else {
        setActiveSlotPtr({ team: 2, index: 0 });
      }
    } else {
      const next = [...team2Slots];
      next[activeSlotPtr.index] = chosen;
      setTeam2Slots(next);
      if (activeSlotPtr.index < 2) {
        setActiveSlotPtr({ team: 2, index: activeSlotPtr.index + 1 });
      }
    }
    setStagedTopic(null);
  };

  const openTileQuestion = (slotIdx: number, topic: Topic, points: 200 | 400 | 600, side: 'R' | 'L') => {
    const tileKey = `slot_${slotIdx}_${points}_${side}`;
    if (usedTiles[tileKey]) return;

    SoundFX.playTileSelect();

    const matchesDifficulty = (q: Question) =>
      difficultyMode === 'legendary' ? q.difficulty === 'legendary' : q.difficulty !== 'legendary';

    // Primary tier pool sorted in natural question order (_1, _2, ..., _20)
    let tierPool = allQuestions.filter(
      (q) => q.topicId === topic.id && Number(q.points) === points && matchesDifficulty(q)
    );
    if (tierPool.length === 0 && difficultyMode === 'legendary') {
      tierPool = allQuestions.filter((q) => q.topicId === topic.id && q.difficulty === 'legendary');
    }
    if (tierPool.length === 0) {
      tierPool = allQuestions.filter((q) => q.topicId === topic.id && Number(q.points) === points);
    }
    if (tierPool.length === 0) {
      tierPool = allQuestions.filter((q) => q.topicId === topic.id);
    }

    const usedSet = new Set(usedQuestionHistory);
    let workingHistory = usedQuestionHistory;
    let unplayedPool = tierPool.filter((q) => !usedSet.has(q.id));

    // Only reset this tier pool's seen IDs once every question in the pool has been exhausted
    if (unplayedPool.length === 0 && tierPool.length > 0) {
      const tierIds = new Set(tierPool.map((q) => q.id));
      workingHistory = usedQuestionHistory.filter((id) => !tierIds.has(id));
      unplayedPool = tierPool;
    }

    const unplayedSet = new Set(unplayedPool.map((q) => q.id));
    const desiredIdx = playCountOffset * 2 + (side === 'R' ? 0 : 1);
    let picked: Question | undefined;

    if (tierPool.length > 0) {
      const startIdx = desiredIdx % tierPool.length;
      if (desiredIdx < tierPool.length && unplayedSet.has(tierPool[desiredIdx].id)) {
        picked = tierPool[desiredIdx];
      } else {
        for (let step = 0; step < tierPool.length; step++) {
          const candidate = tierPool[(startIdx + step) % tierPool.length];
          if (unplayedSet.has(candidate.id)) {
            picked = candidate;
            break;
          }
        }
      }
      if (!picked) {
        picked = tierPool[startIdx];
      }
    }

    const finalQuestion: Question = picked || {
      id: `fallback_${tileKey}_${topic.id}`,
      topicId: topic.id,
      points,
      difficulty: difficultyMode,
      question: `لا توجد أسئلة إضافية مضافة في "${topic.name}" حالياً!`,
      answer: `يمكنك اختيار سؤال آخر من اللوحة أو تعديل المواضيع.`,
      hint: `تلميح خاص بموضوع ${topic.name}`,
    };

    if (picked?.id) {
      const nextHistory = workingHistory.includes(picked.id) ? workingHistory : [...workingHistory, picked.id];
      setUsedQuestionHistory(nextHistory);
    }

    setActiveTile({ tileKey, slotIdx, topic, points, question: finalQuestion });
    setModalStep('question');
    setTimer(60);
    setShowHint(false);
    setHintDeductionNotice(null);
    setPitActive(false);
    setTwoAnswersActive(false);
  };

  const handleRevealHint = () => {
    if (!activeTile || showHint) return;
    const cost = getHintCost(activeTile.points);
    SoundFX.playLifeline();
    if (activeTurn === 1) {
      setTeam1Score((s) => s - cost);
      setHintDeductionNotice(`تم خصم ${cost} نقطة من ${team1Name.trim() || 'الفريق الأول'} مقابل التلميح`);
    } else {
      setTeam2Score((s) => s - cost);
      setHintDeductionNotice(`تم خصم ${cost} نقطة من ${team2Name.trim() || 'الفريق الثاني'} مقابل التلميح`);
    }
    setShowHint(true);
  };

  const adjustTeamScore = (team: 1 | 2, delta: number) => {
    SoundFX.playClick();
    if (team === 1) {
      setTeam1Score((s) => s + delta);
    } else {
      setTeam2Score((s) => s + delta);
    }
  };

  const commitScoreEdit = (team: 1 | 2) => {
    const parsed = Number(scoreDraft.trim());
    if (Number.isFinite(parsed)) {
      if (team === 1) setTeam1Score(Math.round(parsed));
      else setTeam2Score(Math.round(parsed));
    }
    setEditingScoreTeam(null);
  };

  const resolveQuestion = (winner: 1 | 2 | 'none') => {
    if (!activeTile) return;
    const pts = activeTile.points;
    if (winner === 1) {
      SoundFX.playCorrect();
      triggerReaction('win', `نقاط لـ ${team1Name}! 🎉`, 2400);
      if (pitActive) {
        setTeam1Score((s) => s + pts * 2);
        setTeam2Score((s) => Math.max(0, s - pts));
      } else {
        setTeam1Score((s) => s + pts);
      }
    } else if (winner === 2) {
      SoundFX.playCorrect();
      triggerReaction('win', `نقاط لـ ${team2Name}! 🎉`, 2400);
      if (pitActive) {
        setTeam2Score((s) => s + pts * 2);
        setTeam1Score((s) => Math.max(0, s - pts));
      } else {
        setTeam2Score((s) => s + pts);
      }
    } else {
      SoundFX.playWrong();
      triggerReaction('lose', 'راحت عليكم! 😅', 2200);
    }

    setUsedTiles((prev) => ({ ...prev, [activeTile.tileKey]: winner }));
    setActiveTile(null);
    setActiveTurn((t) => (t === 1 ? 2 : 1));
  };

  const useLifeline = (type: keyof LifelinesState) => {
    const current = activeTurn === 1 ? t1Lifelines : t2Lifelines;
    if (!current[type]) return;
    SoundFX.playLifeline();
    if (activeTurn === 1) {
      setT1Lifelines((prev) => ({ ...prev, [type]: false }));
    } else {
      setT2Lifelines((prev) => ({ ...prev, [type]: false }));
    }

    if (type === 'friend') setTimer((t) => t + 30);
    if (type === 'twoAnswers') setTwoAnswersActive(true);
    if (type === 'pit') setPitActive(true);
  };

  const activeLifelines = activeTurn === 1 ? t1Lifelines : t2Lifelines;
  const playCountChoices = [
    { count: 0, label: 'المرة الأولى (0)', sub: 'السؤال 1 و 2' },
    { count: 1, label: 'مرة واحدة (1)', sub: 'السؤال 3 و 4' },
    { count: 2, label: 'مرتين (2)', sub: 'السؤال 5 و 6' },
    { count: 3, label: '3 مرات', sub: 'السؤال 7 و 8' },
    { count: 4, label: '4 مرات', sub: 'السؤال 9 و 10' },
    { count: 5, label: '5 مرات', sub: 'السؤال 11 و 12' },
    { count: 6, label: '6 مرات', sub: 'السؤال 13 و 14' },
    { count: 7, label: '7 مرات', sub: 'السؤال 15 و 16' },
    { count: 8, label: '8 مرات', sub: 'السؤال 17 و 18' },
  ];

  const activeHintText = activeTile
    ? activeTile.question.hint?.trim() ||
      `تلميح عام: ركّز على أشهر معالم وتفاصيل "${activeTile.topic.name}".`
    : '';

  return (
    <div className="fixed inset-0 z-40 w-full h-screen bg-[#FFFBF5] text-[#24141D] flex flex-col justify-between overflow-hidden">
      {/* TOP BAR (Logo Flame Gradient Header) */}
      <div className="bg-gradient-to-l from-[#FF6B00] via-[#FF7B1C] to-[#FFB703] border-b-2 border-[#24141D]/15 px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 shrink-0 shadow-md text-white">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={() => {
              SoundFX.playClick();
              onExit();
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/20 hover:bg-white/30 text-white font-black flex items-center justify-center cursor-pointer shrink-0"
            title="خروج"
          >
            ✕
          </button>
          <div className="hidden sm:block">
            <CharacterAvatar
              avatarId={playerAvatar}
              size={36}
              mood={mood}
              reactionKey={reactionKey}
              bubbleText={bubbleText}
              showBubble
            />
          </div>
          <h1 className="text-base sm:text-xl font-black text-white tracking-wide truncate">جَمْرَيْن 🔥</h1>
        </div>

        {/* Center Controls: المواضيع ⚙️ + تغيير الأسئلة 🎯 + مستوى الصعوبة */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
          <button
            onClick={() => {
              SoundFX.playClick();
              setPhase('pick_topics');
            }}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] sm:text-xs font-black flex items-center gap-1 cursor-pointer"
            title="تبديل أو اختيار المواضيع"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden md:inline">المواضيع ({topics.length}) ⚙️</span>
            <span className="md:hidden">المواضيع</span>
          </button>

          <button
            onClick={() => {
              SoundFX.playClick();
              setShowQuestionsOffsetModal(true);
            }}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1 cursor-pointer transition-colors ${
              playCountOffset > 0
                ? 'bg-[#24141D] text-[#FFB703] shadow'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
            title="اختر رقم الأسئلة حسب عدد مرات اللعب"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>تغيير الأسئلة</span>
            {playCountOffset > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#FF6B00] text-white text-[10px] tabular-nums">
                {playCountOffset}
              </span>
            )}
          </button>

          {isGameInProgress ? (
            <div
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1 border select-none ${
                difficultyMode === 'legendary'
                  ? 'bg-[#24141D]/90 text-[#FFB703] border-[#FFB703]/70'
                  : 'bg-white/15 text-white/95 border-white/25'
              }`}
              title="المستوى مقفل أثناء اللعبة — يمكنك تغييره عند بدء مباراة جديدة"
            >
              <Lock className="w-3 h-3 opacity-85" />
              <Flame className={`w-3.5 h-3.5 ${difficultyMode === 'legendary' ? 'text-[#FFB703]' : ''}`} />
              <span>{difficultyMode === 'legendary' ? 'أسطوري ×5' : 'عادي'}</span>
            </div>
          ) : (
            <button
              onClick={() => {
                SoundFX.playClick();
                setDifficultyMode((m) => (m === 'normal' ? 'legendary' : 'normal'));
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1 cursor-pointer border transition-all ${
                difficultyMode === 'legendary'
                  ? 'bg-[#24141D] text-[#FFB703] border-[#FFB703] shadow-md'
                  : 'bg-white/20 hover:bg-white/30 text-white border-white/25'
              }`}
              title="التبديل بين المستوى العادي والمستوى الأسطوري قبل بدء اللعبة"
            >
              <Flame className={`w-3.5 h-3.5 ${difficultyMode === 'legendary' ? 'text-[#FFB703]' : ''}`} />
              <span>{difficultyMode === 'legendary' ? 'أسطوري ×5' : 'عادي'}</span>
            </button>
          )}
        </div>

        <button
          onClick={() => {
            SoundFX.playClick();
            setActiveTurn((t) => (t === 1 ? 2 : 1));
          }}
          className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#24141D] text-white text-[11px] sm:text-xs font-black shadow cursor-pointer shrink-0 max-w-[140px] truncate"
        >
          دور: {activeTurn === 1 ? team1Name.trim() || 'الأول' : team2Name.trim() || 'الثاني'}
        </button>
      </div>

      {/* MAIN CONTENT */}
      <div
        className={`flex-1 min-h-0 ${
          phase === 'board'
            ? 'overflow-hidden p-1.5 sm:p-3 flex flex-col'
            : 'overflow-y-auto p-3 sm:p-5'
        }`}
      >
        {phase === 'pick_topics' && (
          <div className="max-w-7xl mx-auto space-y-5 pb-28">
            {/* Mid-game notice if tiles already played */}
            {Object.keys(usedTiles).length > 0 && (
              <div className="rounded-2xl bg-amber-50 border-2 border-[#FFB703] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#9A3412]">
                <span>
                  📌 تم لعب {Object.keys(usedTiles).length} من أصل 36 سؤالاً — إذا بدّلت أي موضوع الآن فستُخصم الأسئلة التي سبق لعبها في نفس الخانة تلقائياً من الموضوع الجديد.
                </span>
                {allSixPicked && bothTeamNamesReady && (
                  <button
                    onClick={() => {
                      SoundFX.playClick();
                      setPhase('board');
                    }}
                    className="px-4 py-1.5 rounded-xl bg-[#FF6B00] text-white font-black cursor-pointer"
                  >
                    العودة للوحة اللعب ➔
                  </button>
                )}
              </div>
            )}

            {/* Pre-game Difficulty Mode Selector (locked once tiles are played) */}
            <div className="rounded-2xl bg-white border-2 border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2">
                {Object.keys(usedTiles).length > 0 ? (
                  <Lock className="w-4 h-4 text-[#D9480F] shrink-0" />
                ) : (
                  <Flame className="w-4 h-4 text-[#FF6B00] shrink-0" />
                )}
                <div>
                  <div className="text-xs sm:text-sm font-black text-[#24141D]">مستوى الصعوبة</div>
                  <div className="text-[11px] font-bold text-[#6B4F5E]">
                    {Object.keys(usedTiles).length > 0
                      ? 'تم قفل المستوى أثناء المباراة الحالية — يمكنك تغييره عند بدء مباراة جديدة.'
                      : 'اختر المستوى قبل بدء اللعب (لا يمكن تعديله بعد بدء المباراة).'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={Object.keys(usedTiles).length > 0}
                  onClick={() => {
                    SoundFX.playClick();
                    setDifficultyMode('normal');
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-black border-2 transition-all ${
                    difficultyMode === 'normal'
                      ? 'bg-[#FF6B00] text-white border-[#FF6B00] shadow-sm'
                      : 'bg-[#FFF8EE] text-[#4A3240] border-amber-200 hover:bg-amber-100'
                  } disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer`}
                >
                  عادي
                </button>
                <button
                  disabled={Object.keys(usedTiles).length > 0}
                  onClick={() => {
                    SoundFX.playClick();
                    setDifficultyMode('legendary');
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-black border-2 transition-all inline-flex items-center gap-1 ${
                    difficultyMode === 'legendary'
                      ? 'bg-[#24141D] text-[#FFB703] border-[#FFB703] shadow-sm'
                      : 'bg-[#FFF8EE] text-[#4A3240] border-amber-200 hover:bg-amber-100'
                  } disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>أسطوري ×5</span>
                </button>
              </div>
            </div>

            {/* 6 Topic Slots + Mandatory Team Names */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[
                {
                  team: 1 as const,
                  name: team1Name,
                  setName: setTeam1Name,
                  fallbackLabel: 'الفريق الأول',
                  placeholder: 'اكتب اسم الفريق الأول...',
                  slots: team1Slots,
                  color: 'border-[#FFB703] bg-[#FFF8EE]',
                },
                {
                  team: 2 as const,
                  name: team2Name,
                  setName: setTeam2Name,
                  fallbackLabel: 'الفريق الثاني',
                  placeholder: 'اكتب اسم الفريق الثاني...',
                  slots: team2Slots,
                  color: 'border-[#0D9488] bg-[#F0FDFA]',
                },
              ].map((grp) => (
                <div key={grp.team} className={`rounded-2xl border-2 ${grp.color} p-4 space-y-3 shadow-sm`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-black text-[#24141D] text-xs sm:text-sm">
                        اسم {grp.fallbackLabel} (مطلوب قبل البدء):
                      </label>
                      <span className="text-xs font-bold text-[#6B4F5E] tabular-nums">
                        المواضيع: {grp.slots.filter(Boolean).length}/3
                      </span>
                    </div>
                    <input
                      type="text"
                      maxLength={24}
                      value={grp.name}
                      onChange={(e) => grp.setName(e.target.value)}
                      placeholder={grp.placeholder}
                      className={`w-full rounded-xl bg-white border-2 px-3.5 py-2 text-sm font-black text-[#24141D] focus:outline-none transition-colors ${
                        grp.name.trim()
                          ? 'border-emerald-500'
                          : 'border-rose-300 focus:border-[#FF6B00]'
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold text-[#6B4F5E]">
                    <span>مواضيع {grp.name.trim() || grp.fallbackLabel} (3 مواضيع)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {grp.slots.map((slot, idx) => {
                      const isCurrent = activeSlotPtr.team === grp.team && activeSlotPtr.index === idx;
                      return (
                        <button
                          key={idx}
                          onClick={() => {
                            if (slot) {
                              if (grp.team === 1) {
                                const n = [...team1Slots];
                                n[idx] = null;
                                setTeam1Slots(n);
                              } else {
                                const n = [...team2Slots];
                                n[idx] = null;
                                setTeam2Slots(n);
                              }
                            }
                            setActiveSlotPtr({ team: grp.team, index: idx });
                          }}
                          className={`p-2 rounded-xl border-2 text-center text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                            isCurrent
                              ? 'border-[#FF6B00] bg-white text-[#FF6B00] shadow-sm'
                              : slot
                                ? 'border-[#10B981] bg-emerald-50 text-[#047857]'
                                : 'border-amber-200 bg-white text-[#6B4F5E]'
                          }`}
                        >
                          {slot ? (
                            <>
                              {(slot.customImage || slot.coverImage) && (
                                <img
                                  src={slot.customImage || slot.coverImage}
                                  alt={slot.name}
                                  className={`w-6 h-5 rounded object-contain bg-white/80 shrink-0 border border-emerald-300 ${
                                    slot.id === 'top_football_legends' ? 'scale-125' : ''
                                  }`}
                                />
                              )}
                              <span className="truncate">{slot.name}</span>
                            </>
                          ) : (
                            `خانة ${idx + 1}`
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Category Filters + Instant Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {['الكل', ...sections.map((s) => s.name)].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => {
                      SoundFX.playClick();
                      setCatFilter(cat);
                    }}
                    className={`shrink-0 whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer ${
                      catFilter === cat
                        ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                        : 'bg-white text-[#4A3240] border-amber-200 hover:bg-[#FFF8EE]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-64 shrink-0">
                <Search className="w-4 h-4 text-[#D9480F] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث في المواضيع..."
                  className="w-full rounded-xl bg-white border border-amber-300 pr-9 pl-3 py-2 text-xs font-bold text-[#24141D] focus:outline-none focus:border-[#FF6B00]"
                />
              </div>
            </div>

            {/* Topics Comic Card Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {filteredTopics.map((topic) => {
                const isPicked = selectedIds.has(topic.id);
                const isStaged = stagedTopic?.id === topic.id;
                return (
                  <div
                    key={topic.id}
                    onClick={() => {
                      if (isPicked) return;
                      SoundFX.playClick();
                      setStagedTopic(topic);
                    }}
                    className={`group relative rounded-2xl overflow-hidden border-2 transition-all cursor-pointer flex flex-col bg-white shadow-sm ${
                      isPicked
                        ? 'opacity-40 border-[#10B981] cursor-not-allowed'
                        : isStaged
                          ? 'border-[#FF6B00] ring-4 ring-[#FFB703]/35 scale-[1.02]'
                          : 'border-amber-200 hover:border-[#FF6B00]'
                    }`}
                  >
                    <div className="aspect-[16/10] w-full bg-[#FFF3DF] overflow-hidden">
                      <JamrainIllustration topic={topic} />
                    </div>
                    <div className="bg-gradient-to-l from-[#FF6B00] to-[#E62E1B] px-2.5 py-2 text-center">
                      <div className="text-xs font-black text-white truncate">{topic.name}</div>
                      <div className="text-[10px] font-bold text-amber-100 truncate">{topic.category}</div>
                    </div>

                    {isStaged && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          confirmStagedTopic(topic);
                        }}
                        className="absolute top-2 left-2 px-3 py-1 rounded-lg bg-[#10B981] text-white font-black text-xs shadow-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>صح ✓</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Floating Bottom Action Bar */}
            <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center justify-center gap-2.5 px-3 w-full max-w-3xl pointer-events-none">
              {stagedTopic && (
                <button
                  onClick={() => confirmStagedTopic()}
                  className="pointer-events-auto px-6 py-3.5 rounded-full bg-[#10B981] hover:bg-emerald-600 text-white font-black text-sm shadow-xl flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                  <span>صح ✓ تأكيد "{stagedTopic.name}"</span>
                </button>
              )}
              {allSixPicked && (
                <button
                  disabled={!bothTeamNamesReady}
                  onClick={() => {
                    if (!bothTeamNamesReady) return;
                    SoundFX.playTileSelect();
                    setPhase('board');
                  }}
                  className={`pointer-events-auto px-8 py-3.5 rounded-full font-black text-base shadow-xl transition-all ${
                    bothTeamNamesReady
                      ? 'bg-gradient-to-l from-[#FFB703] to-[#FF6B00] text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-600 border-2 border-rose-300 cursor-not-allowed'
                  }`}
                >
                  {bothTeamNamesReady
                    ? Object.keys(usedTiles).length > 0
                      ? 'متابعة لوحة اللعب 🔥'
                      : 'ابدأ لوحة الـ 36 سؤال 🔥'
                    : 'سمّ الفريقين أولاً لبدء اللعب ✍️'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* 36-TILE MAIN BOARD — Full Fit Without Scrolling Across All Devices */}
        {phase === 'board' && (
          <div className="max-w-7xl w-full mx-auto flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-3 md:grid-cols-3 md:grid-rows-2 gap-1.5 sm:gap-2.5 lg:gap-4">
              {sixSlots.map(({ slotIdx, topic }) => {
                if (!topic) return null;
                return (
                  <div
                    key={`slot_${slotIdx}_${topic.id}`}
                    className="h-full min-h-0 rounded-2xl sm:rounded-3xl bg-white border-2 border-amber-300 p-1.5 sm:p-2.5 flex items-stretch gap-1 sm:gap-2 shadow-[0_8px_20px_rgba(255,107,0,0.09)] overflow-hidden"
                  >
                    {/* Right Points Column */}
                    <div className="flex flex-col justify-between gap-1 sm:gap-1.5 w-10 sm:w-12 lg:w-14 shrink-0 min-h-0">
                      {([200, 400, 600] as const).map((pts) => {
                        const key = `slot_${slotIdx}_${pts}_R`;
                        const used = usedTiles[key];
                        return (
                          <button
                            key={key}
                            disabled={Boolean(used)}
                            onClick={() => openTileQuestion(slotIdx, topic, pts, 'R')}
                            className={`flex-1 min-h-0 rounded-lg sm:rounded-xl font-black text-[11px] sm:text-xs lg:text-sm tabular-nums transition-all cursor-pointer flex items-center justify-center ${
                              used
                                ? 'bg-amber-50 text-slate-400 line-through cursor-not-allowed border border-amber-100'
                                : 'bg-[#FFF3DF] hover:bg-[#FF6B00] text-[#D9480F] hover:text-white border border-[#FFB703] sm:border-2'
                            }`}
                          >
                            {pts}
                          </button>
                        );
                      })}
                    </div>

                    {/* Center Comic Topic Card */}
                    <div className="group flex-1 min-w-0 min-h-0 rounded-xl sm:rounded-2xl overflow-hidden border border-[#24141D]/15 sm:border-2 flex flex-col">
                      <div className="flex-1 min-h-0 bg-[#FFF3DF] overflow-hidden">
                        <JamrainIllustration topic={topic} />
                      </div>
                      <div className="bg-gradient-to-l from-[#FF6B00] to-[#E62E1B] py-1 sm:py-1.5 px-1 sm:px-2 text-center shrink-0">
                        <div className="text-[10px] sm:text-xs lg:text-sm font-black text-white truncate">
                          {topic.name}
                        </div>
                      </div>
                    </div>

                    {/* Left Points Column */}
                    <div className="flex flex-col justify-between gap-1 sm:gap-1.5 w-10 sm:w-12 lg:w-14 shrink-0 min-h-0">
                      {([200, 400, 600] as const).map((pts) => {
                        const key = `slot_${slotIdx}_${pts}_L`;
                        const used = usedTiles[key];
                        return (
                          <button
                            key={key}
                            disabled={Boolean(used)}
                            onClick={() => openTileQuestion(slotIdx, topic, pts, 'L')}
                            className={`flex-1 min-h-0 rounded-lg sm:rounded-xl font-black text-[11px] sm:text-xs lg:text-sm tabular-nums transition-all cursor-pointer flex items-center justify-center ${
                              used
                                ? 'bg-amber-50 text-slate-400 line-through cursor-not-allowed border border-amber-100'
                                : 'bg-[#FFF3DF] hover:bg-[#FF6B00] text-[#D9480F] hover:text-white border border-[#FFB703] sm:border-2'
                            }`}
                          >
                            {pts}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VICTORY SCREEN */}
        {phase === 'victory' && (
          <div className="max-w-xl mx-auto mt-10 rounded-3xl bg-white border-2 border-[#FFB703] p-8 text-center space-y-6 shadow-xl">
            <Trophy className="w-16 h-16 text-[#FFB703] mx-auto" />
            <h2 className="text-3xl font-black text-[#24141D]">
              {team1Score === team2Score
                ? 'تعادل ملحمي بين الفريقين!'
                : `الفائز: ${team1Score > team2Score ? team1Name : team2Name} 🏆`}
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[#FFF8EE] border border-amber-300">
                <div className="text-sm font-bold text-[#D9480F]">{team1Name}</div>
                <div className="text-3xl font-black text-[#24141D] tabular-nums mt-1">{team1Score}</div>
              </div>
              <div className="p-4 rounded-2xl bg-[#F0FDFA] border border-teal-300">
                <div className="text-sm font-bold text-[#0F766E]">{team2Name}</div>
                <div className="text-3xl font-black text-[#24141D] tabular-nums mt-1">{team2Score}</div>
              </div>
            </div>
            <button
              onClick={() => {
                setUsedTiles({});
                setTeam1Score(0);
                setTeam2Score(0);
                setT1Lifelines({ friend: true, twoAnswers: true, pit: true });
                setT2Lifelines({ friend: true, twoAnswers: true, pit: true });
                setPhase('pick_topics');
              }}
              className="px-8 py-3.5 rounded-2xl bg-gradient-to-l from-[#FF6B00] to-[#FFB703] text-white font-black text-base inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>مباراة جديدة</span>
            </button>
          </div>
        )}
      </div>

      {/* BOTTOM SCORE BAR WITH FULL SCORE EDITING */}
      <div className="bg-white border-t-2 border-amber-200 px-2.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-[0_-6px_20px_rgba(36,20,29,0.06)]">
        {[
          { num: 1 as const, name: team1Name, setName: setTeam1Name, fallback: 'الفريق الأول', score: team1Score },
          { num: 2 as const, name: team2Name, setName: setTeam2Name, fallback: 'الفريق الثاني', score: team2Score },
        ].map((t) => (
          <div
            key={t.num}
            className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border transition-all ${
              activeTurn === t.num
                ? 'bg-gradient-to-l from-[#FF6B00] to-[#E62E1B] text-white border-[#FF6B00] shadow-md'
                : 'bg-[#FFF8EE] text-[#24141D] border-amber-200'
            }`}
          >
            {/* Team Name (click to rename) */}
            {editingTeam === t.num ? (
              <input
                type="text"
                autoFocus
                maxLength={24}
                value={t.name}
                onChange={(e) => t.setName(e.target.value)}
                onBlur={() => setEditingTeam(null)}
                onKeyDown={(e) => e.key === 'Enter' && setEditingTeam(null)}
                placeholder="اسم الفريق..."
                className="w-28 sm:w-36 rounded-lg bg-white border border-[#FF6B00] px-2 py-0.5 text-xs sm:text-sm font-black text-[#24141D]"
              />
            ) : (
              <button
                onClick={() => setEditingTeam(t.num)}
                className="font-black text-xs sm:text-sm flex items-center gap-1 cursor-pointer max-w-[110px] sm:max-w-[160px] truncate"
                title="تعديل اسم الفريق"
              >
                <span className="truncate">{t.name.trim() || t.fallback}</span>
                <Pencil className="w-3 h-3 opacity-70 shrink-0" />
              </button>
            )}

            {/* Quick -50 */}
            <button
              onClick={() => adjustTeamScore(t.num, -50)}
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg font-black text-xs flex items-center justify-center cursor-pointer ${
                activeTurn === t.num
                  ? 'bg-black/20 hover:bg-black/35 text-white'
                  : 'bg-white hover:bg-rose-50 text-rose-600 border border-amber-200'
              }`}
              title="خصم 50 نقطة"
            >
              <Minus className="w-3 h-3" />
            </button>

            {/* Editable Numeric Score */}
            {editingScoreTeam === t.num ? (
              <input
                type="number"
                autoFocus
                value={scoreDraft}
                onChange={(e) => setScoreDraft(e.target.value)}
                onBlur={() => commitScoreEdit(t.num)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitScoreEdit(t.num);
                  if (e.key === 'Escape') setEditingScoreTeam(null);
                }}
                className="w-16 sm:w-20 rounded-lg bg-white border border-[#FF6B00] px-1.5 py-0.5 text-center text-xs sm:text-sm font-black text-[#24141D] tabular-nums"
              />
            ) : (
              <button
                onClick={() => {
                  setScoreDraft(String(t.score));
                  setEditingScoreTeam(t.num);
                }}
                className={`px-2 sm:px-2.5 py-0.5 rounded-lg font-black text-xs sm:text-sm tabular-nums cursor-pointer ${
                  activeTurn === t.num
                    ? 'bg-black/25 hover:bg-black/40 text-white'
                    : 'bg-white hover:bg-amber-50 text-[#D9480F] border border-amber-200'
                }`}
                title="اضغط لتعديل النقاط يدوياً"
              >
                {t.score}
              </button>
            )}

            {/* Quick +50 */}
            <button
              onClick={() => adjustTeamScore(t.num, 50)}
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg font-black text-xs flex items-center justify-center cursor-pointer ${
                activeTurn === t.num
                  ? 'bg-black/20 hover:bg-black/35 text-white'
                  : 'bg-white hover:bg-emerald-50 text-emerald-700 border border-amber-200'
              }`}
              title="إضافة 50 نقطة"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {/* PLAY-COUNT QUESTION OFFSET MODAL ("تغيير الأسئلة") */}
      {showQuestionsOffsetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#24141D]/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-[#FFFBF5] border-2 border-[#FF6B00] p-5 sm:p-7 shadow-2xl space-y-5 text-[#24141D]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#24141D]">كم مرة لعبت جَمْرَيْن؟ 🎯</h2>
                <p className="text-xs sm:text-sm font-bold text-[#6B4F5E] mt-1">
                  اختر عدد المرات لنقدّم لك مجموعة الأسئلة الجديدة مباشرة (تُحفظ أيضاً الأسئلة التي لعبتها سابقاً ولن تتكرر).
                </p>
              </div>
              <button
                onClick={() => setShowQuestionsOffsetModal(false)}
                className="p-2 rounded-xl bg-white border border-amber-200 text-[#24141D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {playCountChoices.map((opt) => {
                const selected = playCountOffset === opt.count;
                return (
                  <button
                    key={opt.count}
                    onClick={() => {
                      SoundFX.playCorrect();
                      setPlayCountOffset(opt.count);
                      setShowQuestionsOffsetModal(false);
                    }}
                    className={`p-3 rounded-2xl border-2 text-center transition-all cursor-pointer ${
                      selected
                        ? 'bg-gradient-to-l from-[#FF6B00] to-[#E62E1B] text-white border-[#FF6B00] shadow-md'
                        : 'bg-white hover:bg-[#FFF8EE] text-[#24141D] border-amber-200'
                    }`}
                  >
                    <div className="text-sm font-black">{opt.label}</div>
                    <div
                      className={`text-[11px] font-bold mt-1 ${
                        selected ? 'text-amber-100' : 'text-[#D9480F]'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200 text-xs font-bold text-[#6B4F5E]">
              <span>الأسئلة المجابة سابقاً: {usedQuestionHistory.length} سؤالاً</span>
              {usedQuestionHistory.length > 0 && (
                <button
                  onClick={() => {
                    SoundFX.playClick();
                    setUsedQuestionHistory([]);
                    saveUsedQuestionHistory([]);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-black cursor-pointer"
                >
                  تصفير سجل الأسئلة المستخدمة ↺
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN QUESTION OVERLAY */}
      {activeTile && (
        <div className="fixed inset-0 z-50 w-full h-screen bg-[#FFFBF5] text-[#24141D] flex flex-col justify-between overflow-hidden">
          {/* Question Top Bar */}
          <div className="bg-gradient-to-l from-[#FF6B00] via-[#FF7B1C] to-[#FFB703] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0 text-white shadow-md">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3.5 py-1.5 rounded-xl bg-[#24141D] text-white font-black text-xs sm:text-sm tabular-nums">
                {activeTile.topic.icon} {activeTile.topic.name} · {activeTile.points} نقطة
                {activeTile.points === 200 ? ' (سهل)' : activeTile.points === 400 ? ' (متوسط)' : ' (تحدي)'}
                {pitActive ? ' · الحفرة ×2 🕳️' : ''}
              </span>
              {activeTile.question.difficulty === 'legendary' && (
                <span className="px-3 py-1.5 rounded-xl bg-[#24141D] border border-[#FFB703] text-[#FFB703] font-black text-xs sm:text-sm">
                  🔥 أسطوري ×5
                </span>
              )}
              <span className="px-3 py-1.5 rounded-xl bg-white/20 text-white font-black text-xs sm:text-sm">
                دور: {activeTurn === 1 ? team1Name.trim() || 'الفريق الأول' : team2Name.trim() || 'الفريق الثاني'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`px-3 py-1 rounded-xl bg-white font-black text-base sm:text-xl tabular-nums ${
                  timer <= 10 ? 'text-[#E62E1B]' : 'text-[#D9480F]'
                }`}
              >
                ⏱️ {timer}ث
              </span>
              <button
                onClick={() => setActiveTile(null)}
                className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white cursor-pointer"
                title="إغلاق السؤال"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Full-Page Question Stage */}
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center p-3 sm:p-5 lg:p-6">
            {modalStep === 'question' && (() => {
              const hasImg = Boolean(activeTile.question.image);
              const qLen = activeTile.question.question.length;
              const qFontClass = hasImg
                ? qLen > 105
                  ? 'text-sm sm:text-base md:text-lg lg:text-xl leading-snug'
                  : 'text-[15px] sm:text-lg md:text-xl lg:text-2xl leading-snug'
                : qLen > 105
                  ? 'text-lg sm:text-xl lg:text-3xl leading-snug'
                  : 'text-xl sm:text-3xl lg:text-4xl leading-snug';
              const isPngAsset =
                typeof activeTile.question.image === 'string' &&
                activeTile.question.image.endsWith('.png');
              return (
                <div className="w-full max-w-5xl mx-auto my-auto flex flex-col items-center text-center gap-2.5 sm:gap-3.5">
                  <h2 className={`${qFontClass} font-black text-[#24141D] max-w-4xl`}>
                    {activeTile.question.question}
                  </h2>

                  {activeTile.question.image && (
                    <div
                      className={`mx-auto inline-flex items-center justify-center rounded-2xl border-2 border-amber-300 shadow-md overflow-hidden ${
                        isPngAsset ? 'bg-white p-2 sm:p-3' : 'bg-white p-1.5 sm:p-2'
                      }`}
                    >
                      <img
                        src={activeTile.question.image}
                        alt="صورة السؤال"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.parentElement?.classList.add('hidden');
                        }}
                        className="max-h-[26vh] sm:max-h-[32vh] lg:max-h-[35vh] w-auto max-w-[85vw] sm:max-w-[500px] object-contain rounded-xl"
                      />
                    </div>
                  )}

                  {showHint && (
                    <div className="max-w-2xl space-y-1">
                      <div className="px-4 py-2 rounded-2xl bg-[#FFF3DF] border-2 border-[#FFB703] text-[#9A3412] text-sm sm:text-base font-black shadow-sm">
                        💡 تلميح: {activeHintText}
                      </div>
                      {hintDeductionNotice && (
                        <div className="text-[11px] sm:text-xs font-bold text-[#B91C1C]">
                          {hintDeductionNotice}
                        </div>
                      )}
                    </div>
                  )}

                  {twoAnswersActive && (
                    <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs sm:text-sm font-black text-[#047857]">
                      ✌️ وسيلة جوابين مفعّلة — للفريق محاولتان للإجابة!
                    </div>
                  )}

                  <div className="rounded-xl bg-[#FFF8EE] border border-amber-200 px-4 py-1.5 text-[11px] sm:text-xs font-bold text-[#6B4F5E]">
                    تنبيه للخصم: استعدوا في حال أخطأ الفريق صاحب الدور!
                  </div>
                </div>
              );
            })()}

            {modalStep === 'answer' && (
              <div className="w-full max-w-4xl mx-auto text-center space-y-6">
                <div className="text-sm sm:text-base font-black text-[#047857]">الإجابة المعتمدة:</div>
                <div className="text-3xl sm:text-5xl font-black text-[#24141D] bg-emerald-50 border-2 border-[#10B981] rounded-3xl p-6 sm:p-10 shadow-lg">
                  {activeTile.question.answer}
                </div>
                {activeTile.question.explanation && (
                  <p className="text-base sm:text-xl text-[#5C4350] font-readex leading-relaxed">
                    {activeTile.question.explanation}
                  </p>
                )}
              </div>
            )}

            {modalStep === 'decide' && (
              <div className="w-full max-w-3xl mx-auto space-y-6 text-center">
                <h3 className="text-2xl sm:text-4xl font-black text-[#24141D]">من يستحق نقاط السؤال؟</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <button
                    onClick={() => resolveQuestion('none')}
                    className="py-5 px-5 rounded-2xl bg-rose-50 hover:bg-rose-100 border-2 border-[#E62E1B]/40 text-[#B91C1C] font-black text-base sm:text-lg cursor-pointer"
                  >
                    ❌ محد جاوب
                  </button>
                  <button
                    onClick={() => resolveQuestion(1)}
                    className="py-5 px-5 rounded-2xl bg-[#FFB703] hover:bg-[#f5ad00] text-[#24141D] font-black text-base sm:text-lg cursor-pointer shadow-md"
                  >
                    🏆 {team1Name} جاوب (+{pitActive ? activeTile.points * 2 : activeTile.points})
                  </button>
                  <button
                    onClick={() => resolveQuestion(2)}
                    className="py-5 px-5 rounded-2xl bg-[#0D9488] hover:bg-[#0f766e] text-white font-black text-base sm:text-lg cursor-pointer shadow-md"
                  >
                    🏆 {team2Name} جاوب (+{pitActive ? activeTile.points * 2 : activeTile.points})
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Question Bottom Action Bar & Live Score Controls */}
          <div className="bg-white border-t-2 border-amber-200 px-4 sm:px-6 py-3 shrink-0 space-y-3 shadow-[0_-8px_24px_rgba(36,20,29,0.08)]">
            {modalStep === 'question' && (
              <div className="max-w-5xl mx-auto space-y-2.5">
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <button
                    disabled={!activeLifelines.friend}
                    onClick={() => useLifeline('friend')}
                    className="py-2 px-2 rounded-xl bg-[#FFFBF5] hover:bg-[#FFF8EE] border border-amber-200 disabled:opacity-35 text-xs sm:text-sm font-black text-[#24141D] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-4 h-4 text-[#0D9488]" />
                    <span>صديق (+30ث)</span>
                  </button>
                  <button
                    disabled={!activeLifelines.twoAnswers}
                    onClick={() => useLifeline('twoAnswers')}
                    className="py-2 px-2 rounded-xl bg-[#FFFBF5] hover:bg-[#FFF8EE] border border-amber-200 disabled:opacity-35 text-xs sm:text-sm font-black text-[#24141D] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[#FFB703]" />
                    <span>جوابين للسؤال</span>
                  </button>
                  <button
                    disabled={!activeLifelines.pit}
                    onClick={() => useLifeline('pit')}
                    className="py-2 px-2 rounded-xl bg-[#FFFBF5] hover:bg-[#FFF8EE] border border-amber-200 disabled:opacity-35 text-xs sm:text-sm font-black text-[#24141D] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4 text-[#E62E1B]" />
                    <span>الحفرة (×2 وخصم)</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    disabled={showHint}
                    onClick={handleRevealHint}
                    className="px-4 sm:px-6 py-3.5 rounded-2xl bg-[#FFF3DF] hover:bg-amber-200/70 disabled:opacity-45 border-2 border-[#FFB703] text-[#9A3412] font-black text-sm sm:text-base flex items-center gap-2 cursor-pointer"
                  >
                    <Lightbulb className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span>
                      {showHint ? 'تم عرض التلميح' : `تلميح 💡 (-${getHintCost(activeTile.points)})`}
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      SoundFX.playClick();
                      setModalStep('answer');
                    }}
                    className="flex-1 py-3.5 rounded-2xl bg-gradient-to-l from-[#FF6B00] to-[#E62E1B] text-white font-black text-base sm:text-lg cursor-pointer shadow-lg"
                  >
                    👁️ إظهار الإجابة
                  </button>
                </div>
              </div>
            )}

            {modalStep === 'answer' && (
              <div className="max-w-3xl mx-auto">
                <button
                  onClick={() => {
                    SoundFX.playClick();
                    setModalStep('decide');
                  }}
                  className="w-full py-4 rounded-2xl bg-[#FFB703] hover:bg-[#f5ad00] text-[#24141D] font-black text-lg cursor-pointer shadow-md"
                >
                  كَمّل لتوزيع النقاط ➔
                </button>
              </div>
            )}

            {/* Quick Score Display & Manual Adjustments inside Question View */}
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-black">
              <div className="flex items-center gap-2">
                <span className="text-[#D9480F]">{team1Name.trim() || 'الفريق الأول'}:</span>
                <button
                  onClick={() => adjustTeamScore(1, -50)}
                  className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer"
                >
                  -50
                </button>
                <span className="px-2.5 py-0.5 rounded bg-amber-50 border border-amber-200 tabular-nums">
                  {team1Score}
                </span>
                <button
                  onClick={() => adjustTeamScore(1, 50)}
                  className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                >
                  +50
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#0F766E]">{team2Name.trim() || 'الفريق الثاني'}:</span>
                <button
                  onClick={() => adjustTeamScore(2, -50)}
                  className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer"
                >
                  -50
                </button>
                <span className="px-2.5 py-0.5 rounded bg-teal-50 border border-teal-200 tabular-nums">
                  {team2Score}
                </span>
                <button
                  onClick={() => adjustTeamScore(2, 50)}
                  className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                >
                  +50
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
