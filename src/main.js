import {
  CANVAS_H,
  GAME_CONFIG,
  TOWER_LIST,
  UNIT_LIST,
  UNITS,
} from './config.js?v=16';
import { GameEngine } from './game.js?v=16';
import { GameRenderer } from './renderer.js?v=16';
import { sfx } from './audio.js?v=16';
import {
  RoomConnection,
  buildRoomUrl,
  generateRoomCode,
  readRoomFromUrl,
  renderQrToCanvas,
  sanitizeRoomCode,
  setUrlRoomParam,
} from './net.js?v=16';

const canvas = document.getElementById('game-canvas');
const engine = new GameEngine('normal');
const renderer = new GameRenderer(canvas);

// DOM references
const elArenaWrap = document.getElementById('arena-wrap');
const elPlayerEnergy = document.getElementById('player-energy');
const elPlayerIncome = document.getElementById('player-income');
const elPvpPill = document.getElementById('pvp-status-pill');
const elPvpPillText = document.getElementById('pvp-pill-text');

const elUtilityDock = document.getElementById('utility-dock');
const elBtnMenuToggle = document.getElementById('btn-menu-toggle');
const elBtnPvp = document.getElementById('btn-pvp');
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

const elTowerButtons = document.getElementById('tower-buttons');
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

// 2P Room Modal references
const elPvpOverlay = document.getElementById('pvp-overlay');
const elPvpStatusMsg = document.getElementById('pvp-status-msg');
const elPvpHostBox = document.getElementById('pvp-host-box');
const elPvpEntryBox = document.getElementById('pvp-entry-box');
const elPvpRoomCode = document.getElementById('pvp-room-code');
const elPvpShareUrl = document.getElementById('pvp-share-url');
const elPvpQrCanvas = document.getElementById('pvp-qr-canvas');
const elBtnCreateRoom = document.getElementById('btn-create-room');
const elBtnShareLink = document.getElementById('btn-share-link');
const elBtnNewRoom = document.getElementById('btn-new-room');
const elPvpJoinInput = document.getElementById('pvp-join-input');
const elBtnJoinRoom = document.getElementById('btn-join-room');
const elBtnLeavePvp = document.getElementById('btn-leave-pvp');
const elBtnClosePvp = document.getElementById('btn-close-pvp');

// Selected unit brush & drag state
let selectedUnitId = 'striker';
let dragPayload = null;
let lastGridKey = '';
let shownGameOver = false;
let stateSyncAccum = 0;

// =========================================================
// 2-PLAYER WEBRTC CONNECTION (PEERJS)
// =========================================================
function setPvpModalStatus(text, tone = '') {
  elPvpStatusMsg.textContent = text;
  elPvpStatusMsg.className = `pvp-status-msg${tone ? ' ' + tone : ''}`;
}

function broadcastStateNow() {
  if (engine.mode === 'pvp_host' && net.connected) {
    net.send({ type: 'state', snap: engine.serializeForGuest() });
  }
}

function applyGameAction(side, action) {
  if (!action) return false;
  let ok = false;
  switch (action.kind) {
    case 'placeTower':
      ok = engine.placeTower(side, action.padId, action.towerType);
      break;
    case 'upgradeTower': {
      const tower = engine.sides[side].towers.find((t) => t.id === action.towerId);
      if (tower) {
        ok = engine.upgradeTower(side, tower.id);
        if (!ok && side === engine.localSide) {
          const stats = engine.getTowerStats(tower);
          if (!stats.nextLevelData) {
            engine.addFloatText(tower.x, tower.y - 18, 'MAX', '#94a3b8', 0.8);
          } else {
            engine.addFloatText(tower.x, tower.y - 18, `${stats.nextLevelData.upgradeCost}⚡`, '#fb7185', 0.8);
          }
        }
      }
      break;
    }
    case 'sellTower':
      ok = engine.sellTower(side, action.towerId);
      break;
    case 'loadHopper':
      ok = engine.loadHopper(side, action.unitId, action.lane, action.beat);
      break;
    case 'removeHopperAt':
      ok = engine.removeHopperAt(side, action.lane, action.beat);
      break;
    case 'moveHopperCell':
      ok = engine.moveHopperCell(side, action.fromLane, action.fromBeat, action.toLane, action.toBeat);
      break;
    case 'clearHopper':
      ok = engine.clearHopper(side);
      break;
    case 'upgradeUnitTier':
      ok = engine.upgradeUnitTier(side, action.unitId);
      break;
    case 'upgradeSlots':
      ok = engine.upgradeHopperSlots(side);
      break;
    case 'toggleReady':
      ok = engine.toggleReady(side);
      break;
    case 'rematch':
      engine.reset('normal', engine.mode);
      elGameOverOverlay.classList.add('hidden');
      shownGameOver = false;
      lastGridKey = '';
      ok = true;
      break;
  }
  return ok;
}

