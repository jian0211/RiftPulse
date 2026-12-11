import type {
  RiotMatchTimelineRaw,
  RiotTimelineEventRaw,
  RiotTimelineFrameRaw,
  VisionParticipantMeta,
} from './visionTypes';

/**
 * Hand-crafted 26-minute Riot Match-V5 Timeline simulation dataset:
 * - Blue team dominates early game (+2,800G at 14:00, 7-3 kills)
 * - 15:00 Phase Shift (exact 15:00 + 2nd outer turret falls at 14:48 -> Phase Shift triggers cleanly)
 * - 16:35 Support solo-roams into unpushed river without mid turn & dies ("턴 없는 단독 작업")
 * - 17:40 Blue ADC pushes bottom side lane past river with 0 Border Vision 30s earlier -> picked off!
 * - 18:10 After fight ends and wave pushes back, Blue Support drops habit ward at dead fight spot ("뒷북 와딩")
 * - 19:12 Blue control ward in baron river cleared in 18 seconds -> shows "파괴됨 (유지 18초)" badge
 * - 21:25~22:15 Baron T-60s setup: Blue drops 2 wards strictly inside Baron pit ("둥지 안쪽 와딩") with 0 Preview Vision in Red's top jungle choke -> ambushed at 22:15 -> 3-for-0 wipe & Baron lost -> 26:00 defeat!
 */

const SIM_PARTICIPANTS: VisionParticipantMeta[] = [
  { participantId: 1, team: 'BLUE', role: 'TOP', championName: 'Renekton', displayName: '아군 탑 (레넥톤)' },
  { participantId: 2, team: 'BLUE', role: 'JUG', championName: 'Vi', displayName: '아군 정글 (바이)' },
  { participantId: 3, team: 'BLUE', role: 'MID', championName: 'Ahri', displayName: '아군 미드 (아리)' },
  { participantId: 4, team: 'BLUE', role: 'ADC', championName: 'Jinx', displayName: '아군 원딜 (징크스)' },
  { participantId: 5, team: 'BLUE', role: 'SUP', championName: 'Nautilus', displayName: '아군 서폿 (노틸러스)' },
  { participantId: 6, team: 'RED', role: 'TOP', championName: 'Aatrox', displayName: '적 탑 (아트록스)' },
  { participantId: 7, team: 'RED', role: 'JUG', championName: 'Sejuani', displayName: '적 정글 (세주아니)' },
  { participantId: 8, team: 'RED', role: 'MID', championName: 'Orianna', displayName: '적 미드 (오리아나)' },
  { participantId: 9, team: 'RED', role: 'ADC', championName: 'Kaisa', displayName: '적 원딜 (카이사)' },
  { participantId: 10, team: 'RED', role: 'SUP', championName: 'Rakan', displayName: '적 서폿 (라칸)' },
];

type PosMap = Record<number, { x: number; y: number }>;

const MINUTE_GOLD_DIFF: number[] = [
  0, 120, 350, 620, 910, 1180, 1450, 1690, 1920, 2110, 2320, 2490, 2610, 2720,
  2800, // 14:00 -> +2,800G Blue lead!
  2640, // 15:00 Phase Shift
  2180, // 16:00
  1390, // 17:00
  620,  // 18:00 (after 17:40 ADC side death)
  290,  // 19:00
  -180, // 20:00
  -420, // 21:00
  -1950, // 22:00 (Baron ambush disaster)
  -3450, // 23:00
  -4620, // 24:00
  -5480, // 25:00
  -6350, // 26:00
];

