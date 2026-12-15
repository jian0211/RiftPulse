import type {
  CompetencyId,
  DualAxisPatternId,
  KpiGrade,
  KpiId,
  KpiStatus,
  WinPillarId,
} from '@riftpulse/domain';
import type { DifficultyLevel, MetricKey } from '../../../shared/model/index.ts';

export type ScoreBandLabel = '최상' | '안정' | '양호' | '보완 필요' | '집중 교정';

export interface ScoreBandResult {
  score: number;
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
}

export interface TeamScore100 {
  totalScore: number;
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
  itemPoints: Record<string, number>;
}

export interface TeamKpiWinEvidence {
  kpiId: KpiId;
  label: string;
  targetLabel: string;
  metWinRate: number | null;
  missWinRate: number | null;
  metSample: number;
  missSample: number;
  winRateGap: number | null;
  note: string;
}

export interface DualAxisDiagnosis {
  patternId: DualAxisPatternId;
  tag: string;
  headline: string;
  summary: string;
  individualScore: number;
  individualGrade: KpiGrade;
  individualStatusLabel: ScoreBandLabel;
  contributionScore: number;
  contributionGrade: KpiGrade;
  contributionStatusLabel: ScoreBandLabel;
  gapDelta: number;
}

export interface KpiScorecardRow {
  id: KpiId;
  group: 'individual' | 'team';
  label: string;
  shortLabel: string;
  baselineDisplay: string;
  positionContext: string;
  actualDisplay: string;
  winAvgDisplay: string | null;
  lossAvgDisplay: string | null;
  passRatePct: number | null;
  baselinePct: number | null;
  status: KpiStatus;
  statusLabel: '충족' | '주의' | '미달' | '누락';
  severityScore: number;
  competencyId: CompetencyId;
  pillarId: WinPillarId;
  pillarLabel: string;
  dataQuality: 'direct' | 'proxy' | 'missing';
  measurementNote: string;
}

export interface TopActionItem<
  TMetricKey extends string = MetricKey,
  TDifficulty extends string = DifficultyLevel,
> {
  rank: 1 | 2 | 3;
  kpiId: KpiId;
  competencyId: CompetencyId;
  competencyLabel: string;
  pillarId: WinPillarId;
  metricKey: TMetricKey;
  difficulty: TDifficulty;
  title: string;
  situation: string;
  problem: string;
  action: string;
  currentValue: string;
  goalValue: string;
}
