export interface DatasetAnalysisResult {
  label: string;
  count: number;
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  range: number;
  stdDev: number;
  p90: number;
  p95: number;
  iqr: number;
  outliers: number[];
  trend: 'hausse' | 'baisse' | 'stable' | 'insuffisant';
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

export function analyzeNumericDataset(
  rawValues: unknown,
  label = 'Série numérique'
): { ok: true; result: DatasetAnalysisResult } | { ok: false; error: string } {
  if (!Array.isArray(rawValues)) {
    return { ok: false, error: 'Les valeurs doivent être fournies sous forme de tableau numérique.' };
  }

  const values = rawValues
    .slice(0, 10000)
    .map((v) => (typeof v === 'number' ? v : Number(v)))
    .filter((v) => Number.isFinite(v));

  if (values.length === 0) {
    return { ok: false, error: 'Aucune valeur numérique valide trouvée.' };
  }

  const count = values.length;
  const sum = values.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;

  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[count - 1];
  const range = max - min;
  const median = percentile(sorted, 50);
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;
  const p90 = percentile(sorted, 90);
  const p95 = percentile(sorted, 95);

  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);

  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const outliers = values.filter((v) => v < lowerFence || v > upperFence).slice(0, 25);

  let trend: DatasetAnalysisResult['trend'] = 'insuffisant';
  if (count >= 4) {
    const mid = Math.floor(count / 2);
    const firstHalfMean =
      values.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
    const secondHalfMean =
      values.slice(mid).reduce((a, b) => a + b, 0) / (count - mid);
    const base = Math.abs(firstHalfMean) > 1e-9 ? Math.abs(firstHalfMean) : 1;
    const relChange = (secondHalfMean - firstHalfMean) / base;
    if (relChange > 0.05) {
      trend = 'hausse';
    } else if (relChange < -0.05) {
      trend = 'baisse';
    } else {
      trend = 'stable';
    }
  }

  return {
    ok: true,
    result: {
      label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 80) : 'Série numérique',
      count,
      sum: round4(sum),
      mean: round4(mean),
      median: round4(median),
      min: round4(min),
      max: round4(max),
      range: round4(range),
      stdDev: round4(stdDev),
      p90: round4(p90),
      p95: round4(p95),
      iqr: round4(iqr),
      outliers: outliers.map(round4),
      trend,
    },
  };
}

export interface SystemCriterionInput {
  name: string;
  weight: number;
}

export interface SystemOptionInput {
  name: string;
  category?: string;
  scores: Record<string, number>;
  strengths?: string[];
  tradeoffs?: string[];
}

export interface SystemEvaluationRankingItem {
  rank: number;
  name: string;
  category?: string;
  weightedScore10: number;
  weightedPercent: number;
  topCriterion: string;
  weakestCriterion: string;
  strengths: string[];
  tradeoffs: string[];
}

export interface SystemComparisonResult {
  context: string;
  criteriaNormalized: Array<{ name: string; weightPercent: number }>;
  ranking: SystemEvaluationRankingItem[];
  recommendedOption: string;
  scoreMargin10: number;
}

export function evaluateSystemOptions(raw: {
  context?: unknown;
  criteria?: unknown;
  options?: unknown;
}): { ok: true; result: SystemComparisonResult } | { ok: false; error: string } {
  const context =
    typeof raw.context === 'string' && raw.context.trim()
      ? raw.context.trim().slice(0, 160)
      : 'Comparaison de systèmes et technologies';

  const rawCriteria = Array.isArray(raw.criteria) ? raw.criteria.slice(0, 12) : [];
  const criteria: SystemCriterionInput[] = rawCriteria
    .map((c) => {
      const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
      const weight = Number(obj.weight);
      return {
        name,
        weight: Number.isFinite(weight) && weight > 0 ? weight : 1,
      };
    })
    .filter((c) => c.name.length > 0);

  if (criteria.length === 0) {
    return {
      ok: false,
      error: 'Fournissez au moins un critère de comparaison avec son poids.',
    };
  }

  const totalWeight = criteria.reduce((sum, c) => sum + c.weight, 0);
  const rawOptions = Array.isArray(raw.options) ? raw.options.slice(0, 12) : [];
  const options: SystemOptionInput[] = rawOptions
    .map((o) => {
      const obj = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
      const category =
        typeof obj.category === 'string' && obj.category.trim()
          ? obj.category.trim().slice(0, 50)
          : undefined;
      const rawScores = obj.scores;
      const scoreLookup = new Map<string, number>();
      if (Array.isArray(rawScores)) {
        for (const entry of rawScores) {
          if (entry && typeof entry === 'object') {
            const e = entry as Record<string, unknown>;
            if (typeof e.criterion === 'string') {
              scoreLookup.set(e.criterion.trim().toLowerCase(), Number(e.score));
            }
          }
        }
      } else if (rawScores && typeof rawScores === 'object') {
        for (const [k, v] of Object.entries(rawScores as Record<string, unknown>)) {
          scoreLookup.set(k.trim().toLowerCase(), Number(v));
        }
      }

      const scores: Record<string, number> = {};
      for (const crit of criteria) {
        const val = scoreLookup.get(crit.name.trim().toLowerCase()) ?? NaN;
        const clamped = Number.isFinite(val) ? Math.min(10, Math.max(0, val)) : 5;
        scores[crit.name] = round4(clamped);
      }
      const strengths = Array.isArray(obj.strengths)
        ? obj.strengths
            .slice(0, 5)
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 140))
        : [];
      const tradeoffs = Array.isArray(obj.tradeoffs)
        ? obj.tradeoffs
            .slice(0, 5)
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 140))
        : [];
      return { name, category, scores, strengths, tradeoffs };
    })
    .filter((o) => o.name.length > 0);

  if (options.length < 2) {
    return {
      ok: false,
      error: 'Fournissez au moins deux systèmes ou options technologiques à comparer.',
    };
  }

  const scored = options
    .map((opt) => {
      let weightedSum = 0;
      let topCriterion = criteria[0].name;
      let weakestCriterion = criteria[0].name;
      let topScore = -Infinity;
      let lowScore = Infinity;

      for (const crit of criteria) {
        const s = opt.scores[crit.name] ?? 5;
        weightedSum += s * (crit.weight / totalWeight);
        if (s > topScore) {
          topScore = s;
          topCriterion = crit.name;
        }
        if (s < lowScore) {
          lowScore = s;
          weakestCriterion = crit.name;
        }
      }

      const weightedScore10 = Math.round(weightedSum * 100) / 100;
      const weightedPercent = Math.round(weightedScore10 * 100) / 10;

      return {
        name: opt.name,
        category: opt.category,
        weightedScore10,
        weightedPercent,
        topCriterion,
        weakestCriterion,
        strengths: opt.strengths ?? [],
        tradeoffs: opt.tradeoffs ?? [],
      };
    })
    .sort((a, b) => b.weightedScore10 - a.weightedScore10);

  const ranking: SystemEvaluationRankingItem[] = scored.map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  const scoreMargin10 =
    ranking.length >= 2
      ? Math.round((ranking[0].weightedScore10 - ranking[1].weightedScore10) * 100) / 100
      : 0;

  return {
    ok: true,
    result: {
      context,
      criteriaNormalized: criteria.map((c) => ({
        name: c.name,
        weightPercent: Math.round((c.weight / totalWeight) * 1000) / 10,
      })),
      ranking,
      recommendedOption: ranking[0].name,
      scoreMargin10,
    },
  };
}

