import {
  type ArchetypeRadarScore,
  CHAMPION_ARCHETYPE_POLICY,
  type ClockVerdictId,
  type CompBottleneckId,
  type DamageSkewType,
  type DraftXRayResult,
  type ExecutionDifficulty,
  type GoldenWindowId,
  type RadarAxisId,
  type SideXRayAxes,
  type SideXRayResult,
} from '@riftpulse/domain';
import { type CompIdentityProfile, toCompIdentityView } from './presentCompIdentity.ts';

export interface ArchetypeRadarPoint {
  axis: string;
  coreDuty: number;
  withArchetype: number;
}

export interface CompXRaySideMetrics {
  adShare: number;
  apShare: number;
  damageWarning: string | null;
  axes: SideXRayAxes;
  powerCurve: {
    early: number;
    mid: number;
    late: number;
  };
  goldenWindowLabel: string;
  executionDifficulty: ExecutionDifficulty;
  executionDifficultyLabel: string;
  bottlenecks: string[];
  identity: CompIdentityProfile;
}

export interface DraftXRayComparison {
  ally: CompXRaySideMetrics;
  enemy: CompXRaySideMetrics | null;
  clockVerdict: string;
  powerCurveSeries: Array<{
    phase: string;
    window: string;
    ally: number;
    enemy: number | null;
  }>;
  axisComparison: Array<{
    key: keyof SideXRayAxes;
    label: string;
    ally: number;
    enemy: number | null;
  }>;
}

function presentRadarAxis(axisId: RadarAxisId): string {
  switch (axisId) {
    case 'growth_lane':
      return '성장·라인전';
    case 'firepower_siege':
      return '화력·철거';
    case 'cc_playmaking':
      return 'CC·변수';
    case 'survival_tank':
      return '생존·탱킹';
    case 'vision_roam':
      return '시야·합류';
    default: {
      const exhaustive: never = axisId;
      throw new Error(`Unhandled RadarAxisId: ${String(exhaustive)}`);
    }
  }
}

export function toArchetypeRadarView(
  scores: readonly ArchetypeRadarScore[]
): ArchetypeRadarPoint[] {
  return scores.map((item) => ({
    axis: presentRadarAxis(item.axisId),
    coreDuty: item.coreDuty,
    withArchetype: item.withArchetype,
  }));
}

function formatDamageSkewWarning(
  damageSkew: DamageSkewType,
  adShare: number,
  apShare: number
): string | null {
  switch (damageSkew) {
    case 'ad_heavy':
      return `AD 비중 ${adShare}% 편중 · 상대 탱커 방어력 아이템 효율 급증 주의`;
    case 'ap_heavy':
      return `AP 비중 ${apShare}% 편중 · 상대 마법 저항력(헤르메스/대자연) 대응 주의`;
    case 'balanced':
      return null;
    default: {
      const exhaustive: never = damageSkew;
      throw new Error(`Unhandled DamageSkewType: ${String(exhaustive)}`);
    }
  }
}

function presentGoldenWindow(id: GoldenWindowId): string {
  switch (id) {
    case 'early_snowball':
      return '초반 급한 조합 (0~20분 스노우볼 필수)';
    case 'late_scaling':
      return '후반 밸류 조합 (25분 이후 기대값 우세)';
    case 'mid_spike':
      return '중반 1~2코어 오브젝트 한타 승부';
    case 'balanced':
      return '전 구간 밸런스형';
    default: {
      const exhaustive: never = id;
      throw new Error(`Unhandled GoldenWindowId: ${String(exhaustive)}`);
    }
  }
}

function presentExecutionDifficulty(diff: ExecutionDifficulty): string {
  switch (diff) {
    case 'high':
      return '높음 (한 번 실수 시 복구 까다로움)';
    case 'medium':
      return '보통 (조건부 구도 설계 필요)';
    case 'low':
      return '낮음 (직관적이고 안정적인 한타 구도)';
    default: {
      const exhaustive: never = diff;
      throw new Error(`Unhandled ExecutionDifficulty: ${String(exhaustive)}`);
    }
  }
}

