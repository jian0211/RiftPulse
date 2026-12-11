import { describe, expect, it } from 'vitest';
import type { RichStoryBeat } from '../src/lib/storyBeats';
import { createBuiltInSimulationTimeline } from '../src/lib/vision/mockSimulationData';
import {
  buildParticipantsMetaFromMatch,
  buildStoryChapterBindings,
  formatChapterVisionContextForAiPrompt,
  resolveTimelinePlaybackContext,
} from '../src/lib/vision/storyVisionBridge';
import { parseRiotTimelineToVisionDataset } from '../src/lib/vision/visionAnalyzer';
import type { RiotMatchTimelineRaw } from '../src/lib/vision/visionTypes';
import type { AnalyzedMatch, RosterMember } from '../src/types/analytics';

function makeBeat(overrides: Partial<RichStoryBeat>): RichStoryBeat {
  return {
    id: overrides.id ?? 'beat_1',
    kind: overrides.kind ?? 'death',
    timestampSec: overrides.timestampSec ?? 1060,
    minute: Math.floor((overrides.timestampSec ?? 1060) / 60),
    clock: overrides.clock ?? '17:40',
    x: overrides.x ?? 11600,
    y: overrides.y ?? 2600,
    title: overrides.title ?? '사이드 고립 데스',
    subtitle: overrides.subtitle ?? '국경선 시야 없이 전진',
    badge: overrides.badge ?? '손실',
    tone: overrides.tone ?? 'danger',
    zoom: 2.2,
    isSpotlight: true,
    championSnapshots: [],
    wardPins: [],
    microEvents: [],
    isNearThrowPoint: false,
    ...overrides,
  };
}

