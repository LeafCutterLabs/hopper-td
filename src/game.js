import {
  BOARD_W,
  BRIDGE_W,
  CORE_LOCAL,
  DIFFICULTIES,
  GAME_CONFIG,
  PADS_LOCAL,
  PATHS_LOCAL,
  TOWERS,
  UNITS,
  evaluateHopperSynergies,
} from './config.js';
import { sfx } from './audio.js';

let nextId = 1;
const uid = () => nextId++;

export function localToWorld(side, x, y) {
  if (side === 'player') {
    return { x, y };
  }
  return {
    x: BOARD_W + BRIDGE_W + (BOARD_W - x),
    y,
  };
}

export function worldToLocal(side, wx, wy) {
  if (side === 'player') {
    return { x: wx, y: wy };
  }
  return {
    x: BOARD_W - (wx - (BOARD_W + BRIDGE_W)),
    y: wy,
  };
}

function buildWorldPaths(side) {
  return PATHS_LOCAL.map((path) => {
    const pts = path.points.map((p) => localToWorld(side, p.x, p.y));
    const segments = [];
    let totalLen = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dy = pts[i + 1].y - pts[i].y;
      const len = Math.hypot(dx, dy);
      segments.push({ ax: pts[i].x, ay: pts[i].y, bx: pts[i + 1].x, by: pts[i + 1].y, len, startDist: totalLen });
      totalLen += len;
    }
    return { ...path, worldPoints: pts, segments, totalLen };
  });
}

function samplePath(pathObj, dist) {
  const clamped = Math.max(0, Math.min(dist, pathObj.totalLen));
  for (let i = 0; i < pathObj.segments.length; i++) {
    const seg = pathObj.segments[i];
    if (clamped <= seg.startDist + seg.len || i === pathObj.segments.length - 1) {
      const t = seg.len > 0 ? (clamped - seg.startDist) / seg.len : 0;
      return {
        x: seg.ax + (seg.bx - seg.ax) * t,
        y: seg.ay + (seg.by - seg.ay) * t,
        angle: Math.atan2(seg.by - seg.ay, seg.bx - seg.ax),
      };
    }
  }
  const last = pathObj.worldPoints[pathObj.worldPoints.length - 1];
  return { x: last.x, y: last.y, angle: 0 };
}

function createSideState(side) {
  const paths = buildWorldPaths(side);
  const pads = PADS_LOCAL.map((p) => {
    const pos = localToWorld(side, p.x, p.y);
    return { ...p, wx: pos.x, wy: pos.y, towerId: null };
  });
  const corePos = localToWorld(side, CORE_LOCAL.x, CORE_LOCAL.y);

  return {
    side,
    hp: GAME_CONFIG.startingHP,
    maxHp: GAME_CONFIG.startingHP,
    energy: GAME_CONFIG.startingEnergy,
    sendIncomeBonus: 0, // accumulated passive income bonus from sending units
    totalEarned: GAME_CONFIG.startingEnergy,
    kills: 0,
    sentCount: 0,
    core: { x: corePos.x, y: corePos.y, radius: CORE_LOCAL.radius, hitFlash: 0 },
    paths,
    pads,
    towers: [],
    units: [], // enemy units marching ON this board toward this side's core
    hopper: [], // units queued by THIS side to launch at opponent
    hopperTimer: GAME_CONFIG.hopperAutoReleaseSec,
    launchingQueue: [], // units currently streaming out into opponent's board
    launchCooldown: 0,
    genPopTimer: 0,
  };
}

export class GameEngine {
  constructor(difficultyId = 'normal') {
    this.difficultyId = difficultyId;
    this.reset(difficultyId);
  }