function getPositionsForMinute(min: number): PosMap {
  // Base laning positions (0..14)
  if (min <= 14) {
    return {
      1: { x: 2400 + (min % 3) * 420, y: 12100 - (min % 2) * 350 },
      2: { x: 4600 + (min % 4) * 900, y: 6900 + ((min + 1) % 3) * 1100 },
      3: { x: 7100 + (min % 2) * 550, y: 7200 + (min % 2) * 450 },
      4: { x: 11800 + (min % 2) * 500, y: 2450 + (min % 3) * 320 },
      5: { x: 11200 + (min % 2) * 480, y: 3100 + (min % 2) * 420 },
      6: { x: 3100 + (min % 2) * 420, y: 12800 - (min % 2) * 320 },
      7: { x: 9600 - (min % 3) * 900, y: 8100 - (min % 2) * 1100 },
      8: { x: 7850 + (min % 2) * 450, y: 7900 + (min % 2) * 420 },
      9: { x: 12950 - (min % 2) * 350, y: 3350 + (min % 2) * 320 },
      10: { x: 12450 - (min % 2) * 380, y: 3950 + (min % 2) * 360 },
    };
  }

  // 15:00 - 16:00: Mid-game transition, Support walks alone into bot river (16:35 death)
  if (min === 15 || min === 16) {
    return {
      1: { x: 3400, y: 12550 },
      2: { x: 5600, y: 8400 },
      3: { x: 6400, y: 6500 }, // Mid wave NOT pushed (Ahri back near Blue mid)
      4: { x: 9600, y: 3900 },
      5: { x: 8900, y: 5650 }, // Support stepping solo into river
      6: { x: 4400, y: 12900 },
      7: { x: 9550, y: 6300 },
      8: { x: 8300, y: 7450 },
      9: { x: 11400, y: 4200 },
      10: { x: 9800, y: 5800 },
    };
  }

  // 17:00: 30s before 17:40 ADC side death — Jinx pushing deep bot side, team far away in top/mid!
  if (min === 17) {
    return {
      1: { x: 4300, y: 11900 },
      2: { x: 5500, y: 8200 },
      3: { x: 6950, y: 7100 },
      4: { x: 12450, y: 4550 }, // Jinx pushing past river into Red bot side without border vision!
      5: { x: 7600, y: 6550 },  // Support back near mid, far from ADC (> 5200 units)
      6: { x: 5600, y: 12100 },
      7: { x: 10900, y: 6650 }, // Enemy jungle rotating cleanly through dark unwarded bot river
      8: { x: 9600, y: 7400 },
      9: { x: 13200, y: 5600 },
      10: { x: 11700, y: 5900 },
    };
  }

  // 18:00 - 19:00: Post-skirmish aftermath & Dragon contest
  if (min === 18 || min === 19) {
    return {
      1: { x: 6200, y: 9500 },
      2: { x: 8100, y: 6200 },
      3: { x: 7500, y: 7300 },
      4: { x: 10600, y: 3950 },
      5: { x: 11650, y: 4850 },
      6: { x: 7400, y: 9200 },
      7: { x: 9600, y: 5800 },
      8: { x: 9200, y: 6600 },
      9: { x: 10850, y: 5400 },
      10: { x: 9950, y: 5100 },
    };
  }

  // 20:00 - 21:00: Baron spawn setup window (21:15~22:15)
  if (min === 20 || min === 21) {
    return {
      1: { x: 4400, y: 11400 },
      2: { x: 5250, y: 10150 },
      3: { x: 6400, y: 8450 },
      4: { x: 5750, y: 9350 },
      5: { x: 5450, y: 10380 }, // Hovering right inside Baron pit instead of deep choke
      6: { x: 7600, y: 11600 }, // Red collapsing through dark Red-side choke!
      7: { x: 7350, y: 10850 },
      8: { x: 8150, y: 10450 },
      9: { x: 8650, y: 11100 },
      10: { x: 7100, y: 11150 },
    };
  }

  // 22:00: Baron ambush collapse at 22:15
  if (min === 22) {
    return {
      1: { x: 4850, y: 10750 },
      2: { x: 5150, y: 10400 },
      3: { x: 5800, y: 9850 },
      4: { x: 5650, y: 10100 },
      5: { x: 5350, y: 10250 },
      6: { x: 6250, y: 10750 },
      7: { x: 5950, y: 10550 },
      8: { x: 6550, y: 10100 },
      9: { x: 6750, y: 10550 },
      10: { x: 6050, y: 10800 },
    };
  }

  // 23:00 - 26:00: Red Baron siege and end
  return {
    1: { x: 3900 - (min - 23) * 600, y: 4800 - (min - 23) * 700 },
    2: { x: 4400 - (min - 23) * 650, y: 4500 - (min - 23) * 700 },
    3: { x: 4200 - (min - 23) * 600, y: 4100 - (min - 23) * 650 },
    4: { x: 3700 - (min - 23) * 580, y: 3950 - (min - 23) * 620 },
    5: { x: 4550 - (min - 23) * 620, y: 4650 - (min - 23) * 680 },
    6: { x: 5800 - (min - 23) * 850, y: 6100 - (min - 23) * 900 },
    7: { x: 6150 - (min - 23) * 880, y: 5850 - (min - 23) * 880 },
    8: { x: 6300 - (min - 23) * 850, y: 6200 - (min - 23) * 880 },
    9: { x: 6600 - (min - 23) * 900, y: 6450 - (min - 23) * 920 },
    10: { x: 5900 - (min - 23) * 820, y: 5700 - (min - 23) * 840 },
  };
}