describe('storyVisionBridge (Unified 0:00 -> END Timeline & Vision Intent Lens)', () => {
  const raw = createBuiltInSimulationTimeline();
  const dataset = parseRiotTimelineToVisionDataset(raw, {
    perspectiveSide: 'BLUE',
    mode: 'simulation',
    title: 'Test Sim',
  });

  const sampleBeats: RichStoryBeat[] = [
    makeBeat({
      id: 'early_grub',
      kind: 'objective',
      timestampSec: 480, // 08:00 (before Phase Shift at 14:48)
      clock: '08:00',
      x: 4950,
      y: 10400,
      title: '초반 공허 유충 확보',
      tone: 'lime',
    }),
    makeBeat({
      id: 'side_death_1740',
      kind: 'death',
      timestampSec: 1060, // 17:40 (after Phase Shift)
      clock: '17:40',
      x: 11800,
      y: 2600,
      title: '원딜 사이드 고립 데스',
      tone: 'danger',
    }),
    makeBeat({
      id: 'baron_fight_2215',
      kind: 'objective',
      timestampSec: 1335, // 22:15 (Baron objective fight)
      clock: '22:15',
      x: 4950,
      y: 10400,
      title: '바론 둥지 한타 대패',
      tone: 'danger',
    }),
  ];

  const chapters = buildStoryChapterBindings(sampleBeats, dataset);

  it('keeps Vision Intent polygons hidden before the 15-minute Phase Shift (Principle 2)', () => {
    const earlyChapter = chapters[0];
    expect(earlyChapter.afterPhaseShift).toBe(false);
    expect(earlyChapter.recommendedIntent).toBeNull();
    expect(earlyChapter.t30.verdictStatus).toBe('early');

    const ctxEarly = resolveTimelinePlaybackContext(chapters, dataset, 480);
    expect(ctxEarly.isAfterPhaseShift).toBe(false);
    expect(ctxEarly.autoActiveIntents.size).toBe(0);
    expect(ctxEarly.activeChapter?.beat.id).toBe('early_grub');
  });

  it('auto-lights exactly one contextual Vision Intent polygon per post-Phase-Shift chapter', () => {
    const sideChapter = chapters[1];
    expect(sideChapter.afterPhaseShift).toBe(true);
    expect(sideChapter.recommendedIntent).toBe('border');

    const ctxSide = resolveTimelinePlaybackContext(chapters, dataset, 1060);
    expect(ctxSide.isAfterPhaseShift).toBe(true);
    expect(Array.from(ctxSide.autoActiveIntents)).toEqual(['border']);

    const baronChapter = chapters[2];
    expect(baronChapter.afterPhaseShift).toBe(true);
    expect(baronChapter.recommendedIntent).toBe('preview');

    const ctxBaron = resolveTimelinePlaybackContext(chapters, dataset, 1335);
    expect(Array.from(ctxBaron.autoActiveIntents)).toEqual(['preview']);
  });

  it('transitions seamlessly from T-30s cause_window into T-0s event_focus and free_scrub', () => {
    // 25s before 17:40 side death -> cause_window
    const ctxCause = resolveTimelinePlaybackContext(chapters, dataset, 1035);
    expect(ctxCause.activeChapter?.beat.id).toBe('side_death_1740');
    expect(ctxCause.playbackZone).toBe('cause_window');
    expect(ctxCause.secondsUntilChapterEvent).toBe(25);

    // Exact event timestamp 17:40 -> event_focus
    const ctxEvent = resolveTimelinePlaybackContext(chapters, dataset, 1060);
    expect(ctxEvent.activeChapter?.beat.id).toBe('side_death_1740');
    expect(ctxEvent.playbackZone).toBe('event_focus');

    // Mid-game between chapters (19:30 = 1170s) -> free_scrub with nextChapter pointing to Baron
    const ctxFree = resolveTimelinePlaybackContext(chapters, dataset, 1170);
    expect(ctxFree.activeChapter).toBeNull();
    expect(ctxFree.playbackZone).toBe('free_scrub');
    expect(ctxFree.nextChapter?.beat.id).toBe('baron_fight_2215');
  });

  it('detects pit_inside anti-pattern and injects 3-Vision-Intent vocabulary into AI prompt context', () => {
    const baronChapter = chapters[2];
    expect(baronChapter.t30.antiPatternsInWindow).toContain('pit_inside');

    const promptSnippet = formatChapterVisionContextForAiPrompt(baronChapter, dataset);
    expect(promptSnippet).toContain('예고편 시야');
    expect(promptSnippet).toContain('둥지 안쪽 와딩');
    expect(promptSnippet).toContain('T-30s');
  });

  it('matches shuffled participantIds via PUUID and early-lane position/CS inference', () => {
    const roster: RosterMember[] = [
      { memberKey: 'm_top', displayName: '탑멤버', gameName: 'Top', tagLine: 'KR1', puuid: 'puuid-top' },
      { memberKey: 'm_jg', displayName: '정글멤버', gameName: 'Jg', tagLine: 'KR1', puuid: 'puuid-jg' },
      { memberKey: 'm_mid', displayName: '미드멤버', gameName: 'Mid', tagLine: 'KR1', puuid: 'puuid-mid' },
      { memberKey: 'm_adc', displayName: '원딜멤버', gameName: 'Adc', tagLine: 'KR1', puuid: 'puuid-adc' },
      { memberKey: 'm_sup', displayName: '서폿멤버', gameName: 'Sup', tagLine: 'KR1', puuid: 'puuid-sup' },
    ];
    const match = {
      ourTeamId: 100,
      players: [
        { memberKey: 'm_top', displayName: '탑멤버', role: 'TOP', championName: 'Aatrox' },
        { memberKey: 'm_jg', displayName: '정글멤버', role: 'JUG', championName: 'Viego' },
        { memberKey: 'm_mid', displayName: '미드멤버', role: 'MID', championName: 'Ahri' },
        { memberKey: 'm_adc', displayName: '원딜멤버', role: 'ADC', championName: 'Jinx' },
        { memberKey: 'm_sup', displayName: '서폿멤버', role: 'SUP', championName: 'Thresh' },
      ],
      enemies: [
        { role: 'TOP', championName: 'Renekton' },
        { role: 'JUG', championName: 'LeeSin' },
        { role: 'MID', championName: 'Orianna' },
        { role: 'ADC', championName: 'Kaisa' },
        { role: 'SUP', championName: 'Nautilus' },
      ],
    } as unknown as AnalyzedMatch;

    // Shuffled lobby order: pid 1 = SUP, pid 2 = ADC, pid 3 = TOP, pid 4 = MID, pid 5 = JUG
    // Enemy team (6..10) shuffled without PUUIDs: pid 6 = JUG, pid 7 = TOP, pid 8 = SUP, pid 9 = MID, pid 10 = ADC
    const shuffledTimeline: RiotMatchTimelineRaw = {
      metadata: {
        participants: [
          'puuid-sup',
          'puuid-adc',
          'puuid-top',
          'puuid-mid',
          'puuid-jg',
          'enemy-jg',
          'enemy-top',
          'enemy-sup',
          'enemy-mid',
          'enemy-adc',
        ],
      },
      info: {
        frames: [
          {
            timestamp: 300_000, // 5:00
            participantFrames: {
              '6': { participantId: 6, position: { x: 8000, y: 10800 }, minionsKilled: 2, jungleMinionsKilled: 32 },
              '7': { participantId: 7, position: { x: 2400, y: 12400 }, minionsKilled: 40, jungleMinionsKilled: 0 },
              '8': { participantId: 8, position: { x: 12500, y: 2400 }, minionsKilled: 4, jungleMinionsKilled: 0 },
              '9': { participantId: 9, position: { x: 7500, y: 7600 }, minionsKilled: 42, jungleMinionsKilled: 0 },
              '10': { participantId: 10, position: { x: 12600, y: 2300 }, minionsKilled: 38, jungleMinionsKilled: 0 },
            },
            events: [],
          },
        ],
      },
    };

    const meta = buildParticipantsMetaFromMatch(match, shuffledTimeline, roster);
    const byPid = new Map(meta.map((m) => [m.participantId, m]));
    expect(byPid.get(1)?.championName).toBe('Thresh');
    expect(byPid.get(1)?.role).toBe('SUP');
    expect(byPid.get(2)?.championName).toBe('Jinx');
    expect(byPid.get(3)?.championName).toBe('Aatrox');
    expect(byPid.get(4)?.championName).toBe('Ahri');
    expect(byPid.get(5)?.championName).toBe('Viego');

    // Enemy inferred accurately from early coordinates + CS
    expect(byPid.get(6)?.championName).toBe('LeeSin');
    expect(byPid.get(7)?.championName).toBe('Renekton');
    expect(byPid.get(8)?.championName).toBe('Nautilus');
    expect(byPid.get(9)?.championName).toBe('Orianna');
    expect(byPid.get(10)?.championName).toBe('Kaisa');
  });
});
