export const GAME_CONFIG = {
  startingHP: 20,
  startingEnergy: 120,
  basePassiveIncome: 3.5, // Energy/sec during Battle Phase
  roundClearBonus: 30, // Bonus Energy awarded to both sides between rounds
  prepDurationSec: 15,
  hopperMaxSlots: 6,
  hopperSpawnIntervalSec: 0.65,
  sellRefundRatio: 0.7,
  clashRange: 22,
  clashTickSec: 0.38,
};

// Unified connected battlefield dimensions
export const CANVAS_W = 1124;
export const CANVAS_H = 460;
export const MID_X = CANVAS_W / 2; // 562 — midline frontier

export const CORES = {
  player: { x: 52, y: 230, radius: 28 },
  ai: { x: CANVAS_W - 52, y: 230, radius: 28 },
};

// 3 Continuous Symmetric Paths from Player Core (Left) -> AI Core (Right).
// Player units travel dist 0 -> totalLen; AI units travel totalLen -> 0 along the exact same paths!
export const CONNECTED_PATHS = [
  {
    id: 0,
    name: 'North (P1)',
    shortName: 'N · P1',
    tag: 'Balanced',
    color: '#38bdf8',
    points: [
      { x: 52, y: 230 },
      { x: 52, y: 108 },
      { x: 150, y: 108 },
      { x: 196, y: 48 },
      { x: 356, y: 48 },
      { x: 406, y: 90 },
      { x: 562, y: 90 },
      { x: 718, y: 90 },
      { x: 768, y: 48 },
      { x: 928, y: 48 },
      { x: 974, y: 108 },
      { x: 1072, y: 108 },
      { x: 1072, y: 230 },
    ],
  },
  {
    id: 1,
    name: 'Center (P2)',
    shortName: 'C · P2',
    tag: 'Fastest',
    color: '#a78bfa',
    points: [
      { x: 52, y: 230 },
      { x: 170, y: 230 },
      { x: 235, y: 192 },
      { x: 345, y: 266 },
      { x: 425, y: 230 },
      { x: 562, y: 230 },
      { x: 699, y: 230 },
      { x: 779, y: 266 },
      { x: 889, y: 192 },
      { x: 954, y: 230 },
      { x: 1072, y: 230 },
    ],
  },
  {
    id: 2,
    name: 'South (P3)',
    shortName: 'S · P3',
    tag: 'Longest',
    color: '#34d399',
    points: [
      { x: 52, y: 230 },
      { x: 52, y: 398 },
      { x: 118, y: 398 },
      { x: 152, y: 342 },
      { x: 242, y: 342 },
      { x: 274, y: 416 },
      { x: 386, y: 416 },
      { x: 432, y: 372 },
      { x: 562, y: 372 },
      { x: 692, y: 372 },
      { x: 738, y: 416 },
      { x: 850, y: 416 },
      { x: 882, y: 342 },
      { x: 972, y: 342 },
      { x: 1006, y: 398 },
      { x: 1072, y: 398 },
      { x: 1072, y: 230 },
    ],
  },
];

// 13 tactical build pads on Player's Left Half (mirrored symmetrically across MID_X for AI's Right Half)
export const PLAYER_PADS = [
  // North lane pads
  { id: 'n1', x: 112, y: 68, lanes: [0] },
  { id: 'n2', x: 276, y: 92, lanes: [0] },
  { id: 'n3', x: 468, y: 54, lanes: [0] },

  // Upper cross-lane pads (North + Center)
  { id: 'nc1', x: 130, y: 170, lanes: [0, 1] },
  { id: 'nc2', x: 306, y: 150, lanes: [0, 1] },
  { id: 'nc3', x: 472, y: 158, lanes: [0, 1] },

  // Center lane pads
  { id: 'c1', x: 280, y: 278, lanes: [1] },
  { id: 'c2', x: 478, y: 284, lanes: [1] },

  // Lower cross-lane pads (Center + South)
  { id: 'cs1', x: 118, y: 294, lanes: [1, 2] },
  { id: 'cs2', x: 204, y: 292, lanes: [1, 2] },
  { id: 'cs3', x: 386, y: 324, lanes: [1, 2] },

  // South lane pads
  { id: 's1', x: 196, y: 398, lanes: [2] },
  { id: 's2', x: 334, y: 374, lanes: [2] },
  { id: 's3', x: 482, y: 416, lanes: [2] },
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
    range: 110,
    damage: 14,
    fireRate: 2.25,
    projectileSpeed: 430,
    splash: 0,
    slow: 0,
    armorPierce: 0,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 0.7, killBonus: 0.0 },
      { level: 2, upgradeCost: 50, dmgMult: 1.45, rateMult: 1.18, rangeAdd: 12, genPerSec: 2.2, killBonus: 0.25 },
      { level: 3, upgradeCost: 85, dmgMult: 2.0, rateMult: 1.38, rangeAdd: 24, genPerSec: 4.5, killBonus: 0.5 },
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
    projectileSpeed: 245,
    splash: 58,
    slow: 0,
    armorPierce: 0.15,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 0.9, killBonus: 0.0 },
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
    projectileSpeed: 0,
    splash: 0,
    slow: 0.36,
    slowDuration: 2.2,
    armorPierce: 0.85,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 1.1, killBonus: 0.0 },
      { level: 2, upgradeCost: 70, dmgMult: 1.45, rateMult: 1.18, rangeAdd: 16, genPerSec: 3.0, killBonus: 0.3 },
      { level: 3, upgradeCost: 115, dmgMult: 2.05, rateMult: 1.35, rangeAdd: 30, genPerSec: 6.0, killBonus: 0.6 },
    ],
  },
};