  reset(difficultyId = this.difficultyId) {
    this.difficultyId = difficultyId;
    this.difficulty = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
    this.time = 0;
    this.speed = 1;
    this.paused = false;
    this.winner = null; // 'player' | 'ai' | null

    this.sides = {
      player: createSideState('player'),
      ai: createSideState('ai'),
    };

    this.projectiles = [];
    this.beams = [];
    this.explosions = [];
    this.particles = [];
    this.floatTexts = [];
    this.bridgeBolts = []; // visual capsules flying across central bridge when hoppers launch

    // Player UI interaction state
    this.selectedBuildTower = 'pulse'; // 'pulse' | 'mortar' | 'prism' | null
    this.selectedTowerId = null;
    this.selectedTargetLane = 1; // 0 (Top), 1 (Mid), 2 (Bot)
    this.hoverPadId = null;

    // AI brain timer
    this.aiTimer = 1.6;
    this.aiWaveCount = 0;
    this.screenShake = 0;
  }

  getOpponent(side) {
    return side === 'player' ? 'ai' : 'player';
  }

  getTowerStats(tower) {
    const def = TOWERS[tower.type];
    const lvl = def.levels[tower.level - 1];
    return {
      def,
      levelData: lvl,
      nextLevelData: def.levels[tower.level] || null,
      damage: Math.round(def.damage * lvl.dmgMult),
      fireRate: def.fireRate * lvl.rateMult,
      range: def.range + lvl.rangeAdd,
      genPerSec: lvl.genPerSec,
      killBonus: lvl.killBonus,
    };
  }

  getIncomeBreakdown(side) {
    const s = this.sides[side];
    const base = GAME_CONFIG.basePassiveIncome;
    let towerGen = 0;
    for (const t of s.towers) {
      towerGen += this.getTowerStats(t).genPerSec;
    }
    const sendBonus = s.sendIncomeBonus;
    const rawTotal = base + towerGen + sendBonus;
    const mult = side === 'ai' ? this.difficulty.aiIncomeMult : 1.0;
    return {
      base,
      towerGen,
      sendBonus,
      total: rawTotal * mult,
    };
  }

  canPlaceTower(side, padId, towerType) {
    const s = this.sides[side];
    const pad = s.pads.find((p) => p.id === padId);
    const def = TOWERS[towerType];
    if (!pad || pad.towerId !== null || !def) return false;
    return s.energy >= def.cost;
  }

  placeTower(side, padId, towerType) {
    if (this.winner) return false;
    if (!this.canPlaceTower(side, padId, towerType)) return false;
    const s = this.sides[side];
    const pad = s.pads.find((p) => p.id === padId);
    const def = TOWERS[towerType];
    s.energy -= def.cost;

    const tower = {
      id: uid(),
      side,
      padId: pad.id,
      type: towerType,
      level: 1,
      x: pad.wx,
      y: pad.wy,
      angle: side === 'player' ? 0 : Math.PI,
      cooldown: 0,
      recoil: 0,
      empTimer: 0,
      totalInvested: def.cost,
      kills: 0,
      genAccum: 0,
      genPulse: 0,
    };
    pad.towerId = tower.id;
    s.towers.push(tower);

    this.spawnParticles(tower.x, tower.y, def.color, 10, 80);
    if (side === 'player') {
      this.selectedTowerId = tower.id;
      sfx.placeTower();
    }
    return true;
  }

  upgradeTower(side, towerId) {
    if (this.winner) return false;
    const s = this.sides[side];
    const tower = s.towers.find((t) => t.id === towerId);
    if (!tower) return false;
    const stats = this.getTowerStats(tower);
    if (!stats.nextLevelData) return false;
    const cost = stats.nextLevelData.upgradeCost;
    if (s.energy < cost) return false;

    s.energy -= cost;
    tower.level += 1;
    tower.totalInvested += cost;
    tower.genPulse = 1;

    this.spawnParticles(tower.x, tower.y, stats.def.accent, 16, 110);
    this.addFloatText(tower.x, tower.y - 18, `LV ${tower.level} +⚡`, '#fde047');
    if (side === 'player') sfx.upgradeTower();
    return true;
  }

