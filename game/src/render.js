// Drawing the maze itself: stone floors, raised walls, the lantern's
// pool of light, fog over the unexplored, and every creature and
// treasure in the chamber. The camera follows the keeper; the atlas
// panel (hud.js) holds the whole map as it fills in.

import { MAZE_BOX, PALETTE, levelPalette } from './config.js';
import { cellIndex } from './maze.js';

export const CELL = 46;

export function cameraFor(run) {
  const { maze } = run.chamber;
  const worldW = maze.cols * CELL;
  const worldH = maze.rows * CELL;
  const focusX = (run.player.px + 0.5) * CELL;
  const focusY = (run.player.py + 0.5) * CELL;
  const clampCam = (focus, world, box) => {
    if (world <= box) return (world - box) / 2;
    return Math.max(0, Math.min(world - box, focus - box / 2));
  };
  return {
    x: clampCam(focusX, worldW, MAZE_BOX.w),
    y: clampCam(focusY, worldH, MAZE_BOX.h),
  };
}

export function cellToScreen(cam, x, y) {
  return {
    x: MAZE_BOX.x + (x + 0.5) * CELL - cam.x,
    y: MAZE_BOX.y + (y + 0.5) * CELL - cam.y,
  };
}

export function screenToCell(cam, sx, sy) {
  return {
    x: Math.floor((sx - MAZE_BOX.x + cam.x) / CELL),
    y: Math.floor((sy - MAZE_BOX.y + cam.y) / CELL),
  };
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawMaze(ctx, game, now) {
  const run = game.run;
  const { chamber } = run;
  const { maze, spec } = chamber;
  const pal = levelPalette(spec.hue);
  const cam = cameraFor(run);
  game.cam = cam;

  ctx.save();
  roundRect(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h, 18);
  ctx.clip();
  ctx.fillStyle = '#05070f';
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);

  const x0 = Math.max(0, Math.floor(cam.x / CELL) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / CELL) - 1);
  const x1 = Math.min(maze.cols - 1, Math.ceil((cam.x + MAZE_BOX.w) / CELL) + 1);
  const y1 = Math.min(maze.rows - 1, Math.ceil((cam.y + MAZE_BOX.h) / CELL) + 1);
  const torch = torchRadius(run);

  // Floors of explored cells.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!run.explored[cellIndex(maze, x, y)]) continue;
      const sx = MAZE_BOX.x + x * CELL - cam.x;
      const sy = MAZE_BOX.y + y * CELL - cam.y;
      ctx.fillStyle = (x + y) % 2 ? pal.floor : pal.floorAlt;
      ctx.fillRect(sx, sy, CELL, CELL);
      // Worn stone speckles, fixed per cell so the floor never shimmers.
      ctx.fillStyle = 'rgba(255,240,200,0.07)';
      for (let s = 0; s < 3; s++) {
        const hx = hash2(x * 3 + s, y * 7 + s);
        const hy = hash2(x * 11 + s, y * 5 + s);
        ctx.fillRect(sx + 6 + hx * (CELL - 12), sy + 6 + hy * (CELL - 12), 3, 3);
      }
    }
  }

  drawCrumbs(ctx, run, cam);
  if (run.hintPath && now < run.hintUntil) drawHintPath(ctx, run, cam, now);
  drawPads(ctx, run, cam, now);
  drawPickups(ctx, run, cam, now);
  drawWalls(ctx, run, cam, pal, x0, y0, x1, y1);
  drawDoors(ctx, run, cam);
  drawFog(ctx, run, cam, torch, x0, y0, x1, y1);
  // The gate is a beacon: once mapped (or compass-known) its light
  // shows through the dark, so the way out is always findable.
  drawExitGate(ctx, run, cam, now);
  for (const gloom of chamber.glooms) drawGloom(ctx, run, gloom, cam, now);
  drawKeeper(ctx, run, cam, now);
  drawLanternGlow(ctx, run, cam, torch, now);

  if (run.flash > 0) {
    ctx.fillStyle = `rgba(150,90,255,${Math.min(0.45, run.flash)})`;
    ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);
  }
  ctx.restore();

  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h, 18);
  ctx.stroke();
}

export function torchRadius(run) {
  const base = run.chamber.spec.torch;
  const oilShare = Math.max(0, Math.min(1, run.oil / 55));
  return 1.5 + (base - 1.5) * oilShare;
}

