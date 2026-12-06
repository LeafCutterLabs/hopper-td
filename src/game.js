import {
  CANVAS_W,
  CONNECTED_PATHS,
  CORES,
  DIFFICULTIES,
  GAME_CONFIG,
  HOPPER_SLOT_LEVELS,
  MID_X,
  PLAYER_PADS,
  TOWERS,
  UNIT_TIERS,
  UNITS,
  createRandomMapSeed,
  evaluateHopperSynergies,
  generateHexMap,
  getRpsMultiplier,
} from './config.js?v=25';
import { sfx } from './audio.js?v=25';

let nextId = 1;
const uid = () => nextId++;

function buildConnectedPaths(rawPaths = CONNECTED_PATHS) {
  return rawPaths.map((path) => {
    const pts = path.points;
    const segments = [];
    let totalLen = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dy = pts[i + 1].y - pts[i].y;
      const len = Math.hypot(dx, dy);
      segments.push({
        ax: pts[i].x,
        ay: pts[i].y,
        bx: pts[i + 1].x,
        by: pts[i + 1].y,
        len,
        startDist: totalLen,
      });
      totalLen += len;
    }
    return { ...path, segments, totalLen };
  });
}

function samplePath(pathObj, dist, reverse = false) {
  const clamped = Math.max(0, Math.min(dist, pathObj.totalLen));
  for (let i = 0; i < pathObj.segments.length; i++) {
    const seg = pathObj.segments[i];
    if (clamped <= seg.startDist + seg.len || i === pathObj.segments.length - 1) {
      const t = seg.len > 0 ? (clamped - seg.startDist) / seg.len : 0;
      const forwardAngle = Math.atan2(seg.by - seg.ay, seg.bx - seg.ax);
      return {
        x: seg.ax + (seg.bx - seg.ax) * t,
        y: seg.ay + (seg.by - seg.ay) * t,
        angle: reverse ? forwardAngle + Math.PI : forwardAngle,
      };
    }
  }
  const last = pathObj.points[pathObj.points.length - 1];
  return { x: last.x, y: last.y, angle: reverse ? Math.PI : 0 };
}

function createPadsForSide(side, playerPads = PLAYER_PADS) {
  return playerPads.map((p) => ({
    id: `${side}_${p.id}`,
    wx: side === 'player' ? p.x : CANVAS_W - p.x,
    wy: p.y,
    lanes: [...p.lanes],
    towerId: null,
  }));
}

function createSideState(side, playerPads = PLAYER_PADS) {
  return {
    side,
    hp: GAME_CONFIG.startingHP,
    maxHp: GAME_CONFIG.startingHP,
    energy: GAME_CONFIG.startingEnergy,
    sendIncomeBonus: 0,
    totalEarned: GAME_CONFIG.startingEnergy,
    kills: 0,
    clashWins: 0,
    sentCount: 0,
    core: { ...CORES[side], hitFlash: 0 },
    pads: createPadsForSide(side, playerPads),
    towers: [],
    slotLevel: 1, // Lv 1..5 -> 3, 5, 7, 9, 11 max units per wave!
    unitTiers: { striker: 1, breaker: 1, bulwark: 1 }, // Independent Tier I..IV per unit!
    hopper: [], // slots planned for current round (locked during battle!)
    deployQueue: [], // active units still waiting to step out of Core this round
    deployCooldown: 0,
    lastRoundUnitCounts: { striker: 0, breaker: 0, bulwark: 0 },
  };
}

export class GameEngine {
  constructor(difficultyId = 'normal') {
    this.difficultyId = difficultyId;
    this.mode = 'solo'; // 'solo' | 'pvp_host' | 'pvp_guest'
    this.localSide = 'player'; // 'player' for solo & host; 'ai' for guest
    this.mapSeed = 0;
    this.playerPads = PLAYER_PADS;
    this.paths = buildConnectedPaths(CONNECTED_PATHS);
    this.reset(difficultyId, 'solo');
  }

  applyMapSeed(seed) {
    const map = generateHexMap(seed);
    this.mapSeed = map.seed;
    this.paths = buildConnectedPaths(map.paths);
    this.playerPads = map.playerPads;
    if (this.sides) {
      this.sides.player.pads = createPadsForSide('player', this.playerPads);
      this.sides.ai.pads = createPadsForSide('ai', this.playerPads);
    }
  }

  reset(difficultyId = this.difficultyId, mode = this.mode, mapSeed = createRandomMapSeed()) {
    this.difficultyId = difficultyId;
    this.mode = mode;
    this.localSide = mode === 'pvp_guest' ? 'ai' : 'player';
    this.difficulty = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
    this.time = 0;
    this.speed = 1;
    this.paused = false;
    this.winner = null;

    // Generate a fresh random mirrored hex map once per game (persists across all waves!)
    const map = generateHexMap(mapSeed);
    this.mapSeed = map.seed;
    this.paths = buildConnectedPaths(map.paths);
    this.playerPads = map.playerPads;

    // Round/Wave state machine: 'prep' -> 'battle' -> 'intermission' -> 'prep'
    this.round = 1;
    this.phase = 'prep';
    this.phaseTimer = 0;
    this.waveElapsed = 0;
    this.lastSeqBeat = -1;
    this.ready = { player: false, ai: false };
    this.bannerText = 'WAVE 1';
    this.bannerTimer = 1.4;

    this.sides = {
      player: createSideState('player', this.playerPads),
      ai: createSideState('ai', this.playerPads),
    };

    // Shared active units array on the connected 3-path battlefield
    this.units = [];
    this.projectiles = [];
    this.beams = [];
    this.explosions = [];
    this.particles = [];
    this.floatTexts = [];
    this.clashFlashes = [];

    // Local UI interaction state
    this.selectedBuildTower = 'pulse';
    this.selectedTowerId = null;
    this.selectedPadId = null;
    this.selectedTargetLane = 1;
    this.hoverPadId = null;

    this.aiTimer = 0.8;
    this.aiPreparedRound = 0;
    this.screenShake = 0;

    // Only pre-load AI Hopper in Solo mode!
    if (this.mode === 'solo') {
      this.aiPrepareRoundHopper();
    }
  }

