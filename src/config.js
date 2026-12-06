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

// Pointy-top Hexagonal Grid (doubled coordinates: (dc + r) % 2 === 0)
// Mirroring across MID_X is exact on every row: (dc, r) <-> (-dc, r)
export const HEX_GRID = {
  radius: 26,
  dx: 26 * Math.sqrt(3), // horizontal center-to-center spacing (~45.033px)
  dy: 39, // vertical row spacing (1.5 * radius)
  originX: MID_X,
  originY: CANVAS_H / 2,
  minRow: -5,
  maxRow: 5,
};

export function hexToWorld(dc, r) {
  return {
    x: HEX_GRID.originX + dc * (HEX_GRID.dx / 2),
    y: HEX_GRID.originY + r * HEX_GRID.dy,
  };
}

function buildMirroredHexPath(leftHalfHexes) {
  const rightHalf = leftHalfHexes
    .slice(0, leftHalfHexes[leftHalfHexes.length - 1][0] === 0 ? -1 : undefined)
    .reverse()
    .map(([dc, r]) => [-dc, r]);
  const hexes = [...leftHalfHexes, ...rightHalf];
  const points = hexes.map(([dc, r]) => hexToWorld(dc, r));
  return { hexes, points };
}

export const CORES = {
  player: { ...hexToWorld(-22, 0), dc: -22, r: 0, radius: 30 },
  ai: { ...hexToWorld(22, 0), dc: 22, r: 0, radius: 30 },
};

// 3 Continuous Symmetric Hex Paths from Player Core (-22,0) -> Enemy Core (+22,0).
// Every step moves to an exact adjacent hex center (60°/120° turns, mirrored across MID_X).
const NORTH_PATH = buildMirroredHexPath([
  [-22, 0], [-21, -1], [-22, -2], [-21, -3], [-19, -3], [-17, -3],
  [-16, -4], [-15, -5], [-13, -5], [-11, -5], [-9, -5], [-8, -4],
  [-6, -4], [-4, -4], [-2, -4], [0, -4],
]);

const CENTER_PATH = buildMirroredHexPath([
  [-22, 0], [-20, 0], [-18, 0], [-16, 0], [-15, -1], [-13, -1],
  [-12, 0], [-11, 1], [-9, 1], [-8, 0], [-6, 0], [-4, 0], [-2, 0], [0, 0],
]);

const SOUTH_PATH = buildMirroredHexPath([
  [-22, 0], [-21, 1], [-22, 2], [-21, 3], [-20, 4], [-19, 5],
  [-17, 5], [-16, 4], [-15, 3], [-13, 3], [-11, 3], [-10, 4],
  [-9, 5], [-7, 5], [-5, 5], [-4, 4], [-2, 4], [0, 4],
]);

export const CONNECTED_PATHS = [
  {
    id: 0,
    name: 'North (P1)',
    shortName: 'N · P1',
    tag: 'Balanced',
    color: '#38bdf8',
    ...NORTH_PATH,
  },
  {
    id: 1,
    name: 'Center (P2)',
    shortName: 'C · P2',
    tag: 'Fastest',
    color: '#a78bfa',
    ...CENTER_PATH,
  },
  {
    id: 2,
    name: 'South (P3)',
    shortName: 'S · P3',
    tag: 'Longest',
    color: '#34d399',
    ...SOUTH_PATH,
  },
];

// Every non-path, non-Core hex on Player's Left Half is buildable!
// Pre-sorted by multi-lane & path coverage so AI naturally prefers high-value tactical hexes.
function buildAllPlayableLeftHexes() {
  const blocked = new Set([`${CORES.player.dc},${CORES.player.r}`, `${CORES.ai.dc},${CORES.ai.r}`]);
  for (const path of CONNECTED_PATHS) {
    for (const [dc, r] of path.hexes) blocked.add(`${dc},${r}`);
  }

  const pads = [];
  for (let r = HEX_GRID.minRow; r <= HEX_GRID.maxRow; r++) {
    const parity = Math.abs(r) % 2;
    for (let dc = -24 + parity; dc < 0; dc += 2) {
      if (blocked.has(`${dc},${r}`)) continue;
      const { x, y } = hexToWorld(dc, r);
      if (x < 24 || x > MID_X - 12 || y < 24 || y > CANVAS_H - 24) continue;

      const lanes = [];
      let coverage = 0;
      for (const path of CONNECTED_PATHS) {
        let hits = 0;
        for (const pt of path.points) {
          if (Math.hypot(pt.x - x, pt.y - y) <= 108) hits++;
        }
        if (hits > 0) {
          lanes.push(path.id);
          coverage += hits;
        }
      }
      pads.push({ id: `h_${dc}_${r}`, dc, r, x, y, lanes, coverage });
    }
  }

  // Sort highest tactical coverage first (still deterministic for host/guest sync)
  pads.sort((a, b) => b.lanes.length - a.lanes.length || b.coverage - a.coverage || a.id.localeCompare(b.id));
  return pads;
}

export const PLAYER_PADS = buildAllPlayableLeftHexes();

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
