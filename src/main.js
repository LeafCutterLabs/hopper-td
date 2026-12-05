import {
  CONNECTED_PATHS,
  GAME_CONFIG,
  MID_X,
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
const elRoundLabel = document.getElementById('round-label');
const elPhaseLabel = document.getElementById('phase-label');
const elPlayerHp = document.getElementById('player-hp');
const elPlayerEnergy = document.getElementById('player-energy');
const elPlayerIncome = document.getElementById('player-income');
const elPlayerEcoDetail = document.getElementById('player-eco-detail');
const elAiHp = document.getElementById('ai-hp');
const elAiEnergy = document.getElementById('ai-energy');
const elAiHopperCount = document.getElementById('ai-hopper-count');

const elArenaWrap = document.getElementById('arena-wrap');
const elMobileCamBar = document.getElementById('mobile-cam-bar');
const elMobileDeckTabs = document.getElementById('mobile-deck-tabs');
const elTabBtnHopper = document.getElementById('tab-btn-hopper');
const elTabBtnDefense = document.getElementById('tab-btn-defense');
const elBtnMobileStart = document.getElementById('btn-mobile-start');
const elCommandDeck = document.getElementById('command-deck');
const elBtnLandscapeHopper = document.getElementById('btn-landscape-hopper');
const elBtnLandscapeStart = document.getElementById('btn-landscape-start');
const elBtnCloseLsHopper = document.getElementById('btn-close-ls-hopper');

const elTowerButtons = document.getElementById('tower-buttons');
const elDefensePanel = document.querySelector('.defense-panel');
const elTowerInspector = document.getElementById('tower-inspector');
const elHopperPanel = document.getElementById('hopper-panel');
const elHopperLockBadge = document.getElementById('hopper-lock-badge');
const elBtnUpgradeHopper = document.getElementById('btn-upgrade-hopper');
const elHopperSlots = document.getElementById('hopper-slots');
const elSynergyRow = document.getElementById('synergy-row');
const elUnitButtons = document.getElementById('unit-buttons');
const elBtnStartRound = document.getElementById('btn-start-round');
const elStartRoundLabel = document.getElementById('start-round-label');
const elPrepTimer = document.getElementById('prep-timer');
const elPrepTimerFill = document.getElementById('prep-timer-fill');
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
        <span><kbd>${u.key}</kbd></span>
      </div>
    `;
    btn.addEventListener('click', () => {
      engine.loadHopper('player', u.id, engine.selectedTargetLane);
      syncUI();
    });
    elUnitButtons.appendChild(btn);
  }
}

elLanePicker.querySelectorAll('.lane-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (engine.isHopperLocked()) return;
    engine.selectedTargetLane = Number(btn.dataset.lane);
    syncUI();
  });
});

elBtnStartRound.addEventListener('click', () => {
  engine.startBattleRound();
  syncUI();
});

elBtnMobileStart.addEventListener('click', () => {
  engine.startBattleRound();
  elCommandDeck.classList.remove('landscape-hopper-open');
  syncUI();
});

elBtnLandscapeStart.addEventListener('click', () => {
  engine.startBattleRound();
  elCommandDeck.classList.remove('landscape-hopper-open');
  syncUI();
});

elBtnLandscapeHopper.addEventListener('click', () => {
  elCommandDeck.classList.toggle('landscape-hopper-open');
});

elBtnCloseLsHopper.addEventListener('click', () => {
  elCommandDeck.classList.remove('landscape-hopper-open');
});

elBtnUpgradeHopper.addEventListener('click', () => {
  engine.upgradeHopperTier('player');
  syncUI();
});

// Mobile Camera View Switcher (My Base | Full Map | Enemy)
function updateCamButtons() {
  elMobileCamBar.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === renderer.viewMode);
  });
}

elMobileCamBar.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    renderer.setViewMode(btn.dataset.view);
    updateCamButtons();
  });
});

// Mobile Tabbed Command Deck Switcher (Hopper | Towers)
let activeMobileTab = 'hopper';
let lastSyncedPhase = engine.phase;

function setMobileTab(tab) {
  activeMobileTab = tab;
  elCommandDeck.dataset.mobileTab = tab;
  elTabBtnHopper.classList.toggle('active', tab === 'hopper');
  elTabBtnDefense.classList.toggle('active', tab === 'defense');
}

elTabBtnHopper.addEventListener('click', () => setMobileTab('hopper'));
elTabBtnDefense.addEventListener('click', () => setMobileTab('defense'));

// Responsive Canvas Sizing + Smooth Portrait <-> Landscape Rotation Sync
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
    if (portrait) {
      // Rotated to vertical! Snap to Hopper in Prep, Towers in Battle, and My Base camera for big pads
      setMobileTab(engine.phase === 'prep' ? 'hopper' : 'defense');
      if (!handleViewportResize.userPicked) {
        renderer.viewMode = 'base';
      }
    } else if (landscape) {
      // Rotated to horizontal! Full wide 3-path map edge-to-edge for mid-round tower play
      renderer.viewMode = 'full';
    } else {
      renderer.viewMode = 'full';
    }
  } else if (portrait && renderer.viewMode === 'full' && !handleViewportResize.userPicked) {
    renderer.viewMode = 'base';
  } else if (!portrait) {
    renderer.viewMode = 'full';
  }

  renderer.resize();
  updateCamButtons();
}
handleViewportResize.userPicked = false;

elMobileCamBar.addEventListener('click', () => {
  handleViewportResize.userPicked = true;
});

window.addEventListener('resize', handleViewportResize);
window.addEventListener('orientationchange', () => {
  handleViewportResize();
  // iOS Safari/Chrome finishes updating viewport height ~120ms after orientationchange
  setTimeout(handleViewportResize, 120);
  setTimeout(handleViewportResize, 300);
});
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => renderer.resize()).observe(elArenaWrap);
}
handleViewportResize();

elDifficulty.addEventListener('change', () => {
  restartGame();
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
  lastHopperKey = '';
  lastInspectorKey = '';
  lastSyncedPhase = engine.phase;
  shownGameOver = false;
  if (window.innerWidth <= 760) {
    setMobileTab('hopper');
  }
  syncUI();
}

elBtnReset.addEventListener('click', restartGame);
elBtnPlayAgain.addEventListener('click', restartGame);

// Unified Mouse + Touch Pointer interactions (drag to pan when zoomed, generous touch tap radius!)
let activePointerId = null;
let pointerStartX = 0;
let pointerStartY = 0;
let pointerLastX = 0;
let pointerDragged = false;

function handleBoardTap(clientX, clientY, isTouch) {
  if (engine.winner) return;
  const pos = renderer.clientToWorld(clientX, clientY);

  // Clicking Midline North/Center/South badges picks path during Prep
  if (!engine.isHopperLocked() && Math.abs(pos.x - MID_X) <= 52) {
    const laneYs = [90, 230, 372];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(pos.y - laneYs[i]) <= (isTouch ? 26 : 18)) {
        engine.selectedTargetLane = i;
        syncUI();
        return;
      }
    }
  }

  // Clicking/Tapping on Player territory — pick closest pad within generous touch radius!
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
        if (window.innerWidth <= 760) setMobileTab('defense');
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
  activePointerId = e.pointerId;
  pointerStartX = e.clientX;
  pointerStartY = e.clientY;
  pointerLastX = e.clientX;
  pointerDragged = false;
  if (canvas.setPointerCapture) {
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (activePointerId === e.pointerId && e.pointerType === 'touch') {
    const dxTotal = e.clientX - pointerStartX;
    const dyTotal = e.clientY - pointerStartY;
    if (Math.hypot(dxTotal, dyTotal) > 9) {
      pointerDragged = true;
    }
    if (pointerDragged) {
      renderer.panByClientDelta(e.clientX - pointerLastX);
      updateCamButtons();
    }
    pointerLastX = e.clientX;
    return;
  }

  // Desktop mouse hover preview
  if (e.pointerType !== 'touch') {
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
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (activePointerId !== e.pointerId) return;
  activePointerId = null;
  if (!pointerDragged) {
    handleBoardTap(e.clientX, e.clientY, e.pointerType === 'touch');
  }
});

canvas.addEventListener('pointercancel', () => {
  activePointerId = null;
  pointerDragged = false;
});

canvas.addEventListener('mouseleave', () => {
  engine.hoverPadId = null;
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const key = e.key.toLowerCase();

  if (key === '1') { engine.selectedBuildTower = 'pulse'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '2') { engine.selectedBuildTower = 'mortar'; engine.selectedTowerId = null; syncUI(); }
  else if (key === '3') { engine.selectedBuildTower = 'prism'; engine.selectedTowerId = null; syncUI(); }
  else if (key === 'a' && !engine.isHopperLocked()) { engine.selectedTargetLane = 0; syncUI(); }
  else if (key === 's' && !engine.isHopperLocked()) { engine.selectedTargetLane = 1; syncUI(); }
  else if (key === 'd' && !engine.isHopperLocked()) { engine.selectedTargetLane = 2; syncUI(); }
  else if (key === 'q') { engine.loadHopper('player', 'striker', engine.selectedTargetLane); syncUI(); }
  else if (key === 'w') { engine.loadHopper('player', 'breaker', engine.selectedTargetLane); syncUI(); }
  else if (key === 'e') { engine.loadHopper('player', 'bulwark', engine.selectedTargetLane); syncUI(); }
  else if (key === 'u' && engine.selectedTowerId) {
    engine.upgradeTower('player', engine.selectedTowerId);
    syncUI();
  } else if (key === 't') {
    engine.upgradeHopperTier('player');
    syncUI();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (engine.phase === 'prep') {
      engine.startBattleRound();
      syncUI();
    }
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
  const locked = engine.isHopperLocked();

  // Round & Phase Pill
  elRoundLabel.textContent = `R${engine.round}`;
  elPhaseLabel.className = `phase-tag ${engine.phase}`;
  if (engine.phase === 'prep') {
    elPhaseLabel.textContent = `PREP ${Math.ceil(engine.phaseTimer)}s`;
  } else if (engine.phase === 'battle') {
    elPhaseLabel.textContent = 'BATTLE';
  } else {
    elPhaseLabel.textContent = 'CLEAR!';
  }

  elPlayerHp.textContent = `${p.hp}/${p.maxHp}`;
  elPlayerEnergy.textContent = Math.floor(p.energy);
  elPlayerIncome.textContent = `+${pInc.total.toFixed(1)}/s`;
  elPlayerEcoDetail.textContent = `T +${pInc.towerGen.toFixed(1)} · S +${pInc.sendBonus.toFixed(1)}`;

  elAiHp.textContent = `${ai.hp}/${ai.maxHp}`;
  elAiEnergy.textContent = Math.floor(ai.energy);
  elAiHopperCount.textContent =
    engine.phase === 'prep'
      ? `Loaded: ${ai.hopper.length}/6`
      : `Left: ${ai.deployQueue.length}`;

  // Tower Cards (always interactive!)
  elTowerButtons.querySelectorAll('.card-btn').forEach((btn) => {
    const id = btn.dataset.towerId;
    const def = TOWER_LIST.find((t) => t.id === id);
    btn.classList.toggle('selected', engine.selectedBuildTower === id && !engine.selectedTowerId);
    btn.classList.toggle('cant-afford', p.energy < def.cost);
  });

  // Hopper Lock Visual State & Tier Upgrade Button
  elHopperPanel.classList.toggle('locked', locked);
  elHopperLockBadge.className = `lock-badge ${locked ? 'locked' : 'open'}`;
  elHopperLockBadge.textContent = locked ? `LOCKED (R${engine.round})` : 'OPEN (PREP)';

  const tierInfo = engine.getHopperTierInfo('player');
  if (tierInfo.next) {
    elBtnUpgradeHopper.textContent = `${tierInfo.current.name} → ${tierInfo.next.name} (${tierInfo.next.upgradeCost}⚡)`;
    elBtnUpgradeHopper.disabled = p.energy < tierInfo.next.upgradeCost || Boolean(engine.winner);
  } else {
    elBtnUpgradeHopper.textContent = `${tierInfo.current.name} MAX`;
    elBtnUpgradeHopper.disabled = true;
  }

  // Unit Cards (disabled when Hopper is locked for the round!)
  const hopperFull = p.hopper.length >= GAME_CONFIG.hopperMaxSlots;
  elUnitButtons.querySelectorAll('.card-btn').forEach((btn) => {
    const id = btn.dataset.unitId;
    const def = UNITS[id];
    btn.disabled = locked;
    btn.classList.toggle('cant-afford', locked || hopperFull || p.energy < def.cost);
  });

  // Lane Picker
  elLanePicker.querySelectorAll('.lane-btn').forEach((btn) => {
    btn.disabled = locked;
    btn.classList.toggle('active', Number(btn.dataset.lane) === engine.selectedTargetLane);
  });

  // Mobile Deck Tab Labels, Landscape Quick Actions & Smart Phase Auto-Switch
  const hopperTabText = locked
    ? `Hopper 🔒`
    : `Hopper (${p.hopper.length}/${GAME_CONFIG.hopperMaxSlots})`;
  elTabBtnHopper.textContent = hopperTabText;
  elBtnLandscapeHopper.textContent = hopperTabText;
  elTabBtnDefense.textContent = `Towers (${p.towers.length})`;
  if (engine.phase === 'prep') {
    elBtnMobileStart.disabled = false;
    elBtnMobileStart.textContent = `Start R${engine.round}`;
    elBtnLandscapeStart.disabled = false;
    elBtnLandscapeStart.textContent = `Start R${engine.round}`;
  } else if (engine.phase === 'battle') {
    elBtnMobileStart.disabled = true;
    elBtnMobileStart.textContent = `Battle R${engine.round}`;
    elBtnLandscapeStart.disabled = true;
  } else {
    elBtnMobileStart.disabled = true;
    elBtnMobileStart.textContent = `Clear!`;
    elBtnLandscapeStart.disabled = true;
  }

  if (engine.phase !== lastSyncedPhase) {
    lastSyncedPhase = engine.phase;
    elCommandDeck.classList.remove('landscape-hopper-open');
    if (isPortraitPhone()) {
      if (engine.phase === 'battle') {
        setMobileTab('defense');
      } else if (engine.phase === 'prep') {
        setMobileTab('hopper');
      }
    }
  }

  // Start Round Button & Prep Timer
  if (engine.phase === 'prep') {
    elBtnStartRound.disabled = false;
    elStartRoundLabel.textContent = 'START ROUND';
    elPrepTimer.textContent = `${Math.max(0, engine.phaseTimer).toFixed(1)}s`;
    const pct = (engine.phaseTimer / GAME_CONFIG.prepDurationSec) * 100;
    elPrepTimerFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  } else if (engine.phase === 'battle') {
    elBtnStartRound.disabled = true;
    elStartRoundLabel.textContent = 'HOPPER LOCKED';
    const rem = p.deployQueue.length + engine.units.filter((u) => u.owner === 'player').length;
    elPrepTimer.textContent = `${rem} active`;
    elPrepTimerFill.style.width = '0%';
  } else {
    elBtnStartRound.disabled = true;
    elStartRoundLabel.textContent = 'ROUND CLEAR';
    elPrepTimer.textContent = 'Next prep...';
    elPrepTimerFill.style.width = '100%';
  }

  // Rebuild Hopper Slots when contents or deployment state changes
  const hopperKey =
    `${engine.phase}|` +
    p.hopper.map((item) => `${item.id}:${item.unitId}:${item.lane}:${item.deployed ? 1 : 0}`).join('|');

  if (hopperKey !== lastHopperKey) {
    lastHopperKey = hopperKey;
    elHopperSlots.innerHTML = '';
    for (let i = 0; i < GAME_CONFIG.hopperMaxSlots; i++) {
      const slot = document.createElement('div');
      const item = p.hopper[i];
      if (item) {
        const uDef = UNITS[item.unitId];
        const pathDef = CONNECTED_PATHS[item.lane];
        const shortLane = item.lane === 0 ? 'NORTH' : item.lane === 1 ? 'CENTER' : 'SOUTH';
        slot.className = `hopper-slot filled${locked ? ' locked-slot' : ''}${item.deployed ? ' deployed-slot' : ''}`;
        slot.title = locked
          ? `${uDef.name} → ${pathDef.name} (${item.deployed ? 'Deployed from Core' : 'Queued for this round'})`
          : `${uDef.name} → ${pathDef.name} (Click to remove for 100% refund)`;
        slot.innerHTML = `
          <span class="shape-dot shape-${uDef.shape}" style="background:${uDef.color}"></span>
          <span class="slot-lane-tag" style="background:${pathDef.color}">${shortLane}</span>
        `;
        if (!locked) {
          slot.addEventListener('click', () => {
            engine.removeHopperSlot('player', i);
            syncUI();
          });
        }
      } else {
        slot.className = 'hopper-slot';
        slot.textContent = i + 1;
      }
      elHopperSlots.appendChild(slot);
    }

    // RPS legend + Synergy badges (or locked reminder during battle)
    const syns = evaluateHopperSynergies(p.hopper);
    const legendHtml =
      '<span class="rps-legend"><strong style="color:#38bdf8">▲ Striker</strong> &gt; <strong style="color:#e879f9">◆ Breaker</strong> &gt; <strong style="color:#fb923c">⬡ Bulwark</strong> &gt; <strong style="color:#38bdf8">▲</strong></span>';
    if (locked) {
      elSynergyRow.innerHTML =
        `<span class="locked-note">Hopper locked — place or upgrade towers live on weak paths!</span>${legendHtml}`;
    } else if (syns.length > 0) {
      const badges = syns
        .map((s) => `<span class="synergy-badge" title="${s.desc}">★ ${s.name} (${s.desc})</span>`)
        .join('');
      elSynergyRow.innerHTML = `${badges}${legendHtml}`;
    } else {
      elSynergyRow.innerHTML = legendHtml;
    }
  }

  // Update Tower Inspector
  const selTower = p.towers.find((t) => t.id === engine.selectedTowerId);
  const inspectorKey = selTower
    ? `${selTower.id}:${selTower.level}:${selTower.kills}:${Math.floor(p.energy >= (engine.getTowerStats(selTower).nextLevelData?.upgradeCost || 9999))}`
    : 'none';

  if (inspectorKey !== lastInspectorKey) {
    lastInspectorKey = inspectorKey;
    elDefensePanel.classList.toggle('has-selection', Boolean(selTower));
    if (!selTower) {
      elTowerInspector.innerHTML =
        '<span class="inspector-empty">Select a built tower on your side to upgrade its combat power &amp; ⚡ Energy generator.</span>';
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
    elGameOverTitle.textContent = won ? 'Opponent Core Breached!' : 'Your Core Fell!';
    elGameOverSub.textContent = won
      ? 'Your RPS matchups and mid-round tower defenses broke through!'
      : 'Opponent waves overwhelmed a weak lane. Counter their RPS mix and reinforce live!';
    elGameOverStats.innerHTML = `
      <div class="modal-stat-box"><span class="lbl">Rounds Played</span><span class="val">${engine.round}</span></div>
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
