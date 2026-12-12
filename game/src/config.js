// Lantern Atlas — every tunable number and colour in one place.
// You are the keeper of a travelling lantern. Five chambers of the
// Underatlas have gone dark; walk each maze, fill in your atlas map
// as you go, take the brass key, and leave by the golden gate.

export const VIEW_W = 1280;
export const VIEW_H = 800;

// The maze viewport (left) and the atlas panel (right).
export const MAZE_BOX = { x: 28, y: 108, w: 872, h: 640 };
export const PANEL = { x: 924, y: 108, w: 328, h: 640 };
export const TOP_BAR_H = 88;

// Five chambers. Each one is harder for a stated reason: bigger,
// darker, more locked doors, more patrolling glooms, less oil.
export const LEVELS = [
  {
    name: 'I · The Ember Vestibule', cols: 17, rows: 13, braid: 0.16,
    doors: 0, glooms: 0, shards: 6, flasks: 2, pads: 0, oil: 100,
    torch: 4.6, par: 55, hue: 36,
    blurb: 'Learn the lantern. The gate stands open.',
  },
  {
    name: 'II · The Brass Gallery', cols: 21, rows: 15, braid: 0.12,
    doors: 1, glooms: 1, shards: 8, flasks: 3, pads: 1, oil: 100,
    torch: 4.2, par: 85, hue: 28,
    blurb: 'A locked door, one patrolling gloom, a pair of moon pads.',
  },
  {
    name: 'III · The Drowned Stacks', cols: 25, rows: 17, braid: 0.10,
    doors: 2, glooms: 2, shards: 10, flasks: 3, pads: 1, oil: 92,
    torch: 3.9, par: 120, hue: 196,
    blurb: 'Blue dark, two doors, and the oil burns faster.',
  },
  {
    name: 'IV · The Moth Conservatory', cols: 29, rows: 19, braid: 0.08,
    doors: 2, glooms: 3, shards: 12, flasks: 4, pads: 2, oil: 88,
    torch: 3.6, par: 160, hue: 268,
    blurb: 'Violet halls. Three glooms walk their rounds.',
  },
  {
    name: 'V · The Heart of the Atlas', cols: 33, rows: 21, braid: 0.06,
    doors: 3, glooms: 4, shards: 14, flasks: 5, pads: 2, oil: 84,
    torch: 3.4, par: 210, hue: 348,
    blurb: 'The last page. Everything you have learned, at once.',
  },
];

export const OIL_PER_STEP = 0.14;      // walking burns oil: wrong turns cost
export const OIL_PER_SECOND = 0.22;    // so does standing still
export const HINT_COST_SECONDS = 5;    // asking the atlas for a route
export const GLOOM_COST_SECONDS = 10;  // a gloom sends you back to the start
export const SHARD_SCORE = 150;
export const FLASK_OIL = 34;

export const PALETTE = {
  ink: '#0a0e1a',
  panel: '#111830',
  panelEdge: '#2a3560',
  parchment: '#f3e5c3',
  parchmentDim: '#b8a888',
  gold: '#ffc94d',
  goldDeep: '#e08a1e',
  ember: '#ff9a3d',
  teal: '#3fd8c7',
  rose: '#ff6b8a',
  violet: '#a78bfa',
  good: '#7ee08a',
};

export function levelPalette(hue) {
  return {
    floor: `hsl(${hue} 32% 17%)`,
    floorAlt: `hsl(${hue} 30% 20%)`,
    wall: `hsl(${hue} 38% 34%)`,
    wallTop: `hsl(${hue} 45% 46%)`,
    wallEdge: `hsl(${hue} 50% 58%)`,
    fog: 'rgba(5,7,16,0.94)',
    remembered: 'rgba(5,7,16,0.55)',
  };
}
