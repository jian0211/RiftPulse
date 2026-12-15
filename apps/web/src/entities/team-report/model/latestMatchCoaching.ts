import { formatSigned } from '../../../shared/lib/index.ts';
import type {
  AnalyzedMatch,
  LatestMatchPlayerCoaching,
  LatestMatchReport,
  PlayerMatchMetrics,
} from '../../../shared/model/index.ts';
import type { MatchTeamImpact } from './matchImpact.ts';
import {
  evaluateMatchPillarsForReport,
  formatPillarPrimaryDisplay,
  formatPillarSecondaryDetail,
} from './pillarInputAdapter.ts';

function buildRoleDidWell(p: PlayerMatchMetrics, objDmg: number, ccSec: number): string | null {
  if (p.goldDiff15 >= 500) {
    return `15분 맞라이너 대비 ${formatSigned(p.goldDiff15)}G · CS ${formatSigned(p.csDiff15)} 우위로 초반 강사이드를 열어줌.`;
  }
  if (p.role === 'JUG' && objDmg >= 15000) {
    return `오브젝트 딜 ${objDmg.toLocaleString()} · KP ${p.killParticipation}%로 오브젝트와 교전 중심을 잘 잡음.`;
  }
  if (p.role === 'SUP' && (p.vspm >= 1.8 || ccSec >= 35)) {
    return `VSPM ${p.vspm.toFixed(2)} · CC ${ccSec}초 · KP ${p.killParticipation}%로 팀 시야와 교전 각을 만듦.`;
  }
  return null;
}

function buildPlayerDidWell(p: PlayerMatchMetrics): string {
  const objDmg = p.damageDealtToObjectives ?? 0;
  const turDmg = p.damageDealtToTurrets ?? 0;
  const ccSec = p.timeCCingOthers ?? 0;
  const effDmg = p.effectiveDamageRatio ?? 52;
  const valD = p.valueDeaths ?? 0;

  const roleHighlight = buildRoleDidWell(p, objDmg, ccSec);
  if (roleHighlight) return roleHighlight;
  if (effDmg >= 55 || p.damagePerGoldRatio >= 1.15) {
    return `킬 직결 유효 딜 ${effDmg}% · 딜 효율 ${p.damagePerGoldRatio}x로 거품 없는 교전 화력을 발휘함.`;
  }
  if (valD >= 2 && p.deaths > 0 && valD / p.deaths >= 0.45) {
    return `전체 ${p.deaths}데스 중 ${valD}회가 아군 이득으로 이어진 가치 있는 어그로·교환 기여.`;
  }
  if (p.isolatedDeaths === 0 && p.preObjectiveDeaths === 0) {
    return '단독 고립사·오브젝트 직전 데스 0회로 기본 포지셔닝 안정감을 지킴.';
  }
  if (turDmg >= 4000) {
    return `포탑 딜 ${turDmg.toLocaleString()}로 오브젝트·철거 압박에 실질적으로 기여함.`;
  }
  return `KP ${p.killParticipation}% · ${p.kills}/${p.deaths}/${p.assists}로 팀 교전에 꾸준히 합류함.`;
}

function buildDeathOrLaneFix(p: PlayerMatchMetrics): string | null {
  if (p.preObjectiveDeaths >= 1) {
    return `오브젝트 직전 사망 ${p.preObjectiveDeaths}회 — 용·바론 1분 전 단독 시야 체크·전진 금지.`;
  }
  if (p.isolatedDeaths >= 2) {
    return `단독 고립사 ${p.isolatedDeaths}회 — 상대 미아 시 사이드 1웨이브 욕심 버리고 후퇴 필요.`;
  }
  if (p.goldDiff15 <= -600) {
    return `15분 ${formatSigned(p.goldDiff15)}G(CS ${formatSigned(p.csDiff15)}) 열세 — 초반 무리한 딜교환 줄이고 경험치·CS 방어 우선.`;
  }
  return null;
}

