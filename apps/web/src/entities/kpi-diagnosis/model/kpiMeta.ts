import {
  type DualAxisPatternId,
  KPI_DIAGNOSIS_POLICY,
  type KpiGrade,
  type TeamKpiId,
  type WinPillarId,
} from '@riftpulse/domain';
import type { ScoreBandLabel } from './kpiTypes.ts';

export interface DualAxisPatternMeta {
  id: DualAxisPatternId;
  axisTag: string;
  title: string;
  tag: string;
  summary: string;
  actionGuide: string;
}

export const KPI_GRADE_BAND_LABELS: Readonly<Record<KpiGrade, ScoreBandLabel>> = {
  S: '최상',
  A: '안정',
  B: '양호',
  C: '보완 필요',
  D: '집중 교정',
};

export const KPI_PILLAR_SHORT_LABELS: Readonly<Record<WinPillarId, string>> = {
  early: '기둥 01 · 초반 기반',
  objective: '기둥 02 · 오브젝트 설계',
  risk: '기둥 03 · 리스크 관리',
  combat: '기둥 04 · 전투 · 마무리',
};

const PASS_CUTOFF = KPI_DIAGNOSIS_POLICY.dualAxisPassCutoff;

export const DUAL_AXIS_PATTERN_META_BY_ID: Readonly<
  Record<DualAxisPatternId, DualAxisPatternMeta>
> = {
  ideal_sync: {
    id: 'ideal_sync',
    axisTag: `개인 토탈 ≥ ${PASS_CUTOFF} × 팀(기여) ≥ ${PASS_CUTOFF}`,
    title: '이상적 캐리 · 싱크',
    tag: '이상적 캐리 · 싱크',
    summary:
      '개인 체급·포지션 본분과 팀 턴 환원이 모두 기준 이상으로 맞물려 승리를 견인하는 최상 패턴입니다.',
    actionGuide: '현재 웨이브 정리 → 오브젝트 45초 전 선합류 루틴을 팀 표준 콜로 고정합니다.',
  },
  solo_play: {
    id: 'solo_play',
    axisTag: `개인 토탈 ≥ ${PASS_CUTOFF} × 팀(기여) < ${PASS_CUTOFF}`,
    title: '개인플레이 경향 (턴 환원 부족)',
    tag: '개인플레이 경향',
    summary:
      '라인전·체급·챔프 수행은 우수하지만, 만든 우위를 오브젝트 선점·교전 합류·시야 분담으로 넘기는 속도가 늦습니다.',
    actionGuide:
      '오브젝트 생성 60초 전 사이드 웨이브 1턴만 밀고 즉시 합류해 내 체급을 팀 턴으로 환산합니다.',
  },
  over_sacrifice: {
    id: 'over_sacrifice',
    axisTag: `개인 토탈 < ${PASS_CUTOFF} × 팀(기여) ≥ ${PASS_CUTOFF}`,
    title: '희생 · 과합류 경향 (체급 손실)',
    tag: '희생 · 과합류 경향',
    summary:
      '팀 교전 합류와 시야·오브젝트 공헌은 높지만, 과도한 조기 합류로 본인 CS·15분 격차·챔프 체급이 무너진 상태입니다.',
    actionGuide:
      '합류 전 반드시 근접 미니언 1웨이브를 정리하고, 15분 마지노선(-300G / -10CS)부터 지킵니다.',
  },
  both_low: {
    id: 'both_low',
    axisTag: `개인 토탈 < ${PASS_CUTOFF} × 팀(기여) < ${PASS_CUTOFF}`,
    title: '기본기 · 기여 동시 교정',
    tag: '기본기 · 기여 동시 교정',
    summary:
      '개인 라인전·생존 기본기와 팀 턴 합류가 동시에 흔들려 스노우볼이 크게 벌어진 상태입니다.',
    actionGuide:
      '복잡한 설계보다 15분 방어선, 고립 데스 ≤ 1회, 오브젝트 60초 전 생존부터 1단계씩 복구합니다.',
  },
};

export const DUAL_AXIS_PATTERNS_SPEC: DualAxisPatternMeta[] = [
  DUAL_AXIS_PATTERN_META_BY_ID.ideal_sync,
  DUAL_AXIS_PATTERN_META_BY_ID.solo_play,
  DUAL_AXIS_PATTERN_META_BY_ID.over_sacrifice,
  DUAL_AXIS_PATTERN_META_BY_ID.both_low,
];

export interface TeamKpiEvidenceMeta {
  label: string;
  targetLabel: string;
  note: string;
}

const EV = KPI_DIAGNOSIS_POLICY.teamEvidence;

export const TEAM_KPI_EVIDENCE_META: Readonly<Record<TeamKpiId, TeamKpiEvidenceMeta>> = {
  team_early_plates: {
    label: '초반 우위 · 포탑 압박',
    targetLabel: `15분 ≥ +${EV.earlyMinGd15.toLocaleString()}G · 포탑딜 ≥ ${(EV.earlyMinTurretDmg / 1000).toFixed(0)}k`,
    note: '15분 리드와 초반 포탑 압박이 동시에 성립한 경기의 승률 비교',
  },
  team_obj_setup: {
    label: '오브젝트 선점 · 수적 우세',
    targetLabel: `확보 ≥ ${Math.round(EV.objMinSecureRate * 100)}% · ${EV.objSetupMinAllies}인+ 선집결 ≥ ${Math.round(EV.objMinSetupRate * 100)}%`,
    note: '주요 오브젝트에서 팀 선집결 및 확보가 기준을 넘은 경기의 승률 비교',
  },
  team_kill_obj_conv: {
    label: '교전 이득 → 오브젝트 전환',
    targetLabel: `전환율 ≥ ${Math.round(EV.killObjMinConvRate * 100)}% · 무득점 기회 손실 0`,
    note: '교전 승리 후 오브젝트·포탑 전환 누수가 없었던 경기의 승률 비교',
  },
  team_vspm: {
    label: '팀 시야 · 제어와드 분담',
    targetLabel: `팀 VSPM ≥ ${EV.teamMinVspm} · 제어와드 ${EV.visionMinBuyers}인+`,
    note: '팀 전체 시야 점수와 다수 인원의 제어와드 분담이 충족된 경기 승률',
  },
  team_lead_closing: {
    label: '유리한 경기 굳히기 (Throw 억제)',
    targetLabel: `15분 +${EV.leadAt15MinGd}G 이상 리드 시 무역전 승리`,
    note: '15분 유리한 출발 후 Throw 없이 승리로 닫은 비율 vs 역전패 경기 (초반 열세 패배 표본 제외)',
  },
};
