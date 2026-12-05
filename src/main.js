import {
  CANVAS_H,
  GAME_CONFIG,
  MID_X,
  TOWER_LIST,
  UNIT_LIST,
  UNITS,
} from './config.js?v=11';
import { GameEngine } from './game.js?v=11';
import { GameRenderer } from './renderer.js?v=11';
import { sfx } from './audio.js?v=11';

const canvas = document.getElementById('game-canvas');
const engine = new GameEngine('normal');
const renderer = new GameRenderer(canvas);

// DOM references
const elArenaWrap = document.getElementById('arena-wrap');
const elPlayerEnergy = document.getElementById('player-energy');
const elPlayerIncome = document.getElementById('player-income');

const elUtilityDock = document.getElementById('utility-dock');
const elBtnMenuToggle = document.getElementById('btn-menu-toggle');
const elBtnSpeed = document.getElementById('btn-speed');
const elBtnPause = document.getElementById('btn-pause');
const elBtnMute = document.getElementById('btn-mute');
const elBtnHelp = document.getElementById('btn-help');
const elBtnReset = document.getElementById('btn-reset');

const elTabBtnHopper = document.getElementById('tab-btn-hopper');
const elTabBtnDefense = document.getElementById('tab-btn-defense');
const elBtnMobileStart = document.getElementById('btn-mobile-start');
const elCommandDeck = document.getElementById('command-deck');
const elBtnLandscapeHopper = document.getElementById('btn-landscape-hopper');
const elBtnLandscapeStart = document.getElementById('btn-landscape-start');
const elBtnCloseLsHopper = document.getElementById('btn-close-ls-hopper');

const elDefensePanel = document.querySelector('.defense-panel');
const elTowerButtons = document.getElementById('tower-buttons');
const elTowerInspector = document.getElementById('tower-inspector');

const elHopperPanel = document.getElementById('hopper-panel');
const elUnitPalette = document.getElementById('unit-palette');
const elHopperCountBadge = document.getElementById('hopper-count-badge');
const elBtnUpgradeSlots = document.getElementById('btn-upgrade-slots');
const elBtnClearHopper = document.getElementById('btn-clear-hopper');
const elBtnStartWave = document.getElementById('btn-start-wave');
const elSeqGrid = document.getElementById('seq-grid');

const elGameOverOverlay = document.getElementById('gameover-overlay');
const elGameOverBadge = document.getElementById('gameover-badge');
const elGameOverTitle = document.getElementById('gameover-title');
const elGameOverStats = document.getElementById('gameover-stats');
const elBtnPlayAgain = document.getElementById('btn-play-again');

const elHelpOverlay = document.getElementById('help-overlay');
const elBtnCloseHelp = document.getElementById('btn-close-help');

// Currently selected unit brush for 1-tap stamping onto the 3x6 sequencer grid
let selectedUnitId = 'striker';

// Drag state (supports dragging from palette OR reordering existing grid cells!)
let dragPayload = null; // { kind: 'palette', unitId } | { kind: 'cell', lane, beat }

// Auto-hiding mobile utility menu
let menuAutoHideTimer = null;

function setMenuOpen(open) {
  elUtilityDock.classList.toggle('menu-open', open);
  elBtnMenuToggle.classList.toggle('open', open);
  elBtnMenuToggle.textContent = open ? '✕' : '☰';
  if (menuAutoHideTimer) {
    clearTimeout(menuAutoHideTimer);
    menuAutoHideTimer = null;
  }
  if (open) {
    menuAutoHideTimer = setTimeout(() => setMenuOpen(false), 4500);
  }
}

elBtnMenuToggle.addEventListener('click', () => {
  setMenuOpen(!elUtilityDock.classList.contains('menu-open'));
});

function bumpMenuAutoHide() {
  if (elUtilityDock.classList.contains('menu-open')) {
    setMenuOpen(true);
  }
}