  sellTower(side, towerId) {
    if (this.winner) return false;
    const s = this.sides[side];
    const idx = s.towers.findIndex((t) => t.id === towerId);
    if (idx === -1) return false;
    const tower = s.towers[idx];
    const refund = Math.round(tower.totalInvested * GAME_CONFIG.sellRefundRatio);
    s.energy += refund;

    const pad = s.pads.find((p) => p.id === tower.padId);
    if (pad) pad.towerId = null;
    s.towers.splice(idx, 1);

    if (side === 'player' && this.selectedTowerId === towerId) {
      this.selectedTowerId = null;
    }
    this.addFloatText(tower.x, tower.y - 12, `+${refund}⚡`, '#86efac');
    this.spawnParticles(tower.x, tower.y, '#94a3b8', 10, 70);
    return true;
  }

  loadHopper(side, unitId, lane) {
    if (this.winner) return false;
    const s = this.sides[side];
    const def = UNITS[unitId];
    if (!def) return false;
    if (s.hopper.length >= GAME_CONFIG.hopperMaxSlots) return false;
    if (s.energy < def.cost) return false;

    s.energy -= def.cost;
    s.hopper.push({
      id: uid(),
      unitId,
      lane: Math.max(0, Math.min(2, lane)),
      cost: def.cost,
    });
    if (side === 'player') sfx.loadHopper();
    return true;
  }

  removeHopperSlot(side, slotIndex) {
    if (this.winner) return false;
    const s = this.sides[side];
    if (slotIndex < 0 || slotIndex >= s.hopper.length) return false;
    const [removed] = s.hopper.splice(slotIndex, 1);
    s.energy += removed.cost; // Full refund before launch
    return true;
  }

  launchHopper(side) {
    if (this.winner) return false;
    const s = this.sides[side];
    if (s.hopper.length === 0) return false;

    const synergies = evaluateHopperSynergies(s.hopper);
    let speedMult = 1.0;
    let hpMult = 1.0;
    for (const syn of synergies) {
      speedMult *= syn.speedMult;
      hpMult *= syn.hpMult;
    }

    for (const item of s.hopper) {
      const def = UNITS[item.unitId];
      s.sendIncomeBonus += def.incomeBonus;
      s.sentCount += 1;
      s.launchingQueue.push({
        unitId: item.unitId,
        lane: item.lane,
        speedMult,
        hpMult,
        hasSynergy: synergies.length > 0,
      });
    }

    const waveSynergyText = synergies.length > 0 ? synergies.map((b) => b.name).join(' + ') : null;
    if (waveSynergyText) {
      const midY = 230;
      const fx = side === 'player' ? BOARD_W + 18 : BOARD_W + BRIDGE_W - 18;
      this.addFloatText(fx, midY - 24, waveSynergyText, side === 'player' ? '#38bdf8' : '#fb7185', 1.5);
    }

    s.hopper = [];
    s.hopperTimer = GAME_CONFIG.hopperAutoReleaseSec;
    if (side === 'player') sfx.launchHopper();
    return true;
  }

  spawnUnitOnOpponent(attackerSide, launchItem) {
    const defenderSide = this.getOpponent(attackerSide);
    const defender = this.sides[defenderSide];
    const def = UNITS[launchItem.unitId];
    const pathObj = defender.paths[launchItem.lane];
    const startPos = samplePath(pathObj, 0);

    const maxHp = Math.round(def.hp * launchItem.hpMult);
    const unit = {
      id: uid(),
      owner: attackerSide,
      targetSide: defenderSide,
      type: def.id,
      lane: launchItem.lane,
      dist: 0,
      x: startPos.x,
      y: startPos.y,
      angle: startPos.angle,
      hp: maxHp,
      maxHp,
      speed: def.speed * launchItem.speedMult,
      armor: def.armor,
      bounty: def.bounty,
      coreDamage: def.coreDamage,
      radius: def.radius,
      slowTimer: 0,
      slowFactor: 1,
      hitFlash: 0,
      empCooldown: def.empInterval ? 1.4 : 0,
      hasSynergy: launchItem.hasSynergy,
    };
    defender.units.push(unit);

    // Visual launch bolt crossing the central bridge
    const fromX = attackerSide === 'player' ? BOARD_W - 8 : BOARD_W + BRIDGE_W + 8;
    const toX = startPos.x;
    this.bridgeBolts.push({
      fromX,
      toX,
      y: startPos.y,
      t: 0,
      duration: 0.24,
      color: attackerSide === 'player' ? '#38bdf8' : '#fb7185',
    });
  }

