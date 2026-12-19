const STORAGE_KEY = 'sora_academy_progress_v1';

export interface AcademyProgressState {
  completedSlugs: string[];
  completedModuleIds: string[];
  bestQuizScores: Record<string, { score: number; total: number; updatedAt: number }>;
}

const EMPTY_PROGRESS: AcademyProgressState = {
  completedSlugs: [],
  completedModuleIds: [],
  bestQuizScores: {},
};

export function loadAcademyProgress(): AcademyProgressState {
  if (typeof window === 'undefined') return EMPTY_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<AcademyProgressState>;
    return {
      completedSlugs: Array.isArray(parsed.completedSlugs)
        ? parsed.completedSlugs.filter((s): s is string => typeof s === 'string')
        : [],
      completedModuleIds: Array.isArray(parsed.completedModuleIds)
        ? parsed.completedModuleIds.filter((s): s is string => typeof s === 'string')
        : [],
      bestQuizScores:
        parsed.bestQuizScores && typeof parsed.bestQuizScores === 'object'
          ? parsed.bestQuizScores
          : {},
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

function saveAcademyProgress(next: AcademyProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleModuleCompleted(
  moduleId: string,
  trackSlug?: string
): AcademyProgressState {
  const current = loadAcademyProgress();
  const has = current.completedModuleIds.includes(moduleId);
  const completedModuleIds = has
    ? current.completedModuleIds.filter((id) => id !== moduleId)
    : [...current.completedModuleIds, moduleId];
  const completedSlugs =
    trackSlug && !has && !current.completedSlugs.includes(trackSlug)
      ? [...current.completedSlugs, trackSlug]
      : current.completedSlugs;
  const next: AcademyProgressState = {
    ...current,
    completedModuleIds,
    completedSlugs,
  };
  saveAcademyProgress(next);
  return next;
}

export function markLessonCompleted(
  lessonSlug: string,
  moduleId?: string
): AcademyProgressState {
  const current = loadAcademyProgress();
  const completedSlugs = current.completedSlugs.includes(lessonSlug)
    ? current.completedSlugs
    : [...current.completedSlugs, lessonSlug];
  const completedModuleIds =
    moduleId && !current.completedModuleIds.includes(moduleId)
      ? [...current.completedModuleIds, moduleId]
      : current.completedModuleIds;
  const next: AcademyProgressState = {
    ...current,
    completedSlugs,
    completedModuleIds,
  };
  saveAcademyProgress(next);
  return next;
}

export function recordLessonQuizScore(
  lessonSlug: string,
  score: number,
  total: number
): AcademyProgressState {
  const current = loadAcademyProgress();
  const prev = current.bestQuizScores[lessonSlug];
  const shouldUpdate =
    !prev ||
    score / Math.max(1, total) >= prev.score / Math.max(1, prev.total);
  const bestQuizScores = shouldUpdate
    ? {
        ...current.bestQuizScores,
        [lessonSlug]: { score, total, updatedAt: Date.now() },
      }
    : current.bestQuizScores;
  const next: AcademyProgressState = {
    ...current,
    bestQuizScores,
  };
  saveAcademyProgress(next);
  return next;
}
