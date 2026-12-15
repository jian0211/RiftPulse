import type {
  AnalyzedMatch,
  DeathEvent,
  MapChampionSnapshot,
  ObjectiveVisionWindow,
  Role,
} from '../../../shared/model/index.ts';
import { DEFAULT_ROLE_COORDS } from './storyBeatTypes.ts';

function clampRift(v: number): number {
  return Math.max(450, Math.min(14450, Math.round(v)));
}

function estimateZoneCoord(zoneHint: string, role: Role): { x: number; y: number } {
  if (zoneHint.includes('탑')) return { x: 2600, y: 12200 };
  if (zoneHint.includes('바텀')) return { x: 12100, y: 2600 };
  if (zoneHint.includes('미드')) return { x: 7450, y: 7450 };
  if (zoneHint.includes('바론') || zoneHint.includes('전령') || zoneHint.includes('유충')) {
    return { x: 5050, y: 10350 };
  }
  if (zoneHint.includes('드래곤')) return { x: 9850, y: 4450 };
  if (zoneHint.includes('정글')) return { x: 4800, y: 6200 };
  if (zoneHint.includes('본진') || zoneHint.includes('기지')) return { x: 1800, y: 1800 };
  return DEFAULT_ROLE_COORDS[role];
}

export function buildObjectiveFallbackSnapshots(
  match: AnalyzedMatch,
  x: number,
  y: number,
  objective: ObjectiveVisionWindow
): MapChampionSnapshot[] {
  const snaps: MapChampionSnapshot[] = [];
  const nearNames = objective.playerDetails?.allyNearNames || [];
  const farNotes = objective.playerDetails?.allyFarNotes || [];
  let nearSlot = 0;

  match.players.forEach((p, idx) => {
    const farNote = farNotes.find((n) => n.includes(p.displayName) || n.includes(p.championName));
    const isNear =
      !farNote &&
      (nearNames.some((n) => n.includes(p.displayName) || n.includes(p.championName)) ||
        nearNames.length === 0);

    let px: number;
    let py: number;
    if (isNear) {
      const angle = (nearSlot / Math.max(1, match.players.length)) * Math.PI * 2 + 0.5;
      const radius = 950 + (nearSlot % 2) * 520;
      px = clampRift(x + Math.cos(angle) * radius);
      py = clampRift(y + Math.sin(angle) * radius);
      nearSlot += 1;
    } else {
      const est = estimateZoneCoord(farNote || '', p.role);
      px = clampRift(est.x + ((idx % 3) - 1) * 320);
      py = clampRift(est.y + ((idx % 2) - 0.5) * 320);
    }

    snaps.push({
      role: p.role,
      championName: p.championName,
      displayName: p.displayName,
      isAlly: true,
      x: px,
      y: py,
    });
  });

  const enemies = match.enemies || [];
  const enemyNearCount = Math.min(enemies.length, Math.max(1, objective.enemyNearCount ?? 2));
  enemies.slice(0, enemyNearCount).forEach((e, idx) => {
    const angle = (idx / Math.max(1, enemyNearCount)) * Math.PI * 1.4 - 0.8;
    const radius = 1150 + (idx % 2) * 420;
    snaps.push({
      role: e.role,
      championName: e.championName,
      displayName: e.championName,
      isAlly: false,
      x: clampRift(x + Math.cos(angle) * radius),
      y: clampRift(y + Math.sin(angle) * radius),
    });
  });

  return snaps;
}

export function buildDeathFallbackSnapshots(
  match: AnalyzedMatch,
  victim: DeathEvent
): MapChampionSnapshot[] {
  const snaps: MapChampionSnapshot[] = [
    {
      role: victim.victimRole,
      championName: victim.championName,
      displayName: victim.victimName,
      isAlly: true,
      x: victim.x,
      y: victim.y,
      currentGold: victim.unspentGoldAtDeath,
    },
  ];

  let allyOffset = 0;
  for (const p of match.players) {
    if (p.role === victim.victimRole && p.championName === victim.championName) continue;
    let px: number;
    let py: number;
    if (victim.isIsolated) {
      const base = DEFAULT_ROLE_COORDS[p.role];
      px = clampRift(base.x);
      py = clampRift(base.y);
    } else {
      const angle = (allyOffset / 4) * Math.PI * 2 + 0.9;
      const radius = allyOffset < 2 ? 1850 : 4800;
      px = clampRift(victim.x + Math.cos(angle) * radius);
      py = clampRift(victim.y + Math.sin(angle) * radius);
    }
    allyOffset += 1;
    snaps.push({
      role: p.role,
      championName: p.championName,
      displayName: p.displayName,
      isAlly: true,
      x: px,
      y: py,
    });
  }

  if (victim.killerChampion) {
    snaps.push({
      role: 'MID',
      championName: victim.killerChampion,
      displayName: victim.killerChampion,
      isAlly: false,
      x: clampRift(victim.x + 520),
      y: clampRift(victim.y + 380),
    });
  }

  return snaps;
}