  step(dtRaw) {
    if (this.paused || this.winner) return;
    const dt = Math.min(dtRaw, 0.05) * this.speed;
    this.time += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 16);

    // 1. Income & Hopper Timers for both sides
    for (const side of ['player', 'ai']) {
      const s = this.sides[side];
      const inc = this.getIncomeBreakdown(side);
      const earned = inc.total * dt;
      s.energy += earned;
      s.totalEarned += earned;

      // Tower generator floating feedback (periodic visual pulse)
      for (const tower of s.towers) {
        const stats = this.getTowerStats(tower);
        tower.genAccum += stats.genPerSec * dt;
        tower.genPulse = Math.max(0, tower.genPulse - dt * 2.2);
        tower.recoil = Math.max(0, tower.recoil - dt * 6);
        tower.empTimer = Math.max(0, tower.empTimer - dt);

        if (tower.level >= 2 && tower.genAccum >= (tower.level === 3 ? 12 : 8)) {
          const popVal = Math.floor(tower.genAccum);
          tower.genAccum -= popVal;
          tower.genPulse = 1;
          if (side === 'player') {
            this.addFloatText(tower.x, tower.y - 16, `+${popVal}⚡`, '#fde047', 0.9);
          }
        }
      }

      // Hopper auto-release countdown
      s.hopperTimer -= dt;
      if (s.hopperTimer <= 0) {
        if (s.hopper.length > 0) {
          this.launchHopper(side);
        } else {
          s.hopperTimer = GAME_CONFIG.hopperAutoReleaseSec;
        }
      }

      // Stream queued launching units onto opponent's lanes
      if (s.launchingQueue.length > 0) {
        s.launchCooldown -= dt;
        if (s.launchCooldown <= 0) {
          const nextItem = s.launchingQueue.shift();
          this.spawnUnitOnOpponent(side, nextItem);
          s.launchCooldown = GAME_CONFIG.hopperSpawnIntervalSec;
        }
      }

      s.core.hitFlash = Math.max(0, s.core.hitFlash - dt * 3);
    }

    // 2. AI Brain
    this.updateAI(dt);

    // 3. Move units & Disruptor EMP pulses
    for (const side of ['player', 'ai']) {
      const board = this.sides[side];
      for (let i = board.units.length - 1; i >= 0; i--) {
        const u = board.units[i];
        u.hitFlash = Math.max(0, u.hitFlash - dt * 6);
        if (u.slowTimer > 0) {
          u.slowTimer -= dt;
          if (u.slowTimer <= 0) u.slowFactor = 1;
        }

        // Disruptor EMP pulse slows nearby defending towers
        const def = UNITS[u.type];
        if (def.empRadius) {
          u.empCooldown -= dt;
          if (u.empCooldown <= 0) {
            u.empCooldown = def.empInterval;
            this.explosions.push({
              x: u.x,
              y: u.y,
              radius: 10,
              maxRadius: def.empRadius,
              color: '#e879f9',
              alpha: 0.75,
            });
            for (const t of board.towers) {
              if (Math.hypot(t.x - u.x, t.y - u.y) <= def.empRadius) {
                t.empTimer = Math.max(t.empTimer, def.empDuration);
              }
            }
          }
        }

        const pathObj = board.paths[u.lane];
        u.dist += u.speed * u.slowFactor * dt;
        const sample = samplePath(pathObj, u.dist);
        u.x = sample.x;
        u.y = sample.y;
        u.angle = sample.angle;

        // Reached Core?
        if (u.dist >= pathObj.totalLen - 16) {
          board.hp = Math.max(0, board.hp - u.coreDamage);
          board.core.hitFlash = 1;
          this.screenShake = side === 'player' ? 7 : 4;
          this.spawnParticles(board.core.x, board.core.y, '#f43f5e', 18, 130);
          this.addFloatText(board.core.x, board.core.y - 26, `-${u.coreDamage} HP`, '#fb7185', 1.2);
          sfx.coreHit(side === 'player');
          board.units.splice(i, 1);

          if (board.hp <= 0 && !this.winner) {
            this.winner = this.getOpponent(side);
            sfx.gameOver(this.winner === 'player');
          }
        }
      }
    }

