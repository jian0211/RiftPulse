import { describe, expect, it } from 'vitest';
import { FIXED_TEAM_ID } from '../server/config/roster.ts';
import { createMainDatabase } from '../server/db/mainDb.ts';
import {
  ensureFixedSquadTeam,
  getStoryFeedback,
  listAllStoryFeedbacks,
  saveStoryFeedback,
} from '../server/db/repositories/index.ts';
import {
  buildStoryBeatFactSheet,
  buildStoryBeats,
  formatBeatForAiPrompt,
} from '../src/lib/storyBeats.ts';
import type { AnalyzedMatch, MatchStoryFeedbackBundle } from '../src/types/analytics.ts';

function makeSampleMatch(): AnalyzedMatch {
  return {
    matchId: 'KR_STORY_001',
    queueId: 440,
    queueLabel: '자유랭크 5:5',
    gameCreation: Date.now() - 1_800_000,
    gameDurationSec: 1860,
    win: false,
    ourTeamId: 100,
    matchedRosterCount: 5,
    compTag: '한타 · 오브젝트 조합',
    goldDiff10: -300,
    goldDiff15: -1100,
    goldTimeline: [
      { minute: 12, teamGoldDiff: -400 },
      { minute: 14, teamGoldDiff: -1800 },
    ],
    players: [
      { role: 'TOP', displayName: '탑유저', championName: 'Ornn' },
      { role: 'JUG', displayName: '정글유저', championName: 'Viego' },
      { role: 'MID', displayName: '미드유저', championName: 'Orianna' },
      { role: 'ADC', displayName: '원딜유저', championName: 'Jinx' },
      { role: 'SUP', displayName: '서폿유저', championName: 'Nautilus' },
    ],
    enemies: [
      { role: 'TOP', championName: 'Aatrox' },
      { role: 'JUG', championName: 'LeeSin' },
      { role: 'MID', championName: 'Ahri' },
      { role: 'ADC', championName: 'Kaisa' },
      { role: 'SUP', championName: 'Rell' },
    ],
    objectiveWindows: [
      {
        timestampSec: 845,
        objectiveType: 'DRAGON',
        securedByUs: false,
        allyWardsPlaced60s: 0,
        allyWardsCleared60s: 0,
        enemyWardsPlaced60s: 3,
        allyNearCount: 3,
        enemyNearCount: 5,
        preKillsForUs: 0,
        preKillsForEnemy: 1,
        championSnapshots: [
          {
            role: 'SUP',
            championName: 'Nautilus',
            displayName: '서폿유저',
            isAlly: true,
            x: 9400,
            y: 4700,
            level: 8,
            currentGold: 600,
            completedItemIds: [3190],
          },
          {
            role: 'JUG',
            championName: 'Viego',
            displayName: '정글유저',
            isAlly: true,
            x: 9200,
            y: 5100,
            level: 9,
            currentGold: 1350,
            completedItemIds: [3153],
          },
          {
            role: 'TOP',
            championName: 'Ornn',
            displayName: '탑유저',
            isAlly: true,
            x: 2400,
            y: 12200,
            level: 10,
            currentGold: 900,
            completedItemIds: [3068],
          },
          {
            role: 'JUG',
            championName: 'LeeSin',
            displayName: 'LeeSin',
            isAlly: false,
            x: 9800,
            y: 4450,
            level: 10,
            completedItemIds: [6692],
          },
        ],
        microEvents: [
          {
            timestampSec: 830,
            type: 'kill',
            team: 'enemy',
            x: 9500,
            y: 4600,
            label: 'Ahri → 서폿유저 처치',
            actorChampion: 'Ahri',
            targetChampion: 'Nautilus',
          },
        ],
        wardPins: [
          {
            x: 9600,
            y: 4800,
            team: 'enemy',
            action: 'placed',
            wardType: 'CONTROL_WARD',
            timestampSec: 810,
          },
        ],
      },
    ],
    deathEvents: [],
    missedOpportunities: [],
    note: '',
    source: 'riot',
  } as unknown as AnalyzedMatch;
}

