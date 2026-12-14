import { GAME_FLOW_POLICY, WIN_PILLARS_POLICY } from '@riftpulse/domain';

export interface PromptMatchPillarItem {
  order: number;
  title: string;
  phaseLabel: string;
  statusLabel: string;
  primaryMetricLabel: string;
  primaryValueDisplay: string;
  targetDisplay: string;
  secondaryDetail: string;
}

export interface PromptMatchFourPillarsSummary {
  pillars: readonly PromptMatchPillarItem[];
  passCount: number;
  verdict: string;
  subVerdict: string;
}

export interface PromptTeamPillarEvidenceItem {
  order: number;
  title: string;
  metricName: string;
  targetDisplay: string;
  winAvgDisplay: string;
  lossAvgDisplay: string;
  metWinRate: number | null;
  metSample: string;
  missWinRate: number | null;
  missSample: string;
  winRateGap: number | null;
  actionRule: string;
}

export interface PromptTeamFourPillarAggregate {
  matchCount: number;
  avgPassCount: number;
  threePlusCount: number;
  threePlusRate: number;
  threePlusWinRate: number | null;
  underThreeWinRate: number | null;
}

export function formatFourPillarsForPrompt(evalSummary: PromptMatchFourPillarsSummary): string {
  const lines = evalSummary.pillars.map(
    (p) =>
      `- [0${p.order} ${p.title} (${p.phaseLabel}) · ${p.statusLabel}] ${p.primaryMetricLabel}: ${p.primaryValueDisplay} (목표 ${p.targetDisplay}) | ${p.secondaryDetail}`
  );
  return [
    `[팀 승리 기준 · 4대 기둥 판정: ${evalSummary.passCount}/4 충족]`,
    `총평: ${evalSummary.verdict} (${evalSummary.subVerdict})`,
    ...lines,
  ].join('\n');
}

export function formatTeamPillarEvidenceForPrompt(
  evidence: readonly PromptTeamPillarEvidenceItem[],
  aggregate: PromptTeamFourPillarAggregate
): string {
  const lines = evidence.map((p) => {
    const gapText =
      p.winRateGap !== null ? `${p.winRateGap >= 0 ? '+' : ''}${p.winRateGap}%p` : '-';
    return `- 0${p.order} ${p.title}(${p.metricName}, 목표 ${p.targetDisplay}): 승리 평균 ${p.winAvgDisplay} vs 패배 평균 ${p.lossAvgDisplay} | 충족 시 승률 ${p.metWinRate ?? '-'}%(${p.metSample}) vs 미달 시 ${p.missWinRate ?? '-'}%(${p.missSample}) [${gapText}] | 실행 규칙: ${p.actionRule}`;
  });
  return [
    `[우리 팀 승리 공식 · 4대 기둥 실측 요약 (${aggregate.matchCount}경기)]`,
    `- 4대 기둥 ${WIN_PILLARS_POLICY.quadrant.teamMinPassCount}개↑ 충족 경기: ${aggregate.threePlusCount}/${aggregate.matchCount}판 (${aggregate.threePlusRate}%) · 충족 시 승률 ${aggregate.threePlusWinRate ?? '-'}% vs 미달 시 승률 ${aggregate.underThreeWinRate ?? '-'}% (경기당 평균 ${aggregate.avgPassCount}/4 충족)`,
    ...lines,
  ].join('\n');
}

const MIN_SURVIVAL = WIN_PILLARS_POLICY.combat.passMinSurvival;
const MIN_EFF_DMG = WIN_PILLARS_POLICY.combat.passMinEffDmg;
const MIN_QUADRANT_SCORE = WIN_PILLARS_POLICY.quadrant.individualMinScore;
const STRETCH_GD15 = GAME_FLOW_POLICY.earlyLane.subTargets.stretchGoalGd15.toLocaleString();
const TURRET_DMG_K = Math.round(GAME_FLOW_POLICY.teamfightClosing.subTargets.turretDmg / 1000);
const OBJ_SECURE_MIN = GAME_FLOW_POLICY.objectiveSetup.scoring.goodMinSecureRate;
const OBJ_GATHER_MIN = GAME_FLOW_POLICY.objectiveSetup.scoring.goodMinGatherRate;
const OBJ_GATHER_ALLIES = GAME_FLOW_POLICY.objectiveSetup.scoring.gatherMinAllies;
const MAX_MISSED_OPP = GAME_FLOW_POLICY.teamfightClosing.subTargets.maxMissedOpp;
const TEAM_VSPM_MIN = GAME_FLOW_POLICY.visionControl.scoring.goodMinVspm;
const VISION_SHARE_BUYERS = GAME_FLOW_POLICY.visionControl.scoring.visionShareMinBuyers;
const MAX_THROW_RATE = GAME_FLOW_POLICY.riskManagement.scoring.goodMaxThrowRatePct;

