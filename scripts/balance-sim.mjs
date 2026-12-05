import {
  GAME_CONFIG,
  MID_X,
  TOWERS,
  UNITS,
} from '../src/config.js';
import { GameEngine } from '../src/game.js';

// Make sure setTimeout callbacks in audio don't fire in headless mode (already guarded by typeof window)

function getLaneDefense(engine, side) {
  const s = engine.sides[side];
  const def = [0, 0, 0];
  for (const t of s.towers) {
    const pad = s.pads.find((p) => p.id === t.padId);
    if (pad) {
      for (const l of pad.lanes) def[l] += t.level;
    }
  }
  return def;
}

function getIncomingThreat(engine, side) {
  const threat = [0, 0, 0];
  for (const u of engine.units) {
    if (u.owner === side) continue;
    const inMyHalf = side === 'player' ? u.x <= MID_X + 60 : u.x >= MID_X - 60;
    threat[u.lane] += u.hp * (inMyHalf ? 2.4 : 0.8);
  }
  return threat;
}

function pickBestPad(engine, side, targetLane) {
  const open = engine.sides[side].pads.filter((p) => p.towerId === null);
  if (open.length === 0) return null;
  const matching = open.filter((p) => p.lanes.includes(targetLane));
  const pool = matching.length > 0 ? matching : open;
  pool.sort((a, b) => b.lanes.length - a.lanes.length);
  return pool[0];
}

function buildTowerSmart(engine, side, lane, preferredOrder = ['pulse', 'mortar', 'prism']) {
  const s = engine.sides[side];
  const pad = pickBestPad(engine, side, lane);
  if (!pad) return false;
  for (const t of preferredOrder) {
    if (s.energy >= TOWERS[t].cost) {
      return engine.placeTower(side, pad.id, t);
    }
  }
  return false;
}

function upgradeBestTower(engine, side, preferLane = -1) {
  const s = engine.sides[side];
  const up = s.towers.filter((t) => t.level < 3);
  if (up.length === 0) return false;
  up.sort((a, b) => {
    const pa = s.pads.find((p) => p.id === a.padId);
    const pb = s.pads.find((p) => p.id === b.padId);
    const aMatch = preferLane !== -1 && pa?.lanes.includes(preferLane) ? 10 : 0;
    const bMatch = preferLane !== -1 && pb?.lanes.includes(preferLane) ? 10 : 0;
    return (bMatch + (pb?.lanes.length || 1)) - (aMatch + (pa?.lanes.length || 1));
  });
  for (const t of up) {
    if (engine.upgradeTower(side, t.id)) return true;
  }
  return false;
}

function maybeUpgradeSlots(engine, side, surplusRequired = 55) {
  const s = engine.sides[side];
  const info = engine.getHopperSlotInfo(side);
  if (info.next && s.energy >= info.next.upgradeCost + surplusRequired) {
    return engine.upgradeHopperSlots(side);
  }
  return false;
}

function maybeUpgradeUnit(engine, side, preferredUnits = ['striker', 'breaker', 'bulwark'], surplusRequired = 75) {
  const s = engine.sides[side];
  // Pick the lowest-tier unit among preferredUnits
  const sorted = [...preferredUnits].sort(
    (a, b) => (s.unitTiers[a] || 1) - (s.unitTiers[b] || 1)
  );
  for (const unitId of sorted) {
    const info = engine.getUnitTierInfo(side, unitId);
    if (info.next && s.energy >= info.next.upgradeCost + surplusRequired) {
      return engine.upgradeUnitTier(side, unitId);
    }
  }
  return false;
}

