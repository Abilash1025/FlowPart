import {
  Project,
  ProjectRisk,
  RiskScaleConfig,
} from '../models/project.model';

export type RiskSeverityBand = 'low' | 'medium' | 'high' | 'critical';

export interface EvaluatedRisk {
  risk: ProjectRisk;
  score: number;
  maxPossibleScore: number;
  normalizedPercent: number;
  severity: RiskSeverityBand;
  isHighPriority: boolean;
  linkedTaskNames: string[];
  linkedMilestoneNames: string[];
}

export interface RiskAnalyticsSummary {
  scale: RiskScaleConfig;
  evaluatedRisks: EvaluatedRisk[];
  highPriorityRisks: EvaluatedRisk[];
  totalRiskExposure: number;
  averageRiskScore: number;
  matrixCounts: number[][]; // [probIndex 0..N-1][impactIndex 0..N-1]
  byCategory: { category: string; count: number; exposure: number }[];
  trendSeries: { date: string; totalScore: number }[];
}

export const DEFAULT_RISK_SCALE_5: RiskScaleConfig = {
  maxScale: 5,
  highThreshold: 12,
  mediumThreshold: 6,
  probabilityLabels: ['1 - Rare', '2 - Unlikely', '3 - Possible', '4 - Likely', '5 - Almost Certain'],
  impactLabels: ['1 - Negligible', '2 - Minor', '3 - Moderate', '4 - Major', '5 - Severe'],
};

/**
 * Algorithm 11: Configurable Probability-Impact Risk Scoring & Exposure Mapping
 */
export function evaluateProjectRisks(
  project: Pick<Project, 'risks' | 'riskScale' | 'tasks' | 'milestones'>
): RiskAnalyticsSummary {
  const scale: RiskScaleConfig = project.riskScale ?? DEFAULT_RISK_SCALE_5;
  const maxN = scale.maxScale;
  const maxPossibleScore = maxN * maxN;
  const criticalThreshold = Math.round(maxPossibleScore * 0.75);

  const taskMap = new Map((project.tasks ?? []).map((t) => [t.id, t.name]));
  const msMap = new Map((project.milestones ?? []).map((m) => [m.id, m.name]));

  const matrixCounts: number[][] = Array.from({ length: maxN }, () =>
    Array.from({ length: maxN }, () => 0)
  );

  const evaluatedRisks: EvaluatedRisk[] = (project.risks ?? []).map((risk) => {
    const p = Math.max(1, Math.min(maxN, Math.round(risk.probability || 1)));
    const imp = Math.max(1, Math.min(maxN, Math.round(risk.impact || 1)));
    const score = p * imp;
    const normalizedPercent = Math.round((score / maxPossibleScore) * 100);

    if (risk.status !== 'resolved') {
      matrixCounts[p - 1][imp - 1] += 1;
    }

    let severity: RiskSeverityBand = 'low';
    if (score >= criticalThreshold) {
      severity = 'critical';
    } else if (score >= scale.highThreshold) {
      severity = 'high';
    } else if (score >= scale.mediumThreshold) {
      severity = 'medium';
    }

    const isHighPriority =
      risk.status !== 'resolved' &&
      (severity === 'high' || severity === 'critical');

    return {
      risk: { ...risk, probability: p, impact: imp },
      score,
      maxPossibleScore,
      normalizedPercent,
      severity,
      isHighPriority,
      linkedTaskNames: risk.relatedTaskIds
        .map((id) => taskMap.get(id))
        .filter((v): v is string => Boolean(v)),
      linkedMilestoneNames: risk.relatedMilestoneIds
        .map((id) => msMap.get(id))
        .filter((v): v is string => Boolean(v)),
    };
  });

  evaluatedRisks.sort((a, b) => b.score - a.score);

  const activeEval = evaluatedRisks.filter((e) => e.risk.status !== 'resolved');
  const totalRiskExposure = activeEval.reduce((sum, e) => sum + e.score, 0);
  const averageRiskScore =
    activeEval.length > 0
      ? Number((totalRiskExposure / activeEval.length).toFixed(1))
      : 0;

  const categoryMap = new Map<string, { count: number; exposure: number }>();
  for (const e of activeEval) {
    const prev = categoryMap.get(e.risk.category) ?? { count: 0, exposure: 0 };
    categoryMap.set(e.risk.category, {
      count: prev.count + 1,
      exposure: prev.exposure + e.score,
    });
  }
  const byCategory = Array.from(categoryMap.entries()).map(([category, v]) => ({
    category,
    count: v.count,
    exposure: v.exposure,
  }));

  // Aggregate risk history dates
  const dateTotals = new Map<string, number>();
  for (const e of evaluatedRisks) {
    for (const pt of e.risk.history ?? []) {
      dateTotals.set(pt.date, (dateTotals.get(pt.date) ?? 0) + pt.score);
    }
  }
  const trendSeries = Array.from(dateTotals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, totalScore]) => ({ date, totalScore }));

  return {
    scale,
    evaluatedRisks,
    highPriorityRisks: evaluatedRisks.filter((e) => e.isHighPriority),
    totalRiskExposure,
    averageRiskScore,
    matrixCounts,
    byCategory,
    trendSeries,
  };
}