function drawWalls(ctx, run, cam, pal, x0, y0, x1, y1) {
  const { maze } = run.chamber;
  const thick = 11;
  ctx.lineCap = 'round';
  const segments = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!run.explored[cellIndex(maze, x, y)]) continue;
      const w = maze.walls[cellIndex(maze, x, y)];
      const sx = MAZE_BOX.x + x * CELL - cam.x;
      const sy = MAZE_BOX.y + y * CELL - cam.y;
      if (w & 1) segments.push([sx, sy, sx + CELL, sy]);
      if (w & 8) segments.push([sx, sy, sx, sy + CELL]);
      if (y === maze.rows - 1 && (w & 4)) segments.push([sx, sy + CELL, sx + CELL, sy + CELL]);
      if (x === maze.cols - 1 && (w & 2)) segments.push([sx + CELL, sy, sx + CELL, sy + CELL]);
    }
  }
  // Shadow pass, body pass, lit top edge: walls read as raised stone.
  for (const [style, width, dy] of [
    ['rgba(0,0,0,0.45)', thick + 5, 4],
    [pal.wall, thick, 0],
    [pal.wallTop, thick - 5, -2],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [ax, ay, bx, by] of segments) {
      ctx.moveTo(ax, ay + dy);
      ctx.lineTo(bx, by + dy);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = pal.wallEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [ax, ay, bx, by] of segments) {
    ctx.moveTo(ax, ay - thick / 2 + 1);
    ctx.lineTo(bx, by - thick / 2 + 1);
  }
  ctx.stroke();
}

function drawDoors(ctx, run, cam) {
  for (const door of run.chamber.doors.values()) {
    if (door.open) continue;
    const seen = run.explored[cellIndex(run.chamber.maze, door.x1, door.y1)]
      || run.explored[cellIndex(run.chamber.maze, door.x2, door.y2)];
    if (!seen) continue;
    const a = cellToScreen(cam, door.x1, door.y1);
    const b = cellToScreen(cam, door.x2, door.y2);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const vertical = door.x1 !== door.x2;
    ctx.save();
    ctx.translate(mx, my);
    if (!vertical) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(-7, -CELL / 2 + 2, 14, CELL - 4);
    ctx.fillStyle = '#7a4f24';
    for (let i = -1; i <= 1; i++) ctx.fillRect(-7, i * 14 - 2, 14, 4);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a3a1a';
    ctx.beginPath(); ctx.arc(0, -2, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-1.4, -2, 2.8, 6);
    ctx.restore();
  }
}

function visible(run, x, y) {
  return run.explored[cellIndex(run.chamber.maze, x, y)] === 1;
}

function drawPickups(ctx, run, cam, now) {
  const { chamber } = run;
  for (const shard of chamber.shards) {
    if (shard.taken || !visible(run, shard.x, shard.y)) continue;
    const p = cellToScreen(cam, shard.x, shard.y);
    const bob = Math.sin(now * 3 + shard.x * 1.7 + shard.y) * 3;
    glowDot(ctx, p.x, p.y + bob, 17, 'rgba(255,154,61,0.35)');
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.ember;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.fillStyle = '#ffe3b3';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }
  for (const flask of chamber.flasks) {
    if (flask.taken || !visible(run, flask.x, flask.y)) continue;
    const p = cellToScreen(cam, flask.x, flask.y);
    glowDot(ctx, p.x, p.y, 15, 'rgba(63,216,199,0.30)');
    ctx.fillStyle = '#1d7a6e';
    roundRect(ctx, p.x - 6, p.y - 4, 12, 15, 5); ctx.fill();
    ctx.fillStyle = PALETTE.teal;
    roundRect(ctx, p.x - 4, p.y + 1, 8, 8, 3); ctx.fill();
    ctx.fillStyle = '#c9a86a';
    ctx.fillRect(p.x - 3, p.y - 10, 6, 7);
  }
  const key = chamber.key;
  if (key && !key.taken && visible(run, key.x, key.y)) {
    const p = cellToScreen(cam, key.x, key.y);
    const bob = Math.sin(now * 2.6) * 3;
    glowDot(ctx, p.x, p.y + bob, 24, 'rgba(255,201,77,0.45)');
    drawKeyIcon(ctx, p.x, p.y + bob, 1.15);
  }
  const compass = chamber.compass;
  if (compass && !compass.taken && visible(run, compass.x, compass.y)) {
    const p = cellToScreen(cam, compass.x, compass.y);
    glowDot(ctx, p.x, p.y, 18, 'rgba(167,139,250,0.4)');
    ctx.fillStyle = '#2a2150';
    ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.violet; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = PALETTE.rose;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 8); ctx.lineTo(p.x + 3.4, p.y); ctx.lineTo(p.x - 3.4, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.parchment;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 8); ctx.lineTo(p.x + 3.4, p.y); ctx.lineTo(p.x - 3.4, p.y);
    ctx.closePath(); ctx.fill();
  }
}

export function drawKeyIcon(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(-6, 0, 5.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0); ctx.lineTo(11, 0);
  ctx.moveTo(7, 0); ctx.lineTo(7, 5);
  ctx.moveTo(11, 0); ctx.lineTo(11, 6);
  ctx.stroke();
  ctx.restore();
}

