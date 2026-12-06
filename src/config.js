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

// Deterministic fast PRNG (Mulberry32) so Host & Guest generate the EXACT same hex map from one seed!
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRandomMapSeed() {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

const HEX_DIRS = [
  [2, 0],   // E
  [1, -1],  // NE
  [1, 1],   // SE
  [-1, -1], // NW
  [-1, 1],  // SW
  [-2, 0],  // W
];

function isHexAdjacent(a, b) {
  const ddc = Math.abs(a[0] - b[0]);
  const dr = Math.abs(a[1] - b[1]);
  return (dr === 0 && ddc === 2) || (dr === 1 && ddc === 1);
}

// Canonical fallback left-half paths (guaranteed valid if any randomized walk hits retry cap)
const FALLBACK_LEFT_PATHS = [
  [
    [-22, 0], [-21, -1], [-22, -2], [-21, -3], [-19, -3], [-17, -3],
    [-16, -4], [-15, -5], [-13, -5], [-11, -5], [-9, -5], [-8, -4],
    [-6, -4], [-4, -4], [-2, -4], [0, -4],
  ],
  [
    [-22, 0], [-20, 0], [-18, 0], [-16, 0], [-15, -1], [-13, -1],
    [-12, 0], [-11, 1], [-9, 1], [-8, 0], [-6, 0], [-4, 0], [-2, 0], [0, 0],
  ],
  [
    [-22, 0], [-21, 1], [-22, 2], [-21, 3], [-20, 4], [-19, 5],
    [-17, 5], [-16, 4], [-15, 3], [-13, 3], [-11, 3], [-10, 4],
    [-9, 5], [-7, 5], [-5, 5], [-4, 4], [-2, 4], [0, 4],
  ],
];

function generateSingleLeftHexPath({
  rng,
  prefix,
  target,
  minRow,
  maxRow,
  minDc,
  maxSteps,
  minSteps,
  forbiddenSet,
  allowBacktrackX,
  fallback,
}) {
  const [targetDc, targetR] = target;
  const maxAttempts = 120;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const path = prefix.map((p) => [...p]);
    const visited = new Set(path.map(([dc, r]) => `${dc},${r}`));
    let stuck = false;

    while (path.length < maxSteps) {
      const curr = path[path.length - 1];
      const [cdc, cr] = curr;
      if (cdc === targetDc && cr === targetR) break;

      // Also check if we're 1 step from target and meet minSteps
      const canFinish = isHexAdjacent(curr, target) && path.length + 1 >= minSteps;
      if (canFinish) {
        // Ensure target doesn't touch an earlier hex besides curr
        let touchesEarlier = false;
        for (let i = 0; i < path.length - 1; i++) {
          if (isHexAdjacent(target, path[i])) {
            touchesEarlier = true;
            break;
          }
        }
        if (!touchesEarlier) {
          path.push([...target]);
          break;
        }
      }

      const candidates = [];
      for (const [ddc, dr] of HEX_DIRS) {
        if (!allowBacktrackX && ddc < 0) continue;
        const ndc = cdc + ddc;
        const nr = cr + dr;
        if (ndc < minDc || ndc > 0) continue;
        if (nr < minRow || nr > maxRow) continue;
        if (ndc === 0 && nr !== targetR) continue; // Only hit midline at the exact target hex!
        const key = `${ndc},${nr}`;
        if (visited.has(key) || forbiddenSet.has(key)) continue;

        // Prevent self-touching blobs: next hex must NOT touch any earlier hex in path!
        let touchesEarlier = false;
        for (let i = 0; i < path.length - 1; i++) {
          if (isHexAdjacent([ndc, nr], path[i])) {
            touchesEarlier = true;
            break;
          }
        }
        if (touchesEarlier) continue;

        // Also ensure remaining distance to target is reachable within remaining step budget
        const remDc = Math.abs(targetDc - ndc);
        const remR = Math.abs(targetR - nr);
        const minHexDist = Math.max(remR, Math.ceil((remDc + remR) / 2));
        if (path.length + 1 + minHexDist > maxSteps) continue;

        // Weight forward & varied vertical exploration smoothly toward target
        const prev = path[path.length - 2];
        const sameDir = prev && ndc - cdc === cdc - prev[0] && nr - cr === cr - prev[1];
        let weight = ddc > 0 ? 3.2 : 0.7;
        // Encourage natural bends rather than rigid straight lines, but avoid frantic zigzags
        if (sameDir) weight *= 1.35;
        // Pull gently toward target row as we near the midline
        if (ndc >= -6) {
          const closerR = Math.abs(targetR - nr) < Math.abs(targetR - cr);
          const sameR = nr === targetR;
          if (closerR) weight *= 3.0;
          else if (sameR) weight *= 2.2;
          else weight *= 0.25;
        }
        // Slight preference for vertical meanders in midfield for distinct maps
        if (ndc > -19 && ndc < -6 && dr !== 0) {
          weight *= 1.4;
        }
        candidates.push({ hex: [ndc, nr], weight });
      }

      if (candidates.length === 0) {
        stuck = true;
        break;
      }

      let totalW = 0;
      for (const c of candidates) totalW += c.weight;
      let pick = rng() * totalW;
      let chosen = candidates[candidates.length - 1].hex;
      for (const c of candidates) {
        pick -= c.weight;
        if (pick <= 0) {
          chosen = c.hex;
          break;
        }
      }

      path.push(chosen);
      visited.add(`${chosen[0]},${chosen[1]}`);
    }

    const last = path[path.length - 1];
    if (!stuck && last[0] === targetDc && last[1] === targetR && path.length >= minSteps) {
      return path;
    }
  }

  return fallback;
}

