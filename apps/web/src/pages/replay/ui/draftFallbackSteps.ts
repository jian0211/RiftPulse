import type { DraftXRayComparison } from '../../../entities/champion-archetype/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import type {
  AnalyzedMatch,
  DraftBanSlot,
  DraftStoryStep,
  EnemyPlayerSlot,
  Role,
} from '../../../shared/model/index.ts';

export function normalizeChampKey(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickRoleChamp(
  list: ReadonlyArray<{ role: Role; championName: string }>,
  role: Role,
  fallbackIndex: number
): string {
  return (
    list.find((item) => item.role === role)?.championName ?? list[fallbackIndex]?.championName ?? ''
  );
}

function buildBanStep(isBlue: boolean, bans: DraftBanSlot[], ourTeamId: number): DraftStoryStep {
  const allyBans = bans.filter((b) => b.teamId === ourTeamId).map((b) => b.championName);
  const enemyBans = bans.filter((b) => b.teamId !== ourTeamId).map((b) => b.championName);
  const sideLabel = isBlue ? '블루 선픽' : '레드 후픽';
  const sideControl = isBlue ? '블루 선픽 주도권' : '레드 후픽 카운터 카드';

  return {
    stepNumber: 1,
    phaseLabel: '밴 페이즈',
    turnTag: 'BAN 1~10',
    headline:
      bans.length > 0
        ? `양 팀 ${bans.length}개 밴 완료 — 초반 변수와 카운터 카드 정리`
        : `${sideLabel} 진영으로 드래프트 개시`,
    narrative:
      bans.length > 0
        ? `우리 팀은 [${allyBans.join(', ') || '-'}]을(를) 잘랐고, 상대는 [${enemyBans.join(', ') || '-'}]을(를) 밴하며 서로의 핵심 카드를 견제했습니다. 이제 ${sideControl}을 어떻게 쓰느냐가 관건입니다.`
        : `이 경기는 밴 기록이 아직 동기화되지 않았습니다. 상단의 'AI 밴픽 스토리텔링 생성'을 누르면 Riot 밴 기록을 자동으로 불러와 상세 해설을 생성합니다.`,
    highlightChampions: [...allyBans.slice(0, 2), ...enemyBans.slice(0, 2)],
    tacticalNote: isBlue
      ? '블루 진영은 1픽(B1)으로 OP·플렉스 챔프를 선점하고 2·3픽으로 코어 시너지를 굳히는 게 정석입니다.'
      : '레드 진영은 1·2픽 맞대응으로 핵심 시너지를 확보하고, 마지막 R5 카운터 카드를 아끼는 게 핵심입니다.',
    tone: 'neutral',
  };
}

export function buildFallbackStorySteps(
  match: AnalyzedMatch,
  enemies: EnemyPlayerSlot[],
  bans: DraftBanSlot[],
  xray: DraftXRayComparison
): DraftStoryStep[] {
  const isBlue = match.ourTeamId === 100;
  const allyChamps = match.players.map((p) => p.championName);
  const midAlly = pickRoleChamp(match.players, 'MID', 0);
  const jugAlly = pickRoleChamp(match.players, 'JUG', 1);
  const topAlly = pickRoleChamp(match.players, 'TOP', 0);
  const topEnemy = pickRoleChamp(enemies, 'TOP', 0);
  const adcAlly = pickRoleChamp(match.players, 'ADC', 3);
  const supAlly = pickRoleChamp(match.players, 'SUP', 4);
  const enemyStyle = xray.enemy?.identity.primaryStyle || '대응 조합';

  return [
    buildBanStep(isBlue, bans, match.ourTeamId),
    {
      stepNumber: 2,
      phaseLabel: '코어 조합 형성',
      turnTag: 'MID · JUG · BOT',
      headline: `우리 팀 '${xray.ally.identity.primaryStyle}' vs 상대 '${enemyStyle}'`,
      narrative: `미드-정글(${midAlly}·${jugAlly})과 바텀(${adcAlly}·${supAlly}) 라인이 갖춰지며 우리 팀의 딜 비중은 AD ${xray.ally.adShare}% : AP ${xray.ally.apShare}%로 형성되었습니다. ${xray.ally.identity.winPlanHint}`,
      highlightChampions: [midAlly, jugAlly, adcAlly, supAlly].filter(Boolean),
      tacticalNote:
        xray.ally.bottlenecks[0] ||
        `앞라인 ${xray.ally.identity.frontlineCount}명 · 이니시 ${xray.ally.identity.engageCount}명으로 안정적인 교전 밸런스를 갖췄습니다.`,
      tone: 'ally',
    },
    {
      stepNumber: 3,
      phaseLabel: '라인 상성 & 승부수',
      turnTag: 'TOP · COUNTER',
      headline: `사이드 구도(${topAlly} vs ${topEnemy || '상대'}) 및 최종 조합 완성`,
      narrative: `최종 5:5 구도가 완성되면서 조합의 시간표가 갈렸습니다. ${xray.clockVerdict} 실제 경기 15분 골드 격차는 ${formatSigned(match.goldDiff15)}G였습니다.`,
      highlightChampions: [topAlly, topEnemy].filter(Boolean),
      tacticalNote: `조합 실행 난이도: ${xray.ally.executionDifficultyLabel}`,
      tone: match.goldDiff15 >= 0 ? 'ally' : 'enemy',
    },
    {
      stepNumber: 4,
      phaseLabel: 'AI 심층 복기 준비',
      turnTag: 'DEEP DRAFT',
      headline: '실제 LCK 중계식 밴픽 스토리텔링 & What-If 대안 픽을 생성해보세요',
      narrative:
        'AI 밴픽 분석을 실행하면 선픽·후픽 심리전 5단계 스토리텔링, 이 조합으로 했어야만 한 플레이(Must-Do) vs 실제 실행 대조, 그리고 우리 팀원 챔피언 풀 기반의 더 좋았을 조합(What-If)을 한 번에 확인할 수 있습니다.',
      highlightChampions: allyChamps.slice(0, 3),
      tacticalNote: '한 번 생성된 AI 밴픽 분석은 DB에 자동 캐싱되어 다음부터 즉시 열립니다.',
      tone: 'neutral',
    },
  ];
}