// 6 Distinct Player Playstyles (using 8-step sequencer, Slot Lv 1-5 upgrades, and Unit Tier I-IV!)
const PLAYSTYLES = {
  // 1. Early All-In Aggro Rush: upgrades slots early, packs Hopper heavily every round, specializes in Striker/Breaker
  rush: {
    name: 'Early Rush',
    prep(engine, side) {
      const s = engine.sides[side];
      const opp = engine.getOpponent(side);
      const oppDef = getLaneDefense(engine, opp);
      const minD = Math.min(...oppDef);
      const weakLanes = [0, 1, 2].filter((l) => oppDef[l] <= minD);
      const focusLane = weakLanes.includes(1) ? 1 : weakLanes[Math.floor(Math.random() * weakLanes.length)];

      if (engine.round >= 2) maybeUpgradeSlots(engine, side, 45);
      if (engine.round >= 3) maybeUpgradeUnit(engine, side, ['striker', 'breaker'], 65);

      const maxSlots = engine.getHopperSlotInfo(side).maxSlots;
      const reserve = engine.round <= 2 ? 0 : 25;
      while (s.hopper.length < maxSlots && s.energy - reserve >= UNITS.striker.cost) {
        const pick =
          s.hopper.length === 0 && s.energy >= UNITS.bulwark.cost && engine.round >= 2
            ? 'bulwark'
            : Math.random() < 0.65
              ? 'striker'
              : 'breaker';
        const lane = s.hopper.length < 3 ? focusLane : Math.random() < 0.92 ? focusLane : Math.floor(Math.random() * 3);
        if (!engine.loadHopper(side, pick, lane)) break;
      }
    },
    battle(engine, side) {
      const s = engine.sides[side];
      const threat = getIncomingThreat(engine, side);
      const maxT = Math.max(...threat);
      if (maxT > 45 && s.energy >= TOWERS.pulse.cost) {
        const lane = threat.indexOf(maxT);
        buildTowerSmart(engine, side, lane, ['pulse', 'prism', 'mortar']);
      }
    },
  },

  // 2. Tower-Heavy Eco Turtle: builds 2 cross-lane towers early + upgrades generators, then scales Slots & Unit Tiers!
  ecoTurtle: {
    name: 'Eco Turtle',
    prep(engine, side) {
      const s = engine.sides[side];
      if (s.towers.length < 2) {
        const def = getLaneDefense(engine, side);
        buildTowerSmart(engine, side, def.indexOf(Math.min(...def)), ['pulse', 'mortar', 'prism']);
      }
      if (s.towers.length < 3 && engine.round >= 2) {
        const def = getLaneDefense(engine, side);
        buildTowerSmart(engine, side, def.indexOf(Math.min(...def)), ['mortar', 'prism', 'pulse']);
      } else if (engine.round >= 2 && engine.round <= 4) {
        upgradeBestTower(engine, side);
      }

      if (engine.round >= 2) maybeUpgradeSlots(engine, side, 50);
      if (engine.round >= 3) maybeUpgradeUnit(engine, side, ['bulwark', 'breaker', 'striker'], 55);

      const maxSlots = engine.getHopperSlotInfo(side).maxSlots;
      const maxSend = engine.round <= 1 ? Math.min(2, maxSlots) : maxSlots;
      const reserve = engine.round <= 2 ? 20 : 35;
      const oppDef = getLaneDefense(engine, engine.getOpponent(side));
      const weakLane = oppDef.indexOf(Math.min(...oppDef));
      const types = ['bulwark', 'breaker', 'striker'];
      while (s.hopper.length < maxSend && s.energy - reserve >= UNITS.striker.cost) {
        const t = types[s.hopper.length % 3];
        const pick = s.energy >= UNITS[t].cost ? t : 'striker';
        const lane = engine.round >= 3 ? (Math.random() < 0.6 ? weakLane : s.hopper.length % 3) : s.hopper.length % 3;
        if (!engine.loadHopper(side, pick, lane)) break;
      }
    },
    battle(engine, side) {
      const s = engine.sides[side];
      const threat = getIncomingThreat(engine, side);
      const def = getLaneDefense(engine, side);
      const maxT = Math.max(...threat);
      if (maxT > 60) {
        const lane = threat.indexOf(maxT);
        if (def[lane] < 2) {
          if (buildTowerSmart(engine, side, lane, ['mortar', 'prism', 'pulse'])) return;
        }
      }
      if (s.towers.length >= 2 && s.energy >= 62) {
        upgradeBestTower(engine, side);
      }
    },
  },

  // 3. Balanced Hybrid: ~50/50 units and reactive/upgraded defense + steady slot/unit scaling
  balanced: {
    name: 'Balanced',
    prep(engine, side) {
      const s = engine.sides[side];
      if (s.towers.length < 1) {
        buildTowerSmart(engine, side, 1, ['pulse']);
      }
      if (engine.round >= 2) maybeUpgradeSlots(engine, side, 55);
      if (engine.round >= 3) maybeUpgradeUnit(engine, side, ['striker', 'breaker', 'bulwark'], 75);

      const maxSlots = engine.getHopperSlotInfo(side).maxSlots;
      const reserve = Math.min(55, s.energy * 0.38);
      const types = ['striker', 'breaker', 'bulwark'];
      const oppDef = getLaneDefense(engine, engine.getOpponent(side));
      const weakLane = oppDef.indexOf(Math.min(...oppDef));
      while (s.hopper.length < maxSlots && s.energy - reserve >= UNITS.striker.cost) {
        const pick = types[Math.floor(Math.random() * 3)];
        const unit = s.energy >= UNITS[pick].cost ? pick : 'striker';
        const lane = Math.random() < 0.6 ? weakLane : Math.floor(Math.random() * 3);
        if (!engine.loadHopper(side, unit, lane)) break;
      }
    },
    battle(engine, side) {
      const s = engine.sides[side];
      const threat = getIncomingThreat(engine, side);
      const def = getLaneDefense(engine, side);
      let urgent = -1;
      let worst = 0;
      for (let l = 0; l < 3; l++) {
        if (threat[l] > 60) {
          const r = threat[l] / (def[l] + 0.5);
          if (r > worst) { worst = r; urgent = l; }
        }
      }
      if (urgent !== -1) {
        if (def[urgent] >= 1 && Math.random() < 0.45 && upgradeBestTower(engine, side, urgent)) return;
        buildTowerSmart(engine, side, urgent, ['mortar', 'pulse', 'prism']);
      } else if (s.energy >= 80) {
        upgradeBestTower(engine, side);
      }
    },
  },

  // 4. 3-Path Split Push: spreads across North, Center, South + upgrades Slots aggressively to flood all 3 lanes!
  splitPush: {
    name: '3-Path Split',
    prep(engine, side) {
      const s = engine.sides[side];
      if (s.towers.length < 1 && engine.round === 1) {
        buildTowerSmart(engine, side, 1, ['pulse']);
      }
      if (engine.round >= 2) maybeUpgradeSlots(engine, side, 45);
      if (engine.round >= 3) maybeUpgradeUnit(engine, side, ['striker', 'breaker', 'bulwark'], 70);

      const maxSlots = engine.getHopperSlotInfo(side).maxSlots;
      const reserve = 35;
      const triad = ['striker', 'breaker', 'bulwark'];
      let idx = 0;
      while (s.hopper.length < maxSlots && s.energy - reserve >= UNITS.striker.cost) {
        const want = triad[idx % 3];
        const unit = s.energy >= UNITS[want].cost ? want : 'striker';
        const lane = idx % 3;
        if (!engine.loadHopper(side, unit, lane)) break;
        idx++;
      }
    },
    battle(engine, side) {
      const s = engine.sides[side];
      const threat = getIncomingThreat(engine, side);
      const def = getLaneDefense(engine, side);
      const maxT = Math.max(...threat);
      if (maxT > 65) {
        const lane = threat.indexOf(maxT);
        if (def[lane] < 2) {
          buildTowerSmart(engine, side, lane, ['pulse', 'mortar', 'prism']);
        } else {
          upgradeBestTower(engine, side, lane);
        }
      } else if (s.energy >= 80) {
        upgradeBestTower(engine, side);
      }
    },
  },

  // 5. Heavy Siege: Bulwark + Breaker armor/EMP pushes + specializes in Bulwark/Breaker tiers!
  heavySiege: {
    name: 'Heavy Siege',
    prep(engine, side) {
      const s = engine.sides[side];
      if (engine.round >= 2) maybeUpgradeSlots(engine, side, 60);
      if (engine.round >= 2) maybeUpgradeUnit(engine, side, ['bulwark', 'breaker'], 65);

      const maxSlots = engine.getHopperSlotInfo(side).maxSlots;
      const oppDef = getLaneDefense(engine, engine.getOpponent(side));
      const weakLane = oppDef.indexOf(Math.min(...oppDef));
      const reserve = 42;
      while (s.hopper.length < maxSlots && s.energy - reserve >= UNITS.breaker.cost) {
        const want = s.hopper.length % 2 === 0 ? 'bulwark' : 'breaker';
        const unit = s.energy >= UNITS[want].cost ? want : 'breaker';
        const lane = Math.random() < 0.7 ? weakLane : (weakLane + 1) % 3;
        if (!engine.loadHopper(side, unit, lane)) break;
      }
    },
    battle(engine, side) {
      const threat = getIncomingThreat(engine, side);
      const maxT = Math.max(...threat);
      if (maxT > 65) {
        const lane = threat.indexOf(maxT);
        if (!buildTowerSmart(engine, side, lane, ['prism', 'mortar', 'pulse'])) {
          upgradeBestTower(engine, side, lane);
        }
      }
    },
  },

  // 6. Reactive Counter: reads opponent's last round RPS mix, upgrades its counter unit tier, saves for live towers
  reactiveCounter: {
    name: 'Reactive Counter',
    prep(engine, side) {
      const s = engine.sides[side];
      const opp = engine.sides[engine.getOpponent(side)];
      const oppCounts = opp.lastRoundUnitCounts;
      const oppDef = getLaneDefense(engine, engine.getOpponent(side));
      const weakLane = oppDef.indexOf(Math.min(...oppDef));

      let preferred = 'breaker';
      const maxC = Math.max(oppCounts.striker, oppCounts.breaker, oppCounts.bulwark);
      if (maxC > 0) {
        if (oppCounts.striker === maxC) preferred = 'bulwark';
        else if (oppCounts.breaker === maxC) preferred = 'striker';
        else preferred = 'breaker';
      }

      if (engine.round >= 2) maybeUpgradeSlots(engine, side, 60);
      if (engine.round >= 3) maybeUpgradeUnit(engine, side, [preferred, 'breaker', 'striker'], 70);

      const maxSlots = engine.getHopperSlotInfo(side).maxSlots;
      const reserve = 48;
      while (s.hopper.length < maxSlots && s.energy - reserve >= UNITS.striker.cost) {
        const want = Math.random() < 0.7 ? preferred : ['striker', 'breaker', 'bulwark'][Math.floor(Math.random() * 3)];
        const unit = s.energy >= UNITS[want].cost ? want : 'striker';
        const lane = Math.random() < 0.6 ? weakLane : Math.floor(Math.random() * 3);
        if (!engine.loadHopper(side, unit, lane)) break;
      }
    },
    battle(engine, side) {
      const s = engine.sides[side];
      const threat = getIncomingThreat(engine, side);
      const def = getLaneDefense(engine, side);
      let urgent = -1;
      let worst = 0;
      for (let l = 0; l < 3; l++) {
        if (threat[l] > 50) {
          const r = threat[l] / (def[l] + 0.5);
          if (r > worst) { worst = r; urgent = l; }
        }
      }
      if (urgent !== -1) {
        const laneUnits = engine.units.filter((u) => u.owner !== side && u.lane === urgent);
        const hasArmor = laneUnits.some((u) => u.type === 'bulwark');
        const order = hasArmor ? ['prism', 'mortar', 'pulse'] : laneUnits.length >= 2 ? ['mortar', 'pulse', 'prism'] : ['pulse', 'prism', 'mortar'];
        if (!buildTowerSmart(engine, side, urgent, order)) {
          upgradeBestTower(engine, side, urgent);
        }
      } else if (s.energy >= 75) {
        upgradeBestTower(engine, side);
      }
    },
  },
};

