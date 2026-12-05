export const GAME_CONFIG = {
  startingHP: 20,
  startingEnergy: 120,
  basePassiveIncome: 3.5, // Energy/sec during Battle Phase
  roundClearBonus: 26, // Bonus Energy awarded to both sides between rounds
  roundTowerEcoMult: 4.0, // Between-round payout multiplier on tower generators
  battleTowerBuildSec: 2.0, // Mid-round tower boot-up delay (Prep towers start ready!)
  prepDurationSec: 15,
  hopperMaxSlots: 3, // Base Lv 1 slot cap (scales up to 11 at Lv 5!)
  hopperBeats: 8,
  beatIntervalSec: 0.6,
  hopperSpawnIntervalSec: 0.6,
  sellRefundRatio: 0.7,
  clashRange: 22,
  clashTickSec: 0.36,
  escalationStartRound: 4,
  escalationHpPerRound: 0.14,
  escalationSpeedPerRound: 0.03,
};

// Hopper Slot Levels (Lv 1 -> Lv 5): consistent +2 slots every level (3 -> 5 -> 7 -> 9 -> 11)!
export const HOPPER_SLOT_LEVELS = [
  { level: 1, slots: 3, upgradeCost: 0 },
  { level: 2, slots: 5, upgradeCost: 40 },
  { level: 3, slots: 7, upgradeCost: 75 },
  { level: 4, slots: 9, upgradeCost: 115 },
  { level: 5, slots: 11, upgradeCost: 160 },
];

// Individual Unit Tier Upgrades — specialize in Striker, Breaker, or Bulwark (Tier I -> IV)!
export const UNIT_TIERS = [
  { level: 1, name: 'I', upgradeCost: 0, hpMult: 1.0, dmgMult: 1.0, speedMult: 1.0, coreDmgBonus: 0 },
  { level: 2, name: 'II', upgradeCost: 45, hpMult: 1.45, dmgMult: 1.36, speedMult: 1.08, coreDmgBonus: 0 },
  { level: 3, name: 'III', upgradeCost: 85, hpMult: 2.05, dmgMult: 1.82, speedMult: 1.16, coreDmgBonus: 1 },
  { level: 4, name: 'IV', upgradeCost: 135, hpMult: 2.8, dmgMult: 2.35, speedMult: 1.24, coreDmgBonus: 2 },
];
export const HOPPER_TIERS = UNIT_TIERS;

// Unified connected battlefield dimensions
export const CANVAS_W = 1124;
export const CANVAS_H = 460;
export const MID_X = CANVAS_W / 2; // 562 — midline frontier

export const CORES = {
  player: { x: 52, y: 230, radius: 28 },
  ai: { x: CANVAS_W - 52, y: 230, radius: 28 },
};

// 3 Continuous Symmetric Paths from Player Core (Left) -> AI Core (Right).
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

// 14 tactical build pads on Player's Left Half (only 2 deep fallback pads cover 2 lanes;
// forward/midfield pads are lane-dedicated so 3-Path Split and Lane Rushes truly stretch defenses!)
export const PLAYER_PADS = [
  // North lane pads
  { id: 'n1', x: 112, y: 68, lanes: [0] },
  { id: 'n2', x: 276, y: 88, lanes: [0] },
  { id: 'n3', x: 468, y: 52, lanes: [0] },
  { id: 'n4', x: 386, y: 128, lanes: [0] },

  // Deep fallback cross-lane pad (North + Center)
  { id: 'nc1', x: 126, y: 170, lanes: [0, 1] },

  // Center lane pads
  { id: 'c1', x: 248, y: 158, lanes: [1] },
  { id: 'c2', x: 294, y: 282, lanes: [1] },
  { id: 'c3', x: 472, y: 186, lanes: [1] },
  { id: 'c4', x: 476, y: 274, lanes: [1] },

  // Deep fallback cross-lane pad (Center + South)
  { id: 'cs1', x: 118, y: 294, lanes: [1, 2] },

  // South lane pads
  { id: 's1', x: 196, y: 398, lanes: [2] },
  { id: 's2', x: 334, y: 374, lanes: [2] },
  { id: 's3', x: 482, y: 416, lanes: [2] },
  { id: 's4', x: 392, y: 332, lanes: [2] },
];

// 3 Tower Types — balanced combat scaling + strong Energy generator / salvage upgrades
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
    cost: 44,
    range: 108,
    damage: 12.2,
    fireRate: 2.1,
    projectileSpeed: 430,
    splash: 0,
    slow: 0,
    armorPierce: 0,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 1.0, killBonus: 0.0 },
      { level: 2, upgradeCost: 48, dmgMult: 1.38, rateMult: 1.14, rangeAdd: 10, genPerSec: 3.7, killBonus: 0.4 },
      { level: 3, upgradeCost: 84, dmgMult: 1.76, rateMult: 1.26, rangeAdd: 18, genPerSec: 6.6, killBonus: 0.8 },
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
    cost: 72,
    range: 122,
    damage: 22,
    fireRate: 0.68,
    projectileSpeed: 245,
    splash: 48,
    slow: 0,
    armorPierce: 0.12,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 1.2, killBonus: 0.0 },
      { level: 2, upgradeCost: 60, dmgMult: 1.4, rateMult: 1.14, rangeAdd: 12, genPerSec: 3.9, killBonus: 0.4 },
      { level: 3, upgradeCost: 100, dmgMult: 1.78, rateMult: 1.26, rangeAdd: 20, genPerSec: 7.4, killBonus: 0.8 },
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
    cost: 70,
    range: 146,
    damage: 33,
    fireRate: 0.92,
    projectileSpeed: 0,
    splash: 0,
    slow: 0.36,
    slowDuration: 2.0,
    armorPierce: 0.92,
    levels: [
      { level: 1, upgradeCost: 0, dmgMult: 1.0, rateMult: 1.0, rangeAdd: 0, genPerSec: 1.4, killBonus: 0.0 },
      { level: 2, upgradeCost: 64, dmgMult: 1.38, rateMult: 1.14, rangeAdd: 14, genPerSec: 4.3, killBonus: 0.45 },
      { level: 3, upgradeCost: 106, dmgMult: 1.76, rateMult: 1.26, rangeAdd: 24, genPerSec: 8.0, killBonus: 0.9 },
    ],
  },
};