function buildPlayerMustFix(p: PlayerMatchMetrics): string {
  const urgentFix = buildDeathOrLaneFix(p);
  if (urgentFix) return urgentFix;

  const turDmg = p.damageDealtToTurrets ?? 0;
  const cspm = p.cspm ?? 0;
  const effDmg = p.effectiveDamageRatio ?? 52;
  const surv = p.teamfightSurvivalRate ?? 55;

  if (p.role === 'ADC' && (p.deaths >= 6 || surv < 50)) {
    return `원딜 한타 생존율 ${surv}% (${p.deaths}데스) — 상대 진입기 빠진 뒤 딜 포지션 잡기 필수.`;
  }
  if (p.role === 'SUP' && p.vspm < 1.35) {
    return `서폿 VSPM ${p.vspm.toFixed(2)} 저조 (기본 의무 ≥ 1.80) — 서폿 퀘스트 후 렌즈 전환과 오브젝트 주변 와드 제거 강화.`;
  }
  if (p.role !== 'SUP' && cspm > 0 && cspm < 5.8) {
    return `분당 CS ${cspm} 저조 — 중반 의미 없는 대치 줄이고 사이드·미드 웨이브 수급 유지 필요.`;
  }
  if (surv < 50) {
    return `한타 생존율 ${surv}% 저조 — 무리한 선진입·잔존 추격을 줄여 교전 후 오브젝트 전환 인원 확보.`;
  }
  if (p.killParticipation < 45) {
    return `킬 관여율 ${p.killParticipation}%로 저조 — 강사이드·오브젝트 턴 합류 타이밍 15초 앞당기기.`;
  }
  return `큰 실수는 없었으나 다음 판 유효 딜(${effDmg}%)·포탑 철거(${turDmg.toLocaleString()}) 전환을 한 단계 끌어올릴 여지 있음.`;
}

export function buildLatestPlayerCoachings(
  players: PlayerMatchMetrics[]
): LatestMatchPlayerCoaching[] {
  return players.map((p) => ({
    memberKey: p.memberKey,
    displayName: p.displayName,
    role: p.role,
    championName: p.championName,
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
    goldDiff15: p.goldDiff15,
    csDiff15: p.csDiff15,
    cspm: p.cspm ?? 0,
    effectiveDamageRatio: p.effectiveDamageRatio ?? 52,
    valueDeaths: p.valueDeaths ?? 0,
    totalDeaths: p.totalDeaths,
    damageDealtToObjectives: p.damageDealtToObjectives ?? 0,
    damageDealtToTurrets: p.damageDealtToTurrets ?? 0,
    timeCCingOthers: p.timeCCingOthers ?? 0,
    teamfightSurvivalRate: p.teamfightSurvivalRate ?? 55,
    didWell: buildPlayerDidWell(p),
    mustFix: buildPlayerMustFix(p),
  }));
}

