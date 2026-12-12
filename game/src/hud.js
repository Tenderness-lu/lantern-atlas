// The frame around the maze: top bar with the timed, counted run,
// and the atlas panel — a parchment map that fills in cell by cell
// as you explore, plus your tools and what they cost.

import { VIEW_W, PANEL, PALETTE } from './config.js';
import { cellIndex } from './maze.js';
import { exploredShare, scoreFor } from './state.js';
import { roundRect, drawKeyIcon, glowDot } from './render.js';
import { isMuted } from './audio.js';

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function drawBackdrop(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, 800);
  grad.addColorStop(0, '#0d1330');
  grad.addColorStop(0.6, '#0a0e22');
  grad.addColorStop(1, '#070a18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, 800);
  // Slow drifting motes of lantern dust.
  for (let i = 0; i < 46; i++) {
    const x = ((i * 173.3 + now * (4 + (i % 5))) % (VIEW_W + 40)) - 20;
    const y = (i * 97.7) % 800 + Math.sin(now * 0.6 + i * 1.7) * 9;
    ctx.fillStyle = `rgba(255,214,140,${0.10 + (i % 4) * 0.045})`;
    ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3) * 0.7, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawTopBar(ctx, game) {
  const run = game.run;
  const { spec } = run.chamber;
  ctx.fillStyle = 'rgba(13,18,42,0.92)';
  roundRect(ctx, 28, 18, VIEW_W - 56, 72, 16); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.6; ctx.stroke();

  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('LANTERN ATLAS', 48, 44);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText(spec.name, 48, 70);

  const total = run.time + run.penalty;
  stat(ctx, 430, 'TIME', formatTime(total), total > spec.par ? PALETTE.rose : PALETTE.parchment,
    `par ${formatTime(spec.par)}`);
  stat(ctx, 580, 'STEPS', String(run.steps), PALETTE.parchment,
    `best route ${run.chamber.solutionLength}`);
  stat(ctx, 724, 'SHARDS', `${run.shardsGot} / ${run.chamber.shards.length}`, PALETTE.ember,
    'ember shards');
  stat(ctx, 864, 'SCORE', String(scoreFor(run)), PALETTE.gold, 'this chamber');

  // Oil gauge: the wrong-turn tax, always visible.
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('LANTERN OIL', 994, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, 994, 44, 218, 16, 8); ctx.fill();
  const share = Math.max(0, Math.min(1, run.oil / 100));
  const oilGrad = ctx.createLinearGradient(994, 0, 1212, 0);
  oilGrad.addColorStop(0, '#e08a1e');
  oilGrad.addColorStop(1, '#ffc94d');
  ctx.fillStyle = run.oil < 22 ? PALETTE.rose : oilGrad;
  if (share > 0.01) { roundRect(ctx, 994, 44, 218 * share, 16, 8); ctx.fill(); }
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '12px Georgia, serif';
  ctx.fillText(run.oil < 22 ? 'the flame is shrinking — find oil!' : 'walking and waiting both burn oil', 994, 74);
}

function stat(ctx, x, name, value, colour, sub) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText(name, x, 34);
  ctx.fillStyle = colour;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(value, x, 58);
  ctx.fillStyle = 'rgba(184,168,136,0.75)';
  ctx.font = '11.5px Georgia, serif';
  ctx.fillText(sub, x, 79);
}

export function drawAtlasPanel(ctx, game, now) {
  const run = game.run;
  ctx.fillStyle = 'rgba(13,18,42,0.92)';
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 18); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.6; ctx.stroke();

  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('THE ATLAS PAGE', PANEL.x + 20, PANEL.y + 26);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '13px Georgia, serif';
  ctx.fillText(`${Math.round(exploredShare(run) * 100)}% mapped`, PANEL.x + 20, PANEL.y + 48);
  ctx.textAlign = 'right';
  ctx.fillText(run.hasKey ? 'gate unlocked' : 'gate locked', PANEL.x + PANEL.w - 20, PANEL.y + 48);
  ctx.textAlign = 'left';

  drawMinimap(ctx, game, now);
  drawTools(ctx, game);
  drawLegend(ctx, game);
}

