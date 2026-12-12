// Maze generation and route-finding. A maze is a grid of cells;
// each cell's walls are a bitmask (N=1, E=2, S=4, W=8).

import { rngInt, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'north' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'east' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'south' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'west' },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// Recursive-backtracker perfect maze, then "braiding": knocking out
// a share of remaining walls so loops exist and a wrong turn is a
// detour with a price, not always a dead stop.
export function generateMaze(rng, cols, rows, braid) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  seen[0] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = x + d.dx, ny = y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[rngInt(rng, options.length)];
    const nx = x + d.dx, ny = y + d.dy;
    walls[y * cols + x] &= ~d.bit;
    walls[ny * cols + nx] &= ~d.opp;
    seen[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }
  const maze = { cols, rows, walls };
  const knockable = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const d of [DIRS[1], DIRS[2]]) { // east and south: each wall once
        const nx = x + d.dx, ny = y + d.dy;
        if (nx < cols && ny < rows && (walls[y * cols + x] & d.bit)) {
          knockable.push([x, y, d]);
        }
      }
    }
  }
  shuffle(rng, knockable);
  const knock = Math.floor(knockable.length * braid);
  for (let i = 0; i < knock; i++) {
    const [x, y, d] = knockable[i];
    walls[y * cols + x] &= ~d.bit;
    walls[(y + d.dy) * cols + (x + d.dx)] &= ~d.opp;
  }
  return maze;
}

// Can the keeper step from (x,y) in direction d? Locked doors sit on
// a passage between two cells and block it until opened.
export function canStep(maze, doors, x, y, d) {
  const nx = x + d.dx, ny = y + d.dy;
  if (!inBounds(maze, nx, ny)) return false;
  if (maze.walls[cellIndex(maze, x, y)] & d.bit) return false;
  const door = doors.get(doorKey(x, y, nx, ny));
  return !door || door.open;
}

export function doorKey(x1, y1, x2, y2) {
  return x1 < x2 || (x1 === x2 && y1 < y2)
    ? `${x1},${y1}|${x2},${y2}`
    : `${x2},${y2}|${x1},${y1}`;
}

// Breadth-first distances from a cell, honouring walls and doors.
// `ignoreDoors` plans as if every door were open (for placement).
export function distancesFrom(maze, doors, sx, sy, ignoreDoors = false) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[cellIndex(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (!inBounds(maze, nx, ny) || dist[cellIndex(maze, nx, ny)] !== -1) continue;
      if (maze.walls[cellIndex(maze, x, y)] & d.bit) continue;
      if (!ignoreDoors) {
        const door = doors.get(doorKey(x, y, nx, ny));
        if (door && !door.open) continue;
      }
      dist[cellIndex(maze, nx, ny)] = dist[cellIndex(maze, x, y)] + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

// Shortest route as a list of cells, or null when unreachable.
export function findPath(maze, doors, sx, sy, tx, ty) {
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [[sx, sy]];
  prev[cellIndex(maze, sx, sy)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (!inBounds(maze, nx, ny) || prev[cellIndex(maze, nx, ny)] !== -2) continue;
      if (!canStep(maze, doors, x, y, d)) continue;
      prev[cellIndex(maze, nx, ny)] = cellIndex(maze, x, y);
      queue.push([nx, ny]);
    }
  }
  const target = cellIndex(maze, tx, ty);
  if (prev[target] === -2) return null;
  const path = [];
  for (let at = target; at !== -1; at = prev[at]) {
    path.push([at % maze.cols, Math.floor(at / maze.cols)]);
  }
  return path.reverse();
}

export function openNeighbours(maze, doors, x, y) {
  return DIRS.filter((d) => canStep(maze, doors, x, y, d))
    .map((d) => [x + d.dx, y + d.dy]);
}

export function isDeadEnd(maze, x, y) {
  const w = maze.walls[cellIndex(maze, x, y)];
  let open = 0;
  for (const d of DIRS) if (!(w & d.bit)) open++;
  return open <= 1;
}