describe('storyBeats & match_story_feedbacks repository', () => {
  it('builds consistent beats and observable fact sheets without speculative text', () => {
    const match = makeSampleMatch();
    const beats = buildStoryBeats(match);
    expect(beats).toHaveLength(1);
    expect(beats[0].id).toBe('obj-DRAGON-845-0');

    const facts = buildStoryBeatFactSheet(match, beats[0]);
    expect(facts.triggerFact).toContain('13:50');
    expect(facts.triggerFact).toContain('Ahri → 서폿유저 처치');
    expect(facts.objectiveCallFact).toContain('아군 3 vs 상대 5');
    expect(facts.objectiveCallFact).not.toContain('1,350G');
    expect(facts.visionTimingFact).toContain('서폿(서폿유저)');
    expect(facts.visionTimingFact).toContain('정글(정글유저)');
    expect(facts.unobservableNote).toContain('보이스 콜');

    const promptBlock = formatBeatForAiPrompt(match, beats[0], 0);
    expect(promptBlock).toContain('beatId="obj-DRAGON-845-0"');
    expect(promptBlock).toContain('Ahri → 서폿유저 처치');
    expect(promptBlock).not.toContain('미사용 1350G');
  });

  it('persists and retrieves batch story feedback in SQLite', () => {
    const conn = createMainDatabase(':memory:');
    try {
      ensureFixedSquadTeam(conn);
      const bundle: MatchStoryFeedbackBundle = {
        matchId: 'KR_STORY_001',
        modelUsed: 'gemini-3.1-flash-lite',
        overallFlowSummary: '14분 용 교전 선데스 이후 주도권이 넘어간 경기입니다.',
        moments: [
          {
            beatId: 'obj-DRAGON-845-0',
            clock: '14:05',
            verdictTone: 'regret',
            verdictBadge: '무리한 용 대치 · 선시야 부재',
            headline: '13:50 서폿 선데스로 3v5 구도가 열리며 용을 헌납했습니다.',
            fightTriggerAnalysis: '13:50 아리가 서폿을 먼저 처치하며 교전이 강제 개시됐습니다.',
            objectiveCallVerdict: '탑이 원거리(10.8k)이고 정글이 1,350G 미귀환 상태라 용 시도가 무리였습니다.',
            visionTimingVerdict: '서폿·정글이 반경 내 있었으나 직전 60초 와드 0개로 선시야 타이밍을 놓쳤습니다.',
            turningPointClock: '13:50',
            turningPointSec: 830,
            betterAlternative: '13:40에 정글 귀환 후 용 포기 및 탑 포탑 교환이 유리했습니다.',
            evidenceList: [
              { timestamp: '13:50', timestampSec: 830, category: 'trigger', fact: 'Ahri → 서폿유저 선데스' },
            ],
            retroQuestions: ['당시 탑 텔포가 쿨다운이었는지 확인해 보세요.'],
            nextTimeCall: '"탑 합류 불가 + 정글 1,350G면 용 포기하고 즉시 귀환"',
          },
        ],
        createdAt: new Date().toISOString(),
      };

      saveStoryFeedback('KR_STORY_001', bundle, FIXED_TEAM_ID, conn);
      const loaded = getStoryFeedback('KR_STORY_001', FIXED_TEAM_ID, conn);
      expect(loaded).not.toBeNull();
      expect(loaded?.modelUsed).toBe('gemini-3.1-flash-lite');
      expect(loaded?.moments[0].beatId).toBe('obj-DRAGON-845-0');

      const all = listAllStoryFeedbacks(FIXED_TEAM_ID, conn);
      expect(Object.keys(all)).toContain('KR_STORY_001');
    } finally {
      conn.close();
    }
  });
});
