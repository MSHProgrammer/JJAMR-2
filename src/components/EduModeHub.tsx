import React, { useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Flame,
  GraduationCap,
  Play,
  RotateCcw,
  Scale,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  EduQuestion,
  getCurriculumQuestions,
  getLessonsForSelection,
  getSubjectsForSelection,
  RELIGIOUS_EDU_GAMES,
  ReligiousDifficulty,
  ReligiousGameDefinition,
  SAUDI_STAGES,
  SAUDI_TERMS,
  SaudiStageId,
  SaudiTermId,
} from '../data/eduGamesData';
import { SoundFX } from '../utils/soundFx';

interface ActiveEduSession {
  title: string;
  subtitle: string;
  icon: string;
  questions: Array<EduQuestion & { subjectLabel?: string }>;
}

export const EduModeHub: React.FC = () => {
  const [sectionTab, setSectionTab] = useState<'saudi' | 'religious'>('saudi');

  // Mandatory Stage -> Grade -> Term selections + Optional Subject & Lesson
  const [selectedStage, setSelectedStage] = useState<SaudiStageId | ''>('');
  const [selectedGrade, setSelectedGrade] = useState<number | ''>('');
  const [selectedTerm, setSelectedTerm] = useState<SaudiTermId | ''>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [selectedLesson, setSelectedLesson] = useState<string>('');
  const [customLessonInput, setCustomLessonInput] = useState<string>('');
  const [saudiPlayStyle, setSaudiPlayStyle] = useState<'all' | 'mcq' | 'tf'>('all');

  // Religious difficulty selection (medium | hard)
  const [religiousDifficulty, setReligiousDifficulty] = useState<ReligiousDifficulty>('medium');

  // Active game session state
  const [activeSession, setActiveSession] = useState<ActiveEduSession | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const stageObj = useMemo(
    () => SAUDI_STAGES.find((s) => s.id === selectedStage) || null,
    [selectedStage]
  );

  const availableSubjects = useMemo(() => {
    if (!selectedStage || !selectedGrade) return [];
    return getSubjectsForSelection(selectedStage, Number(selectedGrade));
  }, [selectedStage, selectedGrade]);

  const suggestedLessons = useMemo(() => {
    if (!selectedStage || !selectedGrade || !selectedTerm) return [];
    return getLessonsForSelection(
      selectedStage,
      Number(selectedGrade),
      selectedTerm,
      selectedSubject || undefined
    );
  }, [selectedStage, selectedGrade, selectedTerm, selectedSubject]);

  const canStartSaudi = Boolean(selectedStage && selectedGrade && selectedTerm);

  const startSession = (session: ActiveEduSession) => {
    SoundFX.playTileSelect();
    setActiveSession(session);
    setQIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    setFinished(false);
  };

  const handleStartSaudiGame = () => {
    if (!selectedStage || !selectedGrade || !selectedTerm) return;
    const lessonFilter = customLessonInput.trim() || selectedLesson;
    let items = getCurriculumQuestions({
      stage: selectedStage,
      grade: Number(selectedGrade),
      term: selectedTerm,
      subject: selectedSubject || undefined,
      lesson: lessonFilter || undefined,
    });

    if (saudiPlayStyle !== 'all') {
      const styled = items.filter((item) => item.type === saudiPlayStyle);
      if (styled.length > 0) items = styled;
    }

    const stageLabel = SAUDI_STAGES.find((s) => s.id === selectedStage)?.label || '';
    const gradeLabel =
      stageObj?.grades.find((g) => g.number === Number(selectedGrade))?.label || '';
    const termLabel = SAUDI_TERMS.find((t) => t.id === selectedTerm)?.label || '';

    startSession({
      title: `تحدي المنهج السعودي — ${gradeLabel}`,
      subtitle: `${stageLabel} · ${termLabel}${selectedSubject ? ` · ${selectedSubject}` : ''}${
        lessonFilter ? ` · درس: ${lessonFilter}` : ''
      }`,
      icon: '📚',
      questions: items.map((item) => ({
        id: item.id,
        question: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        type: item.type,
        lesson: item.lesson,
        subjectLabel: `${item.subject} · ${item.lesson}`,
      })),
    });
  };

  const handleStartReligiousGame = (game: ReligiousGameDefinition) => {
    const filtered = game.questions.filter((q) => q.difficulty === religiousDifficulty);
    const chosenQuestions = filtered.length > 0 ? filtered : game.questions;
    const levelLabel = religiousDifficulty === 'hard' ? 'المستوى الصعب 🔥' : 'المستوى المتوسط ⚖️';

    startSession({
      title: game.title,
      subtitle: `${game.subtitle} · ${levelLabel}`,
      icon: game.icon,
      questions: chosenQuestions.map((q) => ({
        ...q,
        subjectLabel: `${game.badge} · ${religiousDifficulty === 'hard' ? 'صعب' : 'متوسط'}`,
      })),
    });
  };

  // Interactive Gameplay View
  if (activeSession) {
    const currentQ = activeSession.questions[qIdx];
    const totalQ = activeSession.questions.length;

    const handlePickOption = (idx: number) => {
      if (selectedOpt !== null) return;
      setSelectedOpt(idx);
      const isRight = idx === currentQ.correctIndex;
      if (isRight) {
        SoundFX.playCorrect();
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        setScore((s) => s + 100 + Math.min(50, (nextStreak - 1) * 15));
      } else {
        SoundFX.playWrong();
        setStreak(0);
      }
    };

    const handleNext = () => {
      SoundFX.playClick();
      if (qIdx + 1 < totalQ) {
        setQIdx((i) => i + 1);
        setSelectedOpt(null);
      } else {
        setFinished(true);
        SoundFX.playVictory();
        void confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
      }
    };

    return (
      <section className="rounded-3xl bg-white border-2 border-emerald-300 p-5 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-2xl">
              {activeSession.icon}
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-emerald-950">{activeSession.title}</h2>
              <p className="text-xs font-bold text-emerald-700">{activeSession.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black tabular-nums">
              🏆 {score} نقطة
            </span>
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setActiveSession(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-black text-emerald-900 flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>رجوع للمكتبة التعليمية</span>
            </button>
          </div>
        </div>

        {finished ? (
          <div className="max-w-lg mx-auto py-6 text-center space-y-5">
            <Trophy className="w-16 h-16 text-emerald-600 mx-auto" />
            <h3 className="text-2xl font-black text-emerald-950">أحسنت! أتممت التحدي التعليمي 🎉</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
                <div className="text-xs font-bold text-emerald-700">الإجابات الصحيحة</div>
                <div className="text-2xl font-black text-emerald-950 tabular-nums mt-1">
                  {correctCount} / {totalQ}
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
                <div className="text-xs font-bold text-emerald-700">مجموع النقاط</div>
                <div className="text-2xl font-black text-emerald-950 tabular-nums mt-1">{score}</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => startSession(activeSession)}
                className="px-6 py-3 rounded-2xl bg-gradient-to-l from-emerald-600 to-green-600 text-white font-black text-sm inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة الجولة</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="px-6 py-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-black text-sm cursor-pointer"
              >
                اختيار لعبة أخرى
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="flex items-center justify-between text-xs font-black text-emerald-800">
              <span>
                السؤال {qIdx + 1} من {totalQ}
              </span>
              {currentQ.subjectLabel && (
                <span className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200">
                  {currentQ.subjectLabel}
                </span>
              )}
            </div>

            <div className="w-full h-2.5 rounded-full bg-emerald-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-emerald-600 to-green-500 transition-all"
                style={{ width: `${((qIdx + 1) / totalQ) * 100}%` }}
              />
            </div>

            <div className="rounded-3xl bg-emerald-50/70 border-2 border-emerald-200 p-6 text-center">
              <h3 className="text-xl sm:text-2xl font-black text-emerald-950 leading-relaxed">
                {currentQ.question}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQ.options.map((opt, idx) => {
                const isSelected = selectedOpt === idx;
                const isCorrect = idx === currentQ.correctIndex;
                let cls =
                  'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-500 hover:bg-emerald-50/60';
                if (selectedOpt !== null) {
                  if (isCorrect) {
                    cls = 'bg-emerald-600 border-emerald-700 text-white shadow-md';
                  } else if (isSelected) {
                    cls = 'bg-rose-500 border-rose-600 text-white';
                  } else {
                    cls = 'bg-slate-50 border-slate-200 text-slate-400';
                  }
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={selectedOpt !== null}
                    onClick={() => handlePickOption(idx)}
                    className={`p-4 rounded-2xl border-2 text-right font-black text-sm sm:text-base transition-all cursor-pointer flex items-center justify-between gap-2 ${cls}`}
                  >
                    <span>{opt}</span>
                    {selectedOpt !== null && isCorrect && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                    {selectedOpt !== null && isSelected && !isCorrect && (
                      <XCircle className="w-5 h-5 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOpt !== null && (
              <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 space-y-3">
                <div className="flex items-start gap-2 text-sm text-emerald-950 font-bold">
                  <Sparkles className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{currentQ.explanation}</span>
                </div>
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-emerald-600 to-green-600 text-white font-black text-base cursor-pointer shadow-sm"
                >
                  {qIdx + 1 < totalQ ? 'السؤال التالي ➔' : 'عرض النتيجة النهائية 🏆'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    );
  }

  // Main Educational Mode Hub (Saudi Textbook Games + Religious Games)
  return (
    <section className="space-y-6">
      <div className="rounded-3xl bg-white border-2 border-emerald-300 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-green-600 text-white flex items-center justify-center shadow-md">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-emerald-950">
                الوضع التعليمي — ألعاب المناهج السعودية والدينية 🌿
              </h2>
              <p className="text-xs sm:text-sm text-emerald-800 font-readex">
                تم إخفاء الألعاب الترفيهية وتفعيل الألعاب الدينية وألعاب الكتب المدرسية السعودية
              </p>
            </div>
          </div>

          <div className="inline-flex p-1.5 rounded-2xl bg-emerald-50 border border-emerald-200 gap-1">
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setSectionTab('saudi');
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer ${
                sectionTab === 'saudi'
                  ? 'bg-gradient-to-l from-emerald-600 to-green-600 text-white shadow-sm'
                  : 'text-emerald-900 hover:bg-emerald-100/70'
              }`}
            >
              📚 الكتب السعودية
            </button>
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setSectionTab('religious');
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer ${
                sectionTab === 'religious'
                  ? 'bg-gradient-to-l from-emerald-600 to-green-600 text-white shadow-sm'
                  : 'text-emerald-900 hover:bg-emerald-100/70'
              }`}
            >
              🕌 ألعاب دينية متنوعة
            </button>
          </div>
        </div>

        {sectionTab === 'saudi' ? (
          <div className="space-y-5 pt-2 border-t border-emerald-100">
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-4 text-xs sm:text-sm font-bold text-emerald-900">
              اختر المرحلة الدراسية، ثم الصف، ثم الفصل الدراسي (الترم)، ثم حدّد المادة والدرس الذي ترغب في التدرب عليه من قائمة كافة المواد والدروس السعودية.
            </div>

            {/* Step 1: Stage (Required) */}
            <div className="space-y-2">
              <label className="block text-xs font-black text-emerald-950">
                1. اختر المرحلة الدراسية (مطلوب) *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SAUDI_STAGES.map((st) => {
                  const active = selectedStage === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        SoundFX.playClick();
                        setSelectedStage(st.id);
                        setSelectedGrade('');
                        setSelectedTerm('');
                        setSelectedSubject('');
                        setSelectedLesson('');
                      }}
                      className={`p-4 rounded-2xl border-2 text-right flex items-center gap-3 cursor-pointer transition-all ${
                        active
                          ? 'bg-emerald-600 border-emerald-700 text-white shadow-md'
                          : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                      }`}
                    >
                      <span className="text-2xl">{st.icon}</span>
                      <span className="font-black text-sm">{st.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Grade (Required) */}
            {stageObj && (
              <div className="space-y-2">
                <label className="block text-xs font-black text-emerald-950">
                  2. اختر الصف الدراسي (مطلوب) *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {stageObj.grades.map((g) => {
                    const active = selectedGrade === g.number;
                    return (
                      <button
                        key={g.number}
                        type="button"
                        onClick={() => {
                          SoundFX.playClick();
                          setSelectedGrade(g.number);
                          setSelectedSubject('');
                          setSelectedLesson('');
                        }}
                        className={`p-3 rounded-xl border-2 text-xs font-black cursor-pointer transition ${
                          active
                            ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
                            : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: Term (Required) */}
            {stageObj && selectedGrade && (
              <div className="space-y-2">
                <label className="block text-xs font-black text-emerald-950">
                  3. اختر الفصل الدراسي / الترم (مطلوب) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SAUDI_TERMS.map((t) => {
                    const active = selectedTerm === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          SoundFX.playClick();
                          setSelectedTerm(t.id);
                          setSelectedLesson('');
                        }}
                        className={`p-3.5 rounded-xl border-2 text-xs sm:text-sm font-black cursor-pointer transition ${
                          active
                            ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
                            : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 4: Subject Picker (ALL Saudi subjects for the grade) */}
            {canStartSaudi && availableSubjects.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-emerald-100">
                <label className="block text-xs font-black text-emerald-950">
                  4. اختر المادة الدراسية (اختياري — كافة مواد الصف)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      setSelectedSubject('');
                      setSelectedLesson('');
                    }}
                    className={`p-3 rounded-xl border-2 text-xs font-black flex items-center gap-2 cursor-pointer transition ${
                      selectedSubject === ''
                        ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
                        : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                    }`}
                  >
                    <span>✨</span>
                    <span>كل المواد (شامل)</span>
                  </button>
                  {availableSubjects.map((sub) => {
                    const active = selectedSubject === sub.subject;
                    return (
                      <button
                        key={sub.subject}
                        type="button"
                        onClick={() => {
                          SoundFX.playClick();
                          setSelectedSubject(sub.subject);
                          setSelectedLesson('');
                        }}
                        className={`p-3 rounded-xl border-2 text-xs font-black flex items-center gap-2 text-right cursor-pointer transition ${
                          active
                            ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
                            : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                        }`}
                      >
                        <span>{sub.icon}</span>
                        <span className="truncate">{sub.subject}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 5: Optional Lesson + Game Style */}
            {canStartSaudi && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-emerald-100">
                <div className="space-y-2">
                  <label className="block text-xs font-black text-emerald-950">
                    5. اختر الدرس (اختياري — {suggestedLessons.length} درس متاح)
                  </label>
                  <select
                    value={selectedLesson}
                    onChange={(e) => {
                      setSelectedLesson(e.target.value);
                      if (e.target.value) setCustomLessonInput('');
                    }}
                    className="w-full rounded-xl bg-emerald-50/70 border border-emerald-300 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-emerald-950"
                  >
                    <option value="">
                      {selectedSubject
                        ? `كل دروس مادة ${selectedSubject}`
                        : 'كل دروس الترم المختار (تنوع كامل)'}
                    </option>
                    {suggestedLessons.map((item) => (
                      <option key={`${item.subject}_${item.lesson}`} value={item.lesson}>
                        {selectedSubject ? item.lesson : `${item.subject} — ${item.lesson}`}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={customLessonInput}
                    onChange={(e) => {
                      setCustomLessonInput(e.target.value);
                      if (e.target.value) setSelectedLesson('');
                    }}
                    placeholder="أو اكتب اسم درس محدد (اختياري)..."
                    className="w-full rounded-xl bg-white border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-950 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-black text-emerald-950">
                    نمط اللعبة التعليمية:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'all' as const, label: 'شامل متنوع' },
                      { id: 'mcq' as const, label: 'اختيارات' },
                      { id: 'tf' as const, label: 'صح أو خطأ' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSaudiPlayStyle(st.id)}
                        className={`py-2.5 px-2 rounded-xl border text-xs font-black cursor-pointer ${
                          saudiPlayStyle === st.id
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : 'bg-white text-emerald-900 border-emerald-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!canStartSaudi}
              onClick={handleStartSaudiGame}
              className="w-full py-4 rounded-2xl bg-gradient-to-l from-emerald-600 to-green-600 disabled:opacity-45 text-white font-black text-base shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <BookOpen className="w-5 h-5" />
              <span>
                {canStartSaudi
                  ? 'ابدأ تحدي المنهج السعودي الآن 🚀'
                  : 'يرجى اختيار المرحلة والصف والترم أولاً'}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-5 pt-2 border-t border-emerald-100">
            {/* Religious Difficulty Picker: Medium / Hard */}
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-emerald-950">
                  اختر مستوى صعوبة الأسئلة الدينية:
                </h3>
                <p className="text-xs font-bold text-emerald-800/90 mt-0.5">
                  أسئلة عميقة ومختارة بعناية — اختر بين المستوى المتوسط أو الصعب قبل البدء
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 min-w-[230px]">
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setReligiousDifficulty('medium');
                  }}
                  className={`px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    religiousDifficulty === 'medium'
                      ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
                      : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                  }`}
                >
                  <Scale className="w-4 h-4" />
                  <span>متوسط</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setReligiousDifficulty('hard');
                  }}
                  className={`px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    religiousDifficulty === 'hard'
                      ? 'bg-gradient-to-l from-emerald-700 to-teal-700 border-emerald-800 text-white shadow-sm'
                      : 'bg-white border-emerald-200 text-emerald-950 hover:border-emerald-400'
                  }`}
                >
                  <Flame className="w-4 h-4" />
                  <span>صعب 🔥</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {RELIGIOUS_EDU_GAMES.map((g) => {
                const levelCount = g.questions.filter(
                  (q) => q.difficulty === religiousDifficulty
                ).length;
                return (
                  <div
                    key={g.id}
                    className="rounded-3xl bg-emerald-50/40 border-2 border-emerald-200 hover:border-emerald-500 p-5 flex flex-col justify-between gap-4 transition"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-14 h-14 rounded-2xl bg-white border border-emerald-200 flex items-center justify-center text-3xl shrink-0 shadow-xs">
                        {g.icon}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-black text-emerald-950">{g.title}</h3>
                          <span className="text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800">
                            {g.badge}
                          </span>
                        </div>
                        <p className="text-xs font-extrabold text-emerald-700">{g.subtitle}</p>
                        <p className="text-xs text-emerald-900/80 font-readex leading-relaxed">
                          {g.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-emerald-100">
                      <span className="text-xs font-black text-emerald-700 tabular-nums">
                        {levelCount} أسئلة ({religiousDifficulty === 'hard' ? 'مستوى صعب' : 'مستوى متوسط'})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStartReligiousGame(g)}
                        className={`px-5 py-2.5 rounded-xl bg-gradient-to-l ${g.accentGradient} text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>العب الآن</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