function buildAllPlayableLeftHexes(paths) {
  const blocked = new Set([`${CORES.player.dc},${CORES.player.r}`, `${CORES.ai.dc},${CORES.ai.r}`]);
  for (const path of paths) {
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
      for (const path of paths) {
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

  pads.sort((a, b) => b.lanes.length - a.lanes.length || b.coverage - a.coverage || a.id.localeCompare(b.id));
  return pads;
}

// Procedurally generates a fresh mirrored 3-lane hex map + all open buildable hexes from a seed!
export function generateHexMap(seed = 202601) {
  const rng = mulberry32(seed);

  // 1. Center Lane (Fastest, r in [-1, 1], Core (-22,0) -> Midline (0,0))
  const centerLeft = generateSingleLeftHexPath({
    rng,
    prefix: [[-22, 0], [-20, 0]],
    target: [0, 0],
    minRow: -1,
    maxRow: 1,
    minDc: -20,
    minSteps: 13,
    maxSteps: 16,
    forbiddenSet: new Set(),
    allowBacktrackX: false,
    fallback: FALLBACK_LEFT_PATHS[1],
  });

  // Build 1-hex separation buffer around Center (for dc > -20) so North/South never touch Center!
  const centerBuffer = new Set();
  for (const [dc, r] of centerLeft) {
    centerBuffer.add(`${dc},${r}`);
    if (dc >= -19) {
      for (const [ddc, dr] of HEX_DIRS) {
        centerBuffer.add(`${dc + ddc},${r + dr}`);
      }
    }
  }

  // 2. North Lane (Cyan, r in [-5, -2], Core (-22,0) -> Midline (0,-4))
  const northStart = rng() < 0.5
    ? [[-22, 0], [-21, -1], [-22, -2], [-21, -3]]
    : [[-22, 0], [-21, -1], [-20, -2], [-19, -3]];
  const northLeft = generateSingleLeftHexPath({
    rng,
    prefix: northStart,
    target: [0, -4],
    minRow: -5,
    maxRow: -2,
    minDc: -22,
    minSteps: 15,
    maxSteps: 20,
    forbiddenSet: centerBuffer,
    allowBacktrackX: true,
    fallback: FALLBACK_LEFT_PATHS[0],
  });

  // 3. South Lane (Emerald, r in [2, 5], Core (-22,0) -> Midline (0,4))
  const southStart = rng() < 0.5
    ? [[-22, 0], [-21, 1], [-22, 2], [-21, 3]]
    : [[-22, 0], [-21, 1], [-20, 2], [-19, 3]];
  const southLeft = generateSingleLeftHexPath({
    rng,
    prefix: southStart,
    target: [0, 4],
    minRow: 2,
    maxRow: 5,
    minDc: -22,
    minSteps: 16,
    maxSteps: 21,
    forbiddenSet: centerBuffer,
    allowBacktrackX: true,
    fallback: FALLBACK_LEFT_PATHS[2],
  });

  const paths = [
    {
      id: 0,
      name: 'North (P1)',
      shortName: 'N · P1',
      tag: 'North',
      color: '#38bdf8',
      ...buildMirroredHexPath(northLeft),
    },
    {
      id: 1,
      name: 'Center (P2)',
      shortName: 'C · P2',
      tag: 'Center',
      color: '#a78bfa',
      ...buildMirroredHexPath(centerLeft),
    },
    {
      id: 2,
      name: 'South (P3)',
      shortName: 'S · P3',
      tag: 'South',
      color: '#34d399',
      ...buildMirroredHexPath(southLeft),
    },
  ];

  const playerPads = buildAllPlayableLeftHexes(paths);
  return { seed, paths, playerPads };
}

// Default initial map exports (canonical fallback layout for docs/tools)
const DEFAULT_MAP = generateHexMap(202601);
export const CONNECTED_PATHS = DEFAULT_MAP.paths;
export const PLAYER_PADS = DEFAULT_MAP.playerPads;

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
