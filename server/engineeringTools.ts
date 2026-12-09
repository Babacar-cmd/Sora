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
