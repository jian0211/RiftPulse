export const GAME_FLOW_POLICY = {
  scoreBands: {
    goodMin: 70,
    warnMin: 50,
    warnCap: 69,
    weakCap: 49,
  },
  earlyLane: {
    scoring: {
      earlyDeathCutoffSec: 840,
      goodMinGd15: 0,
      goodMaxDeaths: 10,
      warnMinGd15: -900,
      warnMaxDeaths: 12,
    },
    subTargets: {
      skirmishWinRate: 50,
      gd15LeadRate: 55,
      stretchGoalGd15: 1000,
    },
  },
  visionControl: {
    scoring: {
      goodMinVspm: 6.5,
      warnMinVspm: 5.5,
      goodMinShareRate: 65,
      visionShareMinBuyers: 4,
      goodMaxBlindRate: 25,
      warnMaxBlindRate: 40,
    },
    subTargets: {
      wardsKilled: 14,
    },
  },
  objectiveSetup: {
    scoring: {
      goodMinSecureRate: 60,
      warnMinSecureRate: 48,
      goodMinGatherRate: 55,
      warnMinGatherRate: 45,
      gatherMinAllies: 3,
      goodMinNumAdv: 0,
    },
    subTargets: {
      cleanAftermathRate: 55,
    },
  },
  riskManagement: {
    scoring: {
      goodMaxPreObjDeaths: 4,
      warnMaxPreObjDeaths: 6,
      goodMaxIsolatedDeaths: 5.5,
      warnMaxIsolatedDeaths: 7.5,
      goodMaxThrowRatePct: 15,
      warnMaxThrowRatePct: 30,
    },
    subTargets: {
      valueDeathRate: 35,
    },
  },
  teamfightClosing: {
    scoring: {
      goodMinSurvival: 58,
      warnMinSurvival: 50,
      goodMinEffDmg: 50,
      warnMinEffDmg: 46,
    },
    subTargets: {
      turretDmg: 22000,
      maxMissedOpp: 0.8,
    },
  },
} as const;