export function buildLatestNextGamePromise(
  match: AnalyzedMatch,
  impact: MatchTeamImpact
): LatestMatchReport['nextGamePromise'] {
  const fourPillars = evaluateMatchPillarsForReport(match);
  const failedPillar =
    fourPillars.pillars.find((p) => p.status === 'fail') ||
    fourPillars.pillars.find((p) => p.status === 'warn') ||
    null;

  if (failedPillar?.id === 'risk' || match.throwPoint) {
    return {
      timingTag: '③ 리스크 관리 · 오브젝트 1분 전',
      title: '오브젝트 1분 전 단독 시야 체크 금지 · 팀 직전 데스 4회 이하 억제',
      voiceScript:
        '“용/바론 1분 전이다! 아무도 혼자 부시·사이드 나가지 말고 5명 같이 동선 묶어 움직이자!”',
      whyNow: `이 경기 ③ 리스크 관리 기둥 미달 (오브젝트 직전 데스 ${impact.totalPreObjDeaths}회${match.throwPoint ? ` · ${match.throwPoint.minute}분 역전 분기` : ''}).`,
      currentValue: `직전 데스 ${impact.totalPreObjDeaths}회`,
      goalValue: '다음 판 팀 합산 ≤ 4회',
      metricKey: 'fatal_deaths',
      difficulty: 'easy',
    };
  }
  if (failedPillar?.id === 'objective') {
    const primaryDisplay = formatPillarPrimaryDisplay('objective', fourPillars.metrics);
    const secondaryDetail = formatPillarSecondaryDetail('objective', fourPillars.metrics);
    return {
      timingTag: '② 오브젝트 설계 · 40~60초 전',
      title: '오브젝트 50초 전 웨이브 정리 후 수적 우세 선합류 (인원 열세 시 교환)',
      voiceScript:
        '“오브젝트 50초 남았어! 라인 먼저 밀고 상대보다 먼저 4명 모여서 인원 우세 잡고 시작하자!”',
      whyNow: `이 경기 ② 오브젝트 설계 기둥 미달 (${primaryDisplay} · ${secondaryDetail}).`,
      currentValue: secondaryDetail,
      goalValue: '합류 인원 우세(아군 ≥ 상대) · 확보율 ≥ 50%',
      metricKey: 'early_skirmish_join',
      difficulty: 'easy',
    };
  }
  if (failedPillar?.id === 'combat') {
    const primaryDisplay = formatPillarPrimaryDisplay('combat', fourPillars.metrics);
    const secondaryDetail = formatPillarSecondaryDetail('combat', fourPillars.metrics);
    return {
      timingTag: '④ 전투 · 마무리 (12분+ 한타)',
      title: '한타 생존율 60%+ 유지 및 교전 승리 직후 포탑·바론 즉시 전환',
      voiceScript: '“무리하게 1명 더 쫓지 말고 살아서 나와! 바로 미드 포탑·오브젝트로 돌리자!”',
      whyNow: `이 경기 ④ 전투·마무리 기둥 미달 (${primaryDisplay} · ${secondaryDetail}).`,
      currentValue: `생존율 ${primaryDisplay}`,
      goalValue: '팀 한타 생존율 ≥ 60%',
      metricKey: 'gold_efficiency_kp',
      difficulty: 'medium',
    };
  }
  if (failedPillar?.id === 'early') {
    const secondaryDetail = formatPillarSecondaryDetail('early', fourPillars.metrics);
    return {
      timingTag: '① 초반 기반 · 0~14분',
      title: '14분 전 팀 데스 10회 이하 억제 · 불리한 라인 경험치/CS 손실 최소화',
      voiceScript:
        '“무리한 킬각 잡지 말고 14분까지 안 터지게 버티자! 유리한 강사이드 턴만 확실히 굴려!”',
      whyNow: `이 경기 ① 초반 기반 기둥 미달 (15분 ${formatSigned(match.goldDiff15)}G · ${secondaryDetail}).`,
      currentValue: `15분 ${formatSigned(match.goldDiff15)}G`,
      goalValue: '15분 ≥ 0G · 14분 전 데스 ≤ 10',
      metricKey: 'lane_diff_15',
      difficulty: 'medium',
    };
  }
  return {
    timingTag: '4대 기둥 4/4 충족 · 패턴 고정',
    title: '초반 기반 → 50초 전 선합류 → 한타 생존 60%+ 팀 승리 루틴 유지',
    voiceScript:
      '“방금 판 템포 그대로 가자! 오브젝트 50초 전 선합류랑 한타 생존 후 포탑 전환 유지!”',
    whyNow: `이 경기 4대 기둥 ${fourPillars.passCount}/4 충족 — 이상적인 승리 패턴을 다음 판에도 재현하세요.`,
    currentValue: `4대 기둥 ${fourPillars.passCount}/4 충족`,
    goalValue: '연속 3/4 이상 충족 유지',
    metricKey: 'early_skirmish_join',
    difficulty: 'easy',
  };
}
