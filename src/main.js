import {
  BOARD_W,
  BRIDGE_W,
  GAME_CONFIG,
  PATHS_LOCAL,
  TOWER_LIST,
  UNIT_LIST,
  UNITS,
  evaluateHopperSynergies,
} from './config.js';
import { GameEngine } from './game.js';
import { GameRenderer } from './renderer.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game-canvas');
const engine = new GameEngine('normal');
const renderer = new GameRenderer(canvas);

// DOM references
const elPlayerHp = document.getElementById('player-hp');
const elPlayerEnergy = document.getElementById('player-energy');
const elPlayerIncome = document.getElementById('player-income');
const elPlayerEcoDetail = document.getElementById('player-eco-detail');
const elAiHp = document.getElementById('ai-hp');
const elAiEnergy = document.getElementById('ai-energy');
const elAiIncome = document.getElementById('ai-income');

const elTowerButtons = document.getElementById('tower-buttons');
const elTowerInspector = document.getElementById('tower-inspector');
const elHopperSlots = document.getElementById('hopper-slots');
const elSynergyRow = document.getElementById('synergy-row');
const elUnitButtons = document.getElementById('unit-buttons');
const elBtnLaunch = document.getElementById('btn-launch');
const elHopperTimer = document.getElementById('hopper-timer');
const elHopperTimerFill = document.getElementById('hopper-timer-fill');
const elLanePicker = document.getElementById('lane-picker');

const elDifficulty = document.getElementById('difficulty-select');
const elBtnSpeed = document.getElementById('btn-speed');
const elBtnPause = document.getElementById('btn-pause');
const elBtnMute = document.getElementById('btn-mute');
const elBtnHelp = document.getElementById('btn-help');
const elBtnReset = document.getElementById('btn-reset');

const elGameOverOverlay = document.getElementById('gameover-overlay');
const elGameOverBadge = document.getElementById('gameover-badge');
const elGameOverTitle = document.getElementById('gameover-title');
const elGameOverSub = document.getElementById('gameover-sub');
const elGameOverStats = document.getElementById('gameover-stats');
const elBtnPlayAgain = document.getElementById('btn-play-again');

const elHelpOverlay = document.getElementById('help-overlay');
const elBtnCloseHelp = document.getElementById('btn-close-help');

// Build static Tower & Unit Cards
function initDeckButtons() {
  elTowerButtons.innerHTML = '';
  for (const t of TOWER_LIST) {
    const btn = document.createElement('button');
    btn.className = 'card-btn';
    btn.dataset.towerId = t.id;
    btn.innerHTML = `
      <div class="card-top">
        <span class="card-name">
          <span class="shape-dot shape-${t.shape}" style="background:${t.color}"></span>
          ${t.short}
        </span>
        <span class="card-cost">${t.cost}⚡</span>
      </div>
      <div class="card-meta">
        <span>${t.role}</span>
        <span><kbd>${t.key}</kbd></span>
      </div>
    `;
    btn.addEventListener('click', () => {
      engine.selectedBuildTower = t.id;
      engine.selectedTowerId = null;
      syncUI();
    });
    elTowerButtons.appendChild(btn);
  }

  elUnitButtons.innerHTML = '';
  for (const u of UNIT_LIST) {
    const btn = document.createElement('button');
    btn.className = 'card-btn';
    btn.dataset.unitId = u.id;
    btn.innerHTML = `
      <div class="card-top">
        <span class="card-name">
          <span class="shape-dot shape-${u.shape}" style="background:${u.color}"></span>
          ${u.name}
        </span>
        <span class="card-cost">${u.cost}⚡</span>
      </div>
      <div class="card-meta">
        <span>${u.role}</span>
        <span>+${u.incomeBonus.toFixed(1)}/s <kbd>${u.key}</kbd></span>
      </div>
    `;
    btn.addEventListener('click', () => {
      engine.loadHopper('player', u.id, engine.selectedTargetLane);
      syncUI();
    });
    elUnitButtons.appendChild(btn);
  }
}

// Target lane buttons
elLanePicker.querySelectorAll('.lane-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    engine.selectedTargetLane = Number(btn.dataset.lane);
    syncUI();
  });
});

// Launch button
elBtnLaunch.addEventListener('click', () => {
  engine.launchHopper('player');
  syncUI();
});

