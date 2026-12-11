import { describe, expect, it } from 'vitest';
import { createBuiltInSimulationTimeline } from '../src/lib/vision/mockSimulationData';
import {
  FOUNTAIN_COORDS,
  isCoreWardType,
  parseRiotTimelineToVisionDataset,
  resolveParticipantStateAt,
  sampleParticipantTrail,
} from '../src/lib/vision/visionAnalyzer';
import { getIntentZonesForSide, mirrorCoordForSide } from '../src/lib/vision/visionZones';

describe('Post-15-Minute Vision Intent Analyzer', () => {
  it('parses the built-in 26-minute simulation with early lead, Phase Shift, T-30s rewind, and anti-patterns', () => {
    const raw = createBuiltInSimulationTimeline();
    const dataset = parseRiotTimelineToVisionDataset(raw, {
      perspectiveSide: 'BLUE',
      mode: 'simulation',
    });

    // Early +2,800G lead at 14:00 (14:30 interpolated ~2700+) followed by steep drop
    expect(dataset.phaseShift.pre15GoldDiff).toBeGreaterThanOrEqual(2500);
    expect(dataset.phaseShift.post15GoldSwing).toBeLessThan(-5000);
    // 2nd outer turret falls at 14:48 (888s) -> triggers Phase Shift before 15:00
    expect(dataset.phaseShift.timestampSec).toBe(888);
    expect(dataset.phaseShift.triggerReason).toBe('OUTER_TURRETS_2');

    // BLUE_TRINKET filtered out from core vision control rate
    expect(dataset.sourceMeta.filteredOutWardCount).toBe(1);
    expect(isCoreWardType('CONTROL_WARD')).toBe(true);
    expect(isCoreWardType('SIGHT_WARD')).toBe(true);
    expect(isCoreWardType('YELLOW_TRINKET')).toBe(true);
    expect(isCoreWardType('BLUE_TRINKET')).toBe(false);
    expect(isCoreWardType('TEEMO_MUSHROOM')).toBe(false);

    // 17:40 (1060s) ADC side death -> T-30s (1030s) has 0 Border Vision
    const adcDeath = dataset.deaths.find((d) => d.isAllyDeath && d.timestampSec === 1060);
    expect(adcDeath).toBeDefined();
    expect(adcDeath!.rewind.rewindSec).toBe(1030);
    expect(adcDeath!.rewind.hasBorderVision).toBe(false);
    expect(adcDeath!.rewind.nearestAllyDistance).toBeGreaterThan(3000);

    // 18s early-destroyed ward badge check
    const ward18s = dataset.wards.find((w) => w.destroyedEarly && w.uptimeSec === 18);
    expect(ward18s).toBeDefined();

    // All 3 Anti-Patterns detected in the 26-min simulation
    const lateAp = dataset.antiPatterns.find((a) => a.id === 'late_aftermath');
    const soloAp = dataset.antiPatterns.find((a) => a.id === 'solo_no_turn');
    const pitAp = dataset.antiPatterns.find((a) => a.id === 'pit_inside');
    expect(lateAp!.count).toBeGreaterThanOrEqual(1);
    expect(soloAp!.count).toBeGreaterThanOrEqual(1);
    expect(pitAp!.count).toBeGreaterThanOrEqual(2);

    // Blind spots strictly occur AFTER Phase Shift
    for (const bs of dataset.blindSpots) {
      expect(bs.startSec).toBeGreaterThanOrEqual(dataset.phaseShift.timestampSec);
    }
  });

  it('hides dead champions during respawn wait, anchors death coordinates, and respawns cleanly at fountain', () => {
    const raw = createBuiltInSimulationTimeline();
    const dataset = parseRiotTimelineToVisionDataset(raw, {
      perspectiveSide: 'BLUE',
      mode: 'simulation',
    });

    const adcDeath = dataset.deaths.find((d) => d.isAllyDeath && d.timestampSec === 1060);
    expect(adcDeath).toBeDefined();
    const pid = adcDeath!.victimId;

    // Immediately before death (1059.5s), victim is alive near exact death coordinates
    const beforeDeath = resolveParticipantStateAt(dataset, pid, 1059.5);
    expect(beforeDeath.isAlive).toBe(true);
    expect(beforeDeath.isDead).toBe(false);
    expect(beforeDeath.pos).not.toBeNull();
    expect(Math.hypot(beforeDeath.pos!.x - adcDeath!.x, beforeDeath.pos!.y - adcDeath!.y)).toBeLessThan(150);

    // During respawn interval (1060s and 1065s), victim is hidden (dead)
    const atDeath = resolveParticipantStateAt(dataset, pid, 1060);
    expect(atDeath.isDead).toBe(true);
    expect(atDeath.isAlive).toBe(false);
    expect(atDeath.pos).toBeNull();
    expect(atDeath.remainingRespawnSec).toBeGreaterThan(0);

    const midDead = resolveParticipantStateAt(dataset, pid, 1065);
    expect(midDead.isDead).toBe(true);
    expect(midDead.pos).toBeNull();
    expect(sampleParticipantTrail(dataset, pid, 1065, 24)).toEqual([]);

    // At respawnSec, victim reappears at BLUE fountain and trail starts cleanly from respawnSec
    const interval = dataset.deathIntervals?.[pid]?.find((d) => d.deathSec === 1060);
    expect(interval).toBeDefined();
    const atRespawn = resolveParticipantStateAt(dataset, pid, interval!.respawnSec);
    expect(atRespawn.isAlive).toBe(true);
    expect(atRespawn.pos).toEqual(FOUNTAIN_COORDS.BLUE);

    const trailAfterRespawn = sampleParticipantTrail(dataset, pid, interval!.respawnSec + 5, 24);
    expect(trailAfterRespawn.length).toBeGreaterThanOrEqual(2);
    expect(trailAfterRespawn[0]).toEqual(FOUNTAIN_COORDS.BLUE);
  });

  it('symmetrically mirrors target zone polygons when switching between BLUE and RED sides', () => {
    const blueZones = getIntentZonesForSide('BLUE');
    const redZones = getIntentZonesForSide('RED');
    expect(redZones.length).toBe(blueZones.length);

    const b0 = blueZones[0].points[0];
    const r0 = redZones[0].points[0];
    const expected = mirrorCoordForSide(b0, 'RED');
    expect(r0.x).toBe(expected.x);
    expect(r0.y).toBe(expected.y);
  });

  it('enforces 0-5s phantom filtering, 3-stealth-ward cap per player, and Control Ward persistence until killed or replaced', () => {
    const syntheticRaw = {
      metadata: { matchId: 'KR_WARD_LIFECYCLE_TEST' },
      info: {
        frameInterval: 60_000,
        frames: [
          {
            timestamp: 0,
            participantFrames: {
              '5': { participantId: 5, position: { x: 420, y: 420 }, totalGold: 500, level: 1 },
            },
            events: [
              // Phantom t=2s ward should be ignored
              { type: 'WARD_PLACED', timestamp: 2000, creatorId: 5, wardType: 'YELLOW_TRINKET' },
            ],
          },
          {
            timestamp: 600_000, // 10:00
            participantFrames: {
              '5': { participantId: 5, position: { x: 7400, y: 7400 }, totalGold: 4200, level: 7 },
            },
            events: [
              // 4 consecutive SIGHT_WARDs by pid 5 -> placing the 4th at 580s must expire the 1st (500s) at 580s
              { type: 'WARD_PLACED', timestamp: 500_000, creatorId: 5, wardType: 'SIGHT_WARD', position: { x: 6400, y: 7800 } },
              { type: 'WARD_PLACED', timestamp: 520_000, creatorId: 5, wardType: 'SIGHT_WARD', position: { x: 6800, y: 7400 } },
              { type: 'WARD_PLACED', timestamp: 550_000, creatorId: 5, wardType: 'SIGHT_WARD', position: { x: 7200, y: 7000 } },
              { type: 'WARD_PLACED', timestamp: 580_000, creatorId: 5, wardType: 'SIGHT_WARD', position: { x: 7600, y: 6600 } },
              // Control Ward placed at 510s with no kill -> persists to game end (1200s)
              { type: 'WARD_PLACED', timestamp: 510_000, creatorId: 5, wardType: 'CONTROL_WARD', position: { x: 8200, y: 6100 } },
            ],
          },
          {
            timestamp: 1_200_000, // 20:00
            participantFrames: {
              '5': { participantId: 5, position: { x: 7400, y: 7400 }, totalGold: 7500, level: 12 },
            },
            events: [],
          },
        ],
      },
    };

    const dataset = parseRiotTimelineToVisionDataset(syntheticRaw, { perspectiveSide: 'BLUE' });
    // Phantom t=2s ward excluded
    expect(dataset.wards.some((w) => w.placedSec <= 5)).toBe(false);

    // 1st sight ward (placed 500s) expired at 580s when 4th was placed
    const firstSight = dataset.wards.find((w) => w.wardType === 'SIGHT_WARD' && w.placedSec === 500);
    expect(firstSight).toBeDefined();
    expect(firstSight!.endSec).toBe(580);

    // At 590s, at most 3 stealth wards active for pid 5
    const activeStealthAt590 = dataset.wards.filter(
      (w) =>
        w.creatorId === 5 &&
        w.wardType === 'SIGHT_WARD' &&
        w.placedSec <= 590 &&
        590 < w.endSec
    );
    expect(activeStealthAt590.length).toBe(3);

    // Control Ward persists past 240s all the way to match end (1200s)
    const cw = dataset.wards.find((w) => w.wardType === 'CONTROL_WARD');
    expect(cw).toBeDefined();
    expect(cw!.endSec).toBe(1200);
  });

  it('anchors pre-recall unpositioned wards near lane/jungle instead of mid-air toward fountain using ITEM_PURCHASED', () => {
    const syntheticRaw = {
      metadata: { matchId: 'KR_RECALL_WARD_ANCHOR_TEST' },
      info: {
        frameInterval: 60_000,
        frames: [
          {
            timestamp: 0,
            participantFrames: {
              '7': { participantId: 7, position: { x: 14320, y: 14360 }, totalGold: 500, level: 1 },
            },
            events: [],
          },
          {
            timestamp: 60_000,
            participantFrames: {
              '7': { participantId: 7, position: { x: 4867, y: 12259 }, totalGold: 600, level: 1 },
            },
            events: [
              // Opening 0:33 invade ward (no position) -> Homeguard sprint puts caster well past halfway from base
              { type: 'WARD_PLACED', timestamp: 33_000, creatorId: 7, wardType: 'YELLOW_TRINKET' },
            ],
          },
          {
            timestamp: 180_000, // 3:00 at Top Jungle (4867, 12259)
            participantFrames: {
              '7': { participantId: 7, position: { x: 4867, y: 12259 }, totalGold: 1500, level: 4 },
            },
            events: [],
          },
          {
            timestamp: 240_000, // 4:00 walking out of Red base after recall
            participantFrames: {
              '7': { participantId: 7, position: { x: 12211, y: 10044 }, totalGold: 1800, level: 4 },
            },
            events: [
              // Ward placed at 3:33 (213s) right BEFORE recalling to buy at 3:46 (226s)
              { type: 'WARD_PLACED', timestamp: 213_000, creatorId: 7, wardType: 'YELLOW_TRINKET' },
              { type: 'ITEM_PURCHASED', timestamp: 226_000, participantId: 7, itemId: 1036 },
            ],
          },
        ],
      },
    };

    const dataset = parseRiotTimelineToVisionDataset(syntheticRaw, { perspectiveSide: 'BLUE' });
    const preRecallWard = dataset.wards.find((w) => w.placedSec === 213);
    expect(preRecallWard).toBeDefined();
    expect(preRecallWard!.positionEstimated).toBe(true);
    // Must remain anchored near Top Jungle (4867, 12259), NOT mid-way toward Red base (~8900, 11000)
    expect(Math.hypot(preRecallWard!.x - 4867, preRecallWard!.y - 12259)).toBeLessThan(600);

    // Opening 0:33 ward should be close to 1:00 destination (not halfway inside base)
    const openingWard = dataset.wards.find((w) => w.placedSec === 33);
    expect(openingWard).toBeDefined();
    expect(Math.hypot(openingWard!.x - 4867, openingWard!.y - 12259)).toBeLessThan(2600);
  });

  it('rejects malformed JSON without info.frames', () => {
    expect(() => parseRiotTimelineToVisionDataset({})).toThrow();
  });
});
