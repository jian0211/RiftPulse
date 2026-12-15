import { AlertTriangle, CheckCircle2, type LucideIcon, MinusCircle } from 'lucide-react';
import type React from 'react';
import type {
  FiveCompetencyItem,
  IndividualThreeLayerScore,
  KpiScorecardRow,
  KpiStatus,
  MemberCrossProfile,
  PersonalTeamContributionScore,
} from '../../../entities/kpi-diagnosis/index.ts';
import type {
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  RosterMember,
} from '../../../shared/model/index.ts';

export interface KpiActionPayload {
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
  targetScope: string;
  targetName: string;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
}

export interface KpiCrossDiagnosisPanelProps {
  mode: 'overview' | 'individual' | 'match';
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  /** Used in individual mode (locked memberKey) */
  memberKey?: string;
  /** Used in match mode (locked single matchId) */
  matchId?: string;
  /** Optional externally synced horizon (e.g. OverviewView's recent5/all toggle) */
  externalHorizon?: 'recent5' | 'all';
  /** Optional side panel placed beside Step 3 Action Items (e.g. Personal Growth Missions) */
  actionSidePanel?: React.ReactNode;
  /** Titles already registered in the checklist to disable duplicate adds */
  existingActionTitles?: Set<string>;
  onSelectMember?: (memberKey: string) => void;
  onGoToPrinciples?: () => void;
  onAddAction?: (payload: KpiActionPayload) => Promise<void> | void;
}

export interface ScatterPoint extends MemberCrossProfile {
  x: number;
  y: number;
  isFocus: boolean;
}

export interface BarDatum {
  id: string;
  name: string;
  fullLabel: string;
  pct: number;
  actual: string;
  baseline: string;
  pointsLabel?: string;
  note?: string;
  status: KpiStatus;
  statusLabel: string;
  fill: string;
}

export interface CompetencyRadarDatum {
  axis: string;
  fullTitle: string;
  actual: number;
  baseline: number;
  statusLabel: string;
}

export interface IndividualLayerRadarDatum {
  axis: string;
  fullTitle: string;
  actual: number;
  baseline: number;
  actualDisplay: string;
  baselineDisplay: string;
  statusLabel: string;
}

export interface StatusMeta {
  label: string;
  text: string;
  fill: string;
  stroke: string;
  icon: LucideIcon;
}

export const COMP_SHORT_LABELS: Record<string, string> = {
  laning_wave: '라인전·웨이브',
  map_vision: '맵리딩·시야',
  objective_side: '오브젝트·사이드',
  combat_positioning: '교전 포지셔닝',
  death_control: '데스 관리',
};

export function statusMeta(status: KpiStatus): StatusMeta {
  switch (status) {
    case 'pass':
      return {
        label: '충족',
        text: 'text-[#3F6212]',
        fill: '#84CC16',
        stroke: '#4D7C0F',
        icon: CheckCircle2,
      };
    case 'warn':
      return {
        label: '주의',
        text: 'text-[#A16207]',
        fill: '#EAB308',
        stroke: '#CA8A04',
        icon: AlertTriangle,
      };
    case 'fail':
      return {
        label: '미달',
        text: 'text-[#BE123C]',
        fill: '#E11D48',
        stroke: '#BE123C',
        icon: AlertTriangle,
      };
    default:
      return {
        label: '누락',
        text: 'text-[#5A665C]',
        fill: '#CBD5E1',
        stroke: '#94A3B8',
        icon: MinusCircle,
      };
  }
}

export function makeKpiBarData(rows: KpiScorecardRow[]): BarDatum[] {
  return rows.map((r) => ({
    id: r.id,
    name: r.shortLabel,
    fullLabel: r.label,
    pct: r.baselinePct ?? 0,
    actual: r.actualDisplay,
    baseline: r.baselineDisplay,
    note: r.measurementNote,
    status: r.status,
    statusLabel: r.statusLabel,
    fill: statusMeta(r.status).fill,
  }));
}