function dispatchLocalAction(action) {
  if (engine.mode === 'pvp_guest') {
    if (!net.connected) return;
    // Play crisp immediate audio feedback for guest sequencer taps
    if (action.kind === 'loadHopper') sfx.seqUnitNote(action.unitId, action.lane, true);
    net.send({ type: 'action', action });
    return;
  }
  applyGameAction(engine.localSide, action);
  if (engine.mode === 'pvp_host') {
    broadcastStateNow();
  }
  syncUI();
}

const net = new RoomConnection({
  onStatus(msg) {
    setPvpModalStatus(msg);
  },
  onConnected(role, code) {
    setPvpModalStatus(`Connected to room ${code}! Starting 2P match...`, 'ok');
    elPvpOverlay.classList.add('hidden');
    elGameOverOverlay.classList.add('hidden');
    elBtnLeavePvp.classList.remove('hidden');
    shownGameOver = false;
    lastGridKey = '';

    if (role === 'host') {
      engine.reset('normal', 'pvp_host');
      broadcastStateNow();
    } else {
      engine.reset('normal', 'pvp_guest');
    }
    if (isPortraitPhone()) setMobileTab('hopper');
    renderer.resize();
    syncUI();
  },
  onMessage(msg) {
    if (!msg) return;
    if (engine.mode === 'pvp_host' && msg.type === 'action') {
      applyGameAction('ai', msg.action);
      broadcastStateNow();
      syncUI();
    } else if (engine.mode === 'pvp_guest' && msg.type === 'state') {
      engine.applyHostSnapshot(msg.snap);
      syncUI();
    }
  },
  onDisconnect(reason) {
    if (engine.isPvP()) {
      setPvpModalStatus(reason || 'Opponent disconnected.', 'error');
      elPvpOverlay.classList.remove('hidden');
    }
    syncUI();
  },
  onError(errMsg) {
    setPvpModalStatus(errMsg, 'error');
    elPvpOverlay.classList.remove('hidden');
    syncUI();
  },
});

function showHostRoomUI(code) {
  const url = buildRoomUrl(code);
  setUrlRoomParam(code);
  elPvpRoomCode.textContent = code;
  elPvpShareUrl.value = url;
  elPvpHostBox.classList.remove('hidden');
  elPvpEntryBox.classList.add('hidden');
  elBtnLeavePvp.classList.remove('hidden');
  renderQrToCanvas(elPvpQrCanvas, url);
}

function showEntryRoomUI() {
  elPvpHostBox.classList.add('hidden');
  elPvpEntryBox.classList.remove('hidden');
  elBtnLeavePvp.classList.toggle('hidden', !engine.isPvP() && !net.roomCode);
}

function startHosting(code = generateRoomCode()) {
  showHostRoomUI(code);
  net.hostRoom(code);
  syncUI();
}

function leavePvpToSolo() {
  net.disconnect(true);
  setUrlRoomParam('');
  engine.reset('normal', 'solo');
  elPvpOverlay.classList.add('hidden');
  elGameOverOverlay.classList.add('hidden');
  showEntryRoomUI();
  setPvpModalStatus('Share a unique room link—when two players open it, you play live!');
  lastGridKey = '';
  shownGameOver = false;
  renderer.resize();
  syncUI();
}

elBtnPvp.addEventListener('click', () => {
  setMenuOpen(false);
  if (net.roomCode && net.role === 'host') {
    showHostRoomUI(net.roomCode);
  } else {
    showEntryRoomUI();
  }
  elPvpOverlay.classList.remove('hidden');
});

