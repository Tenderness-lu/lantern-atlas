// Building a chamber: maze, key, doors, shards, oil, moon pads and
// patrolling glooms — placed so every chamber is always finishable:
// the key is reachable with every door shut, and each locked door
// only ever guards a shortcut, never the only way through.

import { LEVELS } from './config.js';
import { makeRng, shuffle } from './random.js';
import {
  DIRS, cellIndex, generateMaze, distancesFrom, findPath, isDeadEnd, doorKey,
} from './maze.js';

export function buildChamber(levelIndex, seed) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(seed * 7919 + levelIndex * 104729 + 17);
  const maze = generateMaze(rng, spec.cols, spec.rows, spec.braid);
  const start = { x: 0, y: spec.rows - 1 };
  const noDoors = new Map();
  const fromStart = distancesFrom(maze, noDoors, start.x, start.y, true);

  // The golden gate: the farthest cell from the start.
  let exit = { x: spec.cols - 1, y: 0 };
  let best = -1;
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      const d = fromStart[cellIndex(maze, x, y)];
      if (d > best) { best = d; exit = { x, y }; }
    }
  }
  const solution = findPath(maze, noDoors, start.x, start.y, exit.x, exit.y) || [];
  const onSolution = new Set(solution.map(([x, y]) => cellIndex(maze, x, y)));

  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y)]);
  const claim = (x, y) => taken.add(cellIndex(maze, x, y));
  const free = (x, y) => !taken.has(cellIndex(maze, x, y));

  // Brass key: far from the start, off the direct solution if possible,
  // so fetching it is a real detour that changes your route.
  let key = null;
  if (levelIndex > 0) {
    const candidates = [];
    for (let y = 0; y < spec.rows; y++) {
      for (let x = 0; x < spec.cols; x++) {
        if (!free(x, y)) continue;
        const d = fromStart[cellIndex(maze, x, y)];
        const score = d + (onSolution.has(cellIndex(maze, x, y)) ? 0 : best * 0.45)
          + (isDeadEnd(maze, x, y) ? best * 0.2 : 0) + rng() * 4;
        candidates.push({ x, y, score });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    key = candidates[0] ? { x: candidates[0].x, y: candidates[0].y, taken: false } : null;
    if (key) claim(key.x, key.y);
  }

  // Locked doors on solution passages — but only where a way around
  // still exists with the door shut, verified by re-running the BFS.
  const doors = new Map();
  if (spec.doors > 0 && solution.length > 8) {
    const spots = [];
    for (let i = 3; i < solution.length - 3; i++) spots.push(i);
    shuffle(rng, spots);
    for (const i of spots) {
      if (doors.size >= spec.doors) break;
      const [x1, y1] = solution[i];
      const [x2, y2] = solution[i + 1];
      const k = doorKey(x1, y1, x2, y2);
      doors.set(k, { x1, y1, x2, y2, open: false });
      const reach = distancesFrom(maze, doors, start.x, start.y);
      const keyOk = !key || reach[cellIndex(maze, key.x, key.y)] >= 0;
      const exitOk = reach[cellIndex(maze, exit.x, exit.y)] >= 0;
      if (!keyOk || !exitOk) doors.delete(k);
    }
  }

  // Ember shards love dead ends: the reward for a wrong turn.
  const shardSpots = [];
  const otherSpots = [];
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      if (!free(x, y) || fromStart[cellIndex(maze, x, y)] < 4) continue;
      (isDeadEnd(maze, x, y) ? shardSpots : otherSpots).push({ x, y });
    }
  }
  shuffle(rng, shardSpots); shuffle(rng, otherSpots);
  const shards = [...shardSpots, ...otherSpots].slice(0, spec.shards)
    .map((s) => ({ ...s, taken: false }));
  shards.forEach((s) => claim(s.x, s.y));

  const scatter = (count, minDist) => {
    const spots = [];
    for (let y = 0; y < spec.rows; y++) {
      for (let x = 0; x < spec.cols; x++) {
        if (free(x, y) && fromStart[cellIndex(maze, x, y)] >= minDist) spots.push({ x, y });
      }
    }
    shuffle(rng, spots);
    const chosen = [];
    for (const s of spots) {
      if (chosen.length >= count) break;
      if (chosen.some((c) => Math.abs(c.x - s.x) + Math.abs(c.y - s.y) < 5)) continue;
      chosen.push(s); claim(s.x, s.y);
    }
    return chosen;
  };

  const flasks = scatter(spec.flasks, 5).map((s) => ({ ...s, taken: false }));
  const compassSpot = scatter(1, 6)[0];
  const compass = compassSpot ? { ...compassSpot, taken: false } : null;

  // Moon pads come in pairs: step on one, wake on its twin.
  const pads = [];
  for (let p = 0; p < spec.pads; p++) {
    const pair = scatter(2, 6);
    if (pair.length === 2) {
      pads.push({ ...pair[0], twin: pads.length + 1, hue: p });
      pads.push({ ...pair[1], twin: pads.length - 1, hue: p });
    }
  }

  // Glooms patrol a fixed round between two far cells, ping-ponging.
  const glooms = [];
  for (let g = 0; g < spec.glooms; g++) {
    const anchors = scatter(2, Math.floor(best * 0.35));
    if (anchors.length < 2) break;
    const route = findPath(maze, doors, anchors[0].x, anchors[0].y, anchors[1].x, anchors[1].y);
    if (!route || route.length < 6) continue;
    glooms.push({
      route, at: Math.floor(rng() * route.length), dir: 1,
      x: route[0][0], y: route[0][1], px: route[0][0], py: route[0][1],
      speed: 1.55 + levelIndex * 0.22 + rng() * 0.3, wait: rng() * 2,
    });
  }

  return {
    spec, levelIndex, seed, maze, start, exit, key, doors,
    shards, flasks, compass, pads, glooms,
    solutionLength: solution.length,
  };
}