function runMatch(playerStyleId, opponentStyleId = 'builtin_ai', difficulty = 'normal') {
  const engine = new GameEngine(difficulty);
  const pStyle = PLAYSTYLES[playerStyleId];
  const oStyle = opponentStyleId === 'builtin_ai' ? null : PLAYSTYLES[opponentStyleId];

  // If PvP playstyle simulation, disable built-in AI routines
  if (oStyle) {
    engine.aiPrepareRoundHopper = () => { engine.aiPreparedRound = engine.round; };
    engine.updateAIPrepDefense = () => {};
    engine.updateAIBattleDefense = () => {};
    // Reset clean for round 1
    engine.sides.ai.hopper = [];
    engine.sides.ai.energy = GAME_CONFIG.startingEnergy;
  }

  let preparedRound = 0;
  let battleTickPlayer = 0;
  let battleTickOpp = 0;
  const dt = 0.05;
  const maxSteps = 20 * 60 * 6; // up to 6 min game time safety cap

  for (let step = 0; step < maxSteps && !engine.winner && engine.round <= 18; step++) {
    if (engine.phase === 'prep' && preparedRound !== engine.round) {
      preparedRound = engine.round;
      pStyle.prep(engine, 'player');
      if (oStyle) oStyle.prep(engine, 'ai');
      engine.startBattleRound();
    }

    if (engine.phase === 'battle') {
      battleTickPlayer -= dt;
      if (battleTickPlayer <= 0) {
        battleTickPlayer = 1.1;
        pStyle.battle(engine, 'player');
      }
      if (oStyle) {
        battleTickOpp -= dt;
        if (battleTickOpp <= 0) {
          battleTickOpp = 1.1;
          oStyle.battle(engine, 'ai');
        }
      }
    }

    engine.step(dt);
  }

  // Tiebreaker if safety cap hit
  let winner = engine.winner;
  if (!winner) {
    if (engine.sides.player.hp > engine.sides.ai.hp) winner = 'player';
    else if (engine.sides.ai.hp > engine.sides.player.hp) winner = 'ai';
    else winner = 'draw';
  }

  return {
    winner,
    rounds: engine.round,
    time: engine.time,
    playerHp: engine.sides.player.hp,
    aiHp: engine.sides.ai.hp,
    playerTowers: engine.sides.player.towers.length,
    aiTowers: engine.sides.ai.towers.length,
    playerClashes: engine.sides.player.clashWins,
    aiClashes: engine.sides.ai.clashWins,
  };
}