// Build Icon-First Tower Buttons (inline shape + cost)
function initTowerButtons() {
  elTowerButtons.innerHTML = '';
  for (const t of TOWER_LIST) {
    const btn = document.createElement('button');
    btn.className = 'tower-chip';
    btn.dataset.towerId = t.id;
    btn.style.setProperty('--chip-color', t.color);
    btn.title = `${t.name} (${t.role}) — ${t.cost}⚡ [Key ${t.key}]`;
    btn.innerHTML = `
      <span class="shape-icon shape-lg shape-${t.shape}" style="background:${t.color}"></span>
      <span class="chip-cost">${t.cost}⚡</span>
    `;
    btn.addEventListener('click', () => {
      engine.selectedBuildTower = t.id;
      engine.selectedTowerId = null;
      syncUI();
    });
    elTowerButtons.appendChild(btn);
  }
}

// Build 1-Line Draggable & Selectable Unit Palette + Individual Unit Tier Upgrade Caps!
const unitPaletteControls = []; // [{ unit, groupEl, pillBtn, pipsEl, upBtn }]

function initUnitPalette() {
  elUnitPalette.innerHTML = '';
  unitPaletteControls.length = 0;

  for (const u of UNIT_LIST) {
    const groupEl = document.createElement('div');
    groupEl.className = 'unit-group';
    groupEl.style.setProperty('--pill-color', u.color);

    const pillBtn = document.createElement('button');
    pillBtn.className = 'unit-pill';
    pillBtn.dataset.unitId = u.id;
    pillBtn.draggable = true;
    pillBtn.title = `${u.name} (${u.role}) — ${u.cost}⚡ — Click or Drag onto grid`;
    pillBtn.innerHTML = `
      <span class="shape-icon shape-${u.shape}" style="background:${u.color}"></span>
      <span class="chip-cost">${u.cost}⚡</span>
      <span class="unit-tier-pips"></span>
    `;
    const pipsEl = pillBtn.querySelector('.unit-tier-pips');

    pillBtn.addEventListener('click', () => {
      selectedUnitId = u.id;
      syncUI();
    });
    pillBtn.addEventListener('dragstart', (e) => {
      if (engine.isHopperLocked()) {
        e.preventDefault();
        return;
      }
      selectedUnitId = u.id;
      dragPayload = { kind: 'palette', unitId: u.id };
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', `palette:${u.id}`);
      syncUI();
    });
    pillBtn.addEventListener('dragend', () => {
      dragPayload = null;
      clearDragHover();
    });

    const upBtn = document.createElement('button');
    upBtn.className = 'unit-up-btn';
    upBtn.dataset.upgradeUnitId = u.id;
    upBtn.title = `Upgrade ${u.name} Tier`;
    upBtn.textContent = '⬆45';
    upBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      engine.upgradeUnitTier('player', u.id);
      syncUI();
    });

    groupEl.appendChild(pillBtn);
    groupEl.appendChild(upBtn);
    elUnitPalette.appendChild(groupEl);
    unitPaletteControls.push({ unit: u, groupEl, pillBtn, pipsEl, upBtn });
  }
}

// Build 3 Lanes (Color Bar) x 6 Time-Step Sequencer Grid
const seqCells = []; // [{ lane, beat, el }]

function clearDragHover() {
  for (const c of seqCells) c.el.classList.remove('drag-over');
}

function initSequencerGrid() {
  elSeqGrid.innerHTML = '';
  seqCells.length = 0;

  for (let lane = 0; lane < 3; lane++) {
    const bar = document.createElement('div');
    bar.className = `seq-lane-bar lane-${lane}`;
    elSeqGrid.appendChild(bar);

    for (let beat = 0; beat < GAME_CONFIG.hopperBeats; beat++) {
      const cell = document.createElement('div');
      cell.className = 'seq-cell';
      cell.dataset.lane = String(lane);
      cell.dataset.beat = String(beat);
      cell.innerHTML = '<span class="seq-dot"></span>';

      // Tap: add selected unit if empty, remove & refund if filled!
      cell.addEventListener('click', () => {
        if (engine.isHopperLocked()) return;
        const existing = engine.sides.player.hopper.find(
          (h) => h.lane === lane && h.beat === beat
        );
        if (existing) {
          engine.removeHopperAt('player', lane, beat);
        } else {
          engine.loadHopper('player', selectedUnitId, lane, beat);
        }
        syncUI();
      });

      // Drag existing unit to reorder timing/lane!
      cell.addEventListener('dragstart', (e) => {
        if (engine.isHopperLocked()) {
          e.preventDefault();
          return;
        }
        const existing = engine.sides.player.hopper.find(
          (h) => h.lane === lane && h.beat === beat
        );
        if (!existing) {
          e.preventDefault();
          return;
        }
        dragPayload = { kind: 'cell', lane, beat };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `cell:${lane}:${beat}`);
      });

      cell.addEventListener('dragover', (e) => {
        if (engine.isHopperLocked() || !dragPayload) return;
        e.preventDefault();
        cell.classList.add('drag-over');
      });

      cell.addEventListener('dragleave', () => {
        cell.classList.remove('drag-over');
      });

      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        if (engine.isHopperLocked() || !dragPayload) return;
        if (dragPayload.kind === 'palette') {
          engine.loadHopper('player', dragPayload.unitId, lane, beat);
        } else if (dragPayload.kind === 'cell') {
          engine.moveHopperCell('player', dragPayload.lane, dragPayload.beat, lane, beat);
        }
        dragPayload = null;
        syncUI();
      });

      cell.addEventListener('dragend', () => {
        dragPayload = null;
        clearDragHover();
      });

      elSeqGrid.appendChild(cell);
      seqCells.push({ lane, beat, el: cell });
    }
  }
}

