import { DIFFICULTY_LABELS, formatSigned } from '../../../shared/lib/index.ts';
import type {
  PlayerAggregate,
  QuickWinRecommendation,
  ZoneCluster,
} from '../../../shared/model/index.ts';

export interface QuickWinContext {
  memberOrder: string[];
  memberAggregates: Record<string, PlayerAggregate>;
  avgObjNumAdv: number | null;
  objectiveSecureRate: number;
  avgTeamfightSurvivalRate: number;
  avgPreObjectiveDeathsPerGame: number;
  earlySkirmishWinRate: number;
  avgSkirmishAllyJoiners: number;
  leadAt15Count: number;
  leadConversionRate: number;
  throwMatchesCount: number;
  vulnerableZones: ZoneCluster[];
}

type RecDraft = Omit<QuickWinRecommendation, 'difficultyLabel' | 'priorityScore'>;

function toRec(item: RecDraft): QuickWinRecommendation {
  const easeBonus = item.difficulty === 'easy' ? 100 : item.difficulty === 'medium' ? 50 : 0;
  return {
    ...item,
    difficultyLabel: DIFFICULTY_LABELS[item.difficulty],
    priorityScore: easeBonus + item.impactScore,
  };
}

function addTeamPillarRecs(ctx: QuickWinContext, recs: QuickWinRecommendation[]): void {
  if ((ctx.avgObjNumAdv !== null && ctx.avgObjNumAdv < 0.2) || ctx.objectiveSecureRate < 55) {
    const numAdvStr =
      ctx.avgObjNumAdv !== null
        ? `${ctx.avgObjNumAdv >= 0 ? '+' : ''}${ctx.avgObjNumAdv.toFixed(2)}명`
        : '집계 중';
    recs.push(
      toRec({
        key: 'obj_num_adv',
        metricKey: 'early_skirmish_join',
        metricLabel: '② 오브젝트 합류 인원 우세',
        difficulty: 'easy',
        targetScope: 'TEAM',
        targetName: '팀 전체',
        title: '오브젝트 40~60초 전 웨이브 선푸시 후 수적 우세 선합류',
        currentValue: `평균 합류 인원차 ${numAdvStr} (확보 ${ctx.objectiveSecureRate}%)`,
        goalValue: '합류 인원차 ≥ +0.3명 · 확보율 55%+',
        howToExecute:
          '용·유충 생성 50초 전에 미드·사이드 웨이브를 먼저 밀고, 3~4명이 상대보다 먼저 강가에 모여 수적 우세 조건에서만 싸움을 여세요.',
        impactScore: 48,
      })
    );
  }

  if (ctx.avgPreObjectiveDeathsPerGame > 4) {
    recs.push(
      toRec({
        key: 'team_pre_obj_risk',
        metricKey: 'fatal_deaths',
        metricLabel: '③ 오브젝트 직전 데스 억제',
        difficulty: 'easy',
        targetScope: 'TEAM',
        targetName: '팀 전체',
        title: '오브젝트 1분 전 단독 시야 체크·사이드 전진 금지',
        currentValue: `경기당 직전 데스 ${ctx.avgPreObjectiveDeathsPerGame}회`,
        goalValue: '경기당 팀 합산 ≤ 4회',
        howToExecute:
          '오브젝트 60초 카운트다운이 시작되면 아무도 혼자 어두운 구역에 들어가지 않고 본대와 동선을 묶어 5:5 구도를 유지하세요.',
        impactScore: 46,
      })
    );
  }

  if (ctx.avgTeamfightSurvivalRate < 60) {
    recs.push(
      toRec({
        key: 'team_tf_survival',
        metricKey: 'gold_efficiency_kp',
        metricLabel: '④ 한타 생존율 · 마무리 전환',
        difficulty: 'medium',
        targetScope: 'TEAM',
        targetName: '팀 전체',
        title: '한타 생존율 60%+ 유지 및 승리 직후 포탑·바론 전환',
        currentValue: `팀 평균 한타 생존율 ${ctx.avgTeamfightSurvivalRate}%`,
        goalValue: '팀 한타 생존율 ≥ 60%',
        howToExecute:
          '무리한 선진입·잔존 추격을 줄여 교전 생존 인원을 남기고, 한타 승리 직후 귀환 대신 가장 가까운 포탑·오브젝트를 즉시 타격하세요.',
        impactScore: Math.min(46, Math.round((62 - ctx.avgTeamfightSurvivalRate) * 2)),
      })
    );
  }
}