function drawPads(ctx, run, cam, now) {
  const hues = [PALETTE.teal, PALETTE.violet];
  run.chamber.pads.forEach((pad, i) => {
    if (!visible(run, pad.x, pad.y)) return;
    const p = cellToScreen(cam, pad.x, pad.y);
    const pulse = 1 + Math.sin(now * 3.2 + i * 2) * 0.08;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse * 0.62);
    ctx.strokeStyle = hues[pad.hue % 2];
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.arc(0, 0, 9, now * 1.6, now * 1.6 + 4.4); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = hues[pad.hue % 2];
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('☾', p.x, p.y - 1);
  });
}

function drawExitGate(ctx, run, cam, now) {
  const { exit } = run.chamber;
  const p = cellToScreen(cam, exit.x, exit.y);
  const known = visible(run, exit.x, exit.y) || run.hasCompass;
  if (!known) return;
  const flicker = 0.85 + Math.sin(now * 5.1) * 0.15;
  glowDot(ctx, p.x, p.y, 46 * flicker, 'rgba(255,201,77,0.5)');
  // Stone arch with a golden door; chains while the key is missing.
  ctx.fillStyle = '#8a6a3a';
  roundRect(ctx, p.x - 17, p.y - 20, 34, 40, 15); ctx.fill();
  const grad = ctx.createLinearGradient(p.x, p.y - 18, p.x, p.y + 20);
  grad.addColorStop(0, '#ffe9a8');
  grad.addColorStop(1, PALETTE.goldDeep);
  ctx.fillStyle = grad;
  roundRect(ctx, p.x - 12, p.y - 15, 24, 35, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,10,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 14); ctx.lineTo(p.x, p.y + 19);
  ctx.stroke();
  ctx.fillStyle = '#fff7dd';
  ctx.beginPath(); ctx.arc(p.x - 4, p.y + 2, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x + 4, p.y + 2, 2.6, 0, Math.PI * 2); ctx.fill();
  if (!run.hasKey) {
    ctx.strokeStyle = '#3a3f52';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x - 15, p.y - 8); ctx.lineTo(p.x + 15, p.y + 8);
    ctx.moveTo(p.x - 15, p.y + 8); ctx.lineTo(p.x + 15, p.y - 8);
    ctx.stroke();
    drawKeyIcon(ctx, p.x, p.y, 0.9);
  }
  // Rising sparks so the gate is findable at a glance.
  ctx.fillStyle = 'rgba(255,220,130,0.9)';
  for (let i = 0; i < 6; i++) {
    const t = (now * 0.55 + i / 6) % 1;
    const sx = p.x + Math.sin(i * 2.4 + now * 2) * 13;
    const sy = p.y + 16 - t * 44;
    ctx.globalAlpha = 1 - t;
    ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const labelY = p.y - 32 < MAZE_BOX.y + 16 ? p.y + 34 : p.y - 32;
  label(ctx, run.hasKey ? 'EXIT' : 'EXIT · LOCKED', p.x, labelY, PALETTE.gold);
}

