import { computeWinRateSplit, DomainError } from '../shared/index.ts';
import { KPI_DIAGNOSIS_POLICY } from './policy.ts';
import {
  type ParsedTeamKpiEvidenceMatch,
  TEAM_KPI_IDS,
  type TeamKpiEvidenceMatchInput,
  type TeamKpiId,
  type TeamKpiWinEvidenceItem,
  teamKpiEvidenceMatchInputSchema,
} from './schema.ts';

function evalEarlyPlatesMet(m: ParsedTeamKpiEvidenceMatch): boolean | null {
  if (m.goldDiff15 == null) return null;
  const p = KPI_DIAGNOSIS_POLICY.teamEvidence;
  const turretSum = m.players.reduce((sum, pl) => sum + (pl.damageDealtToTurrets ?? 0), 0);
  return m.goldDiff15 >= p.earlyMinGd15 && turretSum >= p.earlyMinTurretDmg;
}

function evalObjSetupMet(m: ParsedTeamKpiEvidenceMatch): boolean | null {
  const p = KPI_DIAGNOSIS_POLICY.teamEvidence;
  if (m.objectives.length === 0) return null;
  const secured = m.objectives.filter((o) => o.securedByUs === true).length;
  const setup = m.objectives.filter((o) => (o.allyNearCount ?? 0) >= p.objSetupMinAllies).length;
  return (
    secured / m.objectives.length >= p.objMinSecureRate &&
    setup / m.objectives.length >= p.objMinSetupRate
  );
}

function evalKillObjConvMet(m: ParsedTeamKpiEvidenceMatch): boolean | null {
  const p = KPI_DIAGNOSIS_POLICY.teamEvidence;
  const convertedObjs = m.objectives.filter(
    (o) =>
      o.securedByUs === true &&
      (o.aftermathRating === 'clean_reset' || o.aftermathRating === 'snowball')
  ).length;
  const turretSum = m.players.reduce((sum, pl) => sum + (pl.damageDealtToTurrets ?? 0), 0);
  const turretBonus = turretSum >= p.earlyMinTurretDmg ? 1 : 0;
  const converted = convertedObjs + turretBonus;
  const misses = m.missedConversionCount;
  const total = converted + misses;
  if (total === 0) return null;
  return converted / total >= p.killObjMinConvRate && misses === 0;
}

function evalTeamVspmMet(m: ParsedTeamKpiEvidenceMatch): boolean {
  const p = KPI_DIAGNOSIS_POLICY.teamEvidence;
  const teamVspm = m.players.reduce((sum, pl) => sum + (pl.vspm ?? 0), 0);
  const cwBuyers = m.players.filter((pl) => (pl.controlWardsBought ?? 0) >= 1).length;
  return teamVspm >= p.teamMinVspm && cwBuyers >= p.visionMinBuyers;
}

function evalLeadClosingMet(m: ParsedTeamKpiEvidenceMatch): boolean | null {
  const gd15 = m.goldDiff15 ?? 0;
  if (gd15 < KPI_DIAGNOSIS_POLICY.teamEvidence.leadAt15MinGd && !m.hasThrow) {
    return null;
  }
  return !m.hasThrow && m.win;
}

const TEAM_KPI_PREDICATES: Readonly<
  Record<TeamKpiId, (m: ParsedTeamKpiEvidenceMatch) => boolean | null>
> = {
  team_early_plates: evalEarlyPlatesMet,
  team_obj_setup: evalObjSetupMet,
  team_kill_obj_conv: evalKillObjConvMet,
  team_vspm: evalTeamVspmMet,
  team_lead_closing: evalLeadClosingMet,
};

export function computeTeamKpiWinEvidence(
  matches: readonly TeamKpiEvidenceMatchInput[]
): TeamKpiWinEvidenceItem[] {
  const parsedRows = matches.map((match, index) => {
    const parsed = teamKpiEvidenceMatchInputSchema.safeParse(match);
    if (!parsed.success) {
      throw new DomainError(
        'INVALID_INPUT',
        `팀 KPI 근거 경기 입력(index=${index})이 스키마와 일치하지 않습니다.`,
        { details: { index, issues: parsed.error.issues } }
      );
    }
    return parsed.data;
  });

  return TEAM_KPI_IDS.map((kpiId) => {
    const predicate = TEAM_KPI_PREDICATES[kpiId];
    const split = computeWinRateSplit(parsedRows, predicate);
    return {
      kpiId,
      metWinRate: split.metWinRate,
      missWinRate: split.missWinRate,
      metSample: split.metTotal,
      missSample: split.missTotal,
      winRateGap: split.winRateGap,
    };
  });
}
