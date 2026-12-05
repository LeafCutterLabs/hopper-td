import {
  GAME_CONFIG,
  MID_X,
  TOWER_LIST,
  UNIT_LIST,
  evaluateHopperSynergies,
} from './config.js?v=6';
import { GameEngine } from './game.js?v=6';
import { GameRenderer } from './renderer.js?v=6';
import { sfx } from './audio.js?v=6';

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
const elHopperCountBadge = document.getElementById('hopper-count-badge');
const elBtnUpgradeHopper = document.getElementById('btn-upgrade-hopper');
const elBtnClearHopper = document.getElementById('btn-clear-hopper');
const elHopperMatrix = document.getElementById('hopper-matrix');
const elSynergyRow = document.getElementById('synergy-row');
const elBtnStartWave = document.getElementById('btn-start-wave');

const elGameOverOverlay = document.getElementById('gameover-overlay');
const elGameOverBadge = document.getElementById('gameover-badge');
const elGameOverTitle = document.getElementById('gameover-title');
const elGameOverSub = document.getElementById('gameover-sub');
const elGameOverStats = document.getElementById('gameover-stats');
const elBtnPlayAgain = document.getElementById('btn-play-again');

const elHelpOverlay = document.getElementById('help-overlay');
const elBtnCloseHelp = document.getElementById('btn-close-help');

// Auto-hiding mobile utility menu timer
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

// Build Tower Cards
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
}

// Build Static 3x3 Hopper Matrix Skeleton (Rows: North/Center/South, Cols: Striker/Breaker/Bulwark)
const LANES = [
  { id: 0, label: 'NORTH' },
  { id: 1, label: 'CENTER' },
  { id: 2, label: 'SOUTH' },
];

const matrixCells = []; // [{ lane, unit, cellEl, addBtn, subBtn }]

function initHopperMatrix() {
  elHopperMatrix.innerHTML = '';
  matrixCells.length = 0;

  // Top-left corner
  const corner = document.createElement('div');
  corner.className = 'mx-corner';
  corner.textContent = 'PATH';
  elHopperMatrix.appendChild(corner);

  // Column headers (3 RPS Units)
  for (const u of UNIT_LIST) {
    const hdr = document.createElement('div');
    hdr.className = 'mx-col-hdr';
    hdr.innerHTML = `
      <span class="mx-col-top" style="color:${u.color}">
        <span class="shape-dot shape-${u.shape}" style="background:${u.color}"></span>
        ${u.short}
      </span>
      <span class="mx-col-cost">${u.cost}⚡</span>
    `;
    elHopperMatrix.appendChild(hdr);
  }

  // 3 Rows (North, Center, South) x 3 Columns (Striker, Breaker, Bulwark)
  for (const lane of LANES) {
    const rowLbl = document.createElement('div');
    rowLbl.className = `mx-row-lbl lane-${lane.id}`;
    rowLbl.textContent = lane.label;
    elHopperMatrix.appendChild(rowLbl);

    for (const u of UNIT_LIST) {
      const cellEl = document.createElement('div');
      cellEl.className = 'mx-cell';
      cellEl.style.setProperty('--cell-color', u.color);

      const subBtn = document.createElement('button');
      subBtn.className = 'mx-sub-btn';
      subBtn.textContent = '−';
      subBtn.title = `Remove 1 ${u.name} from ${lane.label}`;
      subBtn.style.display = 'none';
      subBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.removeHopperCell('player', lane.id, u.id);
        syncUI();
      });

      const addBtn = document.createElement('button');
      addBtn.className = 'mx-add-btn';
      addBtn.textContent = '+';
      addBtn.title = `Add ${u.name} (${u.cost}⚡) to ${lane.label}`;
      addBtn.addEventListener('click', () => {
        engine.loadHopper('player', u.id, lane.id);
        syncUI();
      });

      cellEl.appendChild(subBtn);
      cellEl.appendChild(addBtn);
      elHopperMatrix.appendChild(cellEl);
      matrixCells.push({ lane: lane.id, unit: u, cellEl, addBtn, subBtn });
    }
  }
}