  isPvP() {
    return this.mode === 'pvp_host' || this.mode === 'pvp_guest';
  }

  toggleReady(side) {
    if (this.winner || this.phase !== 'prep') return false;
    if (this.mode === 'solo') {
      return this.startBattleRound();
    }
    this.ready[side] = !this.ready[side];
    if (this.ready.player && this.ready.ai) {
      this.startBattleRound();
    }
    return true;
  }

  getOpponent(side) {
    return side === 'player' ? 'ai' : 'player';
  }

  isHopperLocked() {
    return this.phase !== 'prep';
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
    const mult = !this.isPvP() && side === 'ai' ? this.difficulty.aiIncomeMult : 1.0;
    return {
      base,
      towerGen,
      sendBonus,
      total: rawTotal * mult,
    };
  }

  canPlaceTower(side, padId, towerType) {
    if (this.winner) return false;
    const s = this.sides[side];
    const pad = s.pads.find((p) => p.id === padId);
    const def = TOWERS[towerType];
    if (!pad || pad.towerId !== null || !def) return false;
    return s.energy >= def.cost;
  }

  placeTower(side, padId, towerType) {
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
      buildTimer: this.phase === 'battle' ? GAME_CONFIG.battleTowerBuildSec : 0,
      recoil: 0,
      empTimer: 0,
      totalInvested: def.cost,
      kills: 0,
      genAccum: 0,
      genPulse: 0,
    };
    pad.towerId = tower.id;
    s.towers.push(tower);

    if (side === this.localSide && this.selectedPadId === padId) {
      this.selectedPadId = null;
    }
    this.spawnParticles(tower.x, tower.y, def.color, 10, 80);
    if (side === this.localSide) {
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
    this.addFloatText(tower.x, tower.y - 18, `LV ${tower.level}`, '#fde047');
    if (side === this.localSide) sfx.upgradeTower();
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

    if (side === this.localSide && this.selectedTowerId === towerId) {
      this.selectedTowerId = null;
    }
    this.addFloatText(tower.x, tower.y - 12, `+${refund}`, '#86efac');
    this.spawnParticles(tower.x, tower.y, '#94a3b8', 10, 70);
    return true;
  }

  getHopperSlotInfo(side) {
    const s = this.sides[side];
    const lvl = s.slotLevel || 1;
    const current = HOPPER_SLOT_LEVELS[lvl - 1];
    const next = HOPPER_SLOT_LEVELS[lvl] || null;
    return { level: lvl, maxSlots: current.slots, current, next };
  }

  upgradeHopperSlots(side) {
    if (this.winner) return false;
    const s = this.sides[side];
    const info = this.getHopperSlotInfo(side);
    if (!info.next || s.energy < info.next.upgradeCost) return false;
    s.energy -= info.next.upgradeCost;
    s.slotLevel += 1;
    this.spawnParticles(s.core.x, s.core.y, '#38bdf8', 14, 100);
    this.addFloatText(
      s.core.x + (side === 'player' ? 54 : -54),
      s.core.y - 34,
      `SLOTS ${info.next.slots}!`,
      '#38bdf8',
      1.3
    );
    if (side === this.localSide) sfx.upgradeTower();
    return true;
  }

  getUnitTierInfo(side, unitId) {
    const s = this.sides[side];
    const lvl = s.unitTiers[unitId] || 1;
    const current = UNIT_TIERS[lvl - 1];
    const next = UNIT_TIERS[lvl] || null;
    return { level: lvl, current, next };
  }

  upgradeUnitTier(side, unitId) {
    if (this.winner) return false;
    const s = this.sides[side];
    const lvl = s.unitTiers[unitId] || 1;
    const next = UNIT_TIERS[lvl];
    const uDef = UNITS[unitId];
    if (!next || !uDef || s.energy < next.upgradeCost) return false;

    s.energy -= next.upgradeCost;
    s.unitTiers[unitId] = lvl + 1;
    this.spawnParticles(s.core.x, s.core.y, uDef.color, 16, 110);
    this.addFloatText(
      s.core.x + (side === 'player' ? 52 : -52),
      s.core.y - 34,
      `${uDef.rpsIcon} ${next.name}!`,
      uDef.color,
      1.3
    );
    if (side === this.localSide) sfx.upgradeTower();
    return true;
  }

  // Backward-compatible helper for simulators: upgrades the lowest-tier unit type
  getHopperTierInfo(side) {
    const s = this.sides[side];
    const ids = ['striker', 'breaker', 'bulwark'];
    ids.sort((a, b) => (s.unitTiers[a] || 1) - (s.unitTiers[b] || 1));
    return this.getUnitTierInfo(side, ids[0]);
  }

  upgradeHopperTier(side) {
    const s = this.sides[side];
    const ids = ['striker', 'breaker', 'bulwark'];
    ids.sort((a, b) => (s.unitTiers[a] || 1) - (s.unitTiers[b] || 1));
    return this.upgradeUnitTier(side, ids[0]);
  }

  // Hopper can ONLY be modified during Prep Phase!
  // Supports both explicit (lane, beat) sequencer placement AND auto-beat fallback.
  loadHopper(side, unitId, lane, beat = null) {
    if (this.winner || this.phase !== 'prep') return false;
    const s = this.sides[side];
    const def = UNITS[unitId];
    if (!def) return false;
    const clampedLane = Math.max(0, Math.min(2, lane));

    let targetBeat = beat;
    if (targetBeat === null || targetBeat === undefined) {
      // Pick first unoccupied beat on this lane
      for (let b = 0; b < GAME_CONFIG.hopperBeats; b++) {
        if (!s.hopper.some((h) => h.lane === clampedLane && h.beat === b)) {
          targetBeat = b;
          break;
        }
      }
    }
    if (targetBeat === null || targetBeat < 0 || targetBeat >= GAME_CONFIG.hopperBeats) return false;

    const existingIdx = s.hopper.findIndex((h) => h.lane === clampedLane && h.beat === targetBeat);
    if (existingIdx !== -1) {
      // Replace existing unit in this cell (refund old, buy new)
      const existing = s.hopper[existingIdx];
      if (existing.unitId === unitId) return false;
      if (s.energy + existing.cost < def.cost) return false;
      s.energy += existing.cost - def.cost;
      s.hopper[existingIdx] = {
        id: uid(),
        unitId,
        lane: clampedLane,
        beat: targetBeat,
        cost: def.cost,
        deployed: false,
      };
      if (side === 'player') sfx.seqUnitNote(unitId, clampedLane, true);
      return true;
    }

    const maxSlots = this.getHopperSlotInfo(side).maxSlots;
    if (s.hopper.length >= maxSlots) return false;
    if (s.energy < def.cost) return false;

    s.energy -= def.cost;
    s.hopper.push({
      id: uid(),
      unitId,
      lane: clampedLane,
      beat: targetBeat,
      cost: def.cost,
      deployed: false,
    });
    if (side === 'player') sfx.seqUnitNote(unitId, clampedLane, true);
    return true;
  }

