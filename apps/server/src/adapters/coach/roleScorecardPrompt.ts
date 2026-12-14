import { ROLE_SCORECARD_POLICY, type RoleId } from '@riftpulse/domain';

const ROLE_LABELS_KO: Readonly<Record<RoleId, string>> = {
  TOP: '탑',
  JUG: '정글',
  MID: '미드',
  ADC: '원딜',
  SUP: '서폿',
};

export interface PromptRoleDutyItem {
  tier?: 'core' | 'archetype';
  statusLabel: string;
  label: string;
  myDisplay: string;
  standardDisplay: string;
  enemyDisplay: string | null;
  enemyDiffDisplay: string | null;
  score: number;
}

export interface PromptRoleScorecardInput {
  role: RoleId;
  displayName: string;
  championName: string;
  enemyChampionName: string | null;
  archetype?: { label: string } | null;
  totalScore: number;
  coreScore?: number;
  archetypeScore?: number;
  grade: string;
  gradeCapped?: boolean;
  gradeCapReason?: string | null;
  passCount: number;
  warnCount: number;
  failCount: number;
  duties: readonly PromptRoleDutyItem[];
}

export interface PromptCumulativeDutyItem {
  tier?: 'core' | 'archetype';
  label: string;
  avgMyDisplay: string;
  standardDisplay: string;
  standardPassRate: number;
  avgEnemyDisplay: string | null;
  avgDiffDisplay: string | null;
  enemyWinRate: number | null;
  statusLabel: string;
}

export interface PromptRoleMasteryInput {
  displayName: string;
  role: RoleId;
  games: number;
  avgScore: number;
  avgCoreScore?: number;
  avgArchetypeScore?: number;
  guardrailCapCount?: number;
  grade: string;
  archetypeBreakdown?: ReadonlyArray<{
    shortTag: string;
    games: number;
    avgScore: number;
    grade: string;
  }>;
  duties: readonly PromptCumulativeDutyItem[];
  weakestDuty: { label: string };
}

export function formatRoleScorecardForPrompt(sc: PromptRoleScorecardInput): string {
  const dutyLines = sc.duties
    .map((d) => {
      const tierTag = d.tier === 'core' ? '기본의무' : '아키타입특화';
      const vsPart = d.enemyDisplay
        ? ` | 상대 ${d.enemyDisplay}(${d.enemyDiffDisplay || '비교'})`
        : '';
      return `    - [${tierTag} · ${d.statusLabel}] ${d.label}: 내 수치 ${d.myDisplay} (표준 ${d.standardDisplay}${vsPart}) → ${d.score}/20점`;
    })
    .join('\n');

  const archTag = sc.archetype ? ` · 아키타입: ${sc.archetype.label}` : '';
  const layerSplit =
    typeof sc.coreScore === 'number' && typeof sc.archetypeScore === 'number'
      ? ` (기본 ${sc.coreScore}/60 + 특화 ${sc.archetypeScore}/40)`
      : '';
  const capLine =
    sc.gradeCapped && sc.gradeCapReason ? `\n    ⚠ Guardrail 발동: ${sc.gradeCapReason}` : '';

  return [
    `  • ${ROLE_LABELS_KO[sc.role]} ${sc.displayName}(${sc.championName}${sc.enemyChampionName ? ` vs ${sc.enemyChampionName}` : ''}${archTag}) — 2계층 역할수행 ${sc.totalScore}점(${sc.grade})${layerSplit} · 충족 ${sc.passCount}/보완 ${sc.warnCount}/미달 ${sc.failCount}${capLine}`,
    dutyLines,
  ].join('\n');
}

export function formatMemberMasteryForPrompt(m: PromptRoleMasteryInput): string {
  const dutyText = m.duties
    .map((d) => {
      const tierTag = d.tier === 'core' ? '기본' : '특화';
      const winRatePart = typeof d.enemyWinRate === 'number' ? `, 우위율 ${d.enemyWinRate}%` : '';
      const vsPart = d.avgEnemyDisplay
        ? ` / 상대평균 ${d.avgEnemyDisplay}(${d.avgDiffDisplay || '-'}${winRatePart})`
        : '';
      return `[${tierTag}]${d.label}: 평균 ${d.avgMyDisplay} [표준 ${d.standardDisplay}, 충족률 ${d.standardPassRate}%${vsPart}] (${d.statusLabel})`;
    })
    .join(' | ');
  const layerPart =
    typeof m.avgCoreScore === 'number' && typeof m.avgArchetypeScore === 'number'
      ? ` · 기본 ${m.avgCoreScore}/60 + 특화 ${m.avgArchetypeScore}/40`
      : '';
  const capGrade = ROLE_SCORECARD_POLICY.guardrail.capGrade;
  const capPart =
    typeof m.guardrailCapCount === 'number' && m.guardrailCapCount > 0
      ? ` · ⚠Guardrail ${capGrade}상한 ${m.guardrailCapCount}/${m.games}판`
      : '';
  const archPart =
    m.archetypeBreakdown && m.archetypeBreakdown.length > 0
      ? ` | 주력아키타입: ${m.archetypeBreakdown
          .slice(0, 2)
          .map((a) => `${a.shortTag}(${a.games}판 ${a.avgScore}점/${a.grade})`)
          .join(', ')}`
      : '';
  return `- ${m.displayName} (주포지션 ${ROLE_LABELS_KO[m.role]} ${m.games}판 · 2계층 평균 ${m.avgScore}점 ${m.grade}${layerPart}${capPart}${archPart}): ${dutyText} → 최우선 교정 항목: ${m.weakestDuty.label}`;
}
