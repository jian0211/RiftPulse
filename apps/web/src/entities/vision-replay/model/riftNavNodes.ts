import { distance2D } from './visionZones.ts';

export interface NavNode {
  id: string;
  x: number;
  y: number;
  neighbors: string[];
}

export interface NavEdge {
  id: string;
  cost: number;
}

/**
 * Canonical Summoner's Rift walkable corridor graph in Riot 0..15000 world coordinates.
 * Covers both bases & gates, all 3 lanes (with outer corners), full river corridor,
 * and all 4 jungle quadrant camp paths so champions walk along real lanes/roads
 * instead of cutting straight through solid walls.
 */
export const NAV_NODES: NavNode[] = [
  // --- BLUE BASE ---
  { id: 'b_fountain', x: 420, y: 420, neighbors: ['b_nexus'] },
  {
    id: 'b_nexus',
    x: 1650,
    y: 1650,
    neighbors: ['b_fountain', 'b_gate_top', 'b_gate_mid', 'b_gate_bot'],
  },
  { id: 'b_gate_top', x: 1200, y: 4100, neighbors: ['b_nexus', 'b_top_t2', 'b_wolves'] },
  {
    id: 'b_gate_mid',
    x: 3650,
    y: 3650,
    neighbors: ['b_nexus', 'b_mid_t2', 'b_wolves', 'b_raptors'],
  },
  { id: 'b_gate_bot', x: 4100, y: 1200, neighbors: ['b_nexus', 'b_bot_t2', 'b_raptors'] },

  // --- RED BASE ---
  { id: 'r_fountain', x: 14320, y: 14360, neighbors: ['r_nexus'] },
  {
    id: 'r_nexus',
    x: 13200,
    y: 13200,
    neighbors: ['r_fountain', 'r_gate_top', 'r_gate_mid', 'r_gate_bot'],
  },
  { id: 'r_gate_top', x: 10700, y: 13650, neighbors: ['r_nexus', 'r_top_t2', 'r_raptors'] },
  {
    id: 'r_gate_mid',
    x: 11200,
    y: 11200,
    neighbors: ['r_nexus', 'r_mid_t2', 'r_raptors', 'r_wolves'],
  },
  { id: 'r_gate_bot', x: 13650, y: 10700, neighbors: ['r_nexus', 'r_bot_t2', 'r_wolves'] },

  // --- TOP LANE ---
  {
    id: 'b_top_t2',
    x: 1450,
    y: 6750,
    neighbors: ['b_gate_top', 'b_top_t1', 'b_wolves', 'b_gromp'],
  },
  {
    id: 'b_top_t1',
    x: 1100,
    y: 10300,
    neighbors: ['b_top_t2', 'top_corner', 'b_gromp', 'top_river_in'],
  },
  { id: 'top_corner', x: 1600, y: 13250, neighbors: ['b_top_t1', 'r_top_t1', 'top_river_in'] },
  { id: 'r_top_t1', x: 4400, y: 13800, neighbors: ['top_corner', 'r_top_t2', 'r_top_tri'] },
  { id: 'r_top_t2', x: 7900, y: 13450, neighbors: ['r_top_t1', 'r_gate_top', 'r_red', 'r_krugs'] },

  // --- MID LANE ---
  {
    id: 'b_mid_t2',
    x: 5050,
    y: 4850,
    neighbors: ['b_gate_mid', 'b_mid_t1', 'b_wolves', 'b_raptors'],
  },
  {
    id: 'b_mid_t1',
    x: 5850,
    y: 6400,
    neighbors: ['b_mid_t2', 'mid_center', 'b_mid_top_in', 'b_raptors'],
  },
  {
    id: 'mid_center',
    x: 7450,
    y: 7450,
    neighbors: ['b_mid_t1', 'r_mid_t1', 'river_top_mid', 'river_bot_mid'],
  },
  {
    id: 'r_mid_t1',
    x: 8950,
    y: 8500,
    neighbors: ['mid_center', 'r_mid_t2', 'r_mid_bot_in', 'r_raptors'],
  },
  {
    id: 'r_mid_t2',
    x: 9750,
    y: 10100,
    neighbors: ['r_mid_t1', 'r_gate_mid', 'r_wolves', 'r_raptors'],
  },

  // --- BOT LANE ---
  { id: 'b_bot_t2', x: 6900, y: 1480, neighbors: ['b_gate_bot', 'b_bot_t1', 'b_red', 'b_krugs'] },
  { id: 'b_bot_t1', x: 10500, y: 1050, neighbors: ['b_bot_t2', 'bot_corner', 'b_bot_tri'] },
  { id: 'bot_corner', x: 13250, y: 1600, neighbors: ['b_bot_t1', 'r_bot_t1', 'bot_river_in'] },
  {
    id: 'r_bot_t1',
    x: 13800,
    y: 4500,
    neighbors: ['bot_corner', 'r_bot_t2', 'r_gromp', 'bot_river_in'],
  },
  {
    id: 'r_bot_t2',
    x: 13450,
    y: 8150,
    neighbors: ['r_bot_t1', 'r_gate_bot', 'r_wolves', 'r_gromp'],
  },

  // --- RIVER CORRIDOR ---
  { id: 'top_river_in', x: 2650, y: 12100, neighbors: ['top_corner', 'b_top_t1', 'river_top_tri'] },
  {
    id: 'river_top_tri',
    x: 3750,
    y: 11100,
    neighbors: ['top_river_in', 'r_top_tri', 'river_baron', 'b_gromp'],
  },
  {
    id: 'river_baron',
    x: 4950,
    y: 9850,
    neighbors: ['river_top_tri', 'r_top_tri', 'river_top_mid', 'b_blue'],
  },
  {
    id: 'river_top_mid',
    x: 6150,
    y: 8750,
    neighbors: ['river_baron', 'mid_center', 'b_mid_top_in', 'r_raptors'],
  },
  {
    id: 'river_bot_mid',
    x: 8750,
    y: 6150,
    neighbors: ['mid_center', 'river_dragon', 'r_mid_bot_in', 'b_raptors'],
  },
  {
    id: 'river_dragon',
    x: 9950,
    y: 4950,
    neighbors: ['river_bot_mid', 'river_bot_tri', 'b_bot_tri', 'r_blue'],
  },
  {
    id: 'river_bot_tri',
    x: 11100,
    y: 3750,
    neighbors: ['river_dragon', 'b_bot_tri', 'bot_river_in', 'r_gromp'],
  },
  { id: 'bot_river_in', x: 12100, y: 2650, neighbors: ['river_bot_tri', 'bot_corner', 'r_bot_t1'] },

  // --- BLUE TOP-SIDE JUNGLE (Wolves / Blue / Gromp) ---
  {
    id: 'b_wolves',
    x: 3750,
    y: 6450,
    neighbors: ['b_gate_top', 'b_gate_mid', 'b_top_t2', 'b_mid_t2', 'b_blue'],
  },
  {
    id: 'b_blue',
    x: 3850,
    y: 7950,
    neighbors: ['b_wolves', 'b_gromp', 'b_mid_top_in', 'river_baron'],
  },
  {
    id: 'b_gromp',
    x: 2250,
    y: 8550,
    neighbors: ['b_blue', 'b_top_t2', 'b_top_t1', 'river_top_tri'],
  },
  { id: 'b_mid_top_in', x: 5250, y: 7450, neighbors: ['b_blue', 'b_mid_t1', 'river_top_mid'] },

  // --- BLUE BOT-SIDE JUNGLE (Raptors / Red / Krugs / Bot Tri) ---
  {
    id: 'b_raptors',
    x: 6950,
    y: 5350,
    neighbors: ['b_gate_mid', 'b_gate_bot', 'b_mid_t2', 'b_mid_t1', 'b_red', 'river_bot_mid'],
  },
  { id: 'b_red', x: 7800, y: 4050, neighbors: ['b_raptors', 'b_bot_t2', 'b_krugs', 'b_bot_tri'] },
  { id: 'b_krugs', x: 8450, y: 2700, neighbors: ['b_red', 'b_bot_t2', 'b_bot_tri'] },
  {
    id: 'b_bot_tri',
    x: 10350,
    y: 3050,
    neighbors: ['b_red', 'b_krugs', 'b_bot_t1', 'river_dragon', 'river_bot_tri'],
  },

  // --- RED TOP-SIDE JUNGLE (Raptors / Red / Krugs / Top Tri) ---
  {
    id: 'r_raptors',
    x: 7900,
    y: 9550,
    neighbors: ['r_gate_mid', 'r_gate_top', 'r_mid_t2', 'r_mid_t1', 'r_red', 'river_top_mid'],
  },
  { id: 'r_red', x: 7100, y: 10850, neighbors: ['r_raptors', 'r_top_t2', 'r_krugs', 'r_top_tri'] },
  { id: 'r_krugs', x: 6450, y: 12200, neighbors: ['r_red', 'r_top_t2', 'r_top_tri'] },
  {
    id: 'r_top_tri',
    x: 4550,
    y: 11850,
    neighbors: ['r_red', 'r_krugs', 'r_top_t1', 'river_baron', 'river_top_tri'],
  },

  // --- RED BOT-SIDE JUNGLE (Wolves / Blue / Gromp) ---
  {
    id: 'r_wolves',
    x: 11100,
    y: 8450,
    neighbors: ['r_gate_bot', 'r_gate_mid', 'r_bot_t2', 'r_mid_t2', 'r_blue'],
  },
  {
    id: 'r_blue',
    x: 11000,
    y: 6950,
    neighbors: ['r_wolves', 'r_gromp', 'r_mid_bot_in', 'river_dragon'],
  },
  {
    id: 'r_gromp',
    x: 12650,
    y: 6350,
    neighbors: ['r_blue', 'r_bot_t2', 'r_bot_t1', 'river_bot_tri'],
  },
  { id: 'r_mid_bot_in', x: 9650, y: 7450, neighbors: ['r_blue', 'r_mid_t1', 'river_bot_mid'] },
];

export const NODE_BY_ID = new Map<string, NavNode>();
for (const n of NAV_NODES) {
  NODE_BY_ID.set(n.id, n);
}

// Precompute symmetric undirected adjacency + edge lengths
export const ADJACENCY = new Map<string, NavEdge[]>();
for (const n of NAV_NODES) {
  ADJACENCY.set(n.id, []);
}

function addUndirectedEdge(nodeA: NavNode, nodeB: NavNode): void {
  const cost = distance2D(nodeA, nodeB);
  const listA = ADJACENCY.get(nodeA.id);
  if (listA && !listA.some((e) => e.id === nodeB.id)) {
    listA.push({ id: nodeB.id, cost });
  }
  const listB = ADJACENCY.get(nodeB.id);
  if (listB && !listB.some((e) => e.id === nodeA.id)) {
    listB.push({ id: nodeA.id, cost });
  }
}

for (const n of NAV_NODES) {
  for (const nbId of n.neighbors) {
    const nb = NODE_BY_ID.get(nbId);
    if (nb) addUndirectedEdge(n, nb);
  }
}
