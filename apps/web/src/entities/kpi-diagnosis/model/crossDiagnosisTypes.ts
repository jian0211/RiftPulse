import type {
  CompetencyId,
  CrossDiagnosisPatternId,
  KpiGrade,
  KpiHorizon,
  KpiId,
  KpiStatus,
  PersonalContribKpiId,
  WinPillarId,
} from '@riftpulse/domain';
import type {
  AnalyzedMatch,
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  Role,
} from '../../../shared/model/index.ts';
import type {
  DualAxisDiagnosis,
  KpiScorecardRow,
  ScoreBandLabel,
  TeamScore100,
  TopActionItem,
} from './kpiTypes.ts';

export interface AppearanceSample {
  match: AnalyzedMatch;
  player: PlayerMatchMetrics;
  enemy?: EnemyPlayerSlot;
}

export interface IndividualLayerMetricRow {
  id: string;
  layer: 'common' | 'role' | 'archetype';
  label: string;
  shortLabel: string;
  actualDisplay: string;
  baselineDisplay: string;
  points: number;
  maxPoints: number;
  baselinePct: number; // 0~130 normalized vs baseline=100
  status: KpiStatus;
  statusLabel: '충족' | '주의' | '미달' | '누락';
  winAvgDisplay: string | null;
  lossAvgDisplay: string | null;
  note: string;
}

export interface IndividualThreeLayerScore {
  totalScore: number; // 0~100
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
  gradeCapped: boolean;
  capReason: string | null;
  commonScore: number; // 0~40
  roleScore: number; // 0~30
  archetypeScore: number; // 0~30
  primaryArchetypes: Array<{
    archetypeId: string;
    label: string;
    games: number;
    avgScorePct: number;
  }>;
  commonMetrics: IndividualLayerMetricRow[]; // 4 × 10 = 40
  roleMetrics: IndividualLayerMetricRow[]; // 2 × 15 = 30
  archetypeMetrics: IndividualLayerMetricRow[]; // normalized to 30
}

export interface PersonalTeamContributionRow {
  id: PersonalContribKpiId;
  label: string;
  shortLabel: string;
  baselineDisplay: string;
  actualDisplay: string;
  winAvgDisplay: string | null;
  lossAvgDisplay: string | null;
  points: number; // 0~20
  maxPoints: 20;
  baselinePct: number; // 0~130
  passRatePct: number;
  status: KpiStatus;
  statusLabel: '충족' | '주의' | '미달' | '누락';
  severityScore: number;
  note: string;
}

export interface PersonalTeamContributionScore {
  totalScore: number; // 0~100
  grade: KpiGrade;
  statusLabel: ScoreBandLabel;
  pass: number;
  warn: number;
  fail: number;
  rows: PersonalTeamContributionRow[];
}

export interface FiveCompetencyItem {
  id: CompetencyId;
  order: number;
  title: string;
  checkQuestion: string;
  mappedPillarIds: WinPillarId[];
  mappedPillarLabels: string[];
  mappedKpiIds: KpiId[];
  status: KpiStatus;
  statusLabel: string;
  scorePct: number;
  evidenceSummary: string;
}

export interface MemberCrossProfile {
  memberKey: string;
  displayName: string;
  primaryRole: Role | null;
  games: number;
  wins: number;
  winRate: number;
  indScorePct: number;
  teamScorePct: number;
  gap: number;
  patternId: CrossDiagnosisPatternId;
  patternLabel: string;
  keyLeakage: string;
}

export interface PhaseTurnDiagnostic {
  phaseKey: 'early' | 'mid' | 'late';
  phaseLabel: string;
  timeWindow: string;
  status: KpiStatus;
  statusLabel: string;
  evidence: string;
  diagnosis: string;
}

export interface DataGapSuggestion {
  id: string;
  title: string;
  missingMetrics: string;
  whyNeeded: string;
  collectionHint: string;
}

export interface AvailableRoleSummary {
  role: Role;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}

export interface KpiBaselineSpecItem {
  id: KpiId;
  group: 'individual' | 'team';
  name: string;
  baseline: string;
  flexibilityNote: string;
  competencyId: CompetencyId;
  pillarId: WinPillarId;
}

export interface KpiCrossDiagnosisReport {
  targetScope: string; // 'TEAM' or memberKey
  targetLabel: string;
  targetRole: Role | null;
  roleFilter: Role | 'ALL';
  availableRoles: AvailableRoleSummary[];
  horizon: KpiHorizon;
  horizonLabel: string;
  selectedMatchId: string | null;
  availableMatches: AnalyzedMatch[];
  scopedMatches: AnalyzedMatch[];
  matchCount: number;
  wins: number;
  losses: number;
  winRate: number;
  individualSummary: {
    pass: number;
    warn: number;
    fail: number;
    missing: number;
    scorePct: number;
  };
  teamSummary: {
    pass: number;
    warn: number;
    fail: number;
    missing: number;
    scorePct: number;
  };
  competencies: FiveCompetencyItem[];
  individualKpis: KpiScorecardRow[];
  teamKpis: KpiScorecardRow[];
  crossDiagnosis: {
    patternId: CrossDiagnosisPatternId;
    patternTitle: string;
    patternTag: string;
    headline: string;
    gapSummary: string;
    primaryCompetencyLabel: string;
    detailParagraphs: string[];
    phaseBreakdowns: PhaseTurnDiagnostic[];
    memberMatrix: MemberCrossProfile[];
  };
  topActions: TopActionItem[];
  individualTopActions: TopActionItem[];
  personalDualTopActions: TopActionItem[];
  teamScore100: TeamScore100;
  individualThreeLayer: IndividualThreeLayerScore | null;
  personalTeamContribution: PersonalTeamContributionScore | null;
  dualAxisVerdict: DualAxisDiagnosis | null;
  dataGapSuggestions: DataGapSuggestion[];
}
