export const GAME_CONFIG = {
  startingHP: 20,
  startingEnergy: 120,
  basePassiveIncome: 4.5, // Energy/sec baseline so games never stall
  hopperMaxSlots: 6,
  hopperAutoReleaseSec: 12,
  hopperSpawnIntervalSec: 0.42,
  sellRefundRatio: 0.7,
};

// Board local coordinate system (each board is 520 x 460 logical units)
export const BOARD_W = 520;
export const BOARD_H = 460;
export const BRIDGE_W = 84;
export const CANVAS_W = BOARD_W * 2 + BRIDGE_W; // 1124
export const CANVAS_H = BOARD_H; // 460

// 3 distinct lanes in local Player coordinates (units spawn on RIGHT near center divider and march LEFT to Player's Core).
// For AI board, we mirror horizontally so units spawn on LEFT near center divider and march RIGHT to AI's Core!
export const PATHS_LOCAL = [
  {
    id: 0,
    name: 'Path 1 (Top)',
    shortName: 'P1',
    tag: 'Balanced',
    color: '#38bdf8',
    points: [
      { x: 505, y: 82 },
      { x: 385, y: 82 },
      { x: 345, y: 42 },
      { x: 185, y: 42 },
      { x: 140, y: 112 },
      { x: 46, y: 112 },
      { x: 46, y: 230 },
    ],
  },
  {
    id: 1,
    name: 'Path 2 (Mid)',
    shortName: 'P2',
    tag: 'Fastest',
    color: '#a78bfa',
    points: [
      { x: 505, y: 230 },
      { x: 375, y: 230 },
      { x: 335, y: 192 },
      { x: 225, y: 268 },
      { x: 160, y: 230 },
      { x: 46, y: 230 },
    ],
  },
  {
    id: 2,
    name: 'Path 3 (Bot)',
    shortName: 'P3',
    tag: 'Longest',
    color: '#34d399',
    points: [
      { x: 505, y: 378 },
      { x: 395, y: 378 },
      { x: 350, y: 422 },
      { x: 245, y: 422 },
      { x: 215, y: 344 },
      { x: 130, y: 344 },
      { x: 100, y: 404 },
      { x: 46, y: 404 },
      { x: 46, y: 230 },
    ],
  },
];

// Core position in local coordinates
export const CORE_LOCAL = { x: 46, y: 230, radius: 28 };

// 14 tactical build pads in local Player coordinates (some cover 1 lane, bridge pads cover 2 lanes!)
export const PADS_LOCAL = [
  // Top lane pads
  { id: 't1', x: 432, y: 126, lanes: [0] },
  { id: 't2', x: 268, y: 88, lanes: [0] },
  { id: 't3', x: 96, y: 74, lanes: [0] },

  // Upper cross-lane pads (between P1 & P2)
  { id: 'm1', x: 358, y: 148, lanes: [0, 1] },
  { id: 'm2', x: 205, y: 156, lanes: [0, 1] },
  { id: 'm3', x: 112, y: 174, lanes: [0, 1] },

  // Mid lane focal pads
  { id: 'c1', x: 438, y: 278, lanes: [1] },
  { id: 'c2', x: 286, y: 274, lanes: [1] },

  // Lower cross-lane pads (between P2 & P3)
  { id: 'b1', x: 354, y: 326, lanes: [1, 2] },
  { id: 'b2', x: 162, y: 294, lanes: [1, 2] },

  // Bottom lane pads
  { id: 'l1', x: 438, y: 416, lanes: [2] },
  { id: 'l2', x: 292, y: 380, lanes: [2] },
  { id: 'l3', x: 158, y: 396, lanes: [2] },
  { id: 'l4', x: 92, y: 304, lanes: [1, 2] },
];

// 3 Tower Types — upgrades boost BOTH combat stats and Energy generation/salvage!
export const TOWERS = {
  pulse: {
    id: 'pulse',
    key: '1',
    name: 'Pulse Turret',
    short: 'Pulse',
    role: 'Rapid Fire',
    color: '#22d3ee',
    accent: '#a5f3fc',
    shape: 'square',
    cost: 40,
    range: 108,
    damage: 14,
    fireRate: 2.3, // shots/sec
    projectileSpeed: 420,
    splash: 0,
    slow: 0,
    armorPierce: 0,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 0.6, killBonus: 0.0 },
      { level: 2, upgradeCost: 50, dmgMult: 1.45, rateMult: 1.2, rangeAdd: 12, genPerSec: 2.2, killBonus: 0.25 },
      { level: 3, upgradeCost: 85, dmgMult: 2.05, rateMult: 1.4, rangeAdd: 24, genPerSec: 4.5, killBonus: 0.5 },
    ],
  },
  mortar: {
    id: 'mortar',
    key: '2',
    name: 'Mortar Cannon',
    short: 'Mortar',
    role: 'Splash AoE',
    color: '#f59e0b',
    accent: '#fde68a',
    shape: 'octagon',
    cost: 65,
    range: 132,
    damage: 34,
    fireRate: 0.78,
    projectileSpeed: 240,
    splash: 56,
    slow: 0,
    armorPierce: 0.15,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 0.8, killBonus: 0.0 },
      { level: 2, upgradeCost: 65, dmgMult: 1.5, rateMult: 1.15, rangeAdd: 14, genPerSec: 2.6, killBonus: 0.25 },
      { level: 3, upgradeCost: 105, dmgMult: 2.15, rateMult: 1.32, rangeAdd: 26, genPerSec: 5.2, killBonus: 0.5 },
    ],
  },
  prism: {
    id: 'prism',
    key: '3',
    name: 'Prism Spire',
    short: 'Prism',
    role: 'Slow + Pierce',
    color: '#c084fc',
    accent: '#f3e8ff',
    shape: 'triangle',
    cost: 75,
    range: 152,
    damage: 38,
    fireRate: 0.95,
    projectileSpeed: 0, // instant beam
    splash: 0,
    slow: 0.36, // 36% slow for 2.2s
    slowDuration: 2.2,
    armorPierce: 0.85,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 1.0, killBonus: 0.0 },
      { level: 2, upgradeCost: 70, dmgMult: 1.45, rateMult: 1.18, rangeAdd: 16, genPerSec: 3.0, killBonus: 0.3 },
      { level: 3, upgradeCost: 115, dmgMult: 2.05, rateMult: 1.35, rangeAdd: 30, genPerSec: 6.0, killBonus: 0.6 },
    ],
  },
};