// Start Wave (Manual — no countdown timer!)
function triggerStartWave() {
  if (engine.phase !== 'prep') return;
  engine.startBattleRound();
  elCommandDeck.classList.remove('landscape-hopper-open');
  syncUI();
}

elBtnStartWave.addEventListener('click', triggerStartWave);
elBtnMobileStart.addEventListener('click', triggerStartWave);
elBtnLandscapeStart.addEventListener('click', triggerStartWave);

elBtnClearHopper.addEventListener('click', () => {
  engine.clearHopper('player');
  syncUI();
});

elBtnUpgradeSlots.addEventListener('click', () => {
  engine.upgradeHopperSlots('player');
  syncUI();
});

elBtnLandscapeHopper.addEventListener('click', () => {
  elCommandDeck.classList.toggle('landscape-hopper-open');
});

elBtnCloseLsHopper.addEventListener('click', () => {
  elCommandDeck.classList.remove('landscape-hopper-open');
});

// Icon Utility Controls
elBtnSpeed.addEventListener('click', () => {
  engine.speed = engine.speed === 1 ? 2 : 1;
  elBtnSpeed.textContent = `${engine.speed}×`;
  elBtnSpeed.classList.toggle('active', engine.speed === 2);
  bumpMenuAutoHide();
});

elBtnPause.addEventListener('click', () => {
  engine.paused = !engine.paused;
  elBtnPause.textContent = engine.paused ? '▶' : '⏸';
  elBtnPause.classList.toggle('active', engine.paused);
  bumpMenuAutoHide();
});

elBtnMute.addEventListener('click', () => {
  sfx.muted = !sfx.muted;
  elBtnMute.textContent = sfx.muted ? '🔇' : '🔊';
  elBtnMute.classList.toggle('active', sfx.muted);
  bumpMenuAutoHide();
});

elBtnHelp.addEventListener('click', () => {
  setMenuOpen(false);
  elHelpOverlay.classList.remove('hidden');
  engine.paused = true;
});

elBtnCloseHelp.addEventListener('click', () => {
  elHelpOverlay.classList.add('hidden');
  engine.paused = false;
  elBtnPause.textContent = '⏸';
  elBtnPause.classList.remove('active');
});

function restartGame() {
  setMenuOpen(false);
  engine.reset('normal');
  engine.paused = false;
  elBtnPause.textContent = '⏸';
  elBtnPause.classList.remove('active');
  elBtnSpeed.textContent = '1×';
  elBtnSpeed.classList.remove('active');
  elGameOverOverlay.classList.add('hidden');
  elCommandDeck.classList.remove('landscape-hopper-open');
  lastInspectorKey = '';
  lastGridKey = '';
  lastSyncedPhase = engine.phase;
  shownGameOver = false;
  if (isPortraitPhone()) {
    setMobileTab('hopper');
  }
  syncUI();
}

elBtnReset.addEventListener('click', restartGame);
elBtnPlayAgain.addEventListener('click', restartGame);

// Mobile Portrait Tabs
let lastSyncedPhase = engine.phase;

