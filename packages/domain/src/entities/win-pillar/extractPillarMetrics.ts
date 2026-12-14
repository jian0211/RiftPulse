import { averageNumbers, DomainError, round2 } from '../shared/index.ts';
import { WIN_PILLARS_POLICY } from './policy.ts';
import {
  type MatchPillarMetrics,
  type WinPillarMatchInput,
  winPillarMatchInputSchema,
} from './schema.ts';

export function extractPillarMetrics(input: WinPillarMatchInput, index = 0): MatchPillarMetrics {
  const parsed = winPillarMatchInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new DomainError(
      'INVALID_MATCH_DATA',
      `경기 입력 데이터(index=${index})가 WinPillars 스키마와 일치하지 않습니다.`,
      { details: { index, issues: parsed.error.issues } }
    );
  }

  const m = parsed.data;
  const { players, objectives } = m;
  const earlyDeaths14m = m.earlyDeathTimestampsSec.filter(
    (sec) => sec <= WIN_PILLARS_POLICY.early.earlyDeathCutoffSec
  ).length;

  const objTotal = objectives.length;
  const objSecured = objectives.filter((o) => o.securedByUs === true).length;
  const objWinRate = objTotal > 0 ? Math.round((objSecured / objTotal) * 100) : null;
  const objNumAdvSum = objectives.reduce(
    (sum, o) => sum + ((o.allyNearCount ?? 0) - (o.enemyNearCount ?? 0)),
    0
  );
  const objNumAdv = objTotal > 0 ? round2(objNumAdvSum / objTotal) : null;

  const preObjDeaths = players.reduce((s, p) => s + (p.preObjectiveDeaths ?? 0), 0);
  const costlyDeaths = players.reduce((s, p) => s + (p.costlyDeaths ?? 0), 0);
  const isolatedDeaths = players.reduce((s, p) => s + (p.isolatedDeaths ?? 0), 0);

  const survVals = players
    .map((p) => p.teamfightSurvivalRate)
    .filter((v): v is number => typeof v === 'number');
  const tfSurvival = survVals.length > 0 ? Math.round(averageNumbers(survVals)) : null;

  const effVals = players
    .filter((p) => p.role !== 'SUP')
    .map((p) => p.effectiveDamageRatio)
    .filter((v): v is number => typeof v === 'number');
  const effDmgRatio = effVals.length > 0 ? Math.round(averageNumbers(effVals)) : null;

  const turretDmg = players.reduce((s, p) => s + (p.damageDealtToTurrets ?? 0), 0);

  return {
    win: m.win,
    gd15: m.goldDiff15 ?? null,
    earlyDeaths14m,
    objTotal,
    objSecured,
    objWinRate,
    objNumAdvSum,
    objNumAdv,
    preObjDeaths,
    costlyDeaths,
    isolatedDeaths,
    tfSurvival,
    effDmgRatio,
    turretDmg,
  };
}