function drawCrumbs(ctx, run, cam) {
  ctx.fillStyle = 'rgba(243,229,195,0.55)';
  for (const i of run.crumbs) {
    const x = i % run.chamber.maze.cols;
    const y = Math.floor(i / run.chamber.maze.cols);
    const p = cellToScreen(cam, x, y);
    ctx.beginPath(); ctx.arc(p.x, p.y + 13, 2.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHintPath(ctx, run, cam, now) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,201,77,0.9)';
  ctx.lineWidth = 4;
  ctx.setLineDash([2, 11]);
  ctx.lineCap = 'round';
  ctx.lineDashOffset = -now * 26;
  ctx.beginPath();
  run.hintPath.forEach(([x, y], i) => {
    const p = cellToScreen(cam, x, y);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawGloom(ctx, run, gloom, cam, now) {
  if (!visible(run, Math.round(gloom.px), Math.round(gloom.py))) return;
  const p = cellToScreen(cam, gloom.px, gloom.py);
  const wob = Math.sin(now * 4 + gloom.at) * 2.5;
  glowDot(ctx, p.x, p.y + wob, 26, 'rgba(120,80,255,0.35)');
  ctx.fillStyle = 'rgba(24,16,48,0.95)';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 4 + wob, 13, Math.PI, 0);
  ctx.lineTo(p.x + 13, p.y + 12 + wob);
  for (let i = 0; i < 4; i++) {
    const wx = p.x + 13 - (i + 0.5) * 6.5;
    ctx.lineTo(wx, p.y + 6 + wob + Math.sin(now * 7 + i * 1.8) * 2.5);
    ctx.lineTo(wx - 3.25, p.y + 12 + wob);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(167,139,250,0.8)';
  ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#c4b5fd';
  ctx.beginPath(); ctx.arc(p.x - 4.5, p.y - 5 + wob, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x + 4.5, p.y - 5 + wob, 2.3, 0, Math.PI * 2); ctx.fill();
}

function drawKeeper(ctx, run, cam, now) {
  const p = cellToScreen(cam, run.player.px, run.player.py);
  const moving = run.player.moving;
  const bob = moving ? Math.abs(Math.sin(now * 11)) * 2.6 : Math.sin(now * 2.2) * 0.8;
  const face = run.player.face;
  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 13, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  const grad = ctx.createLinearGradient(p.x, p.y - 16, p.x, p.y + 16);
  grad.addColorStop(0, '#2e7d8c');
  grad.addColorStop(1, '#17424e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 15 - bob);
  ctx.quadraticCurveTo(p.x + 13, p.y - 6 - bob, p.x + 11, p.y + 15);
  ctx.quadraticCurveTo(p.x, p.y + 18, p.x - 11, p.y + 15);
  ctx.quadraticCurveTo(p.x - 13, p.y - 6 - bob, p.x, p.y - 15 - bob);
  ctx.fill();
  ctx.strokeStyle = 'rgba(243,229,195,0.75)';
  ctx.lineWidth = 1.6; ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#1d5a68';
  ctx.beginPath(); ctx.arc(p.x, p.y - 9 - bob, 8.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(p.x + face * 1.6, p.y - 8 - bob, 5.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22303a';
  ctx.beginPath(); ctx.arc(p.x + face * 3.4 - 2, p.y - 8.6 - bob, 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x + face * 3.4 + 2.2, p.y - 8.6 - bob, 1.15, 0, Math.PI * 2); ctx.fill();
  // Scarf.
  ctx.fillStyle = PALETTE.rose;
  roundRect(ctx, p.x - 6, p.y - 3.4 - bob, 12, 4.6, 2.3); ctx.fill();
  // The lantern, swinging from one hand.
  const swing = moving ? Math.sin(now * 11) * 3.4 : Math.sin(now * 2.2) * 1.4;
  const lx = p.x + face * 15 + swing * 0.4;
  const ly = p.y + 4 - bob + Math.abs(swing) * 0.5;
  ctx.strokeStyle = '#0f2c34';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(p.x + face * 7, p.y + 1 - bob);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  glowDot(ctx, lx, ly, 21, 'rgba(255,190,80,0.55)');
  ctx.fillStyle = '#3a2c14';
  roundRect(ctx, lx - 5.5, ly - 8, 11, 15, 3); ctx.fill();
  ctx.fillStyle = '#ffd873';
  roundRect(ctx, lx - 3.6, ly - 5.6, 7.2, 10, 2); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(lx, ly - 0.6, 2.5, 0, Math.PI * 2); ctx.fill();
}

function drawFog(ctx, run, cam, torch, x0, y0, x1, y1) {
  const { maze } = run.chamber;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const sx = MAZE_BOX.x + x * CELL - cam.x;
      const sy = MAZE_BOX.y + y * CELL - cam.y;
      if (!run.explored[cellIndex(maze, x, y)]) {
        ctx.fillStyle = '#05070f';
        ctx.fillRect(sx, sy, CELL, CELL);
        // Faint stars in the unmapped dark: the page is not yet drawn.
        if (hash2(x, y) > 0.82) {
          ctx.fillStyle = 'rgba(160,175,230,0.35)';
          ctx.fillRect(sx + 8 + hash2(y, x) * 28, sy + 8 + hash2(x + 9, y) * 28, 2, 2);
        }
        continue;
      }
      const d = Math.hypot(x - run.player.px, y - run.player.py);
      const dim = Math.max(0, Math.min(0.62, (d - torch * 0.55) / (torch * 0.9) * 0.62));
      if (dim > 0.01) {
        ctx.fillStyle = `rgba(5,7,16,${dim})`;
        ctx.fillRect(sx, sy, CELL, CELL);
      }
    }
  }
}

function drawLanternGlow(ctx, run, cam, torch, now) {
  const p = cellToScreen(cam, run.player.px, run.player.py);
  const flicker = 1 + Math.sin(now * 9.3) * 0.02 + Math.sin(now * 23.7) * 0.012;
  const r = torch * CELL * 0.92 * flicker;
  const grad = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, r);
  grad.addColorStop(0, 'rgba(255,196,92,0.30)');
  grad.addColorStop(0.55, 'rgba(255,170,70,0.13)');
  grad.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
}

export function glowDot(ctx, x, y, r, colour) {
  const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
  grad.addColorStop(0, colour);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

export function label(ctx, text, x, y, colour) {
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = 'rgba(8,10,22,0.82)';
  roundRect(ctx, x - w / 2, y - 10, w, 20, 10); ctx.fill();
  ctx.strokeStyle = colour; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y + 0.5);
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y); ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr); ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h); ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr); ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}
