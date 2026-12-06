import {
  CANVAS_H,
  CANVAS_W,
  GAME_CONFIG,
  HEX_GRID,
  MID_X,
  TOWER_LIST,
  TOWERS,
  UNITS,
  hexToWorld,
} from './config.js?v=24';

function drawRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPolygon(ctx, x, y, radius, sides, rotation = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const ang = rotation + (i * Math.PI * 2) / sides;
    const px = x + Math.cos(ang) * radius;
    const py = y + Math.sin(ang) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Responsive camera state (desktop always uses full 1:1 view; mobile can zoom/pan!)
    this.viewMode = 'full'; // 'full' | 'base' | 'enemy' | 'custom'
    this.mirrorX = false; // true for PvP Guest so they ALWAYS play on the Left!
    this.camX = 0; // left world X visible
    this.camSpanW = CANVAS_W; // world width currently visible
    this.targetCamX = 0;
    this.targetSpanW = CANVAS_W;
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.canvas.width = Math.round(rect.width * this.dpr);
      this.canvas.height = Math.round(rect.height * this.dpr);
    } else {
      this.canvas.width = Math.round(CANVAS_W * this.dpr);
      this.canvas.height = Math.round(CANVAS_H * this.dpr);
    }
    this.applyViewMode(this.viewMode, true);
  }

  setViewMode(mode) {
    this.viewMode = mode;
    this.applyViewMode(mode, false);
  }

  applyViewMode(mode, instant = false) {
    const isPortraitMobile = window.innerWidth <= 760 && window.innerHeight > window.innerWidth;
    if (isPortraitMobile) {
      // Portrait mobile: strictly your half of the map (Core -> exact Midline, zero opponent territory!)
      this.targetSpanW = MID_X;
      this.targetCamX = 0;
    } else {
      // Landscape mobile & Desktop: full two-sided battlefield
      this.targetSpanW = CANVAS_W;
      this.targetCamX = 0;
    }
    if (instant) {
      this.camX = this.targetCamX;
      this.camSpanW = this.targetSpanW;
    }
  }

  panByClientDelta(deltaClientX) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || this.camSpanW >= CANVAS_W - 2) return;
    const worldDelta = -(deltaClientX / rect.width) * this.camSpanW;
    const maxCamX = Math.max(0, CANVAS_W - this.camSpanW);
    this.targetCamX = Math.max(0, Math.min(maxCamX, this.targetCamX + worldDelta));
    this.camX = this.targetCamX;
    this.viewMode = 'custom';
  }

  getTransform() {
    const cssW = this.canvas.width / this.dpr;
    const cssH = this.canvas.height / this.dpr;
    const scaleX = cssW / this.camSpanW;
    const scaleY = cssH / CANVAS_H;
    const scale = Math.min(scaleX, scaleY);
    const drawnW = this.camSpanW * scale;
    const drawnH = CANVAS_H * scale;
    const offsetX = (cssW - drawnW) / 2;
    const offsetY = (cssH - drawnH) / 2;
    return { scale, offsetX, offsetY, cssW, cssH };
  }

  clientToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const { scale, offsetX, offsetY } = this.getTransform();
    const rawX = this.camX + (lx - offsetX) / scale;
    return {
      x: this.mirrorX ? CANVAS_W - rawX : rawX,
      y: (ly - offsetY) / scale,
    };
  }

  render(engine) {
    // Auto-sync canvas dimensions if mobile/iOS layout settled after constructor
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      const expectedW = Math.round(rect.width * this.dpr);
      const expectedH = Math.round(rect.height * this.dpr);
      if (Math.abs(this.canvas.width - expectedW) > 2 || Math.abs(this.canvas.height - expectedH) > 2) {
        this.resize();
      }
    }

    // Smoothly interpolate camera pan/zoom
    this.camX += (this.targetCamX - this.camX) * 0.22;
    this.camSpanW += (this.targetSpanW - this.camSpanW) * 0.22;

    const ctx = this.ctx;
    const { scale, offsetX, offsetY, cssW, cssH } = this.getTransform();

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Clear full canvas backing
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, cssW, cssH);

    // Sync Guest horizontal mirror automatically from engine.localSide!
    this.mirrorX = engine.localSide === 'ai';
    const localSide = engine.localSide || 'player';
    const remoteSide = localSide === 'player' ? 'ai' : 'player';

    // Clip to visible world viewport & apply camera transform
    ctx.save();
    ctx.beginPath();
    ctx.rect(offsetX, offsetY, this.camSpanW * scale, CANVAS_H * scale);
    ctx.clip();
    ctx.translate(offsetX - this.camX * scale, offsetY);
    ctx.scale(scale, scale);

    if (engine.screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * engine.screenShake;
      const sy = (Math.random() - 0.5) * engine.screenShake;
      ctx.translate(sx, sy);
    }

    // Mirror world horizontally for PvP Guest so Guest ALWAYS sees themselves on the Left!
    if (this.mirrorX) {
      ctx.translate(CANVAS_W, 0);
      ctx.scale(-1, 1);
    }

    // 1. Unified Battlefield Background (Local Left Half in Cyan vs Opponent Right Half in Coral)
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle territory tints (account for mirrorX so Left is ALWAYS cyan, Right ALWAYS coral!)
    ctx.fillStyle = this.mirrorX ? 'rgba(251, 113, 133, 0.045)' : 'rgba(56, 189, 248, 0.045)';
    ctx.fillRect(0, 0, MID_X, CANVAS_H);
    ctx.fillStyle = this.mirrorX ? 'rgba(56, 189, 248, 0.045)' : 'rgba(251, 113, 133, 0.045)';
    ctx.fillRect(MID_X, 0, MID_X, CANVAS_H);

    // Hexagonal tactical grid across the entire battlefield
    this.drawHexBackgroundGrid(ctx);

    // Clean visual-only battlefield (no corner text labels cluttering the playfield)

    // 2. Subtle Midline Frontier
    this.drawMidlineFrontier(ctx);

    // 3. Connected 3 Paths (animated marching ants, no path text pills!)
    this.drawConnectedPaths(ctx, engine);

    // 4. Tower Build Pads on Both Halves (localSide is ALWAYS interactive!)
    this.drawPads(ctx, engine, engine.sides[localSide], true);
    this.drawPads(ctx, engine, engine.sides[remoteSide], false);

    // 5. Local Core (Left, Cyan) & Opponent Core (Right, Coral)
    this.drawCore(ctx, engine.sides[localSide], '#22d3ee');
    this.drawCore(ctx, engine.sides[remoteSide], '#fb7185');

    // 6. Range Previews
    this.drawRangeOverlays(ctx, engine);

    // 7. Towers
    for (const side of ['player', 'ai']) {
      for (const tower of engine.sides[side].towers) {
        this.drawTower(ctx, tower, tower.id === engine.selectedTowerId);
      }
    }

    // 7b. On-Map Upgrade & Sell Pills around selected local tower
    if (engine.selectedTowerId) {
      const selTower = engine.sides[localSide].towers.find((t) => t.id === engine.selectedTowerId);
      if (selTower) {
        this.drawSelectedUpgradePill(ctx, engine, selTower);
      }
    }

    // 7c. On-Map 3-Tower Build Picker around selected empty local pad
    if (engine.selectedPadId) {
      const selPad = engine.sides[localSide].pads.find((p) => p.id === engine.selectedPadId);
      if (selPad && selPad.towerId === null) {
        this.drawBuildPicker(ctx, engine, selPad);
      }
    }

    // 8. Units (localSide always drawn in Cyan ring, opponent in Coral ring!)
    for (const unit of engine.units) {
      this.drawUnit(ctx, unit, localSide);
    }

    // 9. Beams, Projectiles, Explosions, Clash Flashes
    for (const b of engine.beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.alpha);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    for (const p of engine.projectiles) {
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.type === 'mortar' ? 5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const e of engine.explosions) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, e.alpha);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = e.color;
      ctx.globalAlpha = Math.max(0, e.alpha * 0.15);
      ctx.fill();
      ctx.restore();
    }

    for (const c of engine.clashFlashes) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.alpha);
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2.5;
      // Starburst clash X
      ctx.beginPath();
      ctx.moveTo(c.x - c.radius, c.y - c.radius * 0.7);
      ctx.lineTo(c.x + c.radius, c.y + c.radius * 0.7);
      ctx.moveTo(c.x + c.radius, c.y - c.radius * 0.7);
      ctx.lineTo(c.x - c.radius, c.y + c.radius * 0.7);
      ctx.stroke();
      ctx.restore();
    }

    // 10. Particles
    for (const pt of engine.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.restore();
    }

    // 11. Floating Texts (un-flip locally when mirrorX so text is always upright!)
    ctx.font = '800 12px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of engine.floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.translate(ft.x, ft.y);
      if (this.mirrorX) ctx.scale(-1, 1);
      ctx.fillStyle = '#090e1a';
      ctx.fillText(ft.text, 1, 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }

    ctx.restore(); // end world camera clip/transform

    // 12. Phase Transition Banner (screen-centered so it never clips when zoomed on mobile!)
    if (engine.bannerTimer > 0 && engine.bannerText) {
      const alpha = Math.min(1, engine.bannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = engine.phase === 'battle' ? '#38bdf8' : '#fde047';
      ctx.lineWidth = 1.6;
      const bw = Math.min(320, cssW - 24);
      const bh = 32;
      const bx = (cssW - bw) / 2;
      const by = 10;
      drawRoundRect(ctx, bx, by, bw, bh, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${cssW < 450 ? 11.5 : 13.5}px "Inter", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(engine.bannerText, cssW / 2, by + bh / 2);
      ctx.restore();
    }

    ctx.restore(); // end dpr scale
  }

  drawHexBackgroundGrid(ctx) {
    const rHex = HEX_GRID.radius;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.095)';
    ctx.lineWidth = 1;

    for (let r = HEX_GRID.minRow - 1; r <= HEX_GRID.maxRow + 1; r++) {
      const parity = Math.abs(r) % 2;
      for (let dc = -26 + parity; dc <= 26; dc += 2) {
        const { x, y } = hexToWorld(dc, r);
        if (x < -rHex || x > CANVAS_W + rHex || y < -rHex || y > CANVAS_H + rHex) continue;
        drawPolygon(ctx, x, y, rHex, 6, Math.PI / 6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawMidlineFrontier(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(MID_X, 0);
    ctx.lineTo(MID_X, CANVAS_H);
    ctx.stroke();
    ctx.restore();
  }

  drawConnectedPaths(ctx, engine) {
    const outerR = HEX_GRID.radius; // 26px — fills the entire hex cell edge-to-edge
    const innerR = HEX_GRID.radius - 1.8; // 24.2px — flat edge length = 24.2px, exact match to connector width!
    const rimColors = ['#296082', '#4c4680', '#24645c']; // solid lane-tinted outer rims (zero alpha-stacking seams)

    // 1. Outer lane-tinted hex corridor rim (fills every hex & full-width connector to exact hex edges)
    for (const path of engine.paths) {
      const pts = path.points;
      const rimColor = rimColors[path.id] || '#334155';
      ctx.save();
      ctx.fillStyle = rimColor;
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = outerR;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      for (const p of pts) {
        drawPolygon(ctx, p.x, p.y, outerR, 6, Math.PI / 6);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Seamless merged interior road fill (full flat-edge width = innerR, erases all internal seams!)
    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = innerR;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const path of engine.paths) {
      const pts = path.points;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      for (const p of pts) {
        drawPolygon(ctx, p.x, p.y, innerR, 6, Math.PI / 6);
        ctx.fill();
      }
    }
    ctx.restore();

    // 3. Animated marching-ants colored lane centerline
    for (const path of engine.paths) {
      const pts = path.points;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = path.color;
      ctx.globalAlpha = 0.56;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 10]);
      ctx.lineDashOffset = -engine.time * 24;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPads(ctx, engine, sideState, interactive) {
    const padR = HEX_GRID.radius - 2.2;
    for (const pad of sideState.pads) {
      const occupied = pad.towerId !== null;
      const isSelected = interactive && !occupied && engine.selectedPadId === pad.id;
      const isHovered = interactive && (engine.hoverPadId === pad.id || isSelected);

      // Keep opponent's empty hexes ultra-clean (they already appear in the background hex lattice)
      if (!interactive && !occupied) continue;

      const canAfford =
        isSelected ||
        (interactive &&
          !occupied &&
          engine.selectedBuildTower &&
          engine.canPlaceTower(engine.localSide, pad.id, engine.selectedBuildTower));

      ctx.save();
      ctx.fillStyle = occupied
        ? 'rgba(15, 23, 42, 0.88)'
        : isSelected
          ? 'rgba(34, 211, 238, 0.3)'
          : isHovered
            ? canAfford
              ? 'rgba(34, 211, 238, 0.24)'
              : 'rgba(244, 63, 94, 0.22)'
            : 'rgba(15, 23, 42, 0.36)';
      ctx.strokeStyle = occupied
        ? 'rgba(148, 163, 184, 0.3)'
        : isSelected
          ? '#22d3ee'
          : isHovered
            ? canAfford
              ? '#22d3ee'
              : '#f43f5e'
            : 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = isSelected ? 2.4 : isHovered ? 2 : 1;

      drawPolygon(ctx, pad.wx, pad.wy, padR, 6, Math.PI / 6);
      ctx.fill();
      ctx.stroke();

      if (!occupied && isHovered) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pad.wx - 5, pad.wy);
        ctx.lineTo(pad.wx + 5, pad.wy);
        ctx.moveTo(pad.wx, pad.wy - 5);
        ctx.lineTo(pad.wx, pad.wy + 5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawCore(ctx, sideState, color) {
    const { x, y, radius, hitFlash } = sideState.core;
    const beatPulse = sideState.core.beatPulse || 0;
    const hpRatio = sideState.hp / sideState.maxHp;

    ctx.save();
    // Subtle rhythmic sequencer beat ripple ring around Hex Core!
    if (beatPulse > 0.05) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = beatPulse * 0.55;
      ctx.lineWidth = 2;
      drawPolygon(ctx, x, y, radius + (1 - beatPulse) * 16 + 3, 6, Math.PI / 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = hitFlash > 0 ? '#ffffff' : color;
    ctx.lineWidth = 3;
    drawPolygon(ctx, x, y, radius, 6, Math.PI / 6);
    ctx.fillStyle = hitFlash > 0 ? 'rgba(244, 63, 94, 0.55)' : 'rgba(15, 23, 42, 0.94)';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.globalAlpha = 0.24 + 0.54 * hpRatio;
    drawPolygon(ctx, x, y, Math.max(7, (radius - 6) * hpRatio), 6, Math.PI / 6);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x, y);
    if (this.mirrorX) ctx.scale(-1, 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(sideState.hp), 0, 0);
    ctx.restore();
    ctx.restore();
  }

  drawRangeOverlays(ctx, engine) {
    const localSide = engine.localSide || 'player';
    const localState = engine.sides[localSide];
    if (engine.hoverPadId && engine.selectedBuildTower) {
      const pad = localState.pads.find((p) => p.id === engine.hoverPadId);
      if (pad && pad.towerId === null) {
        const def = TOWERS[engine.selectedBuildTower];
        const canAfford = localState.energy >= def.cost;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pad.wx, pad.wy, def.range, 0, Math.PI * 2);
        ctx.fillStyle = canAfford ? 'rgba(34, 211, 238, 0.08)' : 'rgba(244, 63, 94, 0.08)';
        ctx.fill();
        ctx.strokeStyle = canAfford ? def.color : '#f43f5e';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (engine.selectedTowerId) {
      const tower = localState.towers.find((t) => t.id === engine.selectedTowerId);
      if (tower) {
        const stats = engine.getTowerStats(tower);
        ctx.save();
        ctx.beginPath();
        ctx.arc(tower.x, tower.y, stats.range, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = stats.def.color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  drawTower(ctx, tower, isSelected) {
    const def = TOWERS[tower.type];
    ctx.save();
    ctx.translate(tower.x, tower.y);

    if (isSelected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (tower.level >= 2) {
      ctx.strokeStyle = '#fde047';
      ctx.globalAlpha = 0.35 + tower.genPulse * 0.5;
      ctx.lineWidth = tower.level === 3 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15 + tower.genPulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (tower.empTimer > 0) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Mid-round deployment boot-up ring
    const isBooting = (tower.buildTimer || 0) > 0;
    if (isBooting) {
      const pct = 1 - tower.buildTimer / GAME_CONFIG.battleTowerBuildSec;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();
      ctx.globalAlpha = 0.55;
    }

    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    if (def.shape === 'square') {
      ctx.fillRect(-11, -11, 22, 22);
      ctx.strokeRect(-11, -11, 22, 22);
    } else if (def.shape === 'octagon') {
      drawPolygon(ctx, 0, 0, 13, 8, Math.PI / 8);
      ctx.fill();
      ctx.stroke();
    } else {
      drawPolygon(ctx, 0, 0, 13, 3, -Math.PI / 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.save();
    ctx.rotate(tower.angle);
    const recoilShift = -tower.recoil * 3.5;
    if (tower.type === 'pulse') {
      ctx.fillStyle = def.accent;
      ctx.fillRect(recoilShift, -3, 14, 6);
    } else if (tower.type === 'mortar') {
      ctx.fillStyle = def.accent;
      ctx.fillRect(recoilShift - 2, -5, 13, 10);
    } else {
      ctx.fillStyle = def.accent;
      drawPolygon(ctx, 2 + recoilShift * 0.5, 0, 6, 4, 0);
      ctx.fill();
    }
    ctx.restore();

    for (let i = 0; i < tower.level; i++) {
      const px = (i - (tower.level - 1) / 2) * 6;
      ctx.fillStyle = tower.level >= 2 ? '#fde047' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(px, 14, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  getVisibleWorldXBounds() {
    const isPortraitMobile = window.innerWidth <= 760 && window.innerHeight > window.innerWidth;
    if (isPortraitMobile) {
      return this.mirrorX
        ? { minX: MID_X + 6, maxX: CANVAS_W - 6 }
        : { minX: 6, maxX: MID_X - 6 };
    }
    return { minX: 6, maxX: CANVAS_W - 6 };
  }

  getTowerPillsLayout(tower) {
    const isMobile = window.innerWidth <= 920 || window.innerHeight <= 520;
    const ph = isMobile ? 32 : 20;
    const w = isMobile ? 76 : 48;
    const offset = isMobile ? 36 : 29;
    const padEdge = Math.ceil(ph / 2) + 4;
    const { minX, maxX } = this.getVisibleWorldXBounds();

    const upCenterY = Math.max(padEdge, tower.y - offset);
    const downCenterY = Math.min(CANVAS_H - padEdge, tower.y + offset);
    const x = Math.max(minX, Math.min(maxX - w, tower.x - w / 2));

    return {
      isMobile,
      ph,
      radius: Math.round(ph / 2),
      up: { x, y: upCenterY - ph / 2, w, h: ph, cx: x + w / 2, cy: upCenterY },
      down: { x, y: downCenterY - ph / 2, w, h: ph, cx: x + w / 2, cy: downCenterY },
    };
  }

  getBuildPickerLayout(pad) {
    const isMobile = window.innerWidth <= 920 || window.innerHeight <= 520;
    const btnW = isMobile ? 66 : 48;
    const btnH = isMobile ? 54 : 40;
    const gap = isMobile ? 8 : 6;
    const totalW = TOWER_LIST.length * btnW + (TOWER_LIST.length - 1) * gap;
    const { minX, maxX } = this.getVisibleWorldXBounds();

    const trayX = Math.max(minX, Math.min(maxX - totalW, pad.wx - totalW / 2));
    const aboveY = pad.wy - 22 - btnH;
    const trayY = aboveY >= 8 ? aboveY : Math.min(CANVAS_H - btnH - 8, pad.wy + 22);

    // Keep visual left-to-right order [Pulse, Mortar, Prism] even when mirrorX flips canvas!
    const orderedTowers = this.mirrorX ? [...TOWER_LIST].reverse() : TOWER_LIST;
    const buttons = orderedTowers.map((tower, idx) => {
      const x = trayX + idx * (btnW + gap);
      return { tower, x, y: trayY, w: btnW, h: btnH, cx: x + btnW / 2, cy: trayY + btnH / 2 };
    });

    return { isMobile, trayX, trayY, totalW, btnW, btnH, buttons };
  }

  drawBuildPicker(ctx, engine, pad) {
    const localSide = engine.localSide || 'player';
    const energy = engine.sides[localSide].energy;
    const layout = this.getBuildPickerLayout(pad);

    ctx.save();
    for (const b of layout.buttons) {
      const canAfford = energy >= b.tower.cost;
      const rad = layout.isMobile ? 11 : 8;

      drawRoundRect(ctx, b.x, b.y, b.w, b.h, rad);
      ctx.fillStyle = canAfford ? '#0f172a' : '#0b1120';
      ctx.strokeStyle = canAfford ? b.tower.color : 'rgba(148, 163, 184, 0.3)';
      ctx.lineWidth = layout.isMobile ? 2.2 : 1.6;
      ctx.fill();
      ctx.stroke();

      // Flat geometric tower shape in top half
      const iconY = b.y + (layout.isMobile ? 19 : 14);
      const iconR = layout.isMobile ? 10.5 : 8;
      ctx.save();
      ctx.globalAlpha = canAfford ? 1 : 0.38;
      ctx.fillStyle = b.tower.color;
      if (b.tower.shape === 'square') {
        drawRoundRect(ctx, b.cx - iconR, iconY - iconR, iconR * 2, iconR * 2, 3);
        ctx.fill();
      } else if (b.tower.shape === 'octagon') {
        drawPolygon(ctx, b.cx, iconY, iconR + 1, 8, Math.PI / 8);
        ctx.fill();
      } else {
        drawPolygon(ctx, b.cx, iconY + 1.5, iconR + 1.5, 3, -Math.PI / 2);
        ctx.fill();
      }
      ctx.restore();

      // Gold price underneath (un-flip locally when mirrorX so text is always upright!)
      ctx.save();
      ctx.translate(b.cx, b.y + b.h - (layout.isMobile ? 12 : 9));
      if (this.mirrorX) ctx.scale(-1, 1);
      ctx.fillStyle = canAfford ? '#fde047' : '#64748b';
      ctx.font = `800 ${layout.isMobile ? 14 : 11}px "Inter", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.tower.cost), 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  drawSelectedUpgradePill(ctx, engine, tower) {
    const localSide = engine.localSide || 'player';
    const stats = engine.getTowerStats(tower);
    const next = stats.nextLevelData;
    const canAfford = next && engine.sides[localSide].energy >= next.upgradeCost;
    const refund = Math.round(tower.totalInvested * GAME_CONFIG.sellRefundRatio);
    const layout = this.getTowerPillsLayout(tower);
    const { isMobile, radius, up, down } = layout;

    // UP pill: Upgrade (yellow = upgrade cost with minus sign; always strictly above tower)
    const upText = next ? `-${next.upgradeCost}` : '★ MAX';

    ctx.save();
    drawRoundRect(ctx, up.x, up.y, up.w, up.h, radius);
    ctx.fillStyle = canAfford ? '#eab308' : '#1e293b';
    ctx.strokeStyle = canAfford
      ? '#fef08a'
      : next
        ? 'rgba(250, 204, 21, 0.38)'
        : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = isMobile ? 2 : 1.5;
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(up.cx, up.cy + 0.5);
    if (this.mirrorX) ctx.scale(-1, 1);
    ctx.fillStyle = canAfford ? '#090e1a' : next ? '#94a3b8' : '#cbd5e1';
    ctx.font = `800 ${isMobile ? 14 : 11}px "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(upText, 0, 0);
    ctx.restore();

    // DOWN pill: Sell (red = sell refund with plus sign; always strictly below tower)
    const downText = `+${refund}`;

    drawRoundRect(ctx, down.x, down.y, down.w, down.h, radius);
    ctx.fillStyle = '#be123c';
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = isMobile ? 2 : 1.4;
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(down.cx, down.cy + 0.5);
    if (this.mirrorX) ctx.scale(-1, 1);
    ctx.fillStyle = '#ffe4e6';
    ctx.font = `800 ${isMobile ? 14 : 10.5}px "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(downText, 0, 0);
    ctx.restore();

    ctx.restore();
  }

  drawUnit(ctx, u, localSide = 'player') {
    const def = UNITS[u.type];
    const isMine = u.owner === localSide;

    ctx.save();
    ctx.translate(u.x, u.y);

    // Team aura ring: local player ALWAYS Cyan, opponent ALWAYS Coral!
    ctx.strokeStyle = isMine ? '#22d3ee' : '#fb7185';
    ctx.lineWidth = u.clashing ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, u.radius + 3.2, 0, Math.PI * 2);
    ctx.stroke();

    // Rotate geometric stand-in toward march direction
    ctx.save();
    ctx.rotate(u.angle);
    ctx.fillStyle = u.hitFlash > 0 ? '#ffffff' : u.slowTimer > 0 ? '#93c5fd' : def.color;
    ctx.strokeStyle = '#090e1a';
    ctx.lineWidth = 1.6;

    if (def.shape === 'triangle') {
      drawPolygon(ctx, 0, 0, u.radius + 1, 3, 0);
      ctx.fill();
      ctx.stroke();
    } else if (def.shape === 'diamond') {
      drawPolygon(ctx, 0, 0, u.radius + 1, 4, 0);
      ctx.fill();
      ctx.stroke();
    } else {
      drawPolygon(ctx, 0, 0, u.radius, 6, 0);
      ctx.fill();
      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    // Crisp HP bar above unit
    const bw = Math.max(20, u.radius * 2.1);
    const bh = 3.5;
    const bx = -bw / 2;
    const by = -u.radius - 9;
    ctx.fillStyle = 'rgba(9, 14, 26, 0.85)';
    ctx.fillRect(bx, by, bw, bh);
    const ratio = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = isMine ? '#38bdf8' : '#fb7185';
    ctx.fillRect(bx, by, bw * ratio, bh);

    // Gold Tier pips below unit when upgraded (Tier II..IV)
    if ((u.tier || 1) >= 2) {
      const pipCount = u.tier - 1;
      for (let i = 0; i < pipCount; i++) {
        const px = (i - (pipCount - 1) / 2) * 5;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(px, u.radius + 7, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
