// Title, help, pause, chamber-complete and victory screens. The
// title sits over a real chamber of the game, fully mapped and
// dimmed, so the first thing a player sees is the maze itself.

import { VIEW_W, VIEW_H, LEVELS, PALETTE } from './config.js';
import { roundRect, glowDot } from './render.js';
import { formatTime } from './hud.js';
import { exploredShare, scoreFor, starsFor } from './state.js';

export function button(ctx, game, id, x, y, w, h, label, primary = false) {
  const hover = game.mouse.x >= x && game.mouse.x <= x + w
    && game.mouse.y >= y && game.mouse.y <= y + h;
  if (primary) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, hover ? '#ffd873' : '#ffc94d');
    grad.addColorStop(1, hover ? '#f0a832' : '#e08a1e');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = hover ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.07)';
  }
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = primary ? '#ffe9a8' : 'rgba(150,160,220,0.55)';
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = primary ? '#3a2405' : PALETTE.parchment;
  ctx.font = `bold ${h > 46 ? 20 : 16}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  game.buttons.push({ id, x, y, w, h });
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(11,15,38,0.94)';
  roundRect(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,201,77,0.35)'; ctx.lineWidth = 1;
  roundRect(ctx, x + 7, y + 7, w - 14, h - 14, 17); ctx.stroke();
}

export function drawTitle(ctx, game, now) {
  // Lantern halo behind the name.
  glowDot(ctx, VIEW_W / 2, 208, 330, 'rgba(255,180,80,0.20)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('five dark chambers · one lantern · a map you draw by walking', VIEW_W / 2, 118);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 92px Georgia, serif';
  ctx.shadowColor = 'rgba(255,170,60,0.55)';
  ctx.shadowBlur = 34;
  ctx.fillText('LANTERN ATLAS', VIEW_W / 2, 196);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '20px Georgia, serif';
  ctx.fillText('Carry the light through each maze. Your atlas page fills in as you explore —', VIEW_W / 2, 262);
  ctx.fillText('find the brass key, mind the glooms and your oil, and leave by the golden gate.', VIEW_W / 2, 290);

  button(ctx, game, 'start', VIEW_W / 2 - 190, 326, 380, 60, '▶  Begin the expedition', true);
  button(ctx, game, 'help', VIEW_W / 2 - 190, 400, 380, 48, 'How to play');

  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText('OR START AT A CHAMBER', VIEW_W / 2, 488);
  LEVELS.forEach((level, i) => {
    const x = VIEW_W / 2 - 330 + i * 136;
    const done = game.best[i] != null;
    const hover = game.mouse.x >= x && game.mouse.x <= x + 124
      && game.mouse.y >= 506 && game.mouse.y <= 590;
    ctx.fillStyle = hover ? 'rgba(255,201,77,0.20)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, x, 506, 124, 84, 14); ctx.fill();
    ctx.strokeStyle = done ? PALETTE.gold : 'rgba(150,160,220,0.45)';
    ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(['I', 'II', 'III', 'IV', 'V'][i], x + 62, 534);
    ctx.fillStyle = PALETTE.parchmentDim;
    ctx.font = '11.5px Georgia, serif';
    ctx.fillText(level.name.split('· ')[1], x + 62, 558);
    ctx.fillText(done ? `best ${formatTime(game.best[i])}` : `par ${formatTime(level.par)}`, x + 62, 576);
    game.buttons.push({ id: `level:${i}`, x, y: 506, w: 124, h: 84 });
  });

  ctx.fillStyle = 'rgba(184,168,136,0.8)';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('WASD / arrow keys walk · click a cell to path there · H asks the atlas (+5s) · B chalk · P pause · M sound', VIEW_W / 2, 634);
  ctx.fillText('Every step and every second burns lantern oil. A wrong turn is never free.', VIEW_W / 2, 660);
  if (game.totalScore > 0) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(`Expedition score so far: ${game.totalScore}`, VIEW_W / 2, 700);
  }
  // Flickering lanterns flanking the title.
  for (const side of [-1, 1]) {
    const lx = VIEW_W / 2 + side * 470;
    const ly = 196 + Math.sin(now * 2 + side) * 5;
    glowDot(ctx, lx, ly, 58, 'rgba(255,190,80,0.5)');
    ctx.fillStyle = '#3a2c14';
    roundRect(ctx, lx - 13, ly - 20, 26, 40, 7); ctx.fill();
    ctx.fillStyle = '#ffd873';
    roundRect(ctx, lx - 8.5, ly - 14, 17, 28, 4); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill();
  }
}

const HELP_LINES = [
  ['Walk', 'WASD or arrow keys. Click any mapped cell and the keeper paths there.'],
  ['The atlas', 'Your map (right) inks in every cell your lantern reveals. The ★ is the golden gate.'],
  ['The key', 'From chamber II the gate is chained. Fetch the brass key first — it also opens locked doors.'],
  ['Oil', 'Walking and waiting burn oil; a low flame sees less. Teal flasks refill it.'],
  ['Ember shards', 'Hidden in dead ends: +150 each. The reward for a wrong turn.'],
  ['Moon pads', 'Step on a ☾ ring to wake at its twin. Shortcuts, if you remember where they lead.'],
  ['Compass', 'Pick it up and a needle always points at the gate; the ★ stays on your map.'],
  ['Glooms', 'Violet patrols. One touch sends you to the entrance and adds +10s.'],
  ['Ask the atlas (H)', 'A gold route to the gate for a few seconds — for +5s on the clock.'],
  ['Chalk (B)', 'Breadcrumb marks on every cell you enter. Toggle them off for a purer run.'],
  ['Scoring', 'Shards, speed under par, and how much of the page you mapped. Three stars await.'],
];

export function drawHelp(ctx, game) {
  panel(ctx, 240, 84, 800, 632);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 38px Georgia, serif';
  ctx.fillText('How to keep the lantern', VIEW_W / 2, 132);
  let y = 182;
  for (const [name, text] of HELP_LINES) {
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 16.5px Georgia, serif';
    ctx.fillText(name, 470, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = '16px Georgia, serif';
    ctx.fillText(text, 492, y);
    y += 38;
  }
  button(ctx, game, 'back', VIEW_W / 2 - 130, 636, 260, 50, 'Back', true);
}

export function drawPause(ctx, game) {
  ctx.fillStyle = 'rgba(5,7,16,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 230, 238, 460, 324);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('The lantern rests', VIEW_W / 2, 300);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '16px Georgia, serif';
  ctx.fillText('The clock and the oil are holding their breath.', VIEW_W / 2, 340);
  button(ctx, game, 'resume', VIEW_W / 2 - 150, 372, 300, 52, '▶  Keep walking', true);
  button(ctx, game, 'restart', VIEW_W / 2 - 150, 436, 300, 46, 'Restart chamber');
  button(ctx, game, 'title', VIEW_W / 2 - 150, 492, 300, 46, 'Back to title');
}

function statRows(ctx, rows, cx, y) {
  for (const [name, value] of rows) {
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.parchmentDim;
    ctx.font = '16px Georgia, serif';
    ctx.fillText(name, cx - 16, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(value, cx + 16, y);
    y += 34;
  }
  return y;
}

export function drawComplete(ctx, game, now) {
  const run = game.run;
  const stars = starsFor(run);
  ctx.fillStyle = 'rgba(5,7,16,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 300, 120, 600, 560);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  glowDot(ctx, VIEW_W / 2, 196, 130, 'rgba(255,190,80,0.35)');
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('Chamber mapped!', VIEW_W / 2, 182);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText(run.chamber.spec.name, VIEW_W / 2, 220);
  // Stars pop in one by one.
  for (let i = 0; i < 3; i++) {
    const born = game.screenAt + 0.35 + i * 0.3;
    const scale = now < born ? 0 : Math.min(1, (now - born) * 4);
    ctx.save();
    ctx.translate(VIEW_W / 2 + (i - 1) * 74, 272);
    ctx.scale(scale, scale);
    ctx.fillStyle = i < stars ? PALETTE.gold : 'rgba(255,255,255,0.16)';
    ctx.font = '52px Georgia, serif';
    ctx.fillText('★', 0, 0);
    ctx.restore();
  }
  const total = run.time + run.penalty;
  statRows(ctx, [
    ['Time', `${formatTime(total)}  (par ${formatTime(run.chamber.spec.par)})`],
    ['Steps', `${run.steps}  ·  best route ${run.chamber.solutionLength}`],
    ['Ember shards', `${run.shardsGot} / ${run.chamber.shards.length}`],
    ['Atlas page', `${Math.round(exploredShare(run) * 100)}% mapped`],
    ['Penalties', run.penalty ? `+${run.penalty}s (hints & glooms)` : 'none — a clean run'],
    ['Chamber score', String(scoreFor(run))],
  ], VIEW_W / 2, 336);
  const last = run.chamber.levelIndex >= LEVELS.length - 1;
  button(ctx, game, last ? 'victory' : 'next', VIEW_W / 2 - 170, 566, 340, 56,
    last ? '✦  Finish the atlas' : '▶  Next chamber', true);
  button(ctx, game, 'replay', VIEW_W / 2 - 170, 632, 164, 44, 'Replay');
  button(ctx, game, 'title', VIEW_W / 2 + 6, 632, 164, 44, 'Title');
}

export function drawVictory(ctx, game, now) {
  glowDot(ctx, VIEW_W / 2, 250, 380, 'rgba(255,190,80,0.25)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 72px Georgia, serif';
  ctx.shadowColor = 'rgba(255,170,60,0.6)';
  ctx.shadowBlur = 30;
  ctx.fillText('THE ATLAS IS LIT', VIEW_W / 2, 190);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '21px Georgia, serif';
  ctx.fillText('All five chambers mapped. Every page of the Underatlas glows again —', VIEW_W / 2, 252);
  ctx.fillText('and somewhere below, a sixth door is quietly unlocking.', VIEW_W / 2, 282);
  // Rising sparks.
  for (let i = 0; i < 40; i++) {
    const t = (now * 0.12 + (i * 0.618) % 1) % 1;
    const x = 140 + ((i * 211.3) % 1000) + Math.sin(now * 2 + i) * 14;
    const y = 720 - t * 560;
    ctx.fillStyle = `rgba(255,214,140,${(1 - t) * 0.85})`;
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  panel(ctx, VIEW_W / 2 - 280, 322, 560, 252);
  statRows(ctx, [
    ['Expedition score', String(game.totalScore)],
    ['Total time', formatTime(game.totalTime)],
    ['Total steps', String(game.totalSteps)],
    ['Ember shards', `${game.totalShards} gathered`],
    ['Stars', `${game.totalStars} / 15`],
  ], VIEW_W / 2, 366);
  button(ctx, game, 'again', VIEW_W / 2 - 190, 606, 380, 58, '↻  A new expedition (new mazes)', true);
  button(ctx, game, 'title', VIEW_W / 2 - 190, 676, 380, 46, 'Back to title');
}