// Top Controls
elDifficulty.addEventListener('change', () => {
  engine.reset(elDifficulty.value);
  elGameOverOverlay.classList.add('hidden');
  syncUI();
});

elBtnSpeed.addEventListener('click', () => {
  engine.speed = engine.speed === 1 ? 2 : 1;
  elBtnSpeed.textContent = `${engine.speed}x`;
  elBtnSpeed.classList.toggle('active', engine.speed === 2);
});

elBtnPause.addEventListener('click', () => {
  engine.paused = !engine.paused;
  elBtnPause.textContent = engine.paused ? 'Resume' : 'Pause';
  elBtnPause.classList.toggle('active', engine.paused);
});

elBtnMute.addEventListener('click', () => {
  sfx.muted = !sfx.muted;
  elBtnMute.textContent = sfx.muted ? 'SFX: Off' : 'SFX: On';
});

elBtnHelp.addEventListener('click', () => {
  elHelpOverlay.classList.remove('hidden');
  engine.paused = true;
});

elBtnCloseHelp.addEventListener('click', () => {
  elHelpOverlay.classList.add('hidden');
  engine.paused = false;
  elBtnPause.textContent = 'Pause';
  elBtnPause.classList.remove('active');
});

function restartGame() {
  engine.reset(elDifficulty.value);
  engine.paused = false;
  elBtnPause.textContent = 'Pause';
  elBtnPause.classList.remove('active');
  elBtnSpeed.textContent = '1x';
  elBtnSpeed.classList.remove('active');
  elGameOverOverlay.classList.add('hidden');
  syncUI();
}

elBtnReset.addEventListener('click', restartGame);
elBtnPlayAgain.addEventListener('click', restartGame);

// Canvas interactions: hover pads, place/select towers, or click central bridge lane tubes!
canvas.addEventListener('mousemove', (e) => {
  const pos = renderer.clientToWorld(e.clientX, e.clientY);
  let foundPad = null;
  if (pos.x <= BOARD_W) {
    for (const pad of engine.sides.player.pads) {
      if (Math.hypot(pos.x - pad.wx, pos.y - pad.wy) <= 20) {
        foundPad = pad.id;
        break;
      }
    }
  }
  engine.hoverPadId = foundPad;
});

canvas.addEventListener('mouseleave', () => {
  engine.hoverPadId = null;
});

canvas.addEventListener('click', (e) => {
  if (engine.winner) return;
  const pos = renderer.clientToWorld(e.clientX, e.clientY);

  // Clicking the central Hopper Conduit lane tubes switches target lane
  if (pos.x >= BOARD_W && pos.x <= BOARD_W + BRIDGE_W) {
    const laneYs = [82, 230, 378];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(pos.y - laneYs[i]) <= 22) {
        engine.selectedTargetLane = i;
        syncUI();
        return;
      }
    }
  }

  // Clicking on Player board
  if (pos.x <= BOARD_W) {
    for (const pad of engine.sides.player.pads) {
      if (Math.hypot(pos.x - pad.wx, pos.y - pad.wy) <= 21) {
        if (pad.towerId !== null) {
          engine.selectedTowerId = pad.towerId;
        } else if (engine.selectedBuildTower) {
          engine.placeTower('player', pad.id, engine.selectedBuildTower);
        }
        syncUI();
        return;
      }
    }
    engine.selectedTowerId = null;
    syncUI();
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const key = e.key.toLowerCase();

  if (key === '1') { engine.selectedBuildTower = 'pulse'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '2') { engine.selectedBuildTower = 'mortar'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '3') { engine.selectedBuildTower = 'prism'; engine.selectedTowerId = null; syncUI(); }
  else if (key === 'a') { engine.selectedTargetLane = 0; syncUI(); }
  else if (key === 's') { engine.selectedTargetLane = 1; syncUI(); }
  else if (key === 'd') { engine.selectedTargetLane = 2; syncUI(); }
  else if (key === 'q') { engine.loadHopper('player', 'scout', engine.selectedTargetLane); syncUI(); }
  else if (key === 'w') { engine.loadHopper('player', 'trooper', engine.selectedTargetLane); syncUI(); }
  else if (key === 'e') { engine.loadHopper('player', 'disruptor', engine.selectedTargetLane); syncUI(); }
  else if (key === 'r') { engine.loadHopper('player', 'juggernaut', engine.selectedTargetLane); syncUI(); }
  else if (key === 'u' && engine.selectedTowerId) {
    engine.upgradeTower('player', engine.selectedTowerId);
    syncUI();
  } else if (e.code === 'Space') {
    e.preventDefault();
    engine.launchHopper('player');
    syncUI();
  } else if (e.key === 'Escape') {
    if (!elHelpOverlay.classList.contains('hidden')) {
      elHelpOverlay.classList.add('hidden');
      engine.paused = false;
      elBtnPause.textContent = 'Pause';
      elBtnPause.classList.remove('active');
    } else if (engine.selectedTowerId) {
      engine.selectedTowerId = null;
      syncUI();
    }
  }
});

