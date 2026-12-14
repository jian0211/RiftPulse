export const WIN_PILLARS_POLICY = {
  early: {
    earlyDeathCutoffSec: 840,
    passMinGd15: 0,
    passMaxDeaths: 10,
    warnMinGd15: -1000,
    warnMaxDeaths: 12,
    comebackMaxGd15: -1000,
    throwLeadMinGd15: 1500,
  },
  objective: {
    passMinSecureRate: 50,
    warnMinSecureRate: 40,
    passMinNumAdv: 0,
  },
  risk: {
    passMaxPreObjDeaths: 4,
    passMaxCostlyDeaths: 12,
    warnMaxPreObjDeaths: 6,
    warnMaxCostlyDeaths: 15,
  },
  combat: {
    passMinSurvival: 58,
    warnMinSurvival: 50,
    passMinEffDmg: 50,
    warnMinEffDmg: 48,
  },
  quadrant: {
    teamMinPassCount: 3,
    individualMinScore: 70,
  },
} as const;