function drawMinimap(ctx, game, now) {
  const run = game.run;
  const { maze, exit, key } = run.chamber;
  const boxX = PANEL.x + 18, boxY = PANEL.y + 62;
  const boxW = PANEL.w - 36, boxH = 252;
  ctx.fillStyle = '#0a0f26';
  roundRect(ctx, boxX, boxY, boxW, boxH, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(120,130,190,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();

  const cell = Math.min(boxW / maze.cols, boxH / maze.rows);
  const ox = boxX + (boxW - cell * maze.cols) / 2;
  const oy = boxY + (boxH - cell * maze.rows) / 2;
  game.minimap = { ox, oy, cell };

  // Explored cells ink themselves onto the parchment.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!run.explored[cellIndex(maze, x, y)]) continue;
      const near = Math.hypot(x - run.player.px, y - run.player.py) < 4.5;
      ctx.fillStyle = near ? '#e8d5a8' : '#b9a67e';
      ctx.fillRect(ox + x * cell + 0.5, oy + y * cell + 0.5, cell - 1, cell - 1);
    }
  }
  // Walls of mapped cells, drawn as ink lines.
  ctx.strokeStyle = 'rgba(46,34,16,0.95)';
  ctx.lineWidth = Math.max(1.8, cell * 0.24);
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!run.explored[cellIndex(maze, x, y)]) continue;
      const w = maze.walls[cellIndex(maze, x, y)];
      const sx = ox + x * cell, sy = oy + y * cell;
      if (w & 1) { ctx.moveTo(sx, sy); ctx.lineTo(sx + cell, sy); }
      if (w & 8) { ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + cell); }
      if (y === maze.rows - 1 && (w & 4)) { ctx.moveTo(sx, sy + cell); ctx.lineTo(sx + cell, sy + cell); }
      if (x === maze.cols - 1 && (w & 2)) { ctx.moveTo(sx + cell, sy); ctx.lineTo(sx + cell, sy + cell); }
    }
  }
  ctx.stroke();

  const dot = (x, y, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of run.chamber.shards) {
    if (!shard.taken && run.explored[cellIndex(maze, shard.x, shard.y)]) dot(shard.x, shard.y, PALETTE.ember, 2.4);
  }
  if (key && !key.taken && run.explored[cellIndex(maze, key.x, key.y)]) dot(key.x, key.y, PALETTE.gold, 3.6);
  // The gate shows once mapped — or always, once you hold the compass.
  if (run.explored[cellIndex(maze, exit.x, exit.y)] || run.hasCompass) {
    const ex = ox + (exit.x + 0.5) * cell, ey = oy + (exit.y + 0.5) * cell;
    glowDot(ctx, ex, ey, 13 + Math.sin(now * 4) * 2, 'rgba(255,201,77,0.65)');
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold ${Math.max(11, cell * 0.95)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', ex, ey + 0.5);
  }
  // Keeper: a pulsing teal ring.
  const px = ox + (run.player.px + 0.5) * cell;
  const py = oy + (run.player.py + 0.5) * cell;
  ctx.strokeStyle = PALETTE.teal;
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(px, py, 5.5 + Math.sin(now * 4.5) * 1.2, 0, Math.PI * 2); ctx.stroke();
  dot(run.player.px, run.player.py, '#ffffff', 3);
}

function toolRow(ctx, game, y, id, keyLabel, name, detail, active) {
  const x = PANEL.x + 18, w = PANEL.w - 36, h = 40;
  const hover = game.mouse.x >= x && game.mouse.x <= x + w && game.mouse.y >= y && game.mouse.y <= y + h;
  ctx.fillStyle = active ? 'rgba(255,201,77,0.16)' : hover ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.045)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = active ? PALETTE.gold : 'rgba(120,130,190,0.35)';
  ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  roundRect(ctx, x + 10, y + 9, 30, 22, 6);
  ctx.fillStyle = PALETTE.parchment; ctx.fill();
  ctx.fillStyle = '#141a38';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(keyLabel, x + 25, y + h / 2 + 0.5);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = 'bold 14.5px Georgia, serif';
  ctx.fillText(name, x + 52, y + 14);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '12px Georgia, serif';
  ctx.fillText(detail, x + 52, y + 30);
  game.buttons.push({ id, x, y, w, h });
}

function drawTools(ctx, game) {
  const run = game.run;
  let y = PANEL.y + 330;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('KEEPER’S TOOLS', PANEL.x + 20, y);
  y += 14;
  toolRow(ctx, game, y, 'hint', 'H', 'Ask the atlas',
    'gold route to the gate · costs +5s', false); y += 47;
  toolRow(ctx, game, y, 'crumbs', 'B', 'Breadcrumb chalk',
    run.crumbMode ? 'marking every cell you enter' : 'off — your trail is hidden',
    run.crumbMode); y += 47;
  toolRow(ctx, game, y, 'pause', 'P', 'Pause', 'rest the lantern a moment', false); y += 47;
  toolRow(ctx, game, y, 'mute', 'M', isMuted() ? 'Sound off' : 'Sound on',
    'synthesised chimes and pad', !isMuted()); y += 47;
  toolRow(ctx, game, y, 'restart', 'R', 'Restart chamber',
    'same maze, fresh oil and clock', false);
}

function drawLegend(ctx, game) {
  const run = game.run;
  const y = PANEL.y + PANEL.h - 52;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '12.5px Georgia, serif';
  ctx.fillStyle = PALETTE.parchmentDim;
  const keyText = run.chamber.levelIndex === 0
    ? 'This gate stands open — just reach the ★'
    : run.hasKey ? 'Brass key in hand — the gate will open'
      : 'Find the brass key, then reach the ★ gate';
  ctx.fillText(keyText, PANEL.x + 20, y);
  ctx.fillText('WASD / arrows walk · click a cell to path there', PANEL.x + 20, y + 20);
  if (run.hasKey && run.chamber.levelIndex > 0) {
    drawKeyIcon(ctx, PANEL.x + PANEL.w - 34, y - 2, 0.85);
  }
}

export function drawToast(ctx, game, now) {
  const run = game.run;
  if (!run.message || now > run.messageUntil) return;
  ctx.font = 'bold 19px Georgia, serif';
  const w = ctx.measureText(run.message).width + 44;
  const x = 28 + (872 - w) / 2;
  const y = 108 + 640 - 58;
  ctx.fillStyle = 'rgba(10,13,32,0.92)';
  roundRect(ctx, x, y, w, 42, 21); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(run.message, x + w / 2, y + 22);
}

export function drawCompassArrow(ctx, game, now) {
  const run = game.run;
  if (!run.hasCompass || run.finished) return;
  const { exit } = run.chamber;
  const dx = exit.x - run.player.px;
  const dy = exit.y - run.player.py;
  if (Math.hypot(dx, dy) < 1.2) return;
  const angle = Math.atan2(dy, dx);
  const cx = 28 + 872 - 52, cy = 108 + 640 - 58;
  ctx.fillStyle = 'rgba(10,13,32,0.85)';
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.violet; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle + Math.sin(now * 3) * 0.05);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(17, 0); ctx.lineTo(-6, -7); ctx.lineTo(-2, 0); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('GATE', cx, cy + 40);
}