function setMobileTab(tab) {
  elCommandDeck.dataset.mobileTab = tab;
  elTabBtnHopper.classList.toggle('active', tab === 'hopper');
  elTabBtnDefense.classList.toggle('active', tab === 'defense');
}

elTabBtnHopper.addEventListener('click', () => setMobileTab('hopper'));
elTabBtnDefense.addEventListener('click', () => setMobileTab('defense'));

// Orientation & Responsive Canvas Sync
function isPortraitPhone() {
  return window.innerWidth <= 760 && window.innerHeight > window.innerWidth;
}

function isLandscapePhone() {
  return window.innerHeight <= 520 && window.innerWidth > window.innerHeight;
}

let lastOrientation = isPortraitPhone() ? 'portrait' : isLandscapePhone() ? 'landscape' : 'desktop';

function handleViewportResize() {
  const portrait = isPortraitPhone();
  const landscape = isLandscapePhone();
  const nextOrientation = portrait ? 'portrait' : landscape ? 'landscape' : 'desktop';

  if (nextOrientation !== lastOrientation) {
    lastOrientation = nextOrientation;
    elCommandDeck.classList.remove('landscape-hopper-open');
    setMenuOpen(false);
    if (portrait) {
      setMobileTab(engine.phase === 'prep' ? 'hopper' : 'defense');
    }
  }

  renderer.resize();
}

window.addEventListener('resize', handleViewportResize);
window.addEventListener('orientationchange', () => {
  handleViewportResize();
  setTimeout(handleViewportResize, 120);
  setTimeout(handleViewportResize, 300);
});
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => renderer.resize()).observe(elArenaWrap);
}
handleViewportResize();

// Canvas Tap / Click Interactions:
// 1st tap on an existing tower selects it (shows range + on-map ⬆ upgrade pill).
// 2nd tap on that selected tower (or its ⬆ pill) upgrades it right on the map — no speed limit!
function tryUpgradeSelectedTower(tower) {
  const upgraded = engine.upgradeTower('player', tower.id);
  if (!upgraded) {
    const stats = engine.getTowerStats(tower);
    if (!stats.nextLevelData) {
      engine.addFloatText(tower.x, tower.y - 18, 'MAX', '#94a3b8', 0.8);
    } else {
      engine.addFloatText(tower.x, tower.y - 18, `${stats.nextLevelData.upgradeCost}⚡`, '#fb7185', 0.8);
    }
  }
}

function handleBoardTap(clientX, clientY, isTouch) {
  setMenuOpen(false);
  if (engine.winner) return;
  const pos = renderer.clientToWorld(clientX, clientY);

  // Check if tapping the on-map UP (Upgrade) or DOWN (Sell) pills around the selected tower
  if (engine.selectedTowerId) {
    const selTower = engine.sides.player.towers.find((t) => t.id === engine.selectedTowerId);
    if (selTower) {
      const hitX = isTouch ? 36 : 32;
      const hitY = isTouch ? 16 : 12;
      const upCenterY = Math.max(14, selTower.y - 29);
      const downCenterY = Math.min(CANVAS_H - 14, selTower.y + 29);

      if (Math.abs(pos.x - selTower.x) <= hitX && Math.abs(pos.y - upCenterY) <= hitY) {
        tryUpgradeSelectedTower(selTower);
        syncUI();
        return;
      }
      if (Math.abs(pos.x - selTower.x) <= hitX && Math.abs(pos.y - downCenterY) <= hitY) {
        engine.sellTower('player', selTower.id);
        syncUI();
        return;
      }
    }
  }

  if (pos.x <= MID_X + 20) {
    const hitRadius = isTouch ? 32 : 22;
    let closestPad = null;
    let closestDist = hitRadius;
    for (const pad of engine.sides.player.pads) {
      const d = Math.hypot(pos.x - pad.wx, pos.y - pad.wy);
      if (d <= closestDist) {
        closestDist = d;
        closestPad = pad;
      }
    }
    if (closestPad) {
      if (closestPad.towerId !== null) {
        if (engine.selectedTowerId === closestPad.towerId) {
          // Already selected -> second tap upgrades directly on the map!
          const tower = engine.sides.player.towers.find((t) => t.id === closestPad.towerId);
          if (tower) tryUpgradeSelectedTower(tower);
        } else {
          // First tap selects it and shows the on-map ⬆ upgrade pill
          engine.selectedTowerId = closestPad.towerId;
        }
        if (isPortraitPhone()) setMobileTab('defense');
      } else if (engine.selectedBuildTower) {
        engine.selectedTowerId = null;
        engine.placeTower('player', closestPad.id, engine.selectedBuildTower);
      }
      syncUI();
      return;
    }
    engine.selectedTowerId = null;
    syncUI();
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    handleBoardTap(e.clientX, e.clientY, true);
  }
});