elPvpPill.addEventListener('click', () => {
  if (net.roomCode && net.role === 'host') {
    showHostRoomUI(net.roomCode);
  } else {
    showEntryRoomUI();
  }
  elPvpOverlay.classList.remove('hidden');
});

elBtnCreateRoom.addEventListener('click', () => startHosting(generateRoomCode()));
elBtnNewRoom.addEventListener('click', () => startHosting(generateRoomCode()));

elBtnShareLink.addEventListener('click', async () => {
  const url = elPvpShareUrl.value;
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Hopper TD — 2P Match',
        text: `Join my Hopper TD match (Room ${elPvpRoomCode.textContent})`,
        url,
      });
      return;
    } catch {
      // fall back to clipboard if user cancels or share unavailable
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    elBtnShareLink.textContent = 'Copied ✓';
    setTimeout(() => { elBtnShareLink.textContent = 'Share / Copy Link'; }, 1800);
  } catch {
    elPvpShareUrl.select();
    document.execCommand('copy');
    elBtnShareLink.textContent = 'Copied ✓';
    setTimeout(() => { elBtnShareLink.textContent = 'Share / Copy Link'; }, 1800);
  }
});

elBtnJoinRoom.addEventListener('click', () => {
  const code = sanitizeRoomCode(elPvpJoinInput.value);
  if (!code) {
    setPvpModalStatus('Enter a 4-letter room code to join.', 'error');
    return;
  }
  setUrlRoomParam(code);
  elBtnLeavePvp.classList.remove('hidden');
  net.joinRoom(code);
});

elPvpJoinInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') elBtnJoinRoom.click();
});

elBtnLeavePvp.addEventListener('click', leavePvpToSolo);
elBtnClosePvp.addEventListener('click', () => {
  elPvpOverlay.classList.add('hidden');
});

// =========================================================
// AUTO-HIDING MOBILE UTILITY MENU
// =========================================================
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