export const TOWER_LIST = [TOWERS.pulse, TOWERS.mortar, TOWERS.prism];

// Rock-Paper-Scissors Unit Triangle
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
    hp: 122,
    speed: 98,
    clashDmg: 26,
    armor: 0.05,
    bounty: 9,
    incomeBonus: 0.55,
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
    cost: 28,
    hp: 108,
    speed: 68,
    clashDmg: 25,
    armor: 0.1,
    bounty: 11,
    incomeBonus: 0.68,
    coreDamage: 2,
    radius: 10.5,
    empRadius: 88,
    empInterval: 2.5,
    empDuration: 1.35,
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
    cost: 34,
    hp: 144,
    speed: 55,
    clashDmg: 24,
    armor: 0.26,
    bounty: 13,
    incomeBonus: 0.82,
    coreDamage: 3,
    radius: 12,
  },
};

export const UNIT_LIST = [UNITS.striker, UNITS.breaker, UNITS.bulwark];

export function getRpsMultiplier(attackerType, defenderType) {
  const atk = UNITS[attackerType];
  if (!atk) return 1.0;
  if (atk.beats === defenderType) return 1.55;
  if (atk.losesTo === defenderType) return 0.7;
  return 1.0;
}

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    aiThinkInterval: 2.1,
    aiIncomeMult: 0.82,
    aiPrepBudgetRatio: 0.55,
    aiCounterChance: 0.25,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    aiThinkInterval: 1.4,
    aiIncomeMult: 0.98,
    aiPrepBudgetRatio: 0.62,
    aiCounterChance: 0.48,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    aiThinkInterval: 0.9,
    aiIncomeMult: 1.1,
    aiPrepBudgetRatio: 0.68,
    aiCounterChance: 0.78,
  },
};

export function evaluateHopperSynergies(queue) {
  const bonuses = [];
  if (!queue || queue.length === 0) return bonuses;

  if (queue.length >= 4) {
    bonuses.push({
      id: 'surge',
      name: 'Surge Wave',
      desc: '+16% speed',
      speedMult: 1.16,
      hpMult: 1.0,
      clashMult: 1.0,
    });
  }

  // Focused Blitz: 3+ units committed to the SAME path (active from Round 1!)
  const laneCounts = [0, 0, 0];
  for (const q of queue) laneCounts[q.lane]++;
  if (Math.max(...laneCounts) >= 3) {
    bonuses.push({
      id: 'blitz',
      name: 'Focused Blitz',
      desc: '+32% HP, +20% clash, +16% spd',
      speedMult: 1.16,
      hpMult: 1.32,
      clashMult: 1.2,
    });
  }

  const distinctTypes = new Set(queue.map((q) => q.unitId));
  if (distinctTypes.size === 3) {
    bonuses.push({
      id: 'triad',
      name: 'RPS Triad',
      desc: '+14% clash dmg',
      speedMult: 1.0,
      hpMult: 1.0,
      clashMult: 1.14,
    });
  }

  const distinctLanes = new Set(queue.map((q) => q.lane));
  if (distinctLanes.size === 3) {
    bonuses.push({
      id: 'trident',
      name: '3-Path Split',
      desc: '+10% HP, +6% spd, +8% clash',
      speedMult: 1.06,
      hpMult: 1.1,
      clashMult: 1.08,
    });
  }

  // Vanguard Formation: Bulwark scheduled on an earlier beat than a Striker/Breaker on the SAME lane!
  let hasFormation = false;
  for (let lane = 0; lane < 3; lane++) {
    const onLane = queue.filter((q) => q.lane === lane);
    const earliestTank = Math.min(
      ...onLane.filter((q) => q.unitId === 'bulwark').map((q) => q.beat ?? 99)
    );
    const hasTrailing = onLane.some(
      (q) => (q.unitId === 'striker' || q.unitId === 'breaker') && (q.beat ?? 0) > earliestTank
    );
    if (hasTrailing) {
      hasFormation = true;
      break;
    }
  }
  if (hasFormation) {
    bonuses.push({
      id: 'formation',
      name: 'Formation',
      desc: '+18% HP, +10% clash (tank lead)',
      speedMult: 1.0,
      hpMult: 1.18,
      clashMult: 1.1,
    });
  }

  return bonuses;
}