export const TOWER_LIST = [TOWERS.pulse, TOWERS.mortar, TOWERS.prism];

// Rock-Paper-Scissors Unit Triangle!
// Striker (Triangle) > Breaker (Diamond) > Bulwark (Hexagon) > Striker (Triangle)
export const UNITS = {
  striker: {
    id: 'striker',
    key: 'Q',
    name: 'Striker',
    short: 'Striker',
    role: 'Beats Breaker',
    rpsIcon: '▲',
    beats: 'breaker',
    losesTo: 'bulwark',
    shape: 'triangle',
    color: '#38bdf8',
    cost: 22,
    hp: 82,
    speed: 74,
    clashDmg: 22,
    armor: 0.05,
    bounty: 14,
    incomeBonus: 0.5,
    coreDamage: 2,
    radius: 9.5,
  },
  breaker: {
    id: 'breaker',
    key: 'W',
    name: 'Breaker',
    short: 'Breaker',
    role: 'Beats Bulwark + EMP',
    rpsIcon: '◆',
    beats: 'bulwark',
    losesTo: 'striker',
    shape: 'diamond',
    color: '#e879f9',
    cost: 30,
    hp: 96,
    speed: 62,
    clashDmg: 24,
    armor: 0.12,
    bounty: 19,
    incomeBonus: 0.7,
    coreDamage: 2,
    radius: 10.5,
    empRadius: 88,
    empInterval: 2.8,
    empDuration: 1.3,
  },
  bulwark: {
    id: 'bulwark',
    key: 'E',
    name: 'Bulwark',
    short: 'Bulwark',
    role: 'Beats Striker',
    rpsIcon: '⬡',
    beats: 'striker',
    losesTo: 'breaker',
    shape: 'hexagon',
    color: '#fb923c',
    cost: 36,
    hp: 148,
    speed: 50,
    clashDmg: 24,
    armor: 0.34,
    bounty: 23,
    incomeBonus: 0.85,
    coreDamage: 3,
    radius: 12,
  },
};

export const UNIT_LIST = [UNITS.striker, UNITS.breaker, UNITS.bulwark];

export function getRpsMultiplier(attackerType, defenderType) {
  const atk = UNITS[attackerType];
  if (!atk) return 1.0;
  if (atk.beats === defenderType) return 2.1; // Strong counter!
  if (atk.losesTo === defenderType) return 0.5; // Resisted!
  return 1.0;
}

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    aiThinkInterval: 2.0,
    aiIncomeMult: 0.85,
    aiPrepBudgetRatio: 0.55,
    aiCounterChance: 0.25,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    aiThinkInterval: 1.25,
    aiIncomeMult: 1.0,
    aiPrepBudgetRatio: 0.65,
    aiCounterChance: 0.55,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    aiThinkInterval: 0.85,
    aiIncomeMult: 1.15,
    aiPrepBudgetRatio: 0.72,
    aiCounterChance: 0.8,
  },
};

export function evaluateHopperSynergies(queue) {
  const bonuses = [];
  if (!queue || queue.length === 0) return bonuses;

  if (queue.length >= 4) {
    bonuses.push({
      id: 'surge',
      name: 'Surge Wave',
      desc: '+14% speed',
      speedMult: 1.14,
      hpMult: 1.0,
      clashMult: 1.0,
    });
  }

  const distinctTypes = new Set(queue.map((q) => q.unitId));
  if (distinctTypes.size === 3) {
    bonuses.push({
      id: 'triad',
      name: 'RPS Triad',
      desc: '+15% clash damage',
      speedMult: 1.0,
      hpMult: 1.0,
      clashMult: 1.15,
    });
  }

  const distinctLanes = new Set(queue.map((q) => q.lane));
  if (distinctLanes.size === 3) {
    bonuses.push({
      id: 'trident',
      name: '3-Path Split',
      desc: '+12% HP',
      speedMult: 1.0,
      hpMult: 1.12,
      clashMult: 1.0,
    });
  }

  return bonuses;
}
