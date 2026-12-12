// Lantern Atlas — game loop and rules. Screens: title, help, play,
// pause, chamber-complete, victory. Movement is grid-true (walls,
// doors and routes are exact) but interpolated, so walking glides.

import { VIEW_W, VIEW_H, LEVELS, OIL_PER_STEP, OIL_PER_SECOND,
  HINT_COST_SECONDS, GLOOM_COST_SECONDS, FLASK_OIL, MAZE_BOX, PANEL } from './config.js';
import { DIRS, canStep, findPath, doorKey, cellIndex } from './maze.js';
import { buildChamber, newRun, revealAround, scoreFor, starsFor } from './state.js';
import { drawMaze, screenToCell, torchRadius } from './render.js';
import { drawBackdrop, drawTopBar, drawAtlasPanel, drawToast, drawCompassArrow } from './hud.js';
import { drawTitle, drawHelp, drawPause, drawComplete, drawVictory } from './screens.js';
import { attachInput, currentDir } from './input.js';
import { ensureAudio, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const baseSeed = Number(params.get('seed')) || 20261212;

const game = {
  screen: 'title',
  seed: baseSeed,
  levelIndex: 0,
  run: null,
  cam: { x: 0, y: 0 },
  minimap: null,
  mouse: { x: -100, y: -100 },
  buttons: [],
  heldDirs: [],
  pathQueue: [],
  totalScore: 0,
  totalTime: 0,
  totalSteps: 0,
  totalShards: 0,
  totalStars: 0,
  countedChambers: new Set(),
  best: loadBest(),
  screenAt: 0,
  invulnUntil: 0,
  lastBumpAt: 0,
  now: 0,
};

function loadBest() {
  try {
    const raw = localStorage.getItem('lantern-atlas-best');
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}
function saveBest() {
  try { localStorage.setItem('lantern-atlas-best', JSON.stringify(game.best)); } catch { /* private mode */ }
}

function startChamber(levelIndex, seed = game.seed) {
  game.levelIndex = levelIndex;
  const chamber = buildChamber(levelIndex, seed);
  game.run = newRun(chamber);
  game.pathQueue = [];
  revealAround(game.run, torchRadius(game.run) + 0.6);
  game.run.crumbs.add(cellIndex(chamber.maze, chamber.start.x, chamber.start.y));
  say(chamber.spec.blurb, 4.2);
  setScreen('play');
  announce(`${chamber.spec.name}. ${chamber.spec.blurb}`);
}

function setScreen(screen) {
  game.screen = screen;
  game.screenAt = game.now;
}

function say(message, seconds = 2.6) {
  game.run.message = message;
  game.run.messageUntil = game.now + seconds;
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

// ---- movement ----------------------------------------------------

function tryStep(dx, dy) {
  const run = game.run;
  const p = run.player;
  if (p.moving || run.finished) return false;
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  const { maze } = run.chamber;
  const nx = p.x + dx, ny = p.y + dy;
  if (dx !== 0) p.face = dx;
  if (!canStep(maze, run.chamber.doors, p.x, p.y, dir)) {
    const door = run.chamber.doors.get(doorKey(p.x, p.y, nx, ny));
    if (door && !door.open) {
      if (run.hasKey) {
        door.open = true;
        sfx.door();
        say('The brass key turns. The door swings wide.');
        return tryStep(dx, dy);
      }
      bump('Locked. The brass key would open this.');
    } else {
      bump(null);
    }
    return false;
  }
  p.fromX = p.x; p.fromY = p.y;
  p.x = nx; p.y = ny;
  p.moveT = 0;
  p.moving = true;
  return true;
}

function bump(message) {
  if (game.now - game.lastBumpAt < 0.35) return;
  game.lastBumpAt = game.now;
  if (message) { sfx.locked(); say(message); } else sfx.bump();
  game.pathQueue = [];
}

function arrive() {
  const run = game.run;
  const p = run.player;
  const { chamber } = run;
  run.steps++;
  run.oil = Math.max(0, run.oil - OIL_PER_STEP);
  sfx.step();
  if (run.crumbMode) run.crumbs.add(cellIndex(chamber.maze, p.x, p.y));
  revealAround(run, torchRadius(run) + 0.6);

  for (const shard of chamber.shards) {
    if (!shard.taken && shard.x === p.x && shard.y === p.y) {
      shard.taken = true;
      run.shardsGot++;
      sfx.shard(run.shardsGot);
      say(`Ember shard ${run.shardsGot} of ${chamber.shards.length} — +150`);
    }
  }
  for (const flask of chamber.flasks) {
    if (!flask.taken && flask.x === p.x && flask.y === p.y) {
      flask.taken = true;
      run.oil = Math.min(100, run.oil + FLASK_OIL);
      sfx.flask();
      say('Oil flask — the flame stands taller.');
    }
  }
  if (chamber.key && !chamber.key.taken && chamber.key.x === p.x && chamber.key.y === p.y) {
    chamber.key.taken = true;
    run.hasKey = true;
    sfx.key();
    say('The brass key! The golden gate will open now.', 3.4);
    announce('Brass key found. Reach the golden gate.');
  }
  if (chamber.compass && !chamber.compass.taken
      && chamber.compass.x === p.x && chamber.compass.y === p.y) {
    chamber.compass.taken = true;
    run.hasCompass = true;
    sfx.compass();
    say('A compass — its needle knows the gate.', 3.2);
  }
  if (game.now >= run.padCooldown) {
    const padIndex = chamber.pads.findIndex((pad) => pad.x === p.x && pad.y === p.y);
    if (padIndex >= 0) {
      const twin = chamber.pads[chamber.pads[padIndex].twin];
      p.x = twin.x; p.y = twin.y; p.px = twin.x; p.py = twin.y;
      p.fromX = twin.x; p.fromY = twin.y;
      run.padCooldown = game.now + 1.2;
      game.pathQueue = [];
      sfx.pad();
      say('The moon pad folds the dark — you wake at its twin.');
      revealAround(run, torchRadius(run) + 0.6);
      if (run.crumbMode) run.crumbs.add(cellIndex(chamber.maze, p.x, p.y));
    }
  }
  if (p.x === chamber.exit.x && p.y === chamber.exit.y) {
    if (run.hasKey) finishChamber();
    else { sfx.locked(); say('Chained shut. Find the brass key first.', 3.2); }
  }
}

function finishChamber() {
  const run = game.run;
  run.finished = true;
  const total = run.time + run.penalty;
  const idx = run.chamber.levelIndex;
  if (game.best[idx] == null || total < game.best[idx]) {
    game.best[idx] = Math.round(total);
    saveBest();
  }
  if (!game.countedChambers.has(idx)) {
    game.countedChambers.add(idx);
    game.totalScore += scoreFor(run);
    game.totalTime += total;
    game.totalSteps += run.steps;
    game.totalShards += run.shardsGot;
    game.totalStars += starsFor(run);
  }
  sfx.complete();
  announce(`Chamber complete in ${Math.round(total)} seconds.`);
  setScreen('complete');
}

// ---- tools ---------------------------------------------------------

function askAtlas() {
  const run = game.run;
  if (game.screen !== 'play' || run.finished) return;
  const target = run.hasKey || !run.chamber.key
    ? run.chamber.exit
    : (run.chamber.key.taken ? run.chamber.exit : run.chamber.key);
  const path = findPath(run.chamber.maze, run.chamber.doors,
    run.player.x, run.player.y, target.x, target.y);
  if (!path) { say('The atlas shrugs — no open route from here.'); return; }
  run.hintPath = path;
  run.hintUntil = game.now + 4.5;
  run.penalty += HINT_COST_SECONDS;
  run.hintsUsed++;
  sfx.hint();
  say(`The atlas inks a route to the ${target === run.chamber.exit ? 'gate' : 'key'} (+5s).`);
}

function toggleCrumbs() {
  const run = game.run;
  run.crumbMode = !run.crumbMode;
  if (!run.crumbMode) run.crumbs.clear();
  sfx.click();
  say(run.crumbMode ? 'Chalk on — marking your trail.' : 'Chalk away — no trail now.');
}

function toggleMute() {
  setMuted(!isMuted());
  if (!isMuted()) { ensureAudio(); sfx.click(); }
}

// ---- update --------------------------------------------------------

const WALK_SPEED = 7.2; // cells per second

function update(dt) {
  const run = game.run;
  if (game.screen !== 'play' || !run) return;
  run.time += dt;
  run.oil = Math.max(0, run.oil - OIL_PER_SECOND * dt);
  run.flash = Math.max(0, run.flash - dt * 1.4);
  revealAround(run, torchRadius(run) + 0.6);

  const p = run.player;
  if (p.moving) {
    p.moveT += dt * WALK_SPEED;
    if (p.moveT >= 1) {
      p.px = p.x; p.py = p.y; p.moving = false;
      arrive();
    } else {
      const t = p.moveT;
      const ease = t * t * (3 - 2 * t);
      p.px = p.fromX + (p.x - p.fromX) * ease;
      p.py = p.fromY + (p.y - p.fromY) * ease;
    }
  }
  if (!p.moving && !run.finished) {
    const held = currentDir(game.heldDirs);
    if (held) {
      game.pathQueue = [];
      tryStep(held[0], held[1]);
    } else if (game.pathQueue.length) {
      const [nx, ny] = game.pathQueue[0];
      if (Math.abs(nx - p.x) + Math.abs(ny - p.y) === 1) {
        if (tryStep(nx - p.x, ny - p.y)) game.pathQueue.shift();
        else game.pathQueue = [];
      } else {
        game.pathQueue = [];
      }
    }
  }

  // Glooms walk their rounds.
  for (const gloom of run.chamber.glooms) {
    if (gloom.wait > 0) { gloom.wait -= dt; }
    else {
      const [tx, ty] = gloom.route[gloom.at];
      const dx = tx - gloom.px, dy = ty - gloom.py;
      const dist = Math.hypot(dx, dy);
      const step = gloom.speed * dt;
      if (dist <= step) {
        gloom.px = tx; gloom.py = ty; gloom.x = tx; gloom.y = ty;
        gloom.at += gloom.dir;
        if (gloom.at >= gloom.route.length - 1) { gloom.at = gloom.route.length - 1; gloom.dir = -1; gloom.wait = 0.7; }
        if (gloom.at <= 0) { gloom.at = 0; gloom.dir = 1; gloom.wait = 0.7; }
      } else {
        gloom.px += (dx / dist) * step;
        gloom.py += (dy / dist) * step;
      }
    }
    const hit = Math.hypot(gloom.px - p.px, gloom.py - p.py) < 0.55;
    if (hit && game.now >= game.invulnUntil && !run.finished) {
      game.invulnUntil = game.now + 2.5;
      run.gloomHits++;
      run.penalty += GLOOM_COST_SECONDS;
      run.flash = 0.5;
      p.x = run.chamber.start.x; p.y = run.chamber.start.y;
      p.px = p.x; p.py = p.y; p.fromX = p.x; p.fromY = p.y; p.moving = false;
      game.pathQueue = [];
      sfx.gloom();
      say('A gloom snuffs your bearings — back to the entrance (+10s).', 3.4);
      revealAround(run, torchRadius(run) + 0.6);
    }
  }
}

// ---- input handlers --------------------------------------------------

function pressButton(id) {
  ensureAudio();
  sfx.click();
  if (id === 'start') {
    game.seed = shot ? baseSeed : (Date.now() % 100000000);
    game.countedChambers.clear();
    game.totalScore = 0; game.totalTime = 0; game.totalSteps = 0;
    game.totalShards = 0; game.totalStars = 0;
    startChamber(0);
  } else if (id.startsWith('level:')) {
    startChamber(Number(id.slice(6)));
  } else if (id === 'help') setScreen('help');
  else if (id === 'back') setScreen(game.returnTo || 'title');
  else if (id === 'pause') { if (game.screen === 'play') setScreen('pause'); }
  else if (id === 'resume') setScreen('play');
  else if (id === 'restart' || id === 'replay') startChamber(game.levelIndex);
  else if (id === 'title') { backdropChamber(); setScreen('title'); }
  else if (id === 'next') startChamber(game.levelIndex + 1);
  else if (id === 'victory') { sfx.victory(); setScreen('victory'); }
  else if (id === 'again') {
    game.seed = Date.now() % 100000000;
    game.countedChambers.clear();
    game.totalScore = 0; game.totalTime = 0; game.totalSteps = 0;
    game.totalShards = 0; game.totalStars = 0;
    startChamber(0);
  } else if (id === 'hint') askAtlas();
  else if (id === 'crumbs') toggleCrumbs();
  else if (id === 'mute') toggleMute();
}

attachInput(canvas, game, {
  onMoveKey() { ensureAudio(); },
  onKey(code) {
    ensureAudio();
    if (code === 'KeyM') { toggleMute(); return; }
    if (game.screen === 'title') {
      if (code === 'Enter' || code === 'Space') pressButton('start');
      if (code === 'KeyH') setScreen('help');
    } else if (game.screen === 'help') {
      if (code === 'Escape' || code === 'Enter') setScreen('title');
    } else if (game.screen === 'play') {
      if (code === 'KeyH') askAtlas();
      else if (code === 'KeyB') toggleCrumbs();
      else if (code === 'KeyP' || code === 'Escape') setScreen('pause');
      else if (code === 'KeyR') startChamber(game.levelIndex);
    } else if (game.screen === 'pause') {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') setScreen('play');
      else if (code === 'KeyR') startChamber(game.levelIndex);
    } else if (game.screen === 'complete') {
      if (code === 'Enter' || code === 'Space') {
        pressButton(game.levelIndex >= LEVELS.length - 1 ? 'victory' : 'next');
      }
    } else if (game.screen === 'victory') {
      if (code === 'Enter') pressButton('title');
    }
  },
  onClick(x, y) {
    ensureAudio();
    for (const b of game.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        pressButton(b.id);
        return;
      }
    }
    if (game.screen !== 'play') return;
    const run = game.run;
    let cell = null;
    if (x >= MAZE_BOX.x && x <= MAZE_BOX.x + MAZE_BOX.w
        && y >= MAZE_BOX.y && y <= MAZE_BOX.y + MAZE_BOX.h) {
      cell = screenToCell(game.cam, x, y);
    } else if (game.minimap
        && x >= PANEL.x && x <= PANEL.x + PANEL.w
        && y >= PANEL.y + 62 && y <= PANEL.y + 314) {
      cell = {
        x: Math.floor((x - game.minimap.ox) / game.minimap.cell),
        y: Math.floor((y - game.minimap.oy) / game.minimap.cell),
      };
    }
    if (!cell) return;
    const { maze } = run.chamber;
    if (cell.x < 0 || cell.y < 0 || cell.x >= maze.cols || cell.y >= maze.rows) return;
    const path = findPath(maze, run.chamber.doors, run.player.x, run.player.y, cell.x, cell.y);
    if (path && path.length > 1) {
      game.pathQueue = path.slice(1);
      sfx.click();
    } else if (!path) {
      say('No open route there — a locked door may bar the way.');
    }
  },
});

// ---- staging for screenshots (?shot=...) ---------------------------

function backdropChamber() {
  const chamber = buildChamber(1, baseSeed);
  game.run = newRun(chamber);
  game.levelIndex = 1;
  game.run.explored.fill(1);
  game.run.exploredCount = chamber.maze.cols * chamber.maze.rows;
  game.run.player.px = chamber.maze.cols / 2;
  game.run.player.py = chamber.maze.rows / 2;
  game.run.player.x = Math.floor(chamber.maze.cols / 2);
  game.run.player.y = Math.floor(chamber.maze.rows / 2);
  game.run.hasKey = true;
  game.run.hasCompass = true;
}

function stageShot(name) {
  game.now = 12.34;
  if (name === 'title') {
    backdropChamber();
    setScreen('title');
    game.screenAt = 0;
    return;
  }
  if (name === 'victory') {
    backdropChamber();
    game.totalScore = 9840; game.totalTime = 612; game.totalSteps = 731;
    game.totalShards = 41; game.totalStars = 13;
    setScreen('victory');
    game.screenAt = 0;
    return;
  }
  // cover / complete: a real mid-run chamber, explored along its
  // solution so the atlas page is honestly half inked.
  const levelIndex = name === 'complete' ? 2 : 1;
  game.levelIndex = levelIndex;
  const chamber = buildChamber(levelIndex, baseSeed);
  const run = newRun(chamber);
  game.run = run;
  const route = findPath(chamber.maze, new Map(),
    chamber.start.x, chamber.start.y, chamber.exit.x, chamber.exit.y) || [];
  const walked = name === 'complete' ? route : route.slice(0, Math.max(8, route.length - 10));
  for (const [x, y] of walked) {
    run.player.px = x; run.player.py = y;
    revealAround(run, 4.4);
    run.crumbs.add(cellIndex(chamber.maze, x, y));
  }
  // A few honest detours so the map is not a single ribbon.
  for (let i = 4; i < walked.length; i += 7) {
    const [x, y] = walked[i];
    run.player.px = Math.min(chamber.maze.cols - 1, x + 2);
    run.player.py = Math.max(0, y - 2);
    revealAround(run, 3.6);
  }
  const at = walked[walked.length - 1] || [chamber.start.x, chamber.start.y];
  run.player.x = at[0]; run.player.y = at[1];
  run.player.px = at[0]; run.player.py = at[1];
  run.player.fromX = at[0]; run.player.fromY = at[1];
  run.player.face = 1;
  run.hasKey = true;
  if (chamber.key) chamber.key.taken = true;
  run.hasCompass = true;
  if (chamber.compass) chamber.compass.taken = true;
  run.shardsGot = name === 'complete' ? 8 : 5;
  chamber.shards.slice(0, run.shardsGot).forEach((s) => { s.taken = true; });
  run.steps = name === 'complete' ? 148 : 87;
  run.time = name === 'complete' ? 104 : 63;
  run.penalty = 5;
  run.oil = name === 'complete' ? 54 : 67;
  // Park a gloom two cells away so the patrol shows in frame.
  if (chamber.glooms[0]) {
    const g = chamber.glooms[0];
    const near = walked[Math.max(0, walked.length - 4)] || at;
    g.px = near[0]; g.py = near[1]; g.x = near[0]; g.y = near[1];
  }
  if (name === 'complete') {
    run.finished = true;
    setScreen('complete');
    game.screenAt = 0;
  } else {
    const hint = findPath(chamber.maze, chamber.doors, at[0], at[1],
      chamber.exit.x, chamber.exit.y);
    run.hintPath = hint;
    run.hintUntil = game.now + 99;
    run.message = 'Brass key in hand — the gold route leads to the gate';
    run.messageUntil = game.now + 99;
    setScreen('play');
    game.screenAt = 0;
  }
}

// ---- frame -----------------------------------------------------------

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function draw(now) {
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070a18';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW_W * scale) / 2, (canvas.height - VIEW_H * scale) / 2);
  game.buttons = [];
  drawBackdrop(ctx, now);

  if (game.screen === 'title' || game.screen === 'victory') {
    drawMaze(ctx, game, now);
    ctx.fillStyle = 'rgba(6,8,20,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (game.screen === 'title') drawTitle(ctx, game, now);
    else drawVictory(ctx, game, now);
    return;
  }
  if (game.screen === 'help') {
    drawMaze(ctx, game, now);
    ctx.fillStyle = 'rgba(6,8,20,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawHelp(ctx, game);
    return;
  }
  drawTopBar(ctx, game);
  drawMaze(ctx, game, now);
  drawAtlasPanel(ctx, game, now);
  drawCompassArrow(ctx, game, now);
  drawToast(ctx, game, now);
  if (game.screen === 'pause') drawPause(ctx, game);
  if (game.screen === 'complete') drawComplete(ctx, game, now);
}

if (shot) {
  stageShot(shot);
  draw(game.now);
  window.__lanternShotReady = true;
} else {
  backdropChamber();
  setScreen('title');
  let last = performance.now();
  const frame = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    game.now += dt;
    update(dt);
    draw(game.now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// A small handle for automated play-testing.
window.__lantern = game;