let lastInspectorKey = '';
let lastHopperKey = '';
let shownGameOver = false;

function syncUI() {
  const p = engine.sides.player;
  const ai = engine.sides.ai;
  const pInc = engine.getIncomeBreakdown('player');
  const aiInc = engine.getIncomeBreakdown('ai');

  elPlayerHp.textContent = `${p.hp}/${p.maxHp}`;
  elPlayerEnergy.textContent = Math.floor(p.energy);
  elPlayerIncome.textContent = `+${pInc.total.toFixed(1)}/s`;
  elPlayerEcoDetail.textContent = `T +${pInc.towerGen.toFixed(1)} · S +${pInc.sendBonus.toFixed(1)}`;

  elAiHp.textContent = `${ai.hp}/${ai.maxHp}`;
  elAiEnergy.textContent = Math.floor(ai.energy);
  elAiIncome.textContent = `+${aiInc.total.toFixed(1)}/s`;

  // Update Tower Card states
  elTowerButtons.querySelectorAll('.card-btn').forEach((btn) => {
    const id = btn.dataset.towerId;
    const def = TOWER_LIST.find((t) => t.id === id);
    btn.classList.toggle('selected', engine.selectedBuildTower === id && !engine.selectedTowerId);
    btn.classList.toggle('cant-afford', p.energy < def.cost);
  });

  // Update Unit Card states
  const hopperFull = p.hopper.length >= GAME_CONFIG.hopperMaxSlots;
  elUnitButtons.querySelectorAll('.card-btn').forEach((btn) => {
    const id = btn.dataset.unitId;
    const def = UNITS[id];
    btn.classList.toggle('cant-afford', hopperFull || p.energy < def.cost);
  });

  // Update Lane Picker
  elLanePicker.querySelectorAll('.lane-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.lane) === engine.selectedTargetLane);
  });

  // Update Hopper Timer & Launch Button
  elHopperTimer.textContent = `${Math.max(0, engine.sides.player.hopperTimer).toFixed(1)}s`;
  const pct = (engine.sides.player.hopperTimer / GAME_CONFIG.hopperAutoReleaseSec) * 100;
  elHopperTimerFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  elBtnLaunch.disabled = p.hopper.length === 0;

  // Rebuild Hopper Slots only when contents change
  const hopperKey = p.hopper.map((item) => `${item.id}:${item.unitId}:${item.lane}`).join('|');
  if (hopperKey !== lastHopperKey) {
    lastHopperKey = hopperKey;
    elHopperSlots.innerHTML = '';
    for (let i = 0; i < GAME_CONFIG.hopperMaxSlots; i++) {
      const slot = document.createElement('div');
      const item = p.hopper[i];
      if (item) {
        const uDef = UNITS[item.unitId];
        const pathDef = PATHS_LOCAL[item.lane];
        slot.className = 'hopper-slot filled';
        slot.title = `${uDef.name} → ${pathDef.name} (Click to remove for full refund)`;
        slot.innerHTML = `
          <span class="shape-dot shape-${uDef.shape}" style="background:${uDef.color}"></span>
          <span class="slot-lane-tag" style="background:${pathDef.color}">${pathDef.shortName}</span>
        `;
        slot.addEventListener('click', () => {
          engine.removeHopperSlot('player', i);
          syncUI();
        });
      } else {
        slot.className = 'hopper-slot';
        slot.textContent = i + 1;
      }
      elHopperSlots.appendChild(slot);
    }

    // Update Hopper Synergy Badges
    const syns = evaluateHopperSynergies(p.hopper);
    if (syns.length === 0) {
      elSynergyRow.innerHTML =
        '<span class="synergy-idle">Tip: Stack 4+ units, lead with Juggernaut, or split across all 3 paths for Hopper Synergies!</span>';
    } else {
      elSynergyRow.innerHTML = syns
        .map((s) => `<span class="synergy-badge" title="${s.desc}">★ ${s.name}: ${s.desc}</span>`)
        .join('');
    }
  }

  // Update Tower Inspector
  const selTower = p.towers.find((t) => t.id === engine.selectedTowerId);
  const inspectorKey = selTower
    ? `${selTower.id}:${selTower.level}:${selTower.kills}:${Math.floor(p.energy >= (engine.getTowerStats(selTower).nextLevelData?.upgradeCost || 9999))}`
    : 'none';

  if (inspectorKey !== lastInspectorKey) {
    lastInspectorKey = inspectorKey;
    if (!selTower) {
      elTowerInspector.innerHTML =
        '<span class="inspector-empty">Select a built tower on your board to upgrade its combat power &amp; ⚡ Energy generator.</span>';
    } else {
      const stats = engine.getTowerStats(selTower);
      const refund = Math.round(selTower.totalInvested * GAME_CONFIG.sellRefundRatio);
      const next = stats.nextLevelData;
      const canUpgrade = next && p.energy >= next.upgradeCost;

      elTowerInspector.innerHTML = `
        <div class="inspector-info">
          <div class="inspector-title" style="color:${stats.def.color}">
            ${stats.def.name} · Lv ${selTower.level}
          </div>
          <div class="inspector-stats">
            DMG ${stats.damage} · Gen +${stats.genPerSec.toFixed(1)}⚡/s · Salvage +${Math.round(stats.killBonus * 100)}% · Kills ${selTower.kills}
          </div>
        </div>
        <div class="inspector-actions">
          ${
            next
              ? `<button id="btn-upgrade-tower" class="upgrade-btn" ${canUpgrade ? '' : 'disabled'}>
                  Upgrade Lv ${next.level} (${next.upgradeCost}⚡ → +${next.genPerSec.toFixed(1)}⚡/s)
                 </button>`
              : `<button class="upgrade-btn" disabled>MAX LEVEL</button>`
          }
          <button id="btn-sell-tower" class="sell-btn">Sell +${refund}⚡</button>
        </div>
      `;

      const upBtn = document.getElementById('btn-upgrade-tower');
      if (upBtn) {
        upBtn.addEventListener('click', () => {
          engine.upgradeTower('player', selTower.id);
          syncUI();
        });
      }
      const sellBtn = document.getElementById('btn-sell-tower');
      if (sellBtn) {
        sellBtn.addEventListener('click', () => {
          engine.sellTower('player', selTower.id);
          syncUI();
        });
      }
    }
  }

  // Game Over Overlay
  if (engine.winner && !shownGameOver) {
    shownGameOver = true;
    const won = engine.winner === 'player';
    elGameOverBadge.textContent = won ? 'VICTORY' : 'DEFEAT';
    elGameOverBadge.classList.toggle('defeat', !won);
    elGameOverTitle.textContent = won ? 'AI Core Breached!' : 'Your Core Fell!';
    elGameOverSub.textContent = won
      ? 'Your economy and hopper surges cracked the enemy defense.'
      : 'Enemy hopper waves overwhelmed your lanes. Try upgrading towers earlier for ⚡ income!';
    elGameOverStats.innerHTML = `
      <div class="modal-stat-box"><span class="lbl">Match Time</span><span class="val">${Math.floor(engine.time)}s</span></div>
      <div class="modal-stat-box"><span class="lbl">Units Killed</span><span class="val">${p.kills}</span></div>
      <div class="modal-stat-box"><span class="lbl">Units Launched</span><span class="val">${p.sentCount}</span></div>
      <div class="modal-stat-box"><span class="lbl">Final Income</span><span class="val">+${pInc.total.toFixed(1)}/s</span></div>
    `;
    elGameOverOverlay.classList.remove('hidden');
  } else if (!engine.winner) {
    shownGameOver = false;
  }
}

// Main Animation Loop
initDeckButtons();
syncUI();

let lastTime = performance.now();
let uiTimer = 0;

function frame(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  engine.step(dt);
  renderer.render(engine);

  uiTimer += dt;
  if (uiTimer >= 0.08) {
    uiTimer = 0;
    syncUI();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