function addTeamMacroRecs(ctx: QuickWinContext, recs: QuickWinRecommendation[]): void {
  const topZone = ctx.vulnerableZones[0];
  if (topZone && topZone.count >= 4) {
    recs.push(
      toRec({
        key: 'zone_cluster',
        metricKey: 'death_heatmap',
        metricLabel: '데스 히트맵 · 취약 구역',
        difficulty: 'medium',
        targetScope: 'TEAM',
        targetName: `팀 전체 (최다 피격: ${topZone.topVictim})`,
        title: `'${topZone.zoneLabel}' 구간 페이스체크 금지 룰 적용`,
        currentValue: `누적 ${topZone.count}데스 (고립사 ${topZone.isolatedCount}회)`,
        goalValue: '해당 구역 시야 확인 전 진입 0회',
        howToExecute: `가장 많은 데스가 반복된 ${topZone.zoneLabel}(평균 ${topZone.avgMinute}분대) 진입 전에는 반드시 망원/스킬 체크 또는 2인 동행을 원칙으로 하세요.`,
        impactScore: Math.min(44, topZone.count * 4),
      })
    );
  }

  if (ctx.leadAt15Count >= 2 && (ctx.leadConversionRate < 75 || ctx.throwMatchesCount >= 2)) {
    recs.push(
      toRec({
        key: 'throw_prevention',
        metricKey: 'lead_conversion_throw',
        metricLabel: '굳히기 · 역전패 분기점',
        difficulty: 'hard',
        targetScope: 'TEAM',
        targetName: '팀 전체',
        title: '15분 리드 시 2차 타워·바론 시야 압박으로 안전 굳히기',
        currentValue: `15분 리드 승률 ${ctx.leadConversionRate}% (역전 분기 ${ctx.throwMatchesCount}회)`,
        goalValue: '리드 시 승리 전환율 85% 이상',
        howToExecute:
          '골드 우위 상태에서 4:5 억지 이니시나 시야 없는 바론 트라이를 멈추고, 1-3-1 사이드 압박 후 턴을 맞춰 오브젝트를 교환하세요.',
        impactScore: 44,
      })
    );
  }

  if (ctx.earlySkirmishWinRate < 55 && ctx.avgSkirmishAllyJoiners < 2.6) {
    recs.push(
      toRec({
        key: 'early_skirmish',
        metricKey: 'early_skirmish_join',
        metricLabel: '15분 전 소규모 교전 합류',
        difficulty: 'hard',
        targetScope: 'TEAM',
        targetName: '팀 전체',
        title: '초반 강가·유충 교전 전 라인 주도권 콜 후 3인 합류',
        currentValue: `교전 승률 ${ctx.earlySkirmishWinRate}% (평균 ${ctx.avgSkirmishAllyJoiners}명 합류)`,
        goalValue: '교전 평균 2.8명 이상 합류',
        howToExecute:
          '바위게·유충 싸움을 열기 15초 전 미드·탑의 웨이브 상태를 먼저 확인해 선푸시 타이밍에만 교전을 여세요.',
        impactScore: 38,
      })
    );
  }
}

function findWorstMember(
  ctx: QuickWinContext,
  scoreFn: (p: PlayerAggregate) => number | null
): { key: string; player: PlayerAggregate; score: number } | null {
  let best: { key: string; player: PlayerAggregate; score: number } | null = null;
  for (const key of ctx.memberOrder) {
    const p = ctx.memberAggregates[key];
    if (!p || p.games === 0) continue;
    const score = scoreFn(p);
    if (score !== null && (!best || score > best.score)) {
      best = { key, player: p, score };
    }
  }
  return best;
}