// Start Wave Triggers (Manual — no rushing countdown!)
function triggerStartWave() {
  if (engine.phase !== 'prep') return;
  engine.startBattleRound();
  elCommandDeck.classList.remove('landscape-hopper-open');
  syncUI();
}

elBtnStartWave.addEventListener('click', triggerStartWave);
elBtnMobileStart.addEventListener('click', triggerStartWave);
elBtnLandscapeStart.addEventListener('click', triggerStartWave);

elBtnUpgradeHopper.addEventListener('click', () => {
  engine.upgradeHopperTier('player');
  syncUI();
});

elBtnClearHopper.addEventListener('click', () => {
  engine.clearHopper('player');
  syncUI();
});

elBtnLandscapeHopper.addEventListener('click', () => {
  elCommandDeck.classList.toggle('landscape-hopper-open');
});

elBtnCloseLsHopper.addEventListener('click', () => {
  elCommandDeck.classList.remove('landscape-hopper-open');
});

// Utility Controls (Speed, Pause, Sound, Help, Restart)
elBtnSpeed.addEventListener('click', () => {
  engine.speed = engine.speed === 1 ? 2 : 1;
  elBtnSpeed.textContent = `${engine.speed}x`;
  elBtnSpeed.classList.toggle('active', engine.speed === 2);
  bumpMenuAutoHide();
});

elBtnPause.addEventListener('click', () => {
  engine.paused = !engine.paused;
  elBtnPause.textContent = engine.paused ? 'Resume' : 'Pause';
  elBtnPause.classList.toggle('active', engine.paused);
  bumpMenuAutoHide();
});

elBtnMute.addEventListener('click', () => {
  sfx.muted = !sfx.muted;
  elBtnMute.textContent = sfx.muted ? 'Muted' : 'SFX';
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
  elBtnPause.textContent = 'Pause';
  elBtnPause.classList.remove('active');
});

function restartGame() {
  setMenuOpen(false);
  engine.reset('normal');
  engine.paused = false;
  elBtnPause.textContent = 'Pause';
  elBtnPause.classList.remove('active');
  elBtnSpeed.textContent = '1x';
  elBtnSpeed.classList.remove('active');
  elGameOverOverlay.classList.add('hidden');
  elCommandDeck.classList.remove('landscape-hopper-open');
  lastInspectorKey = '';
  lastMatrixKey = '';
  lastSyncedPhase = engine.phase;
  shownGameOver = false;
  if (isPortraitPhone()) {
    setMobileTab('hopper');
  }
  syncUI();
}

elBtnReset.addEventListener('click', restartGame);
elBtnPlayAgain.addEventListener('click', restartGame);

// Mobile Portrait Tabbed Deck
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

