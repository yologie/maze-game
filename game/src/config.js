// Labirin Candi — constants, level table, palette and tiny helpers.
// One clear job: every number the rest of the game tunes by lives here.

export const W = 1280;
export const H = 720;
export const HUD_H = 64;

// The maze viewport (left) and the parchment panel (right, minimap + notes).
export const VIEW = { x: 14, y: 76, w: 922, h: 630 };
export const PANEL = { x: 950, y: 76, w: 316, h: 630 };

// Three descents under the candi. Each is bigger, darker and meaner:
// tighter fog, more traps, and from level 2 a cracked wall a hammer opens.
export const LEVELS = [
  {
    name: 'Gerbang Bawah', cols: 27, rows: 19, fog: 6.4, fogAlpha: 0.5,
    traps: 4, gems: 5, braid: 5, par: 95, tools: ['oil', 'boots'],
  },
  {
    name: 'Ruang Kabut', cols: 31, rows: 21, fog: 5.0, fogAlpha: 0.74,
    traps: 8, gems: 7, braid: 7, par: 140, tools: ['oil', 'scroll', 'hammer', 'boots'],
  },
  {
    name: 'Perut Candi', cols: 35, rows: 23, fog: 5.4, fogAlpha: 0.64,
    traps: 13, gems: 9, braid: 9, par: 190, tools: ['oil', 'oil', 'scroll', 'hammer', 'boots'],
  },
];

export const SCORE = {
  gem: 100,          // a gem in a risky side corridor
  trap: -50,         // plus TRAP_TIME seconds on the clock
  trapTime: 5,
  key: 50,
  door: 75,
  tool: 25,
  timeBonusPerSec: 10, // finishing under par pays this per second saved
};

export const PLAYER_SPEED = 4.7;   // tiles per second
export const BOOTS_SPEED = 6.3;    // with the swift boots
export const OIL_DRAIN = 100 / 210; // a full torch lasts about 3.5 minutes

export const PALETTE = {
  ink: '#1c130b',
  wood: '#3a2415',
  woodLight: '#5a3a20',
  gold: '#f2c14e',
  goldBright: '#ffe08a',
  parchment: '#ecd9a8',
  parchmentDark: '#c9a86a',
  cream: '#fff3d6',
  red: '#c63b2e',
  teal: '#2e7d74',
  fog: '#060a18',
};

export const GEM_COLORS = ['#e5484d', '#4d8de5', '#3fbf72', '#b06ee5'];

// Deterministic per-tile hash so stonework, moss and torches never shimmer
// between frames and screenshot scenes are identical every run.
export function hash2(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

// Small seeded RNG (mulberry32): same seed, same labyrinth, always solvable.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

// Rank titles for the finish screen, best first.
export function rankTitle(score, traps) {
  if (score >= 2600 && traps <= 2) return 'Penjelajah Legendaris';
  if (score >= 2100) return 'Pemburu Arca Emas';
  if (score >= 1600) return 'Penjelajah Candi';
  if (score >= 1100) return 'Pencari Kunci';
  return 'Tamu Labirin';
}