  removeHopperAt(side, lane, beat) {
    if (this.winner || this.phase !== 'prep') return false;
    const s = this.sides[side];
    const idx = s.hopper.findIndex((h) => h.lane === lane && h.beat === beat);
    if (idx === -1) return false;
    return this.removeHopperSlot(side, idx);
  }

  moveHopperCell(side, fromLane, fromBeat, toLane, toBeat) {
    if (this.winner || this.phase !== 'prep') return false;
    if (fromLane === toLane && fromBeat === toBeat) return false;
    if (toLane < 0 || toLane > 2 || toBeat < 0 || toBeat >= GAME_CONFIG.hopperBeats) return false;
    const s = this.sides[side];
    const src = s.hopper.find((h) => h.lane === fromLane && h.beat === fromBeat);
    if (!src) return false;
    const dst = s.hopper.find((h) => h.lane === toLane && h.beat === toBeat);
    if (dst) {
      // Swap!
      dst.lane = fromLane;
      dst.beat = fromBeat;
    }
    src.lane = toLane;
    src.beat = toBeat;
    if (side === 'player') sfx.loadHopper();
    return true;
  }

  removeHopperSlot(side, slotIndex) {
    if (this.winner || this.phase !== 'prep') return false;
    const s = this.sides[side];
    if (slotIndex < 0 || slotIndex >= s.hopper.length) return false;
    const [removed] = s.hopper.splice(slotIndex, 1);
    s.energy += removed.cost;
    return true;
  }

  removeHopperCell(side, lane, unitId) {
    if (this.winner || this.phase !== 'prep') return false;
    const s = this.sides[side];
    for (let i = s.hopper.length - 1; i >= 0; i--) {
      if (s.hopper[i].lane === lane && s.hopper[i].unitId === unitId) {
        return this.removeHopperSlot(side, i);
      }
    }
    return false;
  }

  clearHopper(side) {
    if (this.winner || this.phase !== 'prep') return false;
    const s = this.sides[side];
    if (s.hopper.length === 0) return false;
    while (s.hopper.length > 0) {
      const removed = s.hopper.pop();
      s.energy += removed.cost;
    }
    return true;
  }

    // Lock both hoppers and start the Battle Phase for this wave!
  startBattleRound() {
    if (this.winner || this.phase !== 'prep') return false;

    // Make sure AI has prepared its hopper in Solo mode
    if (this.mode === 'solo' && this.aiPreparedRound !== this.round) {
      this.aiPrepareRoundHopper();
    }

    this.phase = 'battle';
    this.phaseTimer = 0;
    this.waveElapsed = 0;
    this.lastSeqBeat = -1;
    this.ready = { player: false, ai: false };
    this.bannerText = `WAVE ${this.round}`;
    this.bannerTimer = 1.3;

    for (const side of ['player', 'ai']) {
      const s = this.sides[side];
      const synergies = evaluateHopperSynergies(s.hopper);
      let speedMult = 1.0;
      let hpMult = 1.0;
      let clashMult = 1.0;
      let coreDmgBonus = 0;
      for (const syn of synergies) {
        speedMult *= syn.speedMult;
        hpMult *= syn.hpMult;
        clashMult *= syn.clashMult;
        coreDmgBonus += syn.coreDmgBonus || 0;
      }

      s.lastRoundUnitCounts = { striker: 0, breaker: 0, bulwark: 0 };
      const sortedSlots = [...s.hopper].sort((a, b) => (a.beat ?? 0) - (b.beat ?? 0));
      s.deployQueue = sortedSlots.map((slot) => {
        const def = UNITS[slot.unitId];
        s.sendIncomeBonus += def.incomeBonus;
        s.sentCount += 1;
        s.lastRoundUnitCounts[slot.unitId] += 1;
        const beatIdx = slot.beat ?? 0;
        return {
          slotId: slot.id,
          unitId: slot.unitId,
          lane: slot.lane,
          beat: beatIdx,
          deployAt: beatIdx * GAME_CONFIG.beatIntervalSec,
          speedMult,
          hpMult,
          clashMult,
          coreDmgBonus,
          hasSynergy: synergies.length > 0,
        };
      });
      s.deployCooldown = 0.15;

      if (synergies.length > 0) {
        const label = synergies.map((b) => b.name).join(' + ');
        this.addFloatText(
          s.core.x + (side === 'player' ? 56 : -56),
          s.core.y - 34,
          label,
          side === 'player' ? '#38bdf8' : '#fb7185',
          1.5
        );
      }
    }

    sfx.roundStart();
    return true;
  }

