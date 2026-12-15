import type { CompetencyId, KpiId, WinPillarId } from '@riftpulse/domain';
import { PILLAR_SHORT_LABELS } from './crossDiagnosisSpecs.ts';
import type { KpiScorecardRow } from './kpiTypes.ts';

function makeMissingRow(params: {
  id: KpiId;
  group: 'individual' | 'team';
  label: string;
  shortLabel: string;
  baselineDisplay: string;
  competencyId: CompetencyId;
  pillarId: WinPillarId;
}): KpiScorecardRow {
  return {
    id: params.id,
    group: params.group,
    label: params.label,
    shortLabel: params.shortLabel,
    baselineDisplay: params.baselineDisplay,
    positionContext: '표본 없음',
    actualDisplay: '누락',
    winAvgDisplay: null,
    lossAvgDisplay: null,
    passRatePct: null,
    baselinePct: null,
    status: 'missing',
    statusLabel: '누락',
    severityScore: 0,
    competencyId: params.competencyId,
    pillarId: params.pillarId,
    pillarLabel: PILLAR_SHORT_LABELS[params.pillarId],
    dataQuality: 'missing',
    measurementNote: '분석 대상 경기가 없습니다.',
  };
}

export function buildMissingIndividualRows(): KpiScorecardRow[] {
  return [
    makeMissingRow({
      id: 'ind_gd_csd_15',
      group: 'individual',
      label: '15분 격차 (GD@15 / CSD@15)',
      shortLabel: '15분 격차',
      baselineDisplay: '≥ 0G / 0CS (불리 상성 -300G / -10CS)',
      competencyId: 'laning_wave',
      pillarId: 'early',
    }),
    makeMissingRow({
      id: 'ind_cspm',
      group: 'individual',
      label: '분당 CS (CS/min)',
      shortLabel: '분당 CS',
      baselineDisplay: '라이너 ≥ 6.5 ~ 7.0',
      competencyId: 'laning_wave',
      pillarId: 'early',
    }),
    makeMissingRow({
      id: 'ind_solo_deaths',
      group: 'individual',
      label: '솔로 데스 (고립사 기준)',
      shortLabel: '솔로·고립 데스',
      baselineDisplay: '게임당 ≤ 1.0회',
      competencyId: 'death_control',
      pillarId: 'risk',
    }),
    makeMissingRow({
      id: 'ind_dmg_per_gold',
      group: 'individual',
      label: '골드 대비 딜량 (DMG/Gold)',
      shortLabel: 'DMG/Gold',
      baselineDisplay: '딜러 포지션 ≥ 1.00',
      competencyId: 'combat_positioning',
      pillarId: 'combat',
    }),
    makeMissingRow({
      id: 'ind_vspm',
      group: 'individual',
      label: '분당 시야 점수 (개인 VSPM)',
      shortLabel: '개인 시야/분',
      baselineDisplay: '라이너 ≥ 1.0 / 정글·서폿 ≥ 2.0',
      competencyId: 'map_vision',
      pillarId: 'objective',
    }),
  ];
}

export function buildMissingTeamRows(): KpiScorecardRow[] {
  return [
    makeMissingRow({
      id: 'team_early_plates',
      group: 'team',
      label: '초반 우위 · 포탑 압박 (15분 골드차 · 포탑 철거)',
      shortLabel: '초반·포탑 압박',
      baselineDisplay: '15분 ≥ +1,000G · 포탑 ≥ 22k',
      competencyId: 'laning_wave',
      pillarId: 'early',
    }),
    makeMissingRow({
      id: 'team_obj_setup',
      group: 'team',
      label: '오브젝트 선점 타이밍 (3인+ 집결 · 확보율)',
      shortLabel: '오브젝트 선점',
      baselineDisplay: '3인+ 선집결 · 확보율 ≥ 60%',
      competencyId: 'objective_side',
      pillarId: 'objective',
    }),
    makeMissingRow({
      id: 'team_kill_obj_conv',
      group: 'team',
      label: '킬-오브젝트 전환율 (후속 이득 연결)',
      shortLabel: '킬-오브젝트 전환',
      baselineDisplay: '전환율 ≥ 65% · 미전환 ≤ 0.8회/판',
      competencyId: 'objective_side',
      pillarId: 'combat',
    }),
    makeMissingRow({
      id: 'team_vspm',
      group: 'team',
      label: '팀 합산 시야 점수 (팀 VSPM · 제어와드 분담)',
      shortLabel: '팀 합산 시야',
      baselineDisplay: '팀 합산 ≥ 6.5점/분 · 제어와드 ≥ 4인 분담',
      competencyId: 'map_vision',
      pillarId: 'objective',
    }),
    makeMissingRow({
      id: 'team_lead_closing',
      group: 'team',
      label: '리드 굳히기 (우세 전환 · Throw 억제)',
      shortLabel: '리드 굳히기',
      baselineDisplay: '15분 리드 승률 ≥ 75% · Throw ≤ 15%',
      competencyId: 'death_control',
      pillarId: 'combat',
    }),
  ];
}
