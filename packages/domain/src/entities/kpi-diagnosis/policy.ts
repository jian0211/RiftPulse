import { GAME_FLOW_POLICY } from '../game-flow/index.ts';

export const KPI_DIAGNOSIS_POLICY = {
  grades: {
    S: 90,
    A: 80,
    B: 70,
    C: 55,
  },
  discriminationCurve: {
    baselineThresholdPct: 100,
    baselineWeightRatio: 0.75,
    stretchSpanPct: 40,
    stretchWeightRatio: 0.25,
  },
  dualAxisPassCutoff: 70,
  dualAxisGapWarnDiff: 15,
  teamItemMaxPoints: 20,
  teamEvidence: {
    earlyMinGd15: GAME_FLOW_POLICY.earlyLane.subTargets.stretchGoalGd15,
    earlyMinTurretDmg: GAME_FLOW_POLICY.teamfightClosing.subTargets.turretDmg,
    objMinSecureRate: GAME_FLOW_POLICY.objectiveSetup.scoring.goodMinSecureRate / 100,
    objMinSetupRate: GAME_FLOW_POLICY.objectiveSetup.scoring.goodMinGatherRate / 100,
    objSetupMinAllies: GAME_FLOW_POLICY.objectiveSetup.scoring.gatherMinAllies,
    killObjMinConvRate: 0.65,
    teamMinVspm: GAME_FLOW_POLICY.visionControl.scoring.goodMinVspm,
    visionMinBuyers: GAME_FLOW_POLICY.visionControl.scoring.visionShareMinBuyers,
    leadAt15MinGd: 500,
  },
} as const;