  spawnUnitFromCore(ownerSide, item) {
    const s = this.sides[ownerSide];
    const slot = s.hopper.find((h) => h.id === item.slotId);
    if (slot) slot.deployed = true;

    const def = UNITS[item.unitId];
    const unitTierLvl = s.unitTiers[item.unitId] || 1;
    const tier = UNIT_TIERS[unitTierLvl - 1];
    const extraRounds = Math.max(0, this.round - GAME_CONFIG.escalationStartRound + 1);
    const roundHpMult = 1 + extraRounds * GAME_CONFIG.escalationHpPerRound;
    const roundSpdMult = 1 + extraRounds * GAME_CONFIG.escalationSpeedPerRound;

    const pathObj = this.paths[item.lane];
    const isPlayer = ownerSide === 'player';
    const startDist = isPlayer ? 22 : pathObj.totalLen - 22;
    const sample = samplePath(pathObj, startDist, !isPlayer);

    const maxHp = Math.round(def.hp * item.hpMult * tier.hpMult * roundHpMult);
    const unit = {
      id: uid(),
      owner: ownerSide,
      type: def.id,
      lane: item.lane,
      dist: startDist,
      x: sample.x,
      y: sample.y,
      angle: sample.angle,
      hp: maxHp,
      maxHp,
      speed: def.speed * item.speedMult * tier.speedMult * roundSpdMult,
      clashDmg: Math.round(def.clashDmg * item.clashMult * tier.dmgMult * (1 + extraRounds * 0.08)),
      armor: def.armor,
      bounty: Math.round(def.bounty * (1 + (unitTierLvl - 1) * 0.25)),
      coreDamage: def.coreDamage + tier.coreDmgBonus + (item.coreDmgBonus || 0),
      radius: def.radius,
      slowTimer: 0,
      slowFactor: 1,
      hitFlash: 0,
      empCooldown: def.empInterval ? 1.2 : 0,
      hasSynergy: item.hasSynergy,
      tier: unitTierLvl,
      clashing: false,
      clashCooldown: 0.15,
      counterShown: false,
    };

    this.units.push(unit);
    this.spawnParticles(s.core.x, s.core.y, def.color, 7, 65);
    s.core.beatPulse = 1;
    if (ownerSide === this.localSide) {
      sfx.seqUnitNote(item.unitId, item.lane, false);
    }
  }

  finishBattleRound() {
    this.phase = 'intermission';
    this.phaseTimer = 2.0;

    // Clear locked hoppers & award round-clear Energy bonus
    for (const side of ['player', 'ai']) {
      const s = this.sides[side];
      s.hopper = [];
      s.deployQueue = [];
      const towerEcoBonus = Math.round(
        this.getIncomeBreakdown(side).towerGen * GAME_CONFIG.roundTowerEcoMult
      );
      const bonus = GAME_CONFIG.roundClearBonus + towerEcoBonus;
      s.energy += bonus;
      s.totalEarned += bonus;
      if (side === this.localSide) {
        this.addFloatText(s.core.x + 44, s.core.y - 24, `+${bonus}`, '#fde047', 1.5);
      }
    }

    this.bannerText = `WAVE ${this.round} CLEAR`;
    this.bannerTimer = 1.6;
    sfx.roundClear();
  }

  beginNextPrepPhase() {
    this.round += 1;
    this.phase = 'prep';
    this.phaseTimer = 0;
    this.ready = { player: false, ai: false };
    this.bannerText = `WAVE ${this.round}`;
    this.bannerTimer = 1.4;
    if (this.mode === 'solo') {
      this.aiPrepareRoundHopper();
    }
  }

  step(dtRaw) {
    if (this.paused || this.winner) return;
    const dt = Math.min(dtRaw, 0.05) * this.speed;

    // Guest client runs smooth local visual interpolation while Host drives authoritative simulation
    if (this.mode === 'pvp_guest') {
      this.time += dt;
      this.screenShake = Math.max(0, this.screenShake - dt * 16);
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      this.updateEffects(dt);
      if (this.phase === 'battle') {
        this.waveElapsed += dt;
        const curBeat = Math.floor(this.waveElapsed / GAME_CONFIG.beatIntervalSec);
        if (curBeat > this.lastSeqBeat && curBeat < GAME_CONFIG.hopperBeats) {
          this.lastSeqBeat = curBeat;
          const myHas = this.sides.ai.hopper.some((h) => h.beat === curBeat);
          sfx.seqBeatPulse(curBeat, myHas);
          if (myHas) {
            for (const h of this.sides.ai.hopper) {
              if (h.beat === curBeat) sfx.seqUnitNote(h.unitId, h.lane, false);
            }
          }
          this.sides.ai.core.beatPulse = Math.max(this.sides.ai.core.beatPulse || 0, myHas ? 1 : 0.45);
        }
        // Gentle client-side extrapolation between 20Hz host snapshots
        for (const u of this.units) {
          if (u.clashing) continue;
          const pathObj = this.paths[u.lane];
          const isPlayer = u.owner === 'player';
          const moveStep = u.speed * u.slowFactor * dt;
          u.dist = Math.max(20, Math.min(pathObj.totalLen - 20, u.dist + (isPlayer ? moveStep : -moveStep)));
          const sample = samplePath(pathObj, u.dist, !isPlayer);
          u.x = sample.x;
          u.y = sample.y;
          u.angle = sample.angle;
        }
      }
      for (const side of ['player', 'ai']) {
        this.sides[side].core.hitFlash = Math.max(0, this.sides[side].core.hitFlash - dt * 3);
        this.sides[side].core.beatPulse = Math.max(0, (this.sides[side].core.beatPulse || 0) - dt * 3.8);
      }
      return;
    }

    this.time += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 16);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    // Visual effects always decay smoothly across all phases
    this.updateEffects(dt);

    // Phase state machine — Prep waits calmly for manual Start Wave / Dual Ready!
    if (this.phase === 'prep') {
      if (this.mode === 'solo') {
        this.updateAIPrepDefense(dt);
      }
      return;
    }