function presentBottleneck(id: CompBottleneckId, adShare: number, apShare: number): string {
  const thinMax = CHAMPION_ARCHETYPE_POLICY.identityThresholds.thinFrontlineMax;
  switch (id) {
    case 'thin_frontline':
      return `앞라인 얇음 (탱커·브루저 ${thinMax}명 이하 — 시야 선점 및 받아치기 필수)`;
    case 'no_hard_engage':
      return '확정 선이니시 부족 (상대 실수 유도 또는 사이드 압박으로 각 창출 필요)';
    case 'ad_heavy':
      return formatDamageSkewWarning('ad_heavy', adShare, apShare) ?? '';
    case 'ap_heavy':
      return formatDamageSkewWarning('ap_heavy', adShare, apShare) ?? '';
    case 'low_range_and_engage':
      return '사거리·진입 수단 동시 열세 (오브젝트 선합류 없이는 대치전 불리)';
    default: {
      const exhaustive: never = id;
      throw new Error(`Unhandled CompBottleneckId: ${String(exhaustive)}`);
    }
  }
}

function presentClockVerdict(id: ClockVerdictId, allyGoldenWindowLabel: string): string {
  switch (id) {
    case 'no_enemy':
      return allyGoldenWindowLabel;
    case 'we_must_snowball':
      return '우리가 급한 팀 · 15~22분 전 오브젝트·골드 격차를 반드시 벌려야 합니다.';
    case 'time_is_on_our_side':
      return '시간은 우리 편 · 초반 무리한 교전을 피하고 25분 이후 한타로 끌고 가야 유리합니다.';
    case 'mid_game_decider':
      return '중반 1~2코어 타이밍(14~24분) 오브젝트 한타가 최대 승부처입니다.';
    case 'slight_late_edge':
      return '초반 반반만 가도 후반 밸류에서 앞서는 구도입니다.';
    case 'slight_early_edge':
      return '초반 라인 주도권과 정글 템포로 먼저 스노우볼을 굴리는 쪽이 유리합니다.';
    case 'even_execution_match':
      return '초·중·후반 밸류가 팽팽한 정면 승부 · 오브젝트 선합류와 시야 싸움이 핵심입니다.';
    default: {
      const exhaustive: never = id;
      throw new Error(`Unhandled ClockVerdictId: ${String(exhaustive)}`);
    }
  }
}

function toSideXRayView(side: SideXRayResult): CompXRaySideMetrics {
  const damageWarning = formatDamageSkewWarning(side.damageSkew, side.adShare, side.apShare);
  return {
    adShare: side.adShare,
    apShare: side.apShare,
    damageWarning,
    axes: side.axes,
    powerCurve: side.powerCurve,
    goldenWindowLabel: presentGoldenWindow(side.goldenWindowId),
    executionDifficulty: side.executionDifficulty,
    executionDifficultyLabel: presentExecutionDifficulty(side.executionDifficulty),
    bottlenecks: side.bottleneckIds.map((id) => presentBottleneck(id, side.adShare, side.apShare)),
    identity: toCompIdentityView(side.identity),
  };
}

const AXIS_META: ReadonlyArray<{ key: keyof SideXRayAxes; label: string }> = [
  { key: 'lanePrio', label: '초반 주도권' },
  { key: 'frontline', label: '앞라인·탱킹' },
  { key: 'engage', label: '선 이니시' },
  { key: 'teamfightDps', label: '한타 화력' },
  { key: 'rangePoke', label: '사거리·포킹' },
  { key: 'scaling', label: '후반 밸류' },
];

export function toDraftXRayView(result: DraftXRayResult): DraftXRayComparison {
  const ally = toSideXRayView(result.ally);
  const enemy = result.enemy ? toSideXRayView(result.enemy) : null;

  return {
    ally,
    enemy,
    clockVerdict: presentClockVerdict(result.clockVerdictId, ally.goldenWindowLabel),
    powerCurveSeries: [
      {
        phase: '초반',
        window: '0~14분',
        ally: ally.powerCurve.early,
        enemy: enemy ? enemy.powerCurve.early : null,
      },
      {
        phase: '중반',
        window: '14~25분',
        ally: ally.powerCurve.mid,
        enemy: enemy ? enemy.powerCurve.mid : null,
      },
      {
        phase: '후반',
        window: '25분+',
        ally: ally.powerCurve.late,
        enemy: enemy ? enemy.powerCurve.late : null,
      },
    ],
    axisComparison: AXIS_META.map((m) => ({
      key: m.key,
      label: m.label,
      ally: ally.axes[m.key],
      enemy: enemy ? enemy.axes[m.key] : null,
    })),
  };
}
