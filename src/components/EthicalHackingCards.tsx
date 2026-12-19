import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  Scale,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  EthicalHackingDifficulty,
  EthicalHackingLesson,
} from '../types/sora';
import {
  ACADEMY_DIFFICULTY_LABELS,
  ETHICAL_HACKING_CURRICULUM,
  LEGAL_TRAINING_PLATFORMS,
} from '../utils/ethicalHackingCurriculum';
import {
  loadAcademyProgress,
  markLessonCompleted,
  recordLessonQuizScore,
  toggleModuleCompleted,
  type AcademyProgressState,
} from '../utils/academyProgress';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface EthicalHackingLessonCardProps {
  lesson: EthicalHackingLesson;
  onAskNextTopic?: (topicPrompt: string) => void;
}

export function EthicalHackingLessonCard({
  lesson,
  onAskNextTopic,
}: EthicalHackingLessonCardProps) {
  type TabId = 'course' | 'code' | 'lab' | 'quiz';
  const [activeTab, setActiveTab] = useState<TabId>('course');
  const [codeView, setCodeView] = useState<'both' | 'vulnerable' | 'secure'>('both');
  const [copiedSecure, setCopiedSecure] = useState(false);

  const [progress, setProgress] = useState<AcademyProgressState>(() =>
    loadAcademyProgress()
  );
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const matchedModule = useMemo(
    () => ETHICAL_HACKING_CURRICULUM.find((m) => m.track === lesson.track),
    [lesson.track]
  );

  const isCompleted =
    progress.completedSlugs.includes(lesson.slug) ||
    (matchedModule
      ? progress.completedModuleIds.includes(matchedModule.id)
      : false);

  const savedQuizBest = progress.bestQuizScores[lesson.slug];

  const quizScore = useMemo(() => {
    if (!quizSubmitted) return 0;
    return lesson.quiz.reduce(
      (acc, q) => acc + (selectedAnswers[q.id] === q.correctIndex ? 1 : 0),
      0
    );
  }, [lesson.quiz, quizSubmitted, selectedAnswers]);

  const allQuizAnswered =
    lesson.quiz.length > 0 &&
    lesson.quiz.every((q) => typeof selectedAnswers[q.id] === 'number');

  const handleSubmitQuiz = () => {
    if (!allQuizAnswered) return;
    const score = lesson.quiz.reduce(
      (acc, q) => acc + (selectedAnswers[q.id] === q.correctIndex ? 1 : 0),
      0
    );
    setQuizSubmitted(true);
    let next = recordLessonQuizScore(lesson.slug, score, lesson.quiz.length);
    if (score === lesson.quiz.length || score / lesson.quiz.length >= 0.7) {
      next = markLessonCompleted(lesson.slug, matchedModule?.id);
    }
    setProgress(next);
  };

  const handleResetQuiz = () => {
    setSelectedAnswers({});
    setQuizSubmitted(false);
  };

  const handleToggleCompleted = () => {
    if (matchedModule) {
      setProgress(toggleModuleCompleted(matchedModule.id, lesson.slug));
      return;
    }
    setProgress(markLessonCompleted(lesson.slug));
  };

  const handleCopySecureCode = async () => {
    if (!lesson.vulnerableVsSecure?.secureCode) return;
    try {
      await navigator.clipboard.writeText(lesson.vulnerableVsSecure.secureCode);
      setCopiedSecure(true);
      window.setTimeout(() => setCopiedSecure(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof BookOpen; hidden?: boolean }> = [
    { id: 'course', label: 'Cours', icon: BookOpen },
    {
      id: 'code',
      label: 'Code comparé',
      icon: Code2,
      hidden: !lesson.vulnerableVsSecure,
    },
    { id: 'lab', label: 'Labo sûr', icon: FlaskConical },
    {
      id: 'quiz',
      label: `Quiz (${lesson.quiz.length})`,
      icon: HelpCircle,
      hidden: lesson.quiz.length === 0,
    },
  ];

  return (
    <div className="mt-4 rounded-2xl border border-[#E2E0D8] dark:border-[#262E35] bg-[#FAF9F6] dark:bg-[#14191D] overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-4 border-b border-[#E6E4DC] dark:border-[#232B31] flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span>{lesson.trackLabel}</span>
            </span>
            <span className="text-[#A1A1AA] dark:text-[#525B63]">·</span>
            <span className="text-[#52525B] dark:text-[#A1A8B0]">
              {lesson.difficultyLabel}
            </span>
            <span className="text-[#A1A1AA] dark:text-[#525B63]">·</span>
            <span className="inline-flex items-center gap-1 text-[#52525B] dark:text-[#A1A8B0] tabular-nums">
              <Clock className="w-3 h-3" />
              <span>{lesson.durationMinutes} min</span>
            </span>
          </div>
          <h4 className="text-base font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
            {lesson.title}
          </h4>
          <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            {lesson.summary}
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleCompleted}
          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isCompleted
              ? 'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E]/10 dark:bg-[#2DD4BF]/10 text-[#0F766E] dark:text-[#2DD4BF]'
              : 'border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#1B2126] text-[#3F3F46] dark:text-[#D4D4D8] hover:border-[#0F766E] dark:hover:border-[#2DD4BF]'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{isCompleted ? 'Maîtrisé' : 'Marquer maîtrisé'}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="px-3 sm:px-5 pt-2.5 border-b border-[#E6E4DC] dark:border-[#232B31] flex items-center gap-1 overflow-x-auto no-scrollbar bg-[#F3F2ED]/60 dark:bg-[#111519]">
        {tabs
          .filter((t) => !t.hidden)
          .map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#0F766E] dark:border-[#2DD4BF] text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'border-transparent text-[#52525B] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F1F0EA]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        {savedQuizBest && (
          <span className="ml-auto pr-1 text-[11px] text-[#0F766E] dark:text-[#2DD4BF] font-medium whitespace-nowrap shrink-0 tabular-nums">
            Meilleur score : {savedQuizBest.score}/{savedQuizBest.total}
          </span>
        )}
      </div>

      {/* Tab Content */}
      <div className="p-4 sm:p-5 space-y-4">
        {activeTab === 'course' && (
          <>
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-[#DCEAE7] dark:border-[#1E3533] bg-[#F1F8F6] dark:bg-[#12201F] text-xs text-[#115E59] dark:text-[#99F6E4] leading-relaxed">
              <Scale className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{lesson.legalFramework}</span>
            </div>

            {lesson.learningObjectives.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-semibold uppercase tracking-wide text-[#52525B] dark:text-[#9CA3AF]">
                  Objectifs de cette leçon
                </h5>
                <ul className="space-y-1.5">
                  {lesson.learningObjectives.map((obj, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs sm:text-sm text-[#27272A] dark:text-[#E4E4E7]"
                    >
                      <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-1" />
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-3">
              <h5 className="text-xs font-semibold uppercase tracking-wide text-[#52525B] dark:text-[#9CA3AF]">
                Concepts clés &amp; posture défensive
              </h5>
              <div className="grid grid-cols-1 gap-3">
                {lesson.keyConcepts.map((concept, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] space-y-2"
                  >
                    <div className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                      <span className="text-[#0F766E] dark:text-[#2DD4BF] tabular-nums mr-1.5">
                        0{idx + 1}.
                      </span>
                      {concept.title}
                    </div>
                    <p className="text-xs sm:text-sm text-[#3F3F46] dark:text-[#C9CDD2] leading-relaxed">
                      {concept.explanation}
                    </p>
                    <div className="flex items-start gap-2 pt-2 border-t border-[#EFEFE9] dark:border-[#232B31] text-xs text-[#115E59] dark:text-[#5EEAD4]">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-medium">Défense :</strong>{' '}
                        {concept.defenseTip}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === 'code' && lesson.vulnerableVsSecure && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h5 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                  {lesson.vulnerableVsSecure.label}
                </h5>
                <p className="text-xs text-[#52525B] dark:text-[#A1A8B0] mt-0.5">
                  {lesson.vulnerableVsSecure.whyItMatters}
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] p-0.5 shrink-0">
                {(
                  [
                    { id: 'both', label: 'Côte à côte' },
                    { id: 'vulnerable', label: 'À risque' },
                    { id: 'secure', label: 'Sécurisé' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCodeView(opt.id)}
                    className={`min-h-[34px] px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      codeView === opt.id
                        ? 'bg-[#0F766E] text-white'
                        : 'text-[#52525B] dark:text-[#A1A8B0] hover:text-[#18181B] dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`grid gap-3 ${
                codeView === 'both' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {(codeView === 'both' || codeView === 'vulnerable') && (
                <div className="rounded-xl border border-[#F0CFCB] dark:border-[#4A2524] bg-[#FDF6F5] dark:bg-[#1E1414] overflow-hidden">
                  <div className="px-3 py-2 border-b border-[#F0CFCB] dark:border-[#4A2524] flex items-center justify-between text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]">
                    <span>Motif vulnérable (conceptuel)</span>
                    <span className="font-mono text-[11px] opacity-80">
                      {lesson.vulnerableVsSecure.language}
                    </span>
                  </div>
                  <pre className="p-3 text-xs font-mono text-[#3B1817] dark:text-[#FDE8E8] overflow-x-auto leading-relaxed whitespace-pre">
                    {lesson.vulnerableVsSecure.vulnerableCode}
                  </pre>
                </div>
              )}

              {(codeView === 'both' || codeView === 'secure') && (
                <div className="rounded-xl border border-[#CBE6DE] dark:border-[#1E413B] bg-[#F3FAF8] dark:bg-[#101F1D] overflow-hidden">
                  <div className="px-3 py-2 border-b border-[#CBE6DE] dark:border-[#1E413B] flex items-center justify-between text-xs font-medium text-[#0F766E] dark:text-[#5EEAD4]">
                    <span>Correction sécurisée (production)</span>
                    <button
                      type="button"
                      onClick={() => void handleCopySecureCode()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedSecure ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 text-xs font-mono text-[#0D2B27] dark:text-[#DCFBF5] overflow-x-auto leading-relaxed whitespace-pre">
                    {lesson.vulnerableVsSecure.secureCode}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'lab' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] space-y-2">
              <div className="flex items-start gap-2">
                <FlaskConical className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                <div>
                  <h5 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                    {lesson.safeLabExercise.title}
                  </h5>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A8B0] mt-0.5">
                    Environnement : {lesson.safeLabExercise.environment}
                  </p>
                </div>
              </div>

              <ol className="pt-2 space-y-2">
                {lesson.safeLabExercise.steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-[#27272A] dark:text-[#E4E4E7]"
                  >
                    <span className="w-5 h-5 rounded-md bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] text-[11px] font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="pt-2.5 mt-2 border-t border-[#EFEFE9] dark:border-[#232B31] text-xs text-[#3F3F46] dark:text-[#C9CDD2]">
                <strong className="font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                  Résultat attendu :
                </strong>{' '}
                {lesson.safeLabExercise.expectedOutcome}
              </div>
            </div>

            {lesson.safeLabExercise.recommendedPlatforms.length > 0 && (
              <div className="space-y-2">
                <h6 className="text-xs font-semibold uppercase tracking-wide text-[#52525B] dark:text-[#9CA3AF]">
                  Plateformes légales recommandées
                </h6>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {lesson.safeLabExercise.recommendedPlatforms
                    .filter((p) => isSafeHttpUrl(p.url))
                    .map((platform) => (
                      <a
                        key={platform.url}
                        href={platform.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors"
                      >
                        <span className="truncate">{platform.name}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                      </a>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'quiz' && lesson.quiz.length > 0 && (
          <div className="space-y-4">
            {lesson.quiz.map((q, qIdx) => {
              const chosen = selectedAnswers[q.id];
              const isCorrect = chosen === q.correctIndex;
              return (
                <div
                  key={q.id}
                  className="p-3.5 rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-white dark:bg-[#181E23] space-y-2.5"
                >
                  <p className="text-xs sm:text-sm font-medium text-[#18181B] dark:text-[#F5F4EF]">
                    <span className="text-[#0F766E] dark:text-[#2DD4BF] tabular-nums mr-1.5">
                      Q{qIdx + 1}.
                    </span>
                    {q.question}
                  </p>
                  <div className="space-y-1.5">
                    {q.options.map((opt, optIdx) => {
                      const isSelected = chosen === optIdx;
                      const isRightOption = optIdx === q.correctIndex;
                      let optionCls =
                        'border-[#E6E4DC] dark:border-[#2A3339] bg-[#FAF9F6] dark:bg-[#14191D] text-[#27272A] dark:text-[#E4E4E7] hover:border-[#0F766E] dark:hover:border-[#2DD4BF]';
                      if (quizSubmitted) {
                        if (isRightOption) {
                          optionCls =
                            'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E]/10 dark:bg-[#2DD4BF]/12 text-[#0F514C] dark:text-[#CCFBF1]';
                        } else if (isSelected && !isRightOption) {
                          optionCls =
                            'border-[#DC2626] dark:border-[#F87171] bg-[#DC2626]/10 dark:bg-[#F87171]/10 text-[#991B1B] dark:text-[#FECACA]';
                        }
                      } else if (isSelected) {
                        optionCls =
                          'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F514C] dark:text-[#CCFBF1]';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() =>
                            setSelectedAnswers((prev) => ({
                              ...prev,
                              [q.id]: optIdx,
                            }))
                          }
                          className={`w-full text-left px-3 py-2 rounded-lg border text-xs sm:text-sm transition-colors flex items-center justify-between gap-2 ${
                            quizSubmitted ? 'cursor-default' : 'cursor-pointer'
                          } ${optionCls}`}
                        >
                          <span>{opt}</span>
                          {quizSubmitted && isRightOption && (
                            <CheckCircle2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                          )}
                          {quizSubmitted && isSelected && !isRightOption && (
                            <XCircle className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && (
                    <p
                      className={`text-xs pt-1.5 border-t border-[#EFEFE9] dark:border-[#232B31] leading-relaxed ${
                        isCorrect
                          ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                          : 'text-[#991B1B] dark:text-[#FCA5A5]'
                      }`}
                    >
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {quizSubmitted ? (
                <>
                  <div className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
                    Score : {quizScore} / {lesson.quiz.length}{' '}
                    <span className="text-xs font-normal text-[#52525B] dark:text-[#A1A8B0]">
                      {quizScore === lesson.quiz.length
                        ? '— Parfait ! Leçon validée.'
                        : quizScore / lesson.quiz.length >= 0.7
                        ? '— Très bien ! Leçon validée.'
                        : '— Relisez l’onglet Cours et réessayez.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetQuiz}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs font-medium text-[#18181B] dark:text-[#F1F0EA] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Refaire le quiz
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!allQuizAnswered}
                  onClick={handleSubmitQuiz}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs sm:text-sm font-medium hover:bg-[#115E59] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Valider mes réponses</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Next topic suggestions */}
        {lesson.nextTopicSuggestions.length > 0 && onAskNextTopic && (
          <div className="pt-3 border-t border-[#E6E4DC] dark:border-[#232B31] space-y-2">
            <span className="text-[11px] font-medium text-[#52525B] dark:text-[#9CA3AF]">
              Poursuivre votre progression
            </span>
            <div className="flex flex-wrap gap-2">
              {lesson.nextTopicSuggestions.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() =>
                    onAskNextTopic(
                      `Sora, enseigne-moi maintenant le sujet suivant en piratage éthique : « ${topic} », avec un exemple concret, un atelier sûr et un quiz.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#181E23] text-xs text-[#27272A] dark:text-[#E4E4E7] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  <span>{topic}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export interface EthicalHackingAcademyPanelProps {
  onStartLesson?: (prompt: string) => void;
}

export function EthicalHackingAcademyPanel({
  onStartLesson,
}: EthicalHackingAcademyPanelProps) {
  const [progress, setProgress] = useState<AcademyProgressState>(() =>
    loadAcademyProgress()
  );
  const [difficultyFilter, setDifficultyFilter] = useState<
    'all' | EthicalHackingDifficulty
  >('all');
  const [customTopic, setCustomTopic] = useState('');

  const filteredModules = useMemo(() => {
    if (difficultyFilter === 'all') return ETHICAL_HACKING_CURRICULUM;
    return ETHICAL_HACKING_CURRICULUM.filter(
      (m) => m.difficulty === difficultyFilter
    );
  }, [difficultyFilter]);

  const completedCount = ETHICAL_HACKING_CURRICULUM.filter((m) =>
    progress.completedModuleIds.includes(m.id)
  ).length;
  const pct = Math.round(
    (completedCount / Math.max(1, ETHICAL_HACKING_CURRICULUM.length)) * 100
  );

  const handleToggle = (moduleId: string, track: string) => {
    setProgress(toggleModuleCompleted(moduleId, track));
  };

  const handleAskCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customTopic.trim();
    if (!cleaned || !onStartLesson) return;
    setCustomTopic('');
    onStartLesson(
      `Sora, enseigne-moi un cours complet de piratage éthique sur « ${cleaned} » (concepts, comparaison code vulnérable vs sécurisé, atelier de laboratoire légal et quiz).`
    );
  };

  return (
    <div className="space-y-6">
      {/* Intro & Progress Summary */}
      <div className="p-5 sm:p-6 rounded-2xl border border-[#E6E5DF] dark:border-[#252D33] bg-white dark:bg-[#151A1E] space-y-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              <GraduationCap className="w-4 h-4" />
              <span>Académie Éthique · Parcours progressif</span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
              Apprenez le piratage éthique étape par étape avec Sora
            </h3>
            <p className="text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
              Neuf modules pratiques couvrant la reconnaissance passive, OWASP Top 10, la sécurité API, le durcissement réseau, la cryptographie et la réponse à incident — toujours dans un cadre légal, défensif et autorisé.
            </p>
          </div>

          <div className="md:text-right shrink-0 space-y-1">
            <div className="text-2xl font-bold tracking-tight text-[#18181B] dark:text-[#F5F4EF] tabular-nums">
              {completedCount} / {ETHICAL_HACKING_CURRICULUM.length}
            </div>
            <div className="text-xs text-[#52525B] dark:text-[#A1A8B0] tabular-nums">
              modules validés ({pct}%)
            </div>
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-[#EFEFE9] dark:bg-[#232B31] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-start gap-2.5 p-3 rounded-xl border border-[#DCEAE7] dark:border-[#1E3533] bg-[#F1F8F6] dark:bg-[#12201F] text-xs text-[#115E59] dark:text-[#99F6E4] leading-relaxed">
          <Scale className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Cadre strictement légal et défensif (Loi n° 2008-11 sur la cybercriminalité au Sénégal) : les cours, démonstrations de code comparé et exercices s’exécutent uniquement sur vos propres environnements de test ou sur des plateformes d’entraînement autorisées.
          </span>
        </div>

        {/* Custom topic launcher */}
        {onStartLesson && (
          <form onSubmit={handleAskCustom} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Demander une leçon sur mesure (ex. CSRF, CORS, durcissement SSH, Argon2id...)"
              className="min-h-[44px] sm:min-h-0 flex-1 px-3.5 py-2 text-sm bg-[#FAF9F6] dark:bg-[#111518] border border-[#DCDCD5] dark:border-[#2A3339] rounded-lg text-[#18181B] dark:text-[#F1F0EA] placeholder:text-[#71717A] dark:placeholder:text-[#7E8790] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 dark:focus:ring-[#2DD4BF]/30"
            />
            <button
              type="submit"
              disabled={!customTopic.trim()}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Créer la leçon</span>
            </button>
          </form>
        )}
      </div>

      {/* Difficulty filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'all', label: 'Tous les niveaux' },
            { id: 'debutant', label: 'Débutant' },
            { id: 'intermediaire', label: 'Intermédiaire' },
            { id: 'avance', label: 'Avancé' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setDifficultyFilter(item.id)}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              difficultyFilter === item.id
                ? 'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E] text-white dark:bg-[#2DD4BF] dark:text-[#0E1113]'
                : 'border-[#DCDCD5] dark:border-[#2A3339] bg-white dark:bg-[#151A1E] text-[#52525B] dark:text-[#A1A8B0] hover:text-[#18181B] dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Modules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredModules.map((mod) => {
          const done = progress.completedModuleIds.includes(mod.id);
          return (
            <div
              key={mod.id}
              className={`flex flex-col justify-between p-4 sm:p-5 rounded-2xl border bg-white dark:bg-[#151A1E] transition-colors ${
                done
                  ? 'border-[#0F766E]/60 dark:border-[#2DD4BF]/50'
                  : 'border-[#E6E5DF] dark:border-[#252D33]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#52525B] dark:text-[#9CA3AF]">
                  <span className="tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                    Module 0{mod.order}
                  </span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span>{ACADEMY_DIFFICULTY_LABELS[mod.difficulty]}</span>
                    <span>·</span>
                    <span>{mod.durationMinutes} min</span>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm sm:text-base font-semibold text-[#18181B] dark:text-[#F5F4EF] leading-snug">
                    {mod.title}
                  </h4>
                  <p className="mt-1 text-xs sm:text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
                    {mod.subtitle}
                  </p>
                </div>

                <ul className="space-y-1">
                  {mod.topics.map((topic) => (
                    <li
                      key={topic}
                      className="flex items-start gap-2 text-xs text-[#3F3F46] dark:text-[#C9CDD2]"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>

                <p className="text-[11px] text-[#71717A] dark:text-[#8B949E]">
                  Repère certification : {mod.certAlignment}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-[#EFEFE9] dark:border-[#232B31] flex items-center gap-2">
                {onStartLesson && (
                  <button
                    type="button"
                    onClick={() => onStartLesson(mod.promptTemplate)}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Étudier avec Sora</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleToggle(mod.id, mod.track)}
                  title={done ? 'Marquer comme non terminé' : 'Marquer comme maîtrisé'}
                  className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    done
                      ? 'border-[#0F766E] dark:border-[#2DD4BF] bg-[#0F766E]/10 dark:bg-[#2DD4BF]/10 text-[#0F766E] dark:text-[#2DD4BF]'
                      : 'border-[#DCDCD5] dark:border-[#2A3339] text-[#52525B] dark:text-[#A1A8B0] hover:border-[#0F766E] dark:hover:border-[#2DD4BF]'
                  }`}
                >
                  {done ? 'Validé' : 'Valider'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legal Training Platforms */}
      <div className="p-5 rounded-2xl border border-[#E6E5DF] dark:border-[#252D33] bg-white dark:bg-[#151A1E] space-y-3">
        <h4 className="text-sm font-semibold text-[#18181B] dark:text-[#F5F4EF]">
          Laboratoires légaux pour pratiquer en toute sécurité
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {LEGAL_TRAINING_PLATFORMS.map((p) => (
            <a
              key={p.url}
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-3 rounded-xl border border-[#E6E4DC] dark:border-[#232B31] bg-[#FAF9F6] dark:bg-[#111518] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] transition-colors flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#18181B] dark:text-[#F5F4EF]">
                <span>{p.name}</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              </div>
              <p className="text-[11px] text-[#52525B] dark:text-[#A1A8B0]">
                {p.focus}
              </p>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