    // 4. Tower Targeting & Firing
    for (const side of ['player', 'ai']) {
      const board = this.sides[side];
      for (const tower of board.towers) {
        const stats = this.getTowerStats(tower);
        const empMult = tower.empTimer > 0 ? 0.65 : 1.0;
        tower.cooldown -= dt * empMult;

        if (tower.cooldown > 0) continue;

        // Target furthest unit along its path within range
        let bestTarget = null;
        let bestProgress = -1;
        for (const u of board.units) {
          const d = Math.hypot(u.x - tower.x, u.y - tower.y);
          if (d <= stats.range) {
            const pathLen = board.paths[u.lane].totalLen;
            const progress = u.dist / pathLen;
            if (progress > bestProgress) {
              bestProgress = progress;
              bestTarget = u;
            }
          }
        }

        if (!bestTarget) continue;

        tower.angle = Math.atan2(bestTarget.y - tower.y, bestTarget.x - tower.x);
        tower.cooldown = 1 / stats.fireRate;
        tower.recoil = 1;

        if (tower.type === 'prism') {
          // Instant beam with slow + armor pierce
          this.applyDamage(board, tower, bestTarget, stats.damage, stats.def.armorPierce);
          if (bestTarget.hp > 0) {
            bestTarget.slowFactor = Math.min(bestTarget.slowFactor, 1 - stats.def.slow);
            bestTarget.slowTimer = Math.max(bestTarget.slowTimer, stats.def.slowDuration);
          }
          this.beams.push({
            x1: tower.x,
            y1: tower.y,
            x2: bestTarget.x,
            y2: bestTarget.y,
            color: stats.def.color,
            alpha: 1,
          });
          if (side === 'player') sfx.shootPrism();
        } else {
          // Projectile (pulse or mortar)
          this.projectiles.push({
            id: uid(),
            side,
            towerId: tower.id,
            type: tower.type,
            x: tower.x + Math.cos(tower.angle) * 12,
            y: tower.y + Math.sin(tower.angle) * 12,
            targetId: bestTarget.id,
            tx: bestTarget.x,
            ty: bestTarget.y,
            speed: stats.def.projectileSpeed,
            damage: stats.damage,
            splash: stats.def.splash,
            armorPierce: stats.def.armorPierce,
            color: stats.def.color,
          });
          if (side === 'player') {
            if (tower.type === 'pulse') sfx.shootPulse();
            else sfx.shootMortar();
          }
        }
      }
    }

    // 5. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const board = this.sides[p.side];
      const target = board.units.find((u) => u.id === p.targetId);
      if (target) {
        p.tx = target.x;
        p.ty = target.y;
      }

      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = p.speed * dt;