const RAW_EVENTS: RiotTimelineEventRaw[] = [
  // === Early Game (00:00 ~ 14:59): Blue dominates laning (+2,800G at 14:00) ===
  { type: 'WARD_PLACED', timestamp: 195_000, creatorId: 5, wardType: 'YELLOW_TRINKET', position: { x: 10550, y: 3150 } },
  { type: 'WARD_PLACED', timestamp: 215_000, creatorId: 3, wardType: 'YELLOW_TRINKET', position: { x: 6450, y: 8050 } },
  { type: 'CHAMPION_KILL', timestamp: 265_000, killerId: 2, victimId: 7, assistingParticipantIds: [3], position: { x: 6250, y: 8650 } },
  { type: 'WARD_PLACED', timestamp: 340_000, creatorId: 2, wardType: 'CONTROL_WARD', position: { x: 5750, y: 9250 } },
  { type: 'ELITE_MONSTER_KILL', timestamp: 385_000, killerId: 2, killerTeamId: 100, monsterType: 'HORDE', position: { x: 4950, y: 10350 } },
  { type: 'CHAMPION_KILL', timestamp: 440_000, killerId: 4, victimId: 9, assistingParticipantIds: [5], position: { x: 12150, y: 2750 } },
  { type: 'CHAMPION_KILL', timestamp: 455_000, killerId: 4, victimId: 10, assistingParticipantIds: [5], position: { x: 12450, y: 3150 } },
  { type: 'WARD_PLACED', timestamp: 510_000, creatorId: 5, wardType: 'CONTROL_WARD', position: { x: 9650, y: 4950 } },
  { type: 'ELITE_MONSTER_KILL', timestamp: 545_000, killerId: 2, killerTeamId: 100, monsterType: 'DRAGON', position: { x: 9866, y: 4414 } },
  { type: 'CHAMPION_KILL', timestamp: 615_000, killerId: 6, victimId: 1, assistingParticipantIds: [7], position: { x: 2550, y: 12150 } },
  { type: 'CHAMPION_KILL', timestamp: 690_000, killerId: 3, victimId: 8, assistingParticipantIds: [2], position: { x: 7650, y: 7550 } },
  { type: 'CHAMPION_KILL', timestamp: 765_000, killerId: 1, victimId: 6, assistingParticipantIds: [2], position: { x: 2950, y: 12650 } },
  { type: 'BUILDING_KILL', timestamp: 810_000, teamId: 200, buildingType: 'TOWER_BUILDING', laneType: 'BOT_LANE', towerType: 'OUTER_TURRET', position: { x: 13866, y: 4505 } },
  { type: 'CHAMPION_KILL', timestamp: 845_000, killerId: 4, victimId: 9, assistingParticipantIds: [2, 5], position: { x: 12350, y: 4100 } },
  // Second outer turret falls at 14:48 (888s) -> triggers Phase Shift right before 15:00!
  { type: 'BUILDING_KILL', timestamp: 888_000, teamId: 200, buildingType: 'TOWER_BUILDING', laneType: 'TOP_LANE', towerType: 'OUTER_TURRET', position: { x: 4318, y: 13875 } },

  // === Post-15m Phase Shift (14:48 ~ 26:00): Vision Intent collapses ===
  // 15:18 Good border ward initially placed by Mid, then cleared quickly by enemy!
  { type: 'WARD_PLACED', timestamp: 918_000, creatorId: 3, wardType: 'YELLOW_TRINKET', position: { x: 6650, y: 8650 } },
  { type: 'WARD_KILL', timestamp: 942_000, killerId: 7, wardType: 'YELLOW_TRINKET', position: { x: 6650, y: 8650 } },
  // Blue Trinket (must be separated/filtered out from core vision control rate)
  { type: 'WARD_PLACED', timestamp: 955_000, creatorId: 4, wardType: 'BLUE_TRINKET', position: { x: 10950, y: 6950 } },

  // 16:05 Enemy establishes darkness in bot river
  { type: 'WARD_PLACED', timestamp: 965_000, creatorId: 10, wardType: 'CONTROL_WARD', position: { x: 9250, y: 5550 } },
  { type: 'WARD_PLACED', timestamp: 978_000, creatorId: 10, wardType: 'SIGHT_WARD', position: { x: 8450, y: 6550 } },

  // 16:35 ANTI-PATTERN #2: Support solo walks into river without mid push -> picked off!
  { type: 'WARD_PLACED', timestamp: 988_000, creatorId: 5, wardType: 'SIGHT_WARD', position: { x: 8850, y: 5550 } },
  { type: 'CHAMPION_KILL', timestamp: 995_000, killerId: 7, victimId: 5, assistingParticipantIds: [8, 10], position: { x: 8950, y: 5620 } },
  { type: 'WARD_KILL', timestamp: 1004_000, killerId: 10, wardType: 'SIGHT_WARD', position: { x: 8850, y: 5550 } },

  // 17:40 KEY SCENE #1: ADC pushes deep bot side past river with ZERO Border Vision in mid/bot river 30s prior!
  // (Notice: no active Blue border wards between 17:10 and 17:40!)
  { type: 'WARD_PLACED', timestamp: 1032_000, creatorId: 7, wardType: 'SIGHT_WARD', position: { x: 9950, y: 6950 } },
  { type: 'CHAMPION_KILL', timestamp: 1060_000, killerId: 9, victimId: 4, assistingParticipantIds: [7, 10], position: { x: 12950, y: 5150 } },

  // 18:08 ANTI-PATTERN #1: Late Aftermath Warding ("뒷북 와딩") — Support walks to already-lost bot fight spot & drops habit ward
  { type: 'WARD_PLACED', timestamp: 1088_000, creatorId: 5, wardType: 'SIGHT_WARD', position: { x: 12550, y: 4950 } },

  // 18:30 Dragon T-60s setup (Dragon taken at 19:25) — Blue clears 1 enemy ward (Darkness) + places 1 pit ward ("둥지 안쪽 와딩")
  { type: 'WARD_PLACED', timestamp: 1110_000, creatorId: 2, wardType: 'CONTROL_WARD', position: { x: 9720, y: 4650 } },
  { type: 'WARD_KILL', timestamp: 1122_000, killerId: 2, wardType: 'CONTROL_WARD', position: { x: 9250, y: 5550 } },
  { type: 'WARD_PLACED', timestamp: 1134_000, creatorId: 5, wardType: 'CONTROL_WARD', position: { x: 5650, y: 9200 } },
  // Destroyed after EXACTLY 18 seconds -> highlights "파괴됨 (유지 18초)" badge!
  { type: 'WARD_KILL', timestamp: 1152_000, killerId: 7, wardType: 'CONTROL_WARD', position: { x: 5650, y: 9200 } },
  { type: 'ELITE_MONSTER_KILL', timestamp: 1165_000, killerId: 7, killerTeamId: 200, monsterType: 'DRAGON', position: { x: 9866, y: 4414 } },
  { type: 'CHAMPION_KILL', timestamp: 1172_000, killerId: 8, victimId: 2, assistingParticipantIds: [7, 9], position: { x: 9550, y: 4950 } },

  // 20:10 One decent border ward in top-mid river
  { type: 'WARD_PLACED', timestamp: 1210_000, creatorId: 3, wardType: 'CONTROL_WARD', position: { x: 6750, y: 8850 } },
  { type: 'WARD_KILL', timestamp: 1248_000, killerId: 8, wardType: 'CONTROL_WARD', position: { x: 6750, y: 8850 } },

  // === KEY SCENE #2 (21:15 ~ 22:30): Baron Setup with ONLY Pit-Inside Warding ("둥지 안쪽 와딩") & 0 Preview Vision ===
  // Enemy sets up real Preview + Darkness vision in top jungle choke
  { type: 'WARD_PLACED', timestamp: 1280_000, creatorId: 10, wardType: 'SIGHT_WARD', position: { x: 6250, y: 9950 } },
  { type: 'WARD_PLACED', timestamp: 1288_000, creatorId: 7, wardType: 'CONTROL_WARD', position: { x: 6700, y: 10550 } },
  // Blue drops TWO wards directly inside Baron pit instead of enemy Red/Krug choke point!
  { type: 'WARD_PLACED', timestamp: 1292_000, creatorId: 5, wardType: 'SIGHT_WARD', position: { x: 5120, y: 10350 } },
  { type: 'WARD_PLACED', timestamp: 1304_000, creatorId: 2, wardType: 'CONTROL_WARD', position: { x: 4880, y: 10520 } },
  // 22:08 Blue ward cleared right before ambush
  { type: 'WARD_KILL', timestamp: 1326_000, killerId: 10, wardType: 'SIGHT_WARD', position: { x: 5120, y: 10350 } },

  // 22:15 Baron ambush wipe! Red collapses from completely unwarded Red jungle choke -> 3 Blue deaths + Baron lost!
  { type: 'CHAMPION_KILL', timestamp: 1335_000, killerId: 8, victimId: 4, assistingParticipantIds: [6, 7, 10], position: { x: 5620, y: 10180 } },
  { type: 'CHAMPION_KILL', timestamp: 1339_000, killerId: 9, victimId: 5, assistingParticipantIds: [6, 7, 8, 10], position: { x: 5340, y: 10320 } },
  { type: 'CHAMPION_KILL', timestamp: 1344_000, killerId: 6, victimId: 2, assistingParticipantIds: [7, 8, 9], position: { x: 5050, y: 10440 } },
  { type: 'ELITE_MONSTER_KILL', timestamp: 1362_000, killerId: 7, killerTeamId: 200, monsterType: 'BARON_NASHOR', position: { x: 5007, y: 10471 } },

  // 22:55 ANTI-PATTERN #1 again: Late aftermath habit ward near dead Baron fight while wave crashes Blue base
  { type: 'WARD_PLACED', timestamp: 1375_000, creatorId: 3, wardType: 'YELLOW_TRINKET', position: { x: 5850, y: 9750 } },

  // 23:40 ~ 25:30 Red snowballs Baron buff into Blue base
  { type: 'BUILDING_KILL', timestamp: 1420_000, teamId: 100, buildingType: 'TOWER_BUILDING', laneType: 'MID_LANE', towerType: 'OUTER_TURRET', position: { x: 5846, y: 6396 } },
  { type: 'BUILDING_KILL', timestamp: 1475_000, teamId: 100, buildingType: 'TOWER_BUILDING', laneType: 'MID_LANE', towerType: 'INNER_TURRET', position: { x: 5048, y: 4812 } },
  { type: 'CHAMPION_KILL', timestamp: 1518_000, killerId: 9, victimId: 3, assistingParticipantIds: [6, 7, 8, 10], position: { x: 4320, y: 4250 } },
  { type: 'CHAMPION_KILL', timestamp: 1524_000, killerId: 6, victimId: 1, assistingParticipantIds: [7, 8, 9, 10], position: { x: 3980, y: 4120 } },
];