export const TOWER_LIST = [TOWERS.pulse, TOWERS.mortar, TOWERS.prism];

// 4 Sendable Hopper Unit Types
export const UNITS = {
  scout: {
    id: 'scout',
    key: 'Q',
    name: 'Scout',
    role: 'Fast Swarm',
    shape: 'triangle',
    color: '#38bdf8',
    cost: 18,
    hp: 44,
    speed: 86,
    armor: 0,
    bounty: 10,
    incomeBonus: 0.45, // Sending units scales your own passive income slightly too!
    coreDamage: 1,
    radius: 8,
  },
  trooper: {
    id: 'trooper',
    key: 'W',
    name: 'Trooper',
    role: 'Balanced',
    shape: 'circle',
    color: '#4ade80',
    cost: 28,
    hp: 95,
    speed: 58,
    armor: 0.12,
    bounty: 15,
    incomeBonus: 0.7,
    coreDamage: 1,
    radius: 10,
  },
  disruptor: {
    id: 'disruptor',
    key: 'E',
    name: 'Disruptor',
    role: 'EMP Pulse',
    shape: 'diamond',
    color: '#e879f9',
    cost: 46,
    hp: 115,
    speed: 62,
    armor: 0.15,
    bounty: 24,
    incomeBonus: 1.1,
    coreDamage: 2,
    radius: 11,
    empRadius: 96,
    empInterval: 2.6,
    empDuration: 1.4,
  },
  juggernaut: {
    id: 'juggernaut',
    key: 'R',
    name: 'Juggernaut',
    role: 'Heavy Armor',
    shape: 'hexagon',
    color: '#fb923c',
    cost: 60,
    hp: 260,
    speed: 38,
    armor: 0.42, // absorbs 42% of non-pierce damage
    bounty: 34,
    incomeBonus: 1.5,
    coreDamage: 3,
    radius: 13,
  },
};

export const UNIT_LIST = [UNITS.scout, UNITS.trooper, UNITS.disruptor, UNITS.juggernaut];

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    aiThinkInterval: 2.2,
    aiIncomeMult: 0.85,
    aiAggression: 0.42,
    aiMaxUpgradeChance: 0.3,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    aiThinkInterval: 1.4,
    aiIncomeMult: 1.0,
    aiAggression: 0.56,
    aiMaxUpgradeChance: 0.55,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    aiThinkInterval: 0.95,
    aiIncomeMult: 1.16,
    aiAggression: 0.68,
    aiMaxUpgradeChance: 0.75,
  },
};

export function evaluateHopperSynergies(queue) {
  const bonuses = [];
  if (!queue || queue.length === 0) return bonuses;

  // Surge Rush: 4+ units in one release
  if (queue.length >= 4) {
    bonuses.push({
      id: 'surge',
      name: 'Surge Rush',
      desc: '+16% speed to all units in wave',
      speedMult: 1.16,
      hpMult: 1.0,
    });
  }

  // Vanguard Formation: Juggernaut leading the queue (first or second slot) with lighter units behind
  const hasLeadTank =
    queue[0]?.unitId === 'juggernaut' ||
    (queue.length > 1 && queue[1]?.unitId === 'juggernaut');
  const hasFollowup = queue.some((item) => item.unitId === 'scout' || item.unitId === 'trooper');
  if (hasLeadTank && hasFollowup) {
    bonuses.push({
      id: 'vanguard',
      name: 'Vanguard',
      desc: '+18% shield HP to wave',
      speedMult: 1.0,
      hpMult: 1.18,
    });
  }

  // Split Assault: Units queued across all 3 paths
  const distinctLanes = new Set(queue.map((q) => q.lane));
  if (distinctLanes.size === 3) {
    bonuses.push({
      id: 'trident',
      name: '3-Lane Split',
      desc: '+10% speed & +10% HP',
      speedMult: 1.1,
      hpMult: 1.1,
    });
  }

  // EMP Blitz: Disruptor + 2+ Scouts
  const hasDisruptor = queue.some((q) => q.unitId === 'disruptor');
  const scoutCount = queue.filter((q) => q.unitId === 'scout').length;
  if (hasDisruptor && scoutCount >= 2) {
    bonuses.push({
      id: 'empBlitz',
      name: 'EMP Blitz',
      desc: '+12% speed on blitz',
      speedMult: 1.12,
      hpMult: 1.0,
    });
  }

  return bonuses;
}