function addIndividualQuickWinRecs(ctx: QuickWinContext, recs: QuickWinRecommendation[]): void {
  const worstFatal = findWorstMember(ctx, (p) => {
    const score = p.avgPreObjectiveDeaths * 2 + p.avgIsolatedDeaths;
    return score > 0 ? score : null;
  });
  if (worstFatal && worstFatal.score >= 1.8) {
    const { key, player: p, score } = worstFatal;
    recs.push(
      toRec({
        key: `fatal_${key}`,
        metricKey: 'fatal_deaths',
        metricLabel: '고립사 · 오브젝트 직전 데스',
        difficulty: 'medium',
        targetScope: key,
        targetName: p.displayName,
        title: `${p.displayName}님 오브젝트 45초 전 사이드 단독 푸시 자제`,
        currentValue: `고립사 ${p.avgIsolatedDeaths}회 / 오브젝트 직전 ${p.avgPreObjectiveDeaths}회`,
        goalValue: '오브젝트 직전 데스 0.3회 이하',
        howToExecute:
          '용·바론 45초 전에는 아군 2명 이상이 시야에 없는 강가/사이드 라인을 넘지 않고 본대와 합류 라인을 맞춥니다.',
        impactScore: Math.min(46, Math.round(score * 12)),
      })
    );
  }

  const worstLane = findWorstMember(ctx, (p) => (p.avgGoldDiff15 < 0 ? -p.avgGoldDiff15 : null));
  if (worstLane && worstLane.player.avgGoldDiff15 <= -350) {
    const { key, player: p } = worstLane;
    recs.push(
      toRec({
        key: `lane_${key}`,
        metricKey: 'lane_diff_15',
        metricLabel: '10·15분 라인전 격차',
        difficulty: 'medium',
        targetScope: key,
        targetName: p.displayName,
        title: `${p.displayName}님 초반 10분 CS 수급 및 방패 방어 집중`,
        currentValue: `15분 골드 ${formatSigned(p.avgGoldDiff15)}G / CS ${formatSigned(p.avgCsDiff15, 1)}`,
        goalValue: '15분 골드 격차 -150G 이내',
        howToExecute:
          '초반 1~6레벨 무리한 딜교환보다 안정적인 막타와 웨이브 받아먹기에 집중하고, 귀환 전 라인이 타워에 박히지 않도록 정글 커버를 요청하세요.',
        impactScore: Math.min(45, Math.round(Math.abs(p.avgGoldDiff15) / 20)),
      })
    );
  }

  const worstEff = findWorstMember(ctx, (p) =>
    p.primaryRole !== 'SUP' && p.avgDamagePerGold < 1.0 ? 1.0 - p.avgDamagePerGold : null
  );
  if (worstEff && worstEff.player.avgDamagePerGold < 0.92) {
    const { key, player: p } = worstEff;
    recs.push(
      toRec({
        key: `eff_${key}`,
        metricKey: 'gold_efficiency_kp',
        metricLabel: '골드 대비 딜 효율 · KP%',
        difficulty: 'medium',
        targetScope: key,
        targetName: p.displayName,
        title: `${p.displayName}님 한타 선진입 타이밍 개선 및 교전 합류 확대`,
        currentValue: `골드 대비 딜 효율 ${p.avgDamagePerGold}x (KP ${p.avgKp}%)`,
        goalValue: '딜 효율 1.05x 이상 · KP 60% 이상',
        howToExecute:
          '성장을 잘 먹은 판일수록 사이드 정리 후 오브젝트 한타에 먼저 도착해 스킬 쿨타임을 두 번 이상 돌릴 수 있는 포지션을 잡으세요.',
        impactScore: 34,
      })
    );
  }
}

export function generateQuickWinRecommendations(ctx: QuickWinContext): QuickWinRecommendation[] {
  const recs: QuickWinRecommendation[] = [];
  addTeamPillarRecs(ctx, recs);
  addTeamMacroRecs(ctx, recs);
  addIndividualQuickWinRecs(ctx, recs);
  return recs.sort((a, b) => b.priorityScore - a.priorityScore);
}