export function createBuiltInSimulationTimeline(): RiotMatchTimelineRaw {
  const frames: RiotTimelineFrameRaw[] = [];

  for (let min = 0; min <= 26; min += 1) {
    const timestamp = min * 60_000;
    const prevTimestamp = (min - 1) * 60_000;
    const positions = getPositionsForMinute(min);
    const goldDiff = MINUTE_GOLD_DIFF[min] ?? -6350;
    const baseTeamGold = 2500 + min * 1720;
    const blueTotal = Math.round(baseTeamGold + goldDiff / 2);
    const redTotal = Math.round(baseTeamGold - goldDiff / 2);

    const roleGoldWeights = [0.21, 0.19, 0.22, 0.24, 0.14];
    const participantFrames: RiotTimelineFrameRaw['participantFrames'] = {};

    for (let pid = 1; pid <= 10; pid += 1) {
      const isBlue = pid <= 5;
      const roleIdx = (pid - 1) % 5;
      const teamGold = isBlue ? blueTotal : redTotal;
      participantFrames[String(pid)] = {
        participantId: pid,
        position: positions[pid],
        totalGold: Math.round(teamGold * roleGoldWeights[roleIdx]),
        level: Math.min(18, Math.max(1, Math.floor(1 + min * 0.62))),
      };
    }

    const frameEvents = RAW_EVENTS.filter((ev) =>
      min === 0 ? ev.timestamp === 0 : ev.timestamp > prevTimestamp && ev.timestamp <= timestamp
    );

    frames.push({
      timestamp,
      participantFrames,
      events: frameEvents,
    });
  }

  return {
    metadata: {
      matchId: 'KR_SIM_26M_VISION_THROW',
    },
    info: {
      frameInterval: 60_000,
      frames,
    },
    _participantsMeta: SIM_PARTICIPANTS,
  };
}