export function buildContribBarData(
  contrib: PersonalTeamContributionScore | null | undefined
): BarDatum[] {
  if (!contrib) return [];
  return contrib.rows.map((r) => ({
    id: r.id,
    name: r.shortLabel,
    fullLabel: r.label,
    pct: r.baselinePct,
    actual: r.actualDisplay,
    baseline: r.baselineDisplay,
    pointsLabel: `${Math.round(r.points)}/${r.maxPoints}점`,
    note: r.note,
    status: r.status,
    statusLabel: r.statusLabel,
    fill: statusMeta(r.status).fill,
  }));
}

export function buildCompetencyRadarData(
  competencies: FiveCompetencyItem[]
): CompetencyRadarDatum[] {
  return competencies.map((c) => ({
    axis: COMP_SHORT_LABELS[c.id] || c.title,
    fullTitle: c.title,
    actual: c.scorePct,
    baseline: 75,
    statusLabel: c.statusLabel,
  }));
}

function layerScoreStatusLabel(score: number): string {
  if (score >= 22.5) return '충족';
  if (score >= 16.5) return '주의';
  return '미달';
}

export function buildIndividualLayerRadar(
  tl: IndividualThreeLayerScore | null | undefined
): IndividualLayerRadarDatum[] {
  if (!tl) return [];
  const rolePct = Math.min(140, Math.round((tl.roleScore / 22.5) * 100));
  const archPct = Math.min(140, Math.round((tl.archetypeScore / 22.5) * 100));
  return [
    ...tl.commonMetrics.map((m) => ({
      axis: m.shortLabel,
      fullTitle: `[공통] ${m.label}`,
      actual: m.baselinePct,
      baseline: 100,
      actualDisplay: m.actualDisplay,
      baselineDisplay: m.baselineDisplay,
      statusLabel: m.statusLabel,
    })),
    {
      axis: '역할 핵심',
      fullTitle: 'Layer 2 · 역할별 핵심 KPI',
      actual: rolePct,
      baseline: 100,
      actualDisplay: `${tl.roleScore} / 30점`,
      baselineDisplay: '≥ 22.5 / 30점',
      statusLabel: layerScoreStatusLabel(tl.roleScore),
    },
    {
      axis: '챔프 성향',
      fullTitle: 'Layer 3 · 챔프 아키타입 특화',
      actual: archPct,
      baseline: 100,
      actualDisplay: `${tl.archetypeScore} / 30점`,
      baselineDisplay: '≥ 22.5 / 30점',
      statusLabel: layerScoreStatusLabel(tl.archetypeScore),
    },
  ];
}

export function buildScatterData(
  isIndividual: boolean,
  memberMatrix: MemberCrossProfile[],
  mode: 'overview' | 'individual' | 'match',
  effectiveTargetScope: string
): ScatterPoint[] {
  if (isIndividual) return [];
  return memberMatrix
    .filter((m) => m.games > 0)
    .map((m) => ({
      ...m,
      x: m.teamScorePct,
      y: m.indScorePct,
      isFocus: mode === 'match' && m.memberKey === effectiveTargetScope,
    }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isBarDatum(value: unknown): value is BarDatum {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.fullLabel === 'string' &&
    typeof value.actual === 'string'
  );
}

export function isCompetencyRadarDatum(value: unknown): value is CompetencyRadarDatum {
  return (
    isRecord(value) &&
    typeof value.fullTitle === 'string' &&
    typeof value.actual === 'number' &&
    typeof value.statusLabel === 'string'
  );
}

export function isIndividualLayerRadarDatum(value: unknown): value is IndividualLayerRadarDatum {
  return (
    isRecord(value) &&
    typeof value.fullTitle === 'string' &&
    typeof value.actualDisplay === 'string' &&
    typeof value.baselineDisplay === 'string'
  );
}

export function isScatterPoint(value: unknown): value is ScatterPoint {
  return (
    isRecord(value) &&
    typeof value.memberKey === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.indScorePct === 'number'
  );
}

export function extractScatterMemberKey(value: unknown): string | null {
  if (!isRecord(value)) return null;
  if (typeof value.memberKey === 'string' && value.memberKey.length > 0) {
    return value.memberKey;
  }
  if (isRecord(value.payload) && typeof value.payload.memberKey === 'string') {
    return value.payload.memberKey;
  }
  return null;
}
