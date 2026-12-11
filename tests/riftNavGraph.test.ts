import { describe, expect, it } from 'vitest';
import { expandTrackWithNavPaths, findRiftWalkPath } from '../src/lib/vision/riftNavGraph';
import type { ParticipantTrackPoint } from '../src/lib/vision/visionTypes';

describe("Summoner's Rift Navigation Path Routing", () => {
  it('routes Blue Fountain to Bot Lane via Blue Bot Gate & Bot Lane instead of cutting through mid/jungle', () => {
    const path = findRiftWalkPath({ x: 420, y: 420 }, { x: 12800, y: 1800 });
    expect(path.length).toBeGreaterThanOrEqual(4);
    // Every intermediate waypoint from Blue Fountain -> Bot Lane should stay along southern corridor (y <= 3800)
    for (const pt of path) {
      expect(pt.y).toBeLessThanOrEqual(3800);
    }
  });

  it('routes Top Lane to Mid Center along river or jungle corridors instead of a straight diagonal wall cut', () => {
    const path = findRiftWalkPath({ x: 1600, y: 13200 }, { x: 7450, y: 7450 });
    expect(path.length).toBeGreaterThanOrEqual(3);
  });

  it('keeps short local moves (<1600) direct without detours', () => {
    const path = findRiftWalkPath({ x: 7000, y: 7000 }, { x: 7800, y: 7600 });
    expect(path).toHaveLength(2);
  });

  it('expands alive walking segments with strictly monotonic timestamps while preserving death->respawn and recall teleports', () => {
    const sparse: ParticipantTrackPoint[] = [
      { timestampSec: 15, x: 420, y: 420, kind: 'fountain' },
      { timestampSec: 60, x: 12600, y: 1900, kind: 'frame' },
      { timestampSec: 120, x: 12600, y: 1900, kind: 'death' },
      { timestampSec: 135, x: 420, y: 420, kind: 'respawn' },
      { timestampSec: 200, x: 7450, y: 7450, kind: 'frame' },
      { timestampSec: 225, x: 7450, y: 7450, kind: 'recall_start' },
      { timestampSec: 226, x: 420, y: 420, kind: 'fountain' },
    ];

    const expanded = expandTrackWithNavPaths(sparse);
    // Should insert walkable intermediate points between 15->60 and 135->200
    expect(expanded.length).toBeGreaterThan(sparse.length);

    // Timestamps remain strictly increasing
    for (let i = 1; i < expanded.length; i += 1) {
      expect(expanded[i].timestampSec).toBeGreaterThan(expanded[i - 1].timestampSec);
    }

    // Death->respawn (120->135) must remain adjacent with ZERO intermediate points
    const deathIdx = expanded.findIndex((p) => p.kind === 'death');
    expect(expanded[deathIdx + 1].kind).toBe('respawn');

    // Recall_start->fountain (225->226) must remain adjacent with ZERO intermediate points
    const recallIdx = expanded.findIndex((p) => p.kind === 'recall_start');
    expect(expanded[recallIdx + 1].kind).toBe('fountain');
  });
});