    if (this.phase === 'intermission') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.beginNextPrepPhase();
      }
      return;
    }

    // === BATTLE PHASE ===
    this.waveElapsed += dt;

    // Step-Sequencer rhythmic beat clock (fires beats 0..5 cleanly as playhead sweeps!)
    const curBeat = Math.floor(this.waveElapsed / GAME_CONFIG.beatIntervalSec);
    if (curBeat > this.lastSeqBeat && curBeat < GAME_CONFIG.hopperBeats) {
      this.lastSeqBeat = curBeat;
      const playerHasOnBeat = this.sides.player.hopper.some((h) => h.beat === curBeat);
      sfx.seqBeatPulse(curBeat, playerHasOnBeat);
      this.sides.player.core.beatPulse = Math.max(this.sides.player.core.beatPulse || 0, playerHasOnBeat ? 1 : 0.45);
    }

    // 1. Income, Tower Generator Ticks, and Beat-Synchronized Core Deployments
    for (const side of ['player', 'ai']) {
      const s = this.sides[side];
      const inc = this.getIncomeBreakdown(side);
      const earned = inc.total * dt;
      s.energy += earned;
      s.totalEarned += earned;
      s.core.hitFlash = Math.max(0, s.core.hitFlash - dt * 3);
      s.core.beatPulse = Math.max(0, (s.core.beatPulse || 0) - dt * 3.8);

      for (const tower of s.towers) {
        const stats = this.getTowerStats(tower);
        tower.buildTimer = Math.max(0, (tower.buildTimer || 0) - dt);
        tower.genAccum += stats.genPerSec * dt;
        tower.genPulse = Math.max(0, tower.genPulse - dt * 2.2);
        tower.recoil = Math.max(0, tower.recoil - dt * 6);
        tower.empTimer = Math.max(0, tower.empTimer - dt);

        if (tower.level >= 2 && tower.genAccum >= (tower.level === 3 ? 11 : 8)) {
          const popVal = Math.floor(tower.genAccum);
          tower.genAccum -= popVal;
          tower.genPulse = 1;
          if (side === this.localSide) {
            this.addFloatText(tower.x, tower.y - 16, `+${popVal}`, '#fde047', 0.9);
          }
        }
      }

      // Deploy all units whose scheduled beat time has arrived (simultaneous multi-lane launches supported!)
      for (let i = s.deployQueue.length - 1; i >= 0; i--) {
        if (this.waveElapsed >= s.deployQueue[i].deployAt) {
          const item = s.deployQueue.splice(i, 1)[0];
          this.spawnUnitFromCore(side, item);
        }
      }
    }

    // 2. Reactive AI mid-round tower defense (Solo mode only!)
    if (this.mode === 'solo') {
      this.updateAIBattleDefense(dt);
    }

    // 3. Detect & Resolve Head-On RPS Unit Clashes on each lane
    this.updateUnitClashes(dt);

    // 4. Advance non-clashing units, EMP pulses, and Core strikes
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.hp <= 0) continue;

      u.hitFlash = Math.max(0, u.hitFlash - dt * 6);
      if (u.slowTimer > 0) {
        u.slowTimer -= dt;
        if (u.slowTimer <= 0) u.slowFactor = 1;
      }

      // Breaker EMP pulse slows nearby ENEMY towers
      const def = UNITS[u.type];
      if (def.empRadius) {
        u.empCooldown -= dt;
        if (u.empCooldown <= 0) {
          const enemySide = this.getOpponent(u.owner);
          const enemyTowers = this.sides[enemySide].towers;
          const nearby = enemyTowers.filter((t) => Math.hypot(t.x - u.x, t.y - u.y) <= def.empRadius);
          if (nearby.length > 0) {
            u.empCooldown = def.empInterval;
            this.explosions.push({
              x: u.x,
              y: u.y,
              radius: 10,
              maxRadius: def.empRadius,
              color: '#e879f9',
              alpha: 0.72,
            });
            for (const t of nearby) {
              t.empTimer = Math.max(t.empTimer, def.empDuration);
            }
          }
        }
      }

      // Move forward unless locked in an active RPS clash!
      const pathObj = this.paths[u.lane];
      const isPlayer = u.owner === 'player';
      if (!u.clashing) {
        const moveStep = u.speed * u.slowFactor * dt;
        u.dist += isPlayer ? moveStep : -moveStep;
        const sample = samplePath(pathObj, u.dist, !isPlayer);
        u.x = sample.x;
        u.y = sample.y;
        u.angle = sample.angle;
      }

      // Check if unit reached opponent's Core!
      const hitEnemyCore = isPlayer ? u.dist >= pathObj.totalLen - 24 : u.dist <= 24;
      if (hitEnemyCore) {
        const defenderSide = this.getOpponent(u.owner);
        const defender = this.sides[defenderSide];
        defender.hp = Math.max(0, defender.hp - u.coreDamage);
        defender.core.hitFlash = 1;
        this.screenShake = defenderSide === 'player' ? 8 : 5;
        this.spawnParticles(defender.core.x, defender.core.y, '#f43f5e', 18, 130);
        this.addFloatText(defender.core.x, defender.core.y - 26, `-${u.coreDamage} HP`, '#fb7185', 1.2);
        sfx.coreHit(defenderSide === 'player');
        this.units.splice(i, 1);

        if (defender.hp <= 0 && !this.winner) {
          this.winner = u.owner;
          sfx.gameOver(this.winner === 'player');
        }
      }
    }

    // Cleanup any units killed during clashes
    this.units = this.units.filter((u) => u.hp > 0);

    // 5. Tower Targeting & Firing (each side's towers shoot enemy units in range)
    for (const side of ['player', 'ai']) {
      const s = this.sides[side];
      for (const tower of s.towers) {
        if (tower.buildTimer > 0) continue;
        const stats = this.getTowerStats(tower);
        const empMult = tower.empTimer > 0 ? 0.68 : 1.0;
        tower.cooldown -= dt * empMult;
        if (tower.cooldown > 0) continue;

        let bestTarget = null;
        let bestThreat = -1;
        for (const u of this.units) {
          if (u.owner === side || u.hp <= 0) continue;
          const d = Math.hypot(u.x - tower.x, u.y - tower.y);
          if (d <= stats.range) {
            const pathLen = this.paths[u.lane].totalLen;
            // Closer to THIS side's Core = higher threat!
            const threat = side === 'player' ? 1 - u.dist / pathLen : u.dist / pathLen;
            if (threat > bestThreat) {
              bestThreat = threat;
              bestTarget = u;
            }
          }
        }

        if (!bestTarget) continue;

        tower.angle = Math.atan2(bestTarget.y - tower.y, bestTarget.x - tower.x);
        tower.cooldown = 1 / stats.fireRate;
        tower.recoil = 1;

        if (tower.type === 'prism') {
          this.damageUnit(bestTarget, stats.damage, stats.def.armorPierce, side, tower);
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

    // 6. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const target = this.units.find((u) => u.id === p.targetId && u.hp > 0);
      if (target) {
        p.tx = target.x;
        p.ty = target.y;
      }

      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = p.speed * dt;

      if (dist <= stepDist + 6) {
        const tower = this.sides[p.side].towers.find((t) => t.id === p.towerId);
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
          for (const u of this.units) {
            if (u.owner === p.side || u.hp <= 0) continue;
            if (Math.hypot(u.x - p.tx, u.y - p.ty) <= p.splash + u.radius) {
              this.damageUnit(u, p.damage, p.armorPierce, p.side, tower);
            }
          }
        } else if (target) {
          this.damageUnit(target, p.damage, p.armorPierce, p.side, tower);
          this.spawnParticles(p.tx, p.ty, p.color, 4, 50);
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * stepDist;
        p.y += (dy / dist) * stepDist;
      }
    }

    this.units = this.units.filter((u) => u.hp > 0);

    // 7. Check Round Completion (both deploy queues empty + battlefield clear)
    const roundDone =
      !this.winner &&
      this.sides.player.deployQueue.length === 0 &&
      this.sides.ai.deployQueue.length === 0 &&
      this.units.length === 0;

    if (roundDone) {
      this.finishBattleRound();
    }
  }

  updateUnitClashes(dt) {
    // Reset clashing flag each frame
    for (const u of this.units) {
      u.clashing = false;
    }

    for (let lane = 0; lane < 3; lane++) {
      const pUnits = this.units.filter((u) => u.lane === lane && u.owner === 'player' && u.hp > 0);
      const aUnits = this.units.filter((u) => u.lane === lane && u.owner === 'ai' && u.hp > 0);
      if (pUnits.length === 0 || aUnits.length === 0) continue;

      // Check pairs within head-on clash range along the path
      for (const pu of pUnits) {
        let nearestFoe = null;
        let nearestGap = Infinity;
        for (const au of aUnits) {
          const gap = Math.abs(au.dist - pu.dist);
          if (gap <= GAME_CONFIG.clashRange && gap < nearestGap) {
            nearestGap = gap;
            nearestFoe = au;
          }
        }
        if (nearestFoe) {
          pu.clashing = true;
          nearestFoe.clashing = true;

          pu.clashCooldown -= dt;
          if (pu.clashCooldown <= 0) {
            pu.clashCooldown = GAME_CONFIG.clashTickSec;
            this.resolveClashStrike(pu, nearestFoe);
          }

          nearestFoe.clashCooldown -= dt;
          if (nearestFoe.clashCooldown <= 0 && nearestFoe.hp > 0 && pu.hp > 0) {
            nearestFoe.clashCooldown = GAME_CONFIG.clashTickSec;
            this.resolveClashStrike(nearestFoe, pu);
          }
        }
      }
    }
  }

  resolveClashStrike(attacker, defender) {
    if (attacker.hp <= 0 || defender.hp <= 0) return;
    const mult = getRpsMultiplier(attacker.type, defender.type);
    const dmg = attacker.clashDmg * mult;
    const isCounter = mult > 1.3;

    const midX = (attacker.x + defender.x) / 2;
    const midY = (attacker.y + defender.y) / 2;
    this.clashFlashes.push({
      x: midX,
      y: midY,
      color: isCounter ? '#fde047' : '#e2e8f0',
      radius: isCounter ? 16 : 10,
      alpha: 1,
    });
    this.spawnParticles(midX, midY, isCounter ? '#fde047' : '#ffffff', isCounter ? 7 : 3, 75);

    if (isCounter && !attacker.counterShown) {
      attacker.counterShown = true;
      const uDef = UNITS[attacker.type];
      this.addFloatText(
        midX,
        midY - 18,
        `${uDef.rpsIcon} COUNTER!`,
        attacker.owner === 'player' ? '#fde047' : '#fb7185',
        1.1
      );
    }

    sfx.clashHit(isCounter);
    const killed = this.damageUnit(defender, dmg, isCounter ? 0.8 : 0.25, attacker.owner, null);
    if (killed) {
      this.sides[attacker.owner].clashWins += 1;
    }
  }

  damageUnit(unit, rawDamage, armorPierce, killerSide, tower) {
    if (unit.hp <= 0) return false;
    const effectiveArmor = unit.armor * (1 - armorPierce);
    const dmg = Math.max(2, rawDamage * (1 - effectiveArmor));
    unit.hp -= dmg;
    unit.hitFlash = 1;

    if (unit.hp <= 0) {
      const killer = this.sides[killerSide];
      let salvageMult = 1.0;
      if (tower) {
        tower.kills += 1;
        salvageMult += this.getTowerStats(tower).killBonus;
      }
      const reward = Math.round(unit.bounty * salvageMult);
      killer.energy += reward;
      killer.totalEarned += reward;
      killer.kills += 1;

      const uDef = UNITS[unit.type];
      this.spawnParticles(unit.x, unit.y, uDef.color, 12, 100);
      if (killerSide === this.localSide) {
        this.addFloatText(unit.x, unit.y - 10, `+${reward}`, '#4ade80', 0.85);
        sfx.unitKill();
      }
      return true;
    }
    return false;
  }

  updateEffects(dt) {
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
    for (let i = this.clashFlashes.length - 1; i >= 0; i--) {
      const c = this.clashFlashes[i];
      c.alpha -= dt * 4.8;
      if (c.alpha <= 0) this.clashFlashes.splice(i, 1);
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

  // AI Prep Phase: plan Hopper wave for the round, specialize individual unit tiers, and adapt RPS mix!
  aiPrepareRoundHopper() {
    this.aiPreparedRound = this.round;
    const ai = this.sides.ai;
    const player = this.sides.player;

    // Determine player's favorite unit type from previous wave to counter
    const counts = player.lastRoundUnitCounts;
    let counterType = null;
    const maxCount = Math.max(counts.striker, counts.breaker, counts.bulwark);
    if (maxCount > 0 && Math.random() < this.difficulty.aiCounterChance) {
      if (counts.striker === maxCount) counterType = 'bulwark';
      else if (counts.breaker === maxCount) counterType = 'striker';
      else counterType = 'breaker';
    }

    // Upgrade Hopper Slots over time so AI scales from 3 -> 5 -> 7 -> 9 -> 12 slots!
    const slotInfo = this.getHopperSlotInfo('ai');
    if (
      this.round >= 2 &&
      slotInfo.next &&
      ai.energy >= slotInfo.next.upgradeCost + 70 &&
      Math.random() < 0.7
    ) {
      this.upgradeHopperSlots('ai');
    }

    // Upgrade an individual unit tier starting Wave 3 when AI has solid surplus
    if (this.round >= 3) {
      const targetUnit = counterType || ['striker', 'breaker', 'bulwark'][Math.floor(Math.random() * 3)];
      const info = this.getUnitTierInfo('ai', targetUnit);
      if (info.next && ai.energy >= info.next.upgradeCost + 105) {
        this.upgradeUnitTier('ai', targetUnit);
      }
    }

    // Reserve some energy for mid-round reactive towers!
    const desiredReserve = Math.min(ai.energy * (1 - this.difficulty.aiPrepBudgetRatio), 65);
    const aiMaxSlots = this.getHopperSlotInfo('ai').maxSlots;
    const maxUnitsForRound = Math.min(aiMaxSlots, 2 + this.round);

    // Scout player's weakest lane
    const playerLaneDef = [0, 0, 0];
    for (const t of player.towers) {
      const pad = player.pads.find((p) => p.id === t.padId);
      if (pad) {
        for (const l of pad.lanes) playerLaneDef[l] += t.level;
      }
    }
    const minDef = Math.min(...playerLaneDef);
    const weakLanes = [0, 1, 2].filter((l) => playerLaneDef[l] <= minDef + 0.5);
    const primaryLane = weakLanes[Math.floor(Math.random() * weakLanes.length)];

    const types = ['striker', 'breaker', 'bulwark'];
    let loaded = 0;

    while (
      loaded < maxUnitsForRound &&
      ai.hopper.length < aiMaxSlots &&
      ai.energy - desiredReserve >= UNITS.striker.cost
    ) {
      let pickType;
      if (counterType && Math.random() < 0.55) {
        pickType = counterType;
      } else {
        pickType = types[Math.floor(Math.random() * types.length)];
      }
      if (ai.energy < UNITS[pickType].cost) pickType = 'striker';

      // Mix primary lane push with occasional flank on other paths
      const lane = Math.random() < 0.62 ? primaryLane : Math.floor(Math.random() * 3);
      if (!this.loadHopper('ai', pickType, lane)) break;
      loaded++;
    }
  }

  // AI Prep Phase: optionally drop 1 starter tower if it has spare energy
  updateAIPrepDefense(dt) {
    this.aiTimer -= dt;
    if (this.aiTimer > 0) return;
    this.aiTimer = 2.5;
    const ai = this.sides.ai;
    if (ai.towers.length === 0 && ai.energy >= TOWERS.pulse.cost) {
      const crossPads = ai.pads.filter((p) => p.towerId === null && p.lanes.length > 1);
      const pad = crossPads[Math.floor(Math.random() * crossPads.length)];
      if (pad) this.placeTower('ai', pad.id, 'pulse');
    }
  }

  // AI Battle Phase: actively react to weak lanes by placing/upgrading towers mid-round!
  updateAIBattleDefense(dt) {
    this.aiTimer -= dt;
    if (this.aiTimer > 0) return;
    this.aiTimer = this.difficulty.aiThinkInterval * (0.85 + Math.random() * 0.3);

    const ai = this.sides.ai;

    // Measure incoming player threat per lane (especially units crossing midline into AI half!)
    const threatByLane = [0, 0, 0];
    for (const u of this.units) {
      if (u.owner !== 'player') continue;
      const inAiHalf = u.x >= MID_X - 40 ? 2.2 : 0.8;
      threatByLane[u.lane] += u.hp * inAiHalf;
    }

    const aiLaneDef = [0, 0, 0];
    for (const t of ai.towers) {
      const pad = ai.pads.find((p) => p.id === t.padId);
      if (pad) {
        for (const l of pad.lanes) aiLaneDef[l] += t.level;
      }
    }

    // Find most threatened lane
    let urgentLane = -1;
    let worstRatio = 0;
    for (let l = 0; l < 3; l++) {
      if (threatByLane[l] > 60) {
        const ratio = threatByLane[l] / (aiLaneDef[l] + 0.5);
        if (ratio > worstRatio) {
          worstRatio = ratio;
          urgentLane = l;
        }
      }
    }

    // Upgrade an existing tower on that lane (or cross-lane) if strong eco play
    if (ai.towers.length >= 2 && Math.random() < 0.42) {
      const upgradeable = ai.towers.filter((t) => {
        if (t.level >= 3) return false;
        if (urgentLane === -1) return true;
        const pad = ai.pads.find((p) => p.id === t.padId);
        return pad && pad.lanes.includes(urgentLane);
      });
      if (upgradeable.length > 0 && this.upgradeTower('ai', upgradeable[0].id)) return;
    }

    // Place reactive tower on urgent lane
    if (urgentLane !== -1) {
      const open = ai.pads.filter((p) => p.towerId === null && p.lanes.includes(urgentLane));
      if (open.length > 0) {
        open.sort((a, b) => b.lanes.length - a.lanes.length);
        let type = 'pulse';
        if (ai.energy >= TOWERS.prism.cost && Math.random() < 0.35) type = 'prism';
        else if (ai.energy >= TOWERS.mortar.cost && Math.random() < 0.45) type = 'mortar';
        this.placeTower('ai', open[0].id, type);
      }
    }
  }

  // Host -> Guest compact state snapshot (hides Host's secret Prep hopper from Guest!)
  serializeForGuest() {
    const packSide = (sideName, hideHopper) => {
      const s = this.sides[sideName];
      return {
        hp: s.hp,
        maxHp: s.maxHp,
        energy: Math.round(s.energy * 10) / 10,
        sendIncomeBonus: Math.round(s.sendIncomeBonus * 100) / 100,
        kills: s.kills,
        clashWins: s.clashWins,
        sentCount: s.sentCount,
        slotLevel: s.slotLevel,
        unitTiers: { ...s.unitTiers },
        hitFlash: Math.round((s.core.hitFlash || 0) * 100) / 100,
        beatPulse: Math.round((s.core.beatPulse || 0) * 100) / 100,
        towers: s.towers.map((t) => ({
          id: t.id,
          side: t.side,
          padId: t.padId,
          type: t.type,
          level: t.level,
          x: t.x,
          y: t.y,
          angle: Math.round(t.angle * 100) / 100,
          buildTimer: Math.round((t.buildTimer || 0) * 100) / 100,
          recoil: Math.round((t.recoil || 0) * 100) / 100,
          empTimer: Math.round((t.empTimer || 0) * 100) / 100,
          totalInvested: t.totalInvested,
          kills: t.kills,
          genPulse: Math.round((t.genPulse || 0) * 100) / 100,
        })),
        hopper: hideHopper
          ? []
          : s.hopper.map((h) => ({
              id: h.id,
              unitId: h.unitId,
              lane: h.lane,
              beat: h.beat,
              cost: h.cost,
              deployed: Boolean(h.deployed),
            })),
        hopperCount: s.hopper.length,
      };
    };

    return {
      mapSeed: this.mapSeed,
      round: this.round,
      phase: this.phase,
      waveElapsed: Math.round(this.waveElapsed * 100) / 100,
      winner: this.winner,
      ready: { ...this.ready },
      bannerText: this.bannerText,
      bannerTimer: Math.round(this.bannerTimer * 100) / 100,
      sides: {
        player: packSide('player', this.phase === 'prep'),
        ai: packSide('ai', false),
      },
      units: this.units.map((u) => ({
        id: u.id,
        owner: u.owner,
        type: u.type,
        lane: u.lane,
        dist: Math.round(u.dist * 10) / 10,
        x: Math.round(u.x * 10) / 10,
        y: Math.round(u.y * 10) / 10,
        angle: Math.round(u.angle * 100) / 100,
        hp: Math.round(u.hp),
        maxHp: u.maxHp,
        speed: u.speed,
        radius: u.radius,
        slowTimer: Math.round((u.slowTimer || 0) * 10) / 10,
        slowFactor: u.slowFactor,
        hitFlash: Math.round((u.hitFlash || 0) * 100) / 100,
        tier: u.tier || 1,
        clashing: Boolean(u.clashing),
      })),
      projectiles: this.projectiles.map((p) => ({
        x: Math.round(p.x),
        y: Math.round(p.y),
        type: p.type,
        color: p.color,
      })),
      beams: this.beams.map((b) => ({
        x1: Math.round(b.x1),
        y1: Math.round(b.y1),
        x2: Math.round(b.x2),
        y2: Math.round(b.y2),
        color: b.color,
        alpha: Math.round(b.alpha * 100) / 100,
      })),
      explosions: this.explosions.map((e) => ({
        x: Math.round(e.x),
        y: Math.round(e.y),
        radius: Math.round(e.radius),
        maxRadius: e.maxRadius,
        color: e.color,
        alpha: Math.round(e.alpha * 100) / 100,
      })),
      clashFlashes: this.clashFlashes.map((c) => ({
        x: Math.round(c.x),
        y: Math.round(c.y),
        color: c.color,
        radius: c.radius,
        alpha: Math.round(c.alpha * 100) / 100,
      })),
    };
  }

  // Apply authoritative Host snapshot on Guest client
  applyHostSnapshot(snap) {
    if (!snap) return;
    if (snap.mapSeed && snap.mapSeed !== this.mapSeed) {
      this.applyMapSeed(snap.mapSeed);
    }
    const prevPhase = this.phase;
    const prevWinner = this.winner;
    const prevMyHp = this.sides.ai.hp;

    this.round = snap.round;
    this.phase = snap.phase;
    this.waveElapsed = snap.waveElapsed;
    this.winner = snap.winner;
    this.ready = { ...snap.ready };
    this.bannerText = snap.bannerText;
    this.bannerTimer = snap.bannerTimer;

    if (prevPhase !== 'battle' && this.phase === 'battle') {
      this.lastSeqBeat = -1;
      sfx.roundStart();
    } else if (prevPhase === 'battle' && this.phase === 'intermission') {
      sfx.roundClear();
    }
    if (!prevWinner && this.winner) {
      sfx.gameOver(this.winner === this.localSide);
    }

    for (const sideName of ['player', 'ai']) {
      const dst = this.sides[sideName];
      const src = snap.sides[sideName];
      dst.hp = src.hp;
      dst.maxHp = src.maxHp;
      dst.energy = src.energy;
      dst.sendIncomeBonus = src.sendIncomeBonus;
      dst.kills = src.kills;
      dst.clashWins = src.clashWins;
      dst.sentCount = src.sentCount;
      dst.slotLevel = src.slotLevel;
      dst.unitTiers = { ...src.unitTiers };
      dst.core.hitFlash = Math.max(dst.core.hitFlash || 0, src.hitFlash || 0);
      dst.core.beatPulse = Math.max(dst.core.beatPulse || 0, src.beatPulse || 0);
      dst.towers = src.towers;
      dst.hopper = src.hopper;

      // Sync pad occupancy map
      for (const pad of dst.pads) pad.towerId = null;
      for (const t of dst.towers) {
        const pad = dst.pads.find((p) => p.id === t.padId);
        if (pad) pad.towerId = t.id;
      }
    }

    if (this.sides.ai.hp < prevMyHp) {
      this.screenShake = 7;
      sfx.coreHit(true);
    }

    // Clear selected tower if it was sold/removed
    if (this.selectedTowerId && !this.sides.ai.towers.some((t) => t.id === this.selectedTowerId)) {
      this.selectedTowerId = null;
    }

    this.units = snap.units;
    this.projectiles = snap.projectiles;
    this.beams = snap.beams;
    this.explosions = snap.explosions;
    this.clashFlashes = snap.clashFlashes;
  }
}