const styleIds = Object.keys(PLAYSTYLES);
const TRIALS_VS_AI = 100;
const TRIALS_PVP = 20; // 5 opponents * 20 = 100 PvP games per style!

console.log('=== 1. PLAYSTYLES vs BUILT-IN NORMAL AI (' + TRIALS_VS_AI + ' matches each) ===');
let aiSumWinRate = 0;
for (const id of styleIds) {
  let wins = 0;
  let totalRounds = 0;
  let draws = 0;
  for (let i = 0; i < TRIALS_VS_AI; i++) {
    const res = runMatch(id, 'builtin_ai', 'normal');
    if (res.winner === 'player') wins++;
    else if (res.winner === 'draw') draws++;
    totalRounds += res.rounds;
  }
  const wr = (wins / TRIALS_VS_AI) * 100;
  aiSumWinRate += wr;
  console.log(
    `${PLAYSTYLES[id].name.padEnd(18)} | WinRate: ${wr.toFixed(1).padStart(5)}% (${wins}/${TRIALS_VS_AI}, ${draws}d) | Avg Rounds: ${(totalRounds / TRIALS_VS_AI).toFixed(1)}`
  );
}
console.log(`Overall Avg vs Normal AI: ${(aiSumWinRate / styleIds.length).toFixed(1)}%\n`);

