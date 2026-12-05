import {
  BOARD_H,
  BOARD_W,
  BRIDGE_W,
  CANVAS_H,
  CANVAS_W,
  TOWERS,
  UNITS,
} from './config.js';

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
    this.resize();
  }

  resize() {
    this.canvas.width = CANVAS_W * this.dpr;
    this.canvas.height = CANVAS_H * this.dpr;
  }

  clientToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((clientY - rect.top) / rect.height) * CANVAS_H,
    };
  }

  render(engine) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Subtle hit screen shake
    if (engine.screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * engine.screenShake;
      const sy = (Math.random() - 0.5) * engine.screenShake;
      ctx.translate(sx, sy);
    }

    // 1. Background & Grid
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    this.drawBoardBackdrop(ctx, 0, BOARD_W, 'rgba(56, 189, 248, 0.045)', 'YOUR DEFENSE', '#38bdf8');
    this.drawBoardBackdrop(
      ctx,
      BOARD_W + BRIDGE_W,
      BOARD_W,
      'rgba(251, 113, 133, 0.045)',
      'AI DEFENSE (SCOUT)',
      '#fb7185'
    );

    // 2. Central Hopper Conduit Bridge
    this.drawCentralBridge(ctx, engine);

    // 3. Paths & Lane Badges on both boards
    this.drawPaths(ctx, engine.sides.player, engine.time, false, -1);
    this.drawPaths(ctx, engine.sides.ai, engine.time, true, engine.selectedTargetLane);

    // 4. Build Pads
    this.drawPads(ctx, engine, engine.sides.player, true);
    this.drawPads(ctx, engine, engine.sides.ai, false);

    // 5. Cores
    this.drawCore(ctx, engine.sides.player, '#22d3ee');
    this.drawCore(ctx, engine.sides.ai, '#fb7185');

    // 6. Selected Tower or Hover Range Preview
    this.drawRangeOverlays(ctx, engine);

    // 7. Towers
    for (const side of ['player', 'ai']) {
      for (const tower of engine.sides[side].towers) {
        this.drawTower(ctx, engine, tower, tower.id === engine.selectedTowerId);
      }
    }

    // 8. Units
    for (const side of ['player', 'ai']) {
      for (const unit of engine.sides[side].units) {
        this.drawUnit(ctx, unit);
      }
    }

    // 9. Beams, Projectiles, Explosions, Bridge Bolts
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
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.type === 'mortar' ? 5 : 3.2, 0, Math.PI * 2);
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
      ctx.globalAlpha = Math.max(0, e.alpha * 0.16);
      ctx.fill();
      ctx.restore();
    }

    for (const bolt of engine.bridgeBolts) {
      const x = bolt.fromX + (bolt.toX - bolt.fromX) * bolt.t;
      ctx.save();
      ctx.strokeStyle = bolt.color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.shadowColor = bolt.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(x - (bolt.toX > bolt.fromX ? 14 : -14), bolt.y);
      ctx.lineTo(x, bolt.y);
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

    // 11. Floating Texts
    ctx.font = '700 12px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of engine.floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.fillStyle = '#090e1a';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  drawBoardBackdrop(ctx, x0, w, tint, label, labelColor) {
    ctx.fillStyle = tint;
    ctx.fillRect(x0, 0, w, BOARD_H);

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
    ctx.lineWidth = 1;
    const step = 32;
    ctx.beginPath();
    for (let x = x0 + step; x < x0 + w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BOARD_H);
    }
    for (let y = step; y < BOARD_H; y += step) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + w, y);
    }
    ctx.stroke();

    // Board label
    ctx.fillStyle = labelColor;
    ctx.globalAlpha = 0.72;
    ctx.font = '700 11px "Inter", system-ui, sans-serif';
    ctx.textAlign = x0 === 0 ? 'left' : 'right';
    ctx.fillText(label, x0 === 0 ? x0 + 14 : x0 + w - 14, 18);
    ctx.globalAlpha = 1;
  }

  drawCentralBridge(ctx, engine) {
    const x0 = BOARD_W;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x0, 0, BRIDGE_W, BOARD_H);

    // Divider walls
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, BOARD_H);
    ctx.moveTo(x0 + BRIDGE_W, 0);
    ctx.lineTo(x0 + BRIDGE_W, BOARD_H);
    ctx.stroke();

    // 3 Launch Tube Connectors aligned with the 3 paths (y = 82, 230, 378)
    const laneYs = [82, 230, 378];
    const laneColors = ['#38bdf8', '#a78bfa', '#34d399'];

    laneYs.forEach((ly, idx) => {
      const isSelected = engine.selectedTargetLane === idx;
      ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.16)' : 'rgba(30, 41, 59, 0.7)';
      ctx.fillRect(x0 + 4, ly - 15, BRIDGE_W - 8, 30);

      ctx.strokeStyle = isSelected ? laneColors[idx] : 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(x0 + 4, ly - 15, BRIDGE_W - 8, 30);

      ctx.fillStyle = isSelected ? '#ffffff' : '#94a3b8';
      ctx.font = '700 11px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`PATH ${idx + 1}`, x0 + BRIDGE_W / 2, ly + 4);
    });

    // Center title + AI Hopper Preview badge at bottom
    ctx.fillStyle = '#64748b';
    ctx.font = '700 9px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOPPER', x0 + BRIDGE_W / 2, 20);
    ctx.fillText('CONDUIT', x0 + BRIDGE_W / 2, 31);

    // AI Hopper preview pips
    const aiHopper = engine.sides.ai.hopper;
    ctx.fillStyle = '#fb7185';
    ctx.font = '700 9px "Inter", system-ui, sans-serif';
    ctx.fillText(`AI QUEUE (${aiHopper.length}/6)`, x0 + BRIDGE_W / 2, BOARD_H - 36);

    const pipSize = 9;
    const gap = 3;
    const startX = x0 + (BRIDGE_W - (6 * pipSize + 5 * gap)) / 2;
    for (let i = 0; i < 6; i++) {
      const px = startX + i * (pipSize + gap);
      const py = BOARD_H - 26;
      if (aiHopper[i]) {
        const uDef = UNITS[aiHopper[i].unitId];
        ctx.fillStyle = uDef.color;
        ctx.fillRect(px, py, pipSize, pipSize);
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.fillRect(px, py, pipSize, pipSize);
      }
    }
  }

  drawPaths(ctx, sideState, time, isAiBoard, highlightedLane) {
    for (const path of sideState.paths) {
      const isHighlighted = isAiBoard && path.id === highlightedLane;
      const pts = path.worldPoints;

      // Outer road bed
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = isHighlighted ? 'rgba(56, 189, 248, 0.28)' : 'rgba(30, 41, 59, 0.92)';
      ctx.lineWidth = 24;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Colored lane rail
      ctx.strokeStyle = path.color;
      ctx.globalAlpha = isHighlighted ? 0.65 : 0.28;
      ctx.lineWidth = isHighlighted ? 3 : 2;
      ctx.setLineDash([8, 10]);
      ctx.lineDashOffset = -time * 28;
      ctx.stroke();
      ctx.restore();

      // Spawn gate marker
      const spawn = pts[0];
      ctx.save();
      ctx.fillStyle = path.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(spawn.x, spawn.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPads(ctx, engine, sideState, interactive) {
    for (const pad of sideState.pads) {
      const occupied = pad.towerId !== null;
      const isHovered = interactive && engine.hoverPadId === pad.id;
      const canAfford =
        interactive &&
        !occupied &&
        engine.selectedBuildTower &&
        engine.canPlaceTower('player', pad.id, engine.selectedBuildTower);

      ctx.save();
      ctx.fillStyle = occupied
        ? 'rgba(15, 23, 42, 0.85)'
        : isHovered
          ? canAfford
            ? 'rgba(34, 211, 238, 0.25)'
            : 'rgba(244, 63, 94, 0.22)'
          : 'rgba(30, 41, 59, 0.7)';
      ctx.strokeStyle = occupied
        ? 'rgba(148, 163, 184, 0.28)'
        : isHovered
          ? canAfford
            ? '#22d3ee'
            : '#f43f5e'
          : pad.lanes.length > 1
            ? 'rgba(250, 204, 21, 0.42)' // subtle gold ring on dual-lane cross pads!
            : 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = isHovered ? 2 : 1.3;

      drawPolygon(ctx, pad.wx, pad.wy, 16, 6, Math.PI / 6);
      ctx.fill();
      ctx.stroke();

      // Tiny '+' on empty interactive pads
      if (!occupied && interactive) {
        ctx.strokeStyle = isHovered ? '#ffffff' : 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pad.wx - 4, pad.wy);
        ctx.lineTo(pad.wx + 4, pad.wy);
        ctx.moveTo(pad.wx, pad.wy - 4);
        ctx.lineTo(pad.wx, pad.wy + 4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawCore(ctx, sideState, color) {
    const { x, y, radius, hitFlash } = sideState.core;
    const hpRatio = sideState.hp / sideState.maxHp;

    ctx.save();
    // Outer glow ring
    ctx.strokeStyle = hitFlash > 0 ? '#ffffff' : color;
    ctx.lineWidth = 3;
    ctx.shadowColor = color;
    ctx.shadowBlur = hitFlash > 0 ? 22 : 12;
    drawPolygon(ctx, x, y, radius, 8, Math.PI / 8);
    ctx.fillStyle = hitFlash > 0 ? 'rgba(244, 63, 94, 0.55)' : 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.stroke();

    // Inner core fill scaled by HP
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25 + 0.55 * hpRatio;
    drawPolygon(ctx, x, y, Math.max(6, (radius - 6) * hpRatio), 8, Math.PI / 8);
    ctx.fill();

    // HP number
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(sideState.hp), x, y);
    ctx.restore();
  }

  drawRangeOverlays(ctx, engine) {
    // 1. Hover placement preview on player board
    if (engine.hoverPadId && engine.selectedBuildTower) {
      const pad = engine.sides.player.pads.find((p) => p.id === engine.hoverPadId);
      if (pad && pad.towerId === null) {
        const def = TOWERS[engine.selectedBuildTower];
        const canAfford = engine.sides.player.energy >= def.cost;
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

    // 2. Selected existing tower range ring
    if (engine.selectedTowerId) {
      const tower = engine.sides.player.towers.find((t) => t.id === engine.selectedTowerId);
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

  drawTower(ctx, engine, tower, isSelected) {
    const def = TOWERS[tower.type];
    ctx.save();
    ctx.translate(tower.x, tower.y);

    // Selection highlight ring
    if (isSelected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Generator glow halo for Lv 2+ towers
    if (tower.level >= 2) {
      ctx.strokeStyle = '#fde047';
      ctx.globalAlpha = 0.35 + tower.genPulse * 0.5;
      ctx.lineWidth = tower.level === 3 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15 + tower.genPulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // EMP jammed tint ring
    if (tower.empTimer > 0) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Base stand-in silhouette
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

    // Rotating turret barrel / crystal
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

    // Level pips along bottom
    for (let i = 0; i < tower.level; i++) {
      const px = (i - (tower.level - 1) / 2) * 6;
      ctx.fillStyle = tower.level >= 2 ? '#fde047' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(px, 14, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawUnit(ctx, u) {
    const def = UNITS[u.type];
    ctx.save();
    ctx.translate(u.x, u.y);

    // Synergy glow halo
    if (u.hasSynergy) {
      ctx.strokeStyle = '#fde047';
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, u.radius + 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Rotate geometric stand-in toward movement direction
    ctx.save();
    ctx.rotate(u.angle);
    ctx.fillStyle = u.hitFlash > 0 ? '#ffffff' : u.slowTimer > 0 ? '#a5b4fc' : def.color;
    ctx.strokeStyle = '#090e1a';
    ctx.lineWidth = 1.6;

    if (def.shape === 'triangle') {
      drawPolygon(ctx, 0, 0, u.radius + 1, 3, 0);
      ctx.fill();
      ctx.stroke();
    } else if (def.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (def.shape === 'diamond') {
      drawPolygon(ctx, 0, 0, u.radius + 1, 4, 0);
      ctx.fill();
      ctx.stroke();
    } else {
      // Hexagon Juggernaut with heavy armor rim
      drawPolygon(ctx, 0, 0, u.radius, 6, 0);
      ctx.fill();
      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();

    // Crisp HP bar above unit (only when damaged or tanky)
    if (u.hp < u.maxHp || u.type === 'juggernaut') {
      const bw = Math.max(18, u.radius * 2);
      const bh = 3.5;
      const bx = -bw / 2;
      const by = -u.radius - 7;
      ctx.fillStyle = 'rgba(9, 14, 26, 0.85)';
      ctx.fillRect(bx, by, bw, bh);
      const ratio = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#facc15' : '#fb7185';
      ctx.fillRect(bx, by, bw * ratio, bh);
    }

    ctx.restore();
  }
}