// A fresh run through one chamber.
export function newRun(chamber) {
  return {
    chamber,
    player: {
      x: chamber.start.x, y: chamber.start.y,
      px: chamber.start.x, py: chamber.start.y,
      fromX: chamber.start.x, fromY: chamber.start.y,
      moveT: 1, face: 1, moving: false,
    },
    explored: new Uint8Array(chamber.maze.cols * chamber.maze.rows),
    exploredCount: 0,
    crumbs: new Set(),
    crumbMode: true,
    hasKey: chamber.levelIndex === 0,
    hasCompass: false,
    oil: chamber.spec.oil,
    time: 0,
    penalty: 0,
    steps: 0,
    shardsGot: 0,
    hintsUsed: 0,
    gloomHits: 0,
    hintPath: null,
    hintUntil: 0,
    flash: 0,
    message: '',
    messageUntil: 0,
    padCooldown: 0,
    finished: false,
  };
}

export function revealAround(run, radius) {
  const { maze } = run.chamber;
  const cx = Math.round(run.player.px);
  const cy = Math.round(run.player.py);
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
      if (Math.hypot(x - run.player.px, y - run.player.py) > radius + 0.4) continue;
      const i = cellIndex(maze, x, y);
      if (!run.explored[i]) { run.explored[i] = 1; run.exploredCount++; }
    }
  }
}

export function exploredShare(run) {
  const { maze } = run.chamber;
  return run.exploredCount / (maze.cols * maze.rows);
}

export function starsFor(run) {
  const total = run.time + run.penalty;
  let stars = 1;
  if (total <= run.chamber.spec.par * 1.5) stars = 2;
  if (total <= run.chamber.spec.par) stars = 3;
  return stars;
}

export function scoreFor(run) {
  const total = run.time + run.penalty;
  const timeBonus = Math.max(0, Math.round((run.chamber.spec.par * 2 - total) * 10));
  return run.shardsGot * 150 + timeBonus + Math.round(exploredShare(run) * 400);
}

export { DIRS };