export const ANALYSIS_PRINCIPLES_AGENT_RULES = `[RiftPulse 단일 평가 기준서 — 모든 AI 진단·코칭에서 반드시 준수]
1. 축 A · 개인 토탈 KPI 100점 (3계층 40 + 30 + 30 · 5단계 등급 S/A/B/C/D):
   - Layer 1 롤 공통 최소 (40점 = 4×10): ① 15분 골드·CS 격차 (≥0G/0CS, 불리 상성 -300G/-10CS), ② CS/min (라이너 ≥6.5 / 정글 ≥5.8 / 서폿 면제), ③ 솔로·고립 데스 (≤1.0회), ④ 개인 VSPM (라이너 ≥1.0 / 정글·서폿 ≥2.0)
   - Layer 2 역할별 핵심 (30점 = 2×15): TOP(손해데스≤1.5, 사이드 포탑≥7k/솔킬≥1.5), JUG(10분 정글CS≥55/XP≥0, DMG/Gold≥0.90), MID(DMG/Gold≥1.10, 유효딜≥${MIN_EFF_DMG}%), ADC(DMG/Gold≥1.25, 손해데스≤1.5), SUP(손해데스≤1.5, 와드설치≥18)
   - Layer 3 챔프 성향 특화 (30점 = 2×15): 챔피언 아키타입(탱커·브루저·스플릿·엔찬터·메이지·원거리 등) 고유 의무 2종
   - 5단계 등급만 사용: S(90~100 최상) / A(80~89 안정) / B(70~79 양호) / C(55~69 보완 필요) / D(0~54 집중 교정). (A+/B+/C+ 금지!)
   - Guardrail Gate: Layer 1(공통) + Layer 2(역할) 중 2개 이상 미달 시 최고 등급 B 상한 발동 → 특화 딜·킬보다 기본기(생존·시야·CS) 복구를 최우선 처방.
2. 축 B · 팀 운영 KPI 5종 100점 (홈·리플레이) / 본인 팀 기여 KPI 5종 100점 (멤버 개인):
   - 팀 운영 5종 (5×20): ① 초반 우위·포탑 압박(15분 ≥+${STRETCH_GD15}G · 팀 포탑딜 ≥${TURRET_DMG_K}k), ② 오브젝트 선점(확보 ≥${OBJ_SECURE_MIN}% · ${OBJ_GATHER_ALLIES}인↑ 선합류 ≥${OBJ_GATHER_MIN}%), ③ 킬-오브젝트 전환(≥65% · 미전환 ≤${MAX_MISSED_OPP}회), ④ 팀 합산 시야(팀 VSPM ≥${TEAM_VSPM_MIN} · ${VISION_SHARE_BUYERS}인↑ 시야 분담), ⑤ 리드 굳히기(15분 리드 승률 ≥75% · Throw ≤${MAX_THROW_RATE}%)
   - 본인 팀 기여 5종 (5×20 · 팀운 배제): ① 오브젝트 직전 생존(≤0.7회), ② 킬 관여율 KP%(정글·서폿≥62 / 미드·원딜≥55 / 탑≥45), ③ 팀 시야 제거·분담, ④ 오브젝트·포탑 전환 화력, ⑤ 한타 생존율(≥${MIN_SURVIVAL}%)
3. 단일 ${MIN_QUADRANT_SCORE}점 4사분면 교차 판독 (두 축 평균 금지, 반드시 쌍으로 판정):
   - 이상적 싱크 (개인 ≥${MIN_QUADRANT_SCORE} × 팀/기여 ≥${MIN_QUADRANT_SCORE}): 현재 루틴 표준화
   - 개인플레이 경향 (개인 ≥${MIN_QUADRANT_SCORE} × 팀/기여 <${MIN_QUADRANT_SCORE}): 체급을 45초 전 선합류·오브젝트 턴으로 환원
   - 희생·과합류 (개인 <${MIN_QUADRANT_SCORE} × 팀/기여 ≥${MIN_QUADRANT_SCORE}): 조기 합류 자제, 본인 웨이브 1턴 정리 후 이동
   - 동시 교정 (개인 <${MIN_QUADRANT_SCORE} × 팀/기여 <${MIN_QUADRANT_SCORE}): 15분 방어선·고립 데스·오브젝트 직전 생존부터 단계 복구
4. 노이즈 필터 & 시즌 왜곡 지표 (메인 판정·감점·지적 절대 금지):
   - ❌ "오브젝트 60초 전 와드 단순 개수" → 대신 ② 오브젝트 ${OBJ_GATHER_ALLIES}인↑ 선합류·인원 우세 및 팀 VSPM/시야 분담으로 진단하세요.
   - ❌ "골드 미사용 시간 / 미사용 보유 골드(Gold Hoard)" → 이기는 판에서 높게 나오는 역전 착시 지표이므로 절대 언급·감점하지 말고, 대신 한타 생존율(≥${MIN_SURVIVAL}%)·유효 딜(≥${MIN_EFF_DMG}%)로 진단하세요.
   - ❌ "단순 개인 제어와드 구매 수 · 퍼스트블러드 단독 판정" → 단독 기준 금지 (팀 ${VISION_SHARE_BUYERS}인↑ 시야 분담·와드 제거 결합 지표만 보조 활용).
   - ❌ "포탑 방패(Turret Plates) 채굴 수" → 시즌 2026 전체 포탑 누적 왜곡 지표이므로 채점·핵심 근거에서 제외하고 15분 골드차·팀 포탑 피해량(≥${TURRET_DMG_K}k)으로 진단하세요.`;