      if (dist <= stepDist + 6) {
        const tower = board.towers.find((t) => t.id === p.towerId);
        if (p.splash > 0) {
          this.explosions.push({
            x: p.tx,
            y: p.ty,
            radius: 6,
            maxRadius: p.splash,
            color: p.color,
            alpha: 0.9,
          });
          this.spawnParticles(p.tx, p.ty, p.color, 10, 95);
          for (let j = board.units.length - 1; j >= 0; j--) {
            const u = board.units[j];
            if (Math.hypot(u.x - p.tx, u.y - p.ty) <= p.splash + u.radius) {
              this.applyDamage(board, tower, u, p.damage, p.armorPierce);
            }
          }
        } else if (target) {
          this.applyDamage(board, tower, target, p.damage, p.armorPierce);
          this.spawnParticles(p.tx, p.ty, p.color, 4, 50);
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * stepDist;
        p.y += (dy / dist) * stepDist;
      }
    }

    // 6. Visual Effects Cleanup
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].alpha -= dt * 4.5;
      if (this.beams[i].alpha <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.radius += (e.maxRadius - e.radius) * Math.min(1, dt * 12);
      e.alpha -= dt * 3.1;
      if (e.alpha <= 0) this.explosions.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.y -= 26 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }

    for (let i = this.bridgeBolts.length - 1; i >= 0; i--) {
      const b = this.bridgeBolts[i];
      b.t += dt / b.duration;
      if (b.t >= 1) this.bridgeBolts.splice(i, 1);
    }
  }

  applyDamage(board, tower, unit, rawDamage, armorPierce = 0) {
    if (unit.hp <= 0) return;
    const effectiveArmor = unit.armor * (1 - armorPierce);
    const dmg = Math.max(2, rawDamage * (1 - effectiveArmor));
    unit.hp -= dmg;
    unit.hitFlash = 1;

    if (unit.hp <= 0) {
      const idx = board.units.indexOf(unit);
      if (idx !== -1) board.units.splice(idx, 1);

      let salvageMult = 1.0;
      if (tower) {
        tower.kills += 1;
        salvageMult += this.getTowerStats(tower).killBonus;
      }
      const reward = Math.round(unit.bounty * salvageMult);
      board.energy += reward;
      board.totalEarned += reward;
      board.kills += 1;

      const uDef = UNITS[unit.type];
      this.spawnParticles(unit.x, unit.y, uDef.color, 12, 100);
      if (board.side === 'player') {
        this.addFloatText(unit.x, unit.y - 10, `+${reward}⚡`, '#4ade80', 0.85);
        sfx.unitKill();
      }
    }
  }

  spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        size: 2 + Math.random() * 2.5,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
      });
    }
  }

  addFloatText(x, y, text, color, life = 1.0) {
    this.floatTexts.push({ x, y, text, color, life, maxLife: life });
  }

  // Reactive AI opponent: defends weak lanes, upgrades towers for eco, and loads hopper combos
  updateAI(dt) {
    this.aiTimer -= dt;
    if (this.aiTimer > 0) return;
    this.aiTimer = this.difficulty.aiThinkInterval * (0.85 + Math.random() * 0.3);

    const ai = this.sides.ai;
    const player = this.sides.player;

    // Evaluate lane defense coverage on AI board
    const aiLanePower = [0, 0, 0];
    for (const t of ai.towers) {
      const pad = ai.pads.find((p) => p.id === t.padId);
      if (pad) {
        for (const l of pad.lanes) aiLanePower[l] += t.level * 1.2;
      }
    }

    // Evaluate incoming threats per lane on AI board
    const incomingThreat = [0, 0, 0];
    for (const u of ai.units) {
      incomingThreat[u.lane] += u.hp;
    }

    // Priority 1: Emergency defense if a lane has active units and weak defense
    let urgentLane = -1;
    let highestDanger = 0;
    for (let l = 0; l < 3; l++) {
      const danger = incomingThreat[l] / (aiLanePower[l] + 0.6);
      if (incomingThreat[l] > 50 && danger > highestDanger) {
        highestDanger = danger;
        urgentLane = l;
      }
    }

    const wantDefense =
      urgentLane !== -1 ||
      ai.towers.length < 3 ||
      (ai.towers.length < 8 && Math.random() > this.difficulty.aiAggression);

    if (wantDefense) {
      // Decide whether to upgrade an existing tower (boosts eco + defense) or build new
      const upgradeable = ai.towers.filter((t) => t.level < 3);
      const shouldUpgrade =
        ai.towers.length >= 3 &&
        upgradeable.length > 0 &&
        Math.random() < this.difficulty.aiMaxUpgradeChance;

      if (shouldUpgrade) {
        // Prefer upgrading cross-lane towers first
        upgradeable.sort((a, b) => {
          const pa = ai.pads.find((p) => p.id === a.padId);
          const pb = ai.pads.find((p) => p.id === b.padId);
          return (pb?.lanes.length || 1) - (pa?.lanes.length || 1);
        });
        const pick = upgradeable[0];
        if (this.upgradeTower('ai', pick.id)) return;
      }

      // Build on an open pad covering the most needed lane
      const openPads = ai.pads.filter((p) => p.towerId === null);
      if (openPads.length > 0) {
        const targetLane =
          urgentLane !== -1
            ? urgentLane
            : aiLanePower.indexOf(Math.min(...aiLanePower));

        const matching = openPads.filter((p) => p.lanes.includes(targetLane));
        const pool = matching.length > 0 ? matching : openPads;
        // Prefer cross-lane pads
        pool.sort((a, b) => b.lanes.length - a.lanes.length);
        const pad = pool[0];

        // Choose tower type smartly
        let towerType = 'pulse';
        const counts = { pulse: 0, mortar: 0, prism: 0 };
        for (const t of ai.towers) counts[t.type]++;
        if (counts.pulse >= 2 && counts.mortar === 0 && ai.energy >= TOWERS.mortar.cost) {
          towerType = 'mortar';
        } else if (counts.prism < counts.mortar && ai.energy >= TOWERS.prism.cost) {
          towerType = 'prism';
        } else if (ai.energy >= TOWERS.mortar.cost && Math.random() < 0.45) {
          towerType = Math.random() < 0.55 ? 'mortar' : 'prism';
        }

        if (this.placeTower('ai', pad.id, towerType)) return;
      }
    }

    // Priority 2: Load AI Hopper targeting Player's weakest lane!
    if (ai.hopper.length < GAME_CONFIG.hopperMaxSlots && ai.energy >= UNITS.scout.cost) {
      const playerLaneDefense = [0, 0, 0];
      for (const t of player.towers) {
        const pad = player.pads.find((p) => p.id === t.padId);
        if (pad) {
          for (const l of pad.lanes) playerLaneDefense[l] += t.level;
        }
      }
      // Pick weakest player lane (with slight randomness so it's not 100% predictable)
      const minDef = Math.min(...playerLaneDefense);
      const weakestLanes = [0, 1, 2].filter((l) => playerLaneDefense[l] <= minDef + 0.5);
      const attackLane = weakestLanes[Math.floor(Math.random() * weakestLanes.length)];

      // Build smart hopper combos: lead with tank if affordable, follow with scouts/disruptors
      let unitId = 'scout';
      if (ai.hopper.length === 0 && ai.energy >= UNITS.juggernaut.cost && this.time > 25 && Math.random() < 0.6) {
        unitId = 'juggernaut';
      } else if (ai.energy >= UNITS.disruptor.cost && this.time > 20 && Math.random() < 0.35) {
        unitId = 'disruptor';
      } else if (ai.energy >= UNITS.trooper.cost && Math.random() < 0.5) {
        unitId = 'trooper';
      }

      this.loadHopper('ai', unitId, attackLane);

      // Launch early if hopper is packed with 4+ units and synergy active
      if (ai.hopper.length >= 4 && Math.random() < 0.5) {
        this.launchHopper('ai');
      }
    }
  }
}