// Unified Mouse + Touch Tap Interaction on Canvas
function handleBoardTap(clientX, clientY, isTouch) {
  setMenuOpen(false);
  if (engine.winner) return;
  const pos = renderer.clientToWorld(clientX, clientY);

  // Clicking/Tapping on Player territory — generous touch radius picks closest pad!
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
        engine.selectedTowerId = closestPad.towerId;
        if (isPortraitPhone()) setMobileTab('defense');
      } else if (engine.selectedBuildTower) {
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
  // Touch taps already handled instantaneously on pointerdown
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

// Desktop Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const key = e.key.toLowerCase();

  if (key === '1') { engine.selectedBuildTower = 'pulse'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '2') { engine.selectedBuildTower = 'mortar'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '3') { engine.selectedBuildTower = 'prism'; engine.selectedTowerId = null; syncUI(); }
  else if (key === 'u' && engine.selectedTowerId) {
    engine.upgradeTower('player', engine.selectedTowerId);
    syncUI();
  } else if (key === 't') {
    engine.upgradeHopperTier('player');
    syncUI();
  } else if (e.code === 'Space') {
    e.preventDefault();
    triggerStartWave();
  } else if (e.key === 'Escape') {
    if (!elHelpOverlay.classList.contains('hidden')) {
      elHelpOverlay.classList.add('hidden');
      engine.paused = false;
      elBtnPause.textContent = 'Pause';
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
let lastMatrixKey = '';
let shownGameOver = false;

function syncUI() {
  const p = engine.sides.player;
  const pInc = engine.getIncomeBreakdown('player');
  const locked = engine.isHopperLocked();

  // Floating Energy Chip
  elPlayerEnergy.textContent = Math.floor(p.energy);
  elPlayerIncome.textContent = `+${pInc.total.toFixed(1)}/s`;

  // Tower Build Cards
  elTowerButtons.querySelectorAll('.card-btn').forEach((btn) => {
    const id = btn.dataset.towerId;
    const def = TOWER_LIST.find((t) => t.id === id);
    btn.classList.toggle('selected', engine.selectedBuildTower === id && !engine.selectedTowerId);
    btn.classList.toggle('cant-afford', p.energy < def.cost);
  });

  // Hopper Header & Tier Upgrade
  elHopperPanel.classList.toggle('locked', locked);
  elHopperCountBadge.textContent = locked
    ? `LOCKED (${p.hopper.length}/${GAME_CONFIG.hopperMaxSlots})`
    : `${p.hopper.length}/${GAME_CONFIG.hopperMaxSlots}`;
  elBtnClearHopper.disabled = locked || p.hopper.length === 0;

  const tierInfo = engine.getHopperTierInfo('player');
  if (tierInfo.next) {
    elBtnUpgradeHopper.textContent = `${tierInfo.current.name} → ${tierInfo.next.name} (${tierInfo.next.upgradeCost}⚡)`;
    elBtnUpgradeHopper.disabled = p.energy < tierInfo.next.upgradeCost || Boolean(engine.winner);
  } else {
    elBtnUpgradeHopper.textContent = `${tierInfo.current.name} MAX`;
    elBtnUpgradeHopper.disabled = true;
  }

  // Mobile Tab Labels, Landscape Actions & Auto-Switch on Phase Change
  const hopperTabText = locked
    ? `Hopper 🔒`
    : `Hopper (${p.hopper.length}/${GAME_CONFIG.hopperMaxSlots})`;
  elTabBtnHopper.textContent = hopperTabText;
  elBtnLandscapeHopper.textContent = hopperTabText;
  elTabBtnDefense.textContent = `Towers (${p.towers.length})`;

  if (engine.phase === 'prep') {
    elBtnStartWave.disabled = false;
    elBtnStartWave.textContent = `START WAVE ${engine.round}`;
    elBtnMobileStart.disabled = false;
    elBtnMobileStart.textContent = `Start W${engine.round}`;
    elBtnLandscapeStart.disabled = false;
    elBtnLandscapeStart.textContent = `Start W${engine.round}`;
  } else if (engine.phase === 'battle') {
    elBtnStartWave.disabled = true;
    elBtnStartWave.textContent = `WAVE ${engine.round} ACTIVE`;
    elBtnMobileStart.disabled = true;
    elBtnMobileStart.textContent = `Wave ${engine.round}`;
    elBtnLandscapeStart.disabled = true;
  } else {
    elBtnStartWave.disabled = true;
    elBtnStartWave.textContent = `WAVE CLEAR`;
    elBtnMobileStart.disabled = true;
    elBtnMobileStart.textContent = `Clear!`;
    elBtnLandscapeStart.disabled = true;
  }

  if (engine.phase !== lastSyncedPhase) {
    lastSyncedPhase = engine.phase;
    elCommandDeck.classList.remove('landscape-hopper-open');
    if (isPortraitPhone()) {
      if (engine.phase === 'battle') setMobileTab('defense');
      else if (engine.phase === 'prep') setMobileTab('hopper');
    }
  }

  // Update 3x3 Hopper Matrix Cells
  const hopperFull = p.hopper.length >= GAME_CONFIG.hopperMaxSlots;
  const counts = [
    { striker: 0, breaker: 0, bulwark: 0 },
    { striker: 0, breaker: 0, bulwark: 0 },
    { striker: 0, breaker: 0, bulwark: 0 },
  ];
  for (const item of p.hopper) {
    counts[item.lane][item.unitId]++;
  }

  const matrixKey =
    `${engine.phase}|${hopperFull ? 1 : 0}|${Math.floor(p.energy)}|` +
    p.hopper.map((h) => `${h.lane}:${h.unitId}`).join(',');

  if (matrixKey !== lastMatrixKey) {
    lastMatrixKey = matrixKey;
    for (const c of matrixCells) {
      const cnt = counts[c.lane][c.unit.id];
      const canAdd = !locked && !hopperFull && p.energy >= c.unit.cost;
      c.cellEl.classList.toggle('has-units', cnt > 0);
      c.cellEl.classList.toggle('disabled', locked || (!canAdd && cnt === 0));
      c.addBtn.disabled = !canAdd;
      c.addBtn.textContent = cnt > 0 ? String(cnt) : '+';
      c.subBtn.style.display = !locked && cnt > 0 ? 'flex' : 'none';
    }

    // Synergies & RPS Legend
    const syns = evaluateHopperSynergies(p.hopper);
    const legendHtml =
      '<span class="rps-legend"><strong style="color:#38bdf8">▲</strong>&gt;<strong style="color:#e879f9">◆</strong>&gt;<strong style="color:#fb923c">⬡</strong>&gt;<strong style="color:#38bdf8">▲</strong></span>';
    if (locked) {
      elSynergyRow.innerHTML = `<span class="locked-note">Hopper locked — build &amp; upgrade towers live!</span>`;
    } else if (syns.length > 0) {
      const badges = syns
        .map((s) => `<span class="synergy-badge" title="${s.desc}">★ ${s.name}</span>`)
        .join('');
      elSynergyRow.innerHTML = `${badges}${legendHtml}`;
    } else {
      elSynergyRow.innerHTML = legendHtml;
    }
  }

  // Tower Inspector
  const selTower = p.towers.find((t) => t.id === engine.selectedTowerId);
  const inspectorKey = selTower
    ? `${selTower.id}:${selTower.level}:${selTower.kills}:${Math.floor(p.energy >= (engine.getTowerStats(selTower).nextLevelData?.upgradeCost || 9999))}`
    : 'none';

  if (inspectorKey !== lastInspectorKey) {
    lastInspectorKey = inspectorKey;
    elDefensePanel.classList.toggle('has-selection', Boolean(selTower));
    if (!selTower) {
      elTowerInspector.innerHTML =
        '<span class="inspector-empty">Tap a built tower to upgrade (+⚡/s generator) or sell.</span>';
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
            DMG ${stats.damage} · Gen +${stats.genPerSec.toFixed(1)}⚡/s · Salvage +${Math.round(stats.killBonus * 100)}%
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
          <button id="btn-deselect-tower" class="inspector-close-btn" title="Back to Towers">✕</button>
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
    elGameOverTitle.textContent = won ? 'Opponent Core Destroyed!' : 'Your Core Fell!';
    elGameOverSub.textContent = won
      ? 'Your waves and mid-wave tower defenses broke through!'
      : 'Opponent waves overwhelmed a weak path. Counter their RPS mix and reinforce live!';
    elGameOverStats.innerHTML = `
      <div class="modal-stat-box"><span class="lbl">Waves Played</span><span class="val">${engine.round}</span></div>
      <div class="modal-stat-box"><span class="lbl">Total Kills</span><span class="val">${p.kills}</span></div>
      <div class="modal-stat-box"><span class="lbl">RPS Clash Wins</span><span class="val">${p.clashWins}</span></div>
      <div class="modal-stat-box"><span class="lbl">Final Income</span><span class="val">+${pInc.total.toFixed(1)}/s</span></div>
    `;
    elGameOverOverlay.classList.remove('hidden');
  } else if (!engine.winner) {
    shownGameOver = false;
  }
}

initDeckButtons();
initHopperMatrix();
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