console.log('=== 2. ROUND-ROBIN PLAYSTYLE vs PLAYSTYLE (' + TRIALS_PVP + ' matches per pair) ===');
const totals = {};
const matrix = {};
for (const a of styleIds) {
  totals[a] = { wins: 0, games: 0, rounds: 0 };
  matrix[a] = {};
}

for (let i = 0; i < styleIds.length; i++) {
  for (let j = i + 1; j < styleIds.length; j++) {
    const a = styleIds[i];
    const b = styleIds[j];
    let aWins = 0;
    let bWins = 0;
    for (let k = 0; k < TRIALS_PVP; k++) {
      // Alternate sides to eliminate any side bias
      const swap = k % 2 === 1;
      const res = swap ? runMatch(b, a) : runMatch(a, b);
      const aWon = swap ? res.winner === 'ai' : res.winner === 'player';
      const bWon = swap ? res.winner === 'player' : res.winner === 'ai';
      if (aWon) aWins++;
      if (bWon) bWins++;
      totals[a].games++;
      totals[b].games++;
      totals[a].rounds += res.rounds;
      totals[b].rounds += res.rounds;
    }
    totals[a].wins += aWins;
    totals[b].wins += bWins;
    matrix[a][b] = `${Math.round((aWins / TRIALS_PVP) * 100)}%`;
    matrix[b][a] = `${Math.round((bWins / TRIALS_PVP) * 100)}%`;
  }
}

for (const id of styleIds) {
  const wr = (totals[id].wins / totals[id].games) * 100;
  const avgR = totals[id].rounds / totals[id].games;
  const vsStr = styleIds
    .filter((o) => o !== id)
    .map((o) => `${o.slice(0, 4)}:${matrix[id][o]}`)
    .join(' ');
  console.log(
    `${PLAYSTYLES[id].name.padEnd(18)} | Overall: ${wr.toFixed(1).padStart(5)}% | AvgR: ${avgR.toFixed(1).padStart(4)} | ${vsStr}`
  );
}
