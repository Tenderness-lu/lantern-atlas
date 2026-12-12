// Deterministic seeded randomness: the same seed always builds the
// same maze, so a chamber can be replayed, raced and screenshot.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngInt(rng, n) {
  return Math.floor(rng() * n);
}

export function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rngInt(rng, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function pick(rng, list) {
  return list[rngInt(rng, list.length)];
}