// =========================================================
// DECK & 3x6 STEP SEQUENCER INITIALIZATION
// =========================================================
function initTowerButtons() {
  elTowerButtons.innerHTML = '';
  for (const t of TOWER_LIST) {
    const btn = document.createElement('button');
    btn.className = 'tower-chip';
    btn.dataset.towerId = t.id;
    btn.style.setProperty('--chip-color', t.color);
    btn.title = `${t.name} (${t.role}) — ${t.cost}⚡ [Key ${t.key}]`;
    btn.innerHTML = `
      <span class="shape-icon shape-tower shape-${t.shape}" style="background:${t.color}"></span>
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

const unitPaletteControls = [];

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
      dispatchLocalAction({ kind: 'upgradeUnitTier', unitId: u.id });
    });

    groupEl.appendChild(pillBtn);
    groupEl.appendChild(upBtn);
    elUnitPalette.appendChild(groupEl);
    unitPaletteControls.push({ unit: u, groupEl, pillBtn, pipsEl, upBtn });
  }
}

const seqCells = [];
const seqBeatLeds = [];

function clearDragHover() {
  for (const c of seqCells) c.el.classList.remove('drag-over');
}

function initSequencerGrid() {
  elSeqGrid.innerHTML = '';
  seqCells.length = 0;
  seqBeatLeds.length = 0;

  const spacer = document.createElement('div');
  spacer.className = 'seq-led-spacer';
  elSeqGrid.appendChild(spacer);

  for (let beat = 0; beat < GAME_CONFIG.hopperBeats; beat++) {
    const led = document.createElement('div');
    led.className = `seq-beat-led${beat % 3 === 0 ? ' downbeat' : ''}`;
    elSeqGrid.appendChild(led);
    seqBeatLeds.push(led);
  }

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

      cell.addEventListener('click', () => {
        if (engine.isHopperLocked()) return;
        const myHopper = engine.sides[engine.localSide].hopper;
        const existing = myHopper.find((h) => h.lane === lane && h.beat === beat);
        if (existing) {
          dispatchLocalAction({ kind: 'removeHopperAt', lane, beat });
        } else {
          dispatchLocalAction({ kind: 'loadHopper', unitId: selectedUnitId, lane, beat });
        }
      });

      cell.addEventListener('dragstart', (e) => {
        if (engine.isHopperLocked()) {
          e.preventDefault();
          return;
        }
        const myHopper = engine.sides[engine.localSide].hopper;
        const existing = myHopper.find((h) => h.lane === lane && h.beat === beat);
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
          dispatchLocalAction({ kind: 'loadHopper', unitId: dragPayload.unitId, lane, beat });
        } else if (dragPayload.kind === 'cell') {
          dispatchLocalAction({
            kind: 'moveHopperCell',
            fromLane: dragPayload.lane,
            fromBeat: dragPayload.beat,
            toLane: lane,
            toBeat: beat,
          });
        }
        dragPayload = null;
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

// Start Wave / Toggle Ready in 2P
function triggerStartWave() {
  if (engine.phase !== 'prep') return;
  elCommandDeck.classList.remove('landscape-hopper-open');
  dispatchLocalAction({ kind: 'toggleReady' });
}

elBtnStartWave.addEventListener('click', triggerStartWave);
elBtnMobileStart.addEventListener('click', triggerStartWave);
elBtnLandscapeStart.addEventListener('click', triggerStartWave);

elBtnClearHopper.addEventListener('click', () => {
  dispatchLocalAction({ kind: 'clearHopper' });
});

elBtnUpgradeSlots.addEventListener('click', () => {
  dispatchLocalAction({ kind: 'upgradeSlots' });
});

elBtnLandscapeHopper.addEventListener('click', () => {
  elCommandDeck.classList.toggle('landscape-hopper-open');
});

elBtnCloseLsHopper.addEventListener('click', () => {
  elCommandDeck.classList.remove('landscape-hopper-open');
});

// Utility Controls
elBtnSpeed.addEventListener('click', () => {
  if (engine.isPvP()) return;
  engine.speed = engine.speed === 1 ? 2 : 1;
  elBtnSpeed.textContent = `${engine.speed}×`;
  elBtnSpeed.classList.toggle('active', engine.speed === 2);
  bumpMenuAutoHide();
});

elBtnPause.addEventListener('click', () => {
  if (engine.isPvP()) return;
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
  if (!engine.isPvP()) engine.paused = true;
});

elBtnCloseHelp.addEventListener('click', () => {
  elHelpOverlay.classList.add('hidden');
  if (!engine.isPvP()) {
    engine.paused = false;
    elBtnPause.textContent = '⏸';
    elBtnPause.classList.remove('active');
  }
});

function restartGame() {
  setMenuOpen(false);
  if (engine.isPvP()) {
    dispatchLocalAction({ kind: 'rematch' });
    return;
  }
  engine.reset('normal', 'solo');
  engine.paused = false;
  elBtnPause.textContent = '⏸';
  elBtnPause.classList.remove('active');
  elBtnSpeed.textContent = '1×';
  elBtnSpeed.classList.remove('active');
  elGameOverOverlay.classList.add('hidden');
  elCommandDeck.classList.remove('landscape-hopper-open');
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

// =========================================================
// CANVAS TAP / CLICK INTERACTIONS (Works seamlessly for Solo, Host, AND mirrored Guest!)
// =========================================================
function handleBoardTap(clientX, clientY, isTouch) {
  setMenuOpen(false);
  if (engine.winner) return;
  const pos = renderer.clientToWorld(clientX, clientY);
  const mySide = engine.localSide;
  const myState = engine.sides[mySide];

  // Check on-map UP (Upgrade) & DOWN (Sell) pills around currently selected local tower
  if (engine.selectedTowerId) {
    const selTower = myState.towers.find((t) => t.id === engine.selectedTowerId);
    if (selTower) {
      const isMobile = isTouch || window.innerWidth <= 920 || window.innerHeight <= 520;
      const hitX = isMobile ? 52 : 34;
      const hitY = isMobile ? 21 : 12;
      const offset = isMobile ? 36 : 29;
      const padEdge = isMobile ? 20 : 14;
      const upCenterY = Math.max(padEdge, selTower.y - offset);
      const downCenterY = Math.min(CANVAS_H - padEdge, selTower.y + offset);

      if (Math.abs(pos.x - selTower.x) <= hitX && Math.abs(pos.y - upCenterY) <= hitY) {
        dispatchLocalAction({ kind: 'upgradeTower', towerId: selTower.id });
        return;
      }
      if (Math.abs(pos.x - selTower.x) <= hitX && Math.abs(pos.y - downCenterY) <= hitY) {
        engine.selectedTowerId = null;
        dispatchLocalAction({ kind: 'sellTower', towerId: selTower.id });
        return;
      }
    }
  }

  // Check local player's own pads (works for both Left Host pads & Right Guest pads automatically!)
  const hitRadius = isTouch ? 32 : 22;
  let closestPad = null;
  let closestDist = hitRadius;
  for (const pad of myState.pads) {
    const d = Math.hypot(pos.x - pad.wx, pos.y - pad.wy);
    if (d <= closestDist) {
      closestDist = d;
      closestPad = pad;
    }
  }
  if (closestPad) {
    if (closestPad.towerId !== null) {
      if (engine.selectedTowerId === closestPad.towerId) {
        dispatchLocalAction({ kind: 'upgradeTower', towerId: closestPad.towerId });
      } else {
        engine.selectedTowerId = closestPad.towerId;
        syncUI();
      }
      if (isPortraitPhone()) setMobileTab('defense');
    } else if (engine.selectedBuildTower) {
      engine.selectedTowerId = null;
      dispatchLocalAction({ kind: 'placeTower', padId: closestPad.id, towerType: engine.selectedBuildTower });
    }
    return;
  }

  engine.selectedTowerId = null;
  syncUI();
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
  const myPads = engine.sides[engine.localSide].pads;
  let foundPad = null;
  for (const pad of myPads) {
    if (Math.hypot(pos.x - pad.wx, pos.y - pad.wy) <= 20) {
      foundPad = pad.id;
      break;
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
    dispatchLocalAction({ kind: 'upgradeTower', towerId: engine.selectedTowerId });
  } else if (key === 't') {
    dispatchLocalAction({ kind: 'upgradeUnitTier', unitId: selectedUnitId });
  } else if (e.code === 'Space') {
    e.preventDefault();
    triggerStartWave();
  } else if (e.key === 'Escape') {
    if (!elHelpOverlay.classList.contains('hidden')) {
      elHelpOverlay.classList.add('hidden');
      if (!engine.isPvP()) {
        engine.paused = false;
        elBtnPause.textContent = '⏸';
        elBtnPause.classList.remove('active');
      }
    } else if (!elPvpOverlay.classList.contains('hidden')) {
      elPvpOverlay.classList.add('hidden');
    } else if (elCommandDeck.classList.contains('landscape-hopper-open')) {
      elCommandDeck.classList.remove('landscape-hopper-open');
    } else if (engine.selectedTowerId) {
      engine.selectedTowerId = null;
      syncUI();
    }
  }
});

// =========================================================
// UI SYNC
// =========================================================
const UNIT_BG_TINT = {
  striker: 'rgba(56, 189, 248, 0.24)',
  breaker: 'rgba(232, 121, 249, 0.24)',
  bulwark: 'rgba(251, 146, 60, 0.24)',
};

function syncUI() {
  const mySide = engine.localSide;
  const oppSide = engine.getOpponent(mySide);
  const p = engine.sides[mySide];
  const pInc = engine.getIncomeBreakdown(mySide);
  const locked = engine.isHopperLocked();
  const isPvp = engine.isPvP();

  // Energy Chip
  elPlayerEnergy.textContent = Math.floor(p.energy);
  elPlayerIncome.textContent = `+${pInc.total.toFixed(1)}/s`;

  // 2P Status Pill & Speed/Pause Lock in PvP
  elBtnPvp.classList.toggle('active', isPvp && net.connected);
  elBtnSpeed.style.display = isPvp ? 'none' : '';
  elBtnPause.style.display = isPvp ? 'none' : '';

  if (isPvp || net.roomCode) {
    elPvpPill.classList.remove('hidden');
    const oppReady = isPvp && engine.phase === 'prep' && engine.ready[oppSide];
    const myReady = isPvp && engine.phase === 'prep' && engine.ready[mySide];
    elPvpPill.classList.toggle('waiting', !net.connected || oppReady || myReady);
    if (!net.connected) {
      elPvpPillText.textContent = `${net.roomCode || '2P'}…`;
    } else if (oppReady && !myReady) {
      elPvpPillText.textContent = `${net.roomCode} · Ready!`;
    } else if (myReady && !oppReady) {
      elPvpPillText.textContent = `${net.roomCode} · Wait…`;
    } else {
      elPvpPillText.textContent = `2P · ${net.roomCode}`;
    }
  } else {
    elPvpPill.classList.add('hidden');
  }

  // Tower Buttons
  elTowerButtons.querySelectorAll('.tower-chip').forEach((btn) => {
    const id = btn.dataset.towerId;
    const def = TOWER_LIST.find((t) => t.id === id);
    btn.classList.toggle('selected', engine.selectedBuildTower === id && !engine.selectedTowerId);
    btn.classList.toggle('cant-afford', p.energy < def.cost);
  });

  // Unit Palette Pills + Individual Unit Tier Upgrade Caps
  const slotInfo = engine.getHopperSlotInfo(mySide);
  const maxSlots = slotInfo.maxSlots;
  const hopperFull = p.hopper.length >= maxSlots;
  for (const ctrl of unitPaletteControls) {
    const u = ctrl.unit;
    const tierInfo = engine.getUnitTierInfo(mySide, u.id);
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

  // Hopper Actions & Slot Capacity Level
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

  // Play / Ready Buttons & Mobile Tabs
  const isPrep = engine.phase === 'prep';
  const myReady = isPvp && isPrep && engine.ready[mySide];
  const playGlyph = !isPrep ? '🔒' : myReady ? '✓' : '▶';

  elBtnStartWave.disabled = !isPrep;
  elBtnStartWave.textContent = playGlyph;
  elBtnStartWave.classList.toggle('is-ready', myReady);

  elBtnMobileStart.disabled = !isPrep;
  elBtnMobileStart.textContent = playGlyph;
  elBtnMobileStart.classList.toggle('is-ready', myReady);

  elBtnLandscapeStart.disabled = !isPrep;
  elBtnLandscapeStart.textContent = playGlyph;
  elBtnLandscapeStart.classList.toggle('is-ready', myReady);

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

  // Update 3x6 Step Sequencer Grid + 6-Beat LED Strip
  const activeBeat =
    engine.phase === 'battle'
      ? Math.floor(engine.waveElapsed / GAME_CONFIG.beatIntervalSec)
      : -1;

  const tiersKey = `${p.unitTiers.striker}${p.unitTiers.breaker}${p.unitTiers.bulwark}`;
  const gridKey =
    `${mySide}|${engine.phase}|${activeBeat}|${tiersKey}|` +
    p.hopper.map((h) => `${h.lane}:${h.beat}:${h.unitId}:${h.deployed ? 1 : 0}`).join(',');

  if (gridKey !== lastGridKey) {
    lastGridKey = gridKey;
    const byKey = new Map();
    for (const h of p.hopper) {
      byKey.set(`${h.lane}:${h.beat}`, h);
    }

    for (let b = 0; b < seqBeatLeds.length; b++) {
      const isActive = engine.phase === 'battle' && b === activeBeat;
      const hasHit = isActive && p.hopper.some((h) => h.beat === b);
      seqBeatLeds[b].classList.toggle('active', isActive);
      seqBeatLeds[b].classList.toggle('has-hit', hasHit);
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

  // Game Over Overlay
  if (engine.winner && !shownGameOver) {
    shownGameOver = true;
    const won = engine.winner === mySide;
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

// Auto-join if opened with a shareable ?room=XXXX link!
const initialRoom = readRoomFromUrl();
if (initialRoom) {
  elPvpJoinInput.value = initialRoom;
  elBtnLeavePvp.classList.remove('hidden');
  elPvpOverlay.classList.remove('hidden');
  net.joinRoom(initialRoom);
}

let lastTime = performance.now();
let uiTimer = 0;

function frame(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  engine.step(dt);
  renderer.render(engine);

  // Host streams authoritative state snapshots at 20 Hz during active PvP waves
  if (engine.mode === 'pvp_host' && net.connected) {
    stateSyncAccum += dt;
    const interval = engine.phase === 'battle' ? 0.05 : 0.25;
    if (stateSyncAccum >= interval) {
      stateSyncAccum = 0;
      broadcastStateNow();
    }
  }

  uiTimer += dt;
  if (uiTimer >= 0.08) {
    uiTimer = 0;
    syncUI();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