canvas.addEventListener('click', (e) => {
  if (e.pointerType === 'touch') return;
  handleBoardTap(e.clientX, e.clientY, false);
});

canvas.addEventListener('mousemove', (e) => {
  const pos = renderer.clientToWorld(e.clientX, e.clientY);
  let foundPad = null;
  if (pos.x <= MID_X) {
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

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const key = e.key.toLowerCase();

  if (key === '1') { engine.selectedBuildTower = 'pulse'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '2') { engine.selectedBuildTower = 'mortar'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '3') { engine.selectedBuildTower = 'prism'; engine.selectedTowerId = null; syncUI(); }
  else if (key === 'q') { selectedUnitId = 'striker'; syncUI(); }
  else if (key === 'w') { selectedUnitId = 'breaker'; syncUI(); }
  else if (key === 'e') { selectedUnitId = 'bulwark'; syncUI(); }
  else if (key === 'u' && engine.selectedTowerId) {
    engine.upgradeTower('player', engine.selectedTowerId);
    syncUI();
  } else if (key === 't') {
    engine.upgradeUnitTier('player', selectedUnitId);
    syncUI();
  } else if (e.code === 'Space') {
    e.preventDefault();
    triggerStartWave();
  } else if (e.key === 'Escape') {
    if (!elHelpOverlay.classList.contains('hidden')) {
      elHelpOverlay.classList.add('hidden');
      engine.paused = false;
      elBtnPause.textContent = '⏸';
      elBtnPause.classList.remove('active');
    } else if (elCommandDeck.classList.contains('landscape-hopper-open')) {
      elCommandDeck.classList.remove('landscape-hopper-open');
    } else if (engine.selectedTowerId) {
      engine.selectedTowerId = null;
      syncUI();
    }
  }
});

let lastInspectorKey = '';
let lastGridKey = '';
let shownGameOver = false;

const UNIT_BG_TINT = {
  striker: 'rgba(56, 189, 248, 0.24)',
  breaker: 'rgba(232, 121, 249, 0.24)',
  bulwark: 'rgba(251, 146, 60, 0.24)',
};

function syncUI() {
  const p = engine.sides.player;
  const pInc = engine.getIncomeBreakdown('player');
  const locked = engine.isHopperLocked();

  // Energy Chip
  elPlayerEnergy.textContent = Math.floor(p.energy);
  elPlayerIncome.textContent = `+${pInc.total.toFixed(1)}/s`;

  // Tower Buttons
  elTowerButtons.querySelectorAll('.tower-chip').forEach((btn) => {
    const id = btn.dataset.towerId;
    const def = TOWER_LIST.find((t) => t.id === id);
    btn.classList.toggle('selected', engine.selectedBuildTower === id && !engine.selectedTowerId);
    btn.classList.toggle('cant-afford', p.energy < def.cost);
  });

  // Unit Palette Pills + Individual Unit Tier Upgrade Caps
  const slotInfo = engine.getHopperSlotInfo('player');
  const maxSlots = slotInfo.maxSlots;
  const hopperFull = p.hopper.length >= maxSlots;
  for (const ctrl of unitPaletteControls) {
    const u = ctrl.unit;
    const tierInfo = engine.getUnitTierInfo('player', u.id);
    ctrl.groupEl.classList.toggle('selected', !locked && selectedUnitId === u.id);
    ctrl.pillBtn.disabled = locked;
    ctrl.pillBtn.classList.toggle('cant-afford', locked || hopperFull || p.energy < u.cost);

    const pipCount = Math.max(0, tierInfo.level - 1);
    if (ctrl.pipsEl.childElementCount !== pipCount) {
      ctrl.pipsEl.innerHTML = '<span class="tier-pip"></span>'.repeat(pipCount);
    }

    if (tierInfo.next) {
      ctrl.upBtn.classList.remove('maxed');
      ctrl.upBtn.textContent = `⬆${tierInfo.next.upgradeCost}`;
      ctrl.upBtn.title = `Upgrade ${u.name} to Tier ${tierInfo.next.name} (${tierInfo.next.upgradeCost}⚡)`;
      ctrl.upBtn.disabled = p.energy < tierInfo.next.upgradeCost || Boolean(engine.winner);
    } else {
      ctrl.upBtn.classList.add('maxed');
      ctrl.upBtn.textContent = '★IV';
      ctrl.upBtn.title = `${u.name} Max Tier IV`;
      ctrl.upBtn.disabled = true;
    }
  }

  // Hopper Actions & Slot Capacity Level (Lv 1 -> Lv 5: 3 -> 5 -> 7 -> 9 -> 12)
  elHopperPanel.classList.toggle('locked', locked);
  elHopperCountBadge.textContent = locked
    ? `🔒 ${p.hopper.length}/${maxSlots}`
    : `${p.hopper.length}/${maxSlots}`;
  elBtnClearHopper.disabled = locked || p.hopper.length === 0;

  if (slotInfo.next) {
    const addSlots = slotInfo.next.slots - maxSlots;
    elBtnUpgradeSlots.classList.remove('maxed');
    elBtnUpgradeSlots.textContent = `+${addSlots}·${slotInfo.next.upgradeCost}⚡`;
    elBtnUpgradeSlots.title = `Upgrade Slots Lv ${slotInfo.level} (${maxSlots}) → Lv ${slotInfo.next.level} (${slotInfo.next.slots}) for ${slotInfo.next.upgradeCost}⚡`;
    elBtnUpgradeSlots.disabled = p.energy < slotInfo.next.upgradeCost || Boolean(engine.winner);
  } else {
    elBtnUpgradeSlots.classList.add('maxed');
    elBtnUpgradeSlots.textContent = '★L5';
    elBtnUpgradeSlots.title = `Hopper Slots Max Lv 5 (${maxSlots} slots)`;
    elBtnUpgradeSlots.disabled = true;
  }

  // Play Buttons & Mobile Tabs
  const isPrep = engine.phase === 'prep';
  elBtnStartWave.disabled = !isPrep;
  elBtnStartWave.textContent = isPrep ? '▶' : '🔒';
  elBtnMobileStart.disabled = !isPrep;
  elBtnMobileStart.textContent = isPrep ? '▶' : '🔒';
  elBtnLandscapeStart.disabled = !isPrep;

  const tabHopperLabel = locked
    ? `🔒 ${p.hopper.length}/${maxSlots}`
    : `◫ ${p.hopper.length}/${maxSlots}`;
  elTabBtnHopper.textContent = tabHopperLabel;
  elBtnLandscapeHopper.textContent = tabHopperLabel;
  elTabBtnDefense.textContent = `⬡ ${p.towers.length}`;

  if (engine.phase !== lastSyncedPhase) {
    lastSyncedPhase = engine.phase;
    elCommandDeck.classList.remove('landscape-hopper-open');
    if (isPortraitPhone()) {
      if (engine.phase === 'battle') setMobileTab('defense');
      else if (engine.phase === 'prep') setMobileTab('hopper');
    }
  }

  // Update 3x6 Time-Step Sequencer Grid + Live Sweeping Playhead
  const activeBeat =
    engine.phase === 'battle'
      ? Math.floor(engine.waveElapsed / GAME_CONFIG.beatIntervalSec)
      : -1;

  const tiersKey = `${p.unitTiers.striker}${p.unitTiers.breaker}${p.unitTiers.bulwark}`;
  const gridKey =
    `${engine.phase}|${activeBeat}|${tiersKey}|` +
    p.hopper.map((h) => `${h.lane}:${h.beat}:${h.unitId}:${h.deployed ? 1 : 0}`).join(',');

  if (gridKey !== lastGridKey) {
    lastGridKey = gridKey;
    const byKey = new Map();
    for (const h of p.hopper) {
      byKey.set(`${h.lane}:${h.beat}`, h);
    }

    for (const c of seqCells) {
      const item = byKey.get(`${c.lane}:${c.beat}`);
      const isPlayhead = engine.phase === 'battle' && c.beat === activeBeat;
      c.el.classList.toggle('locked', locked);
      c.el.classList.toggle('playhead', isPlayhead);

      if (item) {
        const uDef = UNITS[item.unitId];
        const uTier = p.unitTiers[item.unitId] || 1;
        const pipHtml =
          uTier >= 2
            ? `<span class="cell-pips">${'<span class="tier-pip"></span>'.repeat(uTier - 1)}</span>`
            : '';
        c.el.classList.add('filled');
        c.el.classList.toggle('deployed', Boolean(item.deployed));
        c.el.draggable = !locked;
        c.el.style.setProperty('--cell-color', uDef.color);
        c.el.style.setProperty('--cell-bg', UNIT_BG_TINT[item.unitId] || 'rgba(56,189,248,0.22)');
        c.el.style.setProperty('--cell-glow', `${uDef.color}44`);
        c.el.innerHTML = `<span class="shape-icon shape-lg shape-${uDef.shape}" style="background:${uDef.color}"></span>${pipHtml}`;
      } else {
        c.el.classList.remove('filled', 'deployed');
        c.el.draggable = false;
        c.el.style.removeProperty('--cell-color');
        c.el.style.removeProperty('--cell-bg');
        c.el.style.removeProperty('--cell-glow');
        c.el.innerHTML = '<span class="seq-dot"></span>';
      }
    }
  }

  // Icon-First Tower Inspector
  const selTower = p.towers.find((t) => t.id === engine.selectedTowerId);
  const inspectorKey = selTower
    ? `${selTower.id}:${selTower.level}:${selTower.kills}:${Math.floor(p.energy >= (engine.getTowerStats(selTower).nextLevelData?.upgradeCost || 9999))}`
    : 'none';

  if (inspectorKey !== lastInspectorKey) {
    lastInspectorKey = inspectorKey;
    elDefensePanel.classList.toggle('has-selection', Boolean(selTower));
    if (!selTower) {
      elTowerInspector.innerHTML = '<span class="inspector-empty">⬡ → ⬆ ⚡</span>';
    } else {
      const stats = engine.getTowerStats(selTower);
      const refund = Math.round(selTower.totalInvested * GAME_CONFIG.sellRefundRatio);
      const next = stats.nextLevelData;
      const canUpgrade = next && p.energy >= next.upgradeCost;

      elTowerInspector.innerHTML = `
        <div class="inspector-info">
          <span class="shape-icon shape-${stats.def.shape}" style="background:${stats.def.color}"></span>
          <span>Lv${selTower.level}</span>
          <span class="inspector-gen">+${stats.genPerSec.toFixed(1)}⚡/s</span>
        </div>
        <div class="inspector-actions">
          ${
            next
              ? `<button id="btn-upgrade-tower" class="upgrade-btn" ${canUpgrade ? '' : 'disabled'} title="Upgrade Tower (U)">
                  ⬆ Lv${next.level} · ${next.upgradeCost}⚡
                 </button>`
              : `<button class="upgrade-btn" disabled>★ MAX</button>`
          }
          <button id="btn-sell-tower" class="sell-btn" title="Sell Tower">🗑 +${refund}⚡</button>
          <button id="btn-deselect-tower" class="inspector-close-btn" title="Close">✕</button>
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
      const deselBtn = document.getElementById('btn-deselect-tower');
      if (deselBtn) {
        deselBtn.addEventListener('click', () => {
          engine.selectedTowerId = null;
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
    elGameOverTitle.textContent = won ? 'Opponent Core Destroyed' : 'Your Core Fell';
    elGameOverStats.innerHTML = `
      <div class="modal-stat-box"><span class="lbl">Waves</span><span class="val">${engine.round}</span></div>
      <div class="modal-stat-box"><span class="lbl">Kills</span><span class="val">${p.kills}</span></div>
      <div class="modal-stat-box"><span class="lbl">Clashes</span><span class="val">${p.clashWins}</span></div>
      <div class="modal-stat-box"><span class="lbl">Income</span><span class="val">+${pInc.total.toFixed(1)}/s</span></div>
    `;
    elGameOverOverlay.classList.remove('hidden');
  } else if (!engine.winner) {
    shownGameOver = false;
  }
}

initTowerButtons();
initUnitPalette();
initSequencerGrid();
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
