// Labirin Candi — game state and rules.
// Laras descends three procedural labyrinths: find the brass key, open the
// carved stone door, reach the glowing exit gate. Fog of war hides what her
// torch cannot reach, the minimap fills as she explores, traps cost time
// and score, and tools (oil, scroll, boots, hammer) change the route.

import {
  LEVELS, SCORE, VIEW, PLAYER_SPEED, BOOTS_SPEED, OIL_DRAIN,
  makeRng, clamp, rankTitle,
} from './config.js';
import {
  WALL, FLOOR, idx, inGrid, generateMaze, bfsDistances, bfsPath,
  floorNeighbours, deadEnds, scatter,
} from './maze.js';

export function createGame() {
  return {
    state: 'play', // play | summary | finish
    paused: false,
    seed: 20261212,
    levelIndex: 0,
    level: null,
    // Run totals across all three levels.
    totalTime: 0, totalSteps: 0, totalGems: 0, totalTraps: 0, baseScore: 0,
    finalScore: 0, rank: '',
    events: [], // sound names for main.js to play
    hint: '', hintT: 0,
    banner: '', bannerT: 0,
    shake: 0,
    summary: null,
    frozen: false, // screenshot scenes: no timer, fixed animation clock
  };
}

export function startRun(G, seed) {
  G.seed = seed;
  G.totalTime = 0;
  G.totalSteps = 0;
  G.totalGems = 0;
  G.totalTraps = 0;
  G.baseScore = 0;
  G.finalScore = 0;
  G.rank = '';
  G.paused = false;
  loadLevel(G, 0);
}

function tileCentre(L, tx, ty) {
  return { x: L.ox + (tx + 0.5) * L.tile, y: L.oy + (ty + 0.5) * L.tile };
}
export { tileCentre };

export function loadLevel(G, levelIndex) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(G.seed + levelIndex * 7919);
  const { cols, rows } = spec;
  const grid = generateMaze(cols, rows, rng, spec.braid);
  const tile = Math.floor(Math.min(VIEW.w / cols, VIEW.h / rows));
  const L = {
    spec, cols, rows, grid, tile,
    ox: VIEW.x + Math.floor((VIEW.w - tile * cols) / 2),
    oy: VIEW.y + Math.floor((VIEW.h - tile * rows) / 2),
    start: { x: 1, y: rows - 2 },
    exit: { x: cols - 2, y: 1 },
    doors: [], cracked: new Set(), items: [], traps: [],
    explored: new Uint8Array(cols * rows),
    visitedDeadEnds: new Set(),
    hasKey: false, keyTaken: false,
    oil: 100, oilBonus: 0, boots: false, hammer: false,
    time: 0, penalty: 0, steps: 0, gems: 0, trapsHit: 0,
    path: [], clickMark: null, clickMarkT: 0,
    particles: [], floaters: [],
    hintCooldown: 0, thudCooldown: 0, stepSoundT: 0, walkPhase: 0,
    facing: 1, moving: false,
  };

  const solution = bfsPath(grid, cols, rows, L.start, L.exit, null) || [];
  L.solution = solution;

  // The stone door sits on the solution route, ideally where blocking it
  // truly seals the exit (a cut tile), so the key is never optional.
  let doorTile = solution[Math.floor(solution.length * 0.68)] || { x: cols - 3, y: 1 };
  for (let f = 0.55; f <= 0.86; f += 0.03) {
    const cand = solution[Math.floor(solution.length * f)];
    if (!cand) continue;
    const blocked = new Set([idx(cols, cand.x, cand.y)]);
    if (!bfsPath(grid, cols, rows, L.start, L.exit, blocked)) { doorTile = cand; break; }
  }
  L.doors.push({ x: doorTile.x, y: doorTile.y, open: false, main: true });

  // Level 3 adds a second locked door on a loop: a shortcut for key-holders.
  if (levelIndex === 2) {
    const onSolution = new Set(solution.map((p) => idx(cols, p.x, p.y)));
    const cands = [];
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 2; x++) {
        const i = idx(cols, x, y);
        if (grid[i] !== FLOOR || onSolution.has(i)) continue;
        if (floorNeighbours(grid, cols, rows, x, y) >= 2) cands.push({ x, y });
      }
    }
    const picked = scatter(cands, 1, rng, 0)[0];
    if (picked) L.doors.push({ x: picked.x, y: picked.y, open: false, main: false });
  }

  const doorBlocked = new Set(L.doors.map((d) => idx(cols, d.x, d.y)));
  const distFromStart = bfsDistances(grid, cols, rows, L.start, doorBlocked);
  const occupied = new Set([
    idx(cols, L.start.x, L.start.y), idx(cols, L.exit.x, L.exit.y),
    ...doorBlocked,
  ]);
  const claim = (p) => { occupied.add(idx(cols, p.x, p.y)); return p; };

  // The brass key hides in a far dead end on Laras's side of the door.
  const keySpots = deadEnds(grid, cols, rows)
    .filter((p) => !occupied.has(idx(cols, p.x, p.y)) && distFromStart[idx(cols, p.x, p.y)] > 6)
    .sort((a, b) => distFromStart[idx(cols, b.x, b.y)] - distFromStart[idx(cols, a.x, a.y)]);
  let keyTile = keySpots[Math.floor(rng() * Math.min(3, keySpots.length))];
  if (!keyTile) {
    let best = L.start;
    let bestD = -1;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const d = distFromStart[idx(cols, x, y)];
        if (d > bestD && !occupied.has(idx(cols, x, y))) { bestD = d; best = { x, y }; }
      }
    }
    keyTile = best;
  }
  L.key = claim({ x: keyTile.x, y: keyTile.y });
  L.items.push({ kind: 'key', x: keyTile.x, y: keyTile.y, taken: false });

  // A cracked wall a hammer can break into a shortcut (levels 2 and 3).
  if (levelIndex >= 1) {
    const cands = [];
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 2; x++) {
        if (grid[idx(cols, x, y)] !== WALL) continue;
        const horiz = grid[idx(cols, x - 1, y)] === FLOOR && grid[idx(cols, x + 1, y)] === FLOOR;
        const vert = grid[idx(cols, x, y - 1)] === FLOOR && grid[idx(cols, x, y + 1)] === FLOOR;
        if (horiz !== vert) cands.push({ x, y });
      }
    }
    const picked = scatter(cands, 1, rng, 0)[0];
    if (picked) L.cracked.add(idx(cols, picked.x, picked.y));
  }

  // Gems glint in dead ends and far side corridors: optional, risky score.
  const gemSpots = deadEnds(grid, cols, rows)
    .filter((p) => !occupied.has(idx(cols, p.x, p.y)));
  for (const p of scatter(gemSpots, spec.gems, rng, 4)) {
    claim(p);
    L.items.push({ kind: 'gem', x: p.x, y: p.y, taken: false, hue: Math.floor(rng() * 4) });
  }

  // Tools that change the route, tucked into corners worth detouring for.
  const toolSpots = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const i = idx(cols, x, y);
      if (grid[i] === FLOOR && !occupied.has(i) && distFromStart[i] > 5) toolSpots.push({ x, y });
    }
  }
  const toolTiles = scatter(toolSpots, spec.tools.length, rng, 5);
  spec.tools.forEach((kind, i) => {
    const p = toolTiles[i];
    if (!p) return;
    claim(p);
    L.items.push({ kind, x: p.x, y: p.y, taken: false });
  });

  // Traps punish wrong turns: spikes and falling stones on busy corridors,
  // never on the start, key, door or exit tiles.
  const trapSpots = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const i = idx(cols, x, y);
      if (grid[i] !== FLOOR || occupied.has(i)) continue;
      if (Math.abs(x - L.start.x) + Math.abs(y - L.start.y) < 4) continue;
      trapSpots.push({ x, y });
    }
  }
  scatter(trapSpots, spec.traps, rng, 4).forEach((p, i) => {
    claim(p);
    L.traps.push({ x: p.x, y: p.y, kind: i % 2 === 0 ? 'spikes' : 'stone', armed: true, sprungT: 0 });
  });

  const c = tileCentre(L, L.start.x, L.start.y);
  L.px = c.x;
  L.py = c.y;
  L.tileX = L.start.x;
  L.tileY = L.start.y;

  G.level = L;
  G.levelIndex = levelIndex;
  G.state = 'play';
  G.summary = null;
  revealAround(G, L.start.x, L.start.y, torchRadius(G) + 1);
  showBanner(G, `Level ${levelIndex + 1} — ${spec.name}`);
  showHint(G, 'Cari kunci kuningan, buka pintu batu, capai gerbang emas!');
}

// How far Laras's torch pushes back the fog, in tiles. Oil widens it;
// as the oil burns down the light slowly shrinks.
export function torchRadius(G) {
  const L = G.level;
  return L.spec.fog * (0.62 + 0.38 * (L.oil / 100)) + L.oilBonus;
}

export function revealAround(G, tx, ty, radius) {
  const L = G.level;
  const r = Math.ceil(radius);
  for (let y = ty - r; y <= ty + r; y++) {
    for (let x = tx - r; x <= tx + r; x++) {
      if (!inGrid(L.cols, L.rows, x, y)) continue;
      if (Math.hypot(x - tx, y - ty) <= radius) L.explored[idx(L.cols, x, y)] = 1;
    }
  }
}

export function exploredFraction(G) {
  const L = G.level;
  let n = 0;
  for (let i = 0; i < L.explored.length; i++) n += L.explored[i];
  return n / L.explored.length;
}

export function liveScore(G) {
  const L = G.level;
  if (!L) return G.baseScore;
  return Math.max(0, G.baseScore + L.gems * SCORE.gem + L.trapsHit * SCORE.trap
    + (L.keyTaken ? SCORE.key : 0)
    + L.doors.filter((d) => d.open).length * SCORE.door
    + (L.toolScore || 0));
}

export function showHint(G, text) {
  G.hint = text;
  G.hintT = 4.2;
}

export function showBanner(G, text) {
  G.banner = text;
  G.bannerT = 2.6;
}

function burst(L, x, y, color, count, speed = 90) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    L.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.7 + Math.random() * 0.5, t: 0, color, size: 2 + Math.random() * 3,
    });
  }
}

function floater(L, x, y, text, color) {
  L.floaters.push({ x, y, text, color, t: 0 });
}

function isSolid(G, tx, ty) {
  const L = G.level;
  if (!inGrid(L.cols, L.rows, tx, ty)) return true;
  const i = idx(L.cols, tx, ty);
  if (L.grid[i] === WALL) return true;
  for (const d of L.doors) if (!d.open && d.x === tx && d.y === ty) return true;
  return false;
}

// Circle-versus-tile collision so Laras slides along stone walls.
function collides(G, px, py) {
  const L = G.level;
  const r = L.tile * 0.3;
  const x0 = Math.floor((px - r - L.ox) / L.tile);
  const x1 = Math.floor((px + r - L.ox) / L.tile);
  const y0 = Math.floor((py - r - L.oy) / L.tile);
  const y1 = Math.floor((py + r - L.oy) / L.tile);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isSolid(G, tx, ty)) continue;
      const rx = L.ox + tx * L.tile;
      const ry = L.oy + ty * L.tile;
      const cx = clamp(px, rx, rx + L.tile);
      const cy = clamp(py, ry, ry + L.tile);
      if ((px - cx) * (px - cx) + (py - cy) * (py - cy) < r * r) return { tx, ty };
    }
  }
  return null;
}

// Bumping into things is information: a locked door, a cracked wall, stone.
function onBump(G, tx, ty) {
  const L = G.level;
  const door = L.doors.find((d) => !d.open && d.x === tx && d.y === ty);
  if (door) {
    if (L.hasKey) {
      door.open = true;
      G.events.push('door');
      const c = tileCentre(L, tx, ty);
      burst(L, c.x, c.y, '#c9a86a', 26, 110);
      floater(L, c.x, c.y - L.tile, 'Pintu terbuka!', '#ffe08a');
      showHint(G, door.main ? 'Pintu batu terbuka — gerbang emas menanti!' : 'Jalan pintas terbuka!');
      revealAround(G, tx, ty, 3);
    } else if (L.hintCooldown <= 0) {
      G.events.push('locked');
      showHint(G, 'Butuh kunci kuningan!');
      L.hintCooldown = 1.6;
    }
    return;
  }
  const i = idx(L.cols, tx, ty);
  if (L.cracked.has(i)) {
    if (L.hammer) {
      L.hammer = false;
      L.cracked.delete(i);
      L.grid[i] = FLOOR;
      G.events.push('crack');
      const c = tileCentre(L, tx, ty);
      burst(L, c.x, c.y, '#a98a5f', 34, 140);
      floater(L, c.x, c.y - L.tile, 'Dinding runtuh!', '#ffe08a');
      showHint(G, 'Palu menghancurkan dinding retak — jalan pintas!');
      revealAround(G, tx, ty, 3);
    } else if (L.hintCooldown <= 0) {
      showHint(G, 'Dinding retak — palu bisa menghancurkannya.');
      L.hintCooldown = 1.6;
    }
    return;
  }
  if (L.thudCooldown <= 0) {
    G.events.push('thud');
    G.shake = Math.max(G.shake, 2.5);
    L.thudCooldown = 0.35;
  }
}

function tryMove(G, dx, dy) {
  const L = G.level;
  let moved = false;
  if (dx !== 0) {
    const hit = collides(G, L.px + dx, L.py);
    if (!hit) { L.px += dx; moved = true; } else onBump(G, hit.tx, hit.ty);
  }
  if (dy !== 0) {
    const hit = collides(G, L.px, L.py + dy);
    if (!hit) { L.py += dy; moved = true; } else onBump(G, hit.tx, hit.ty);
  }
  return moved;
}

// Click-to-move: pathfind over corridors; with the key, doors are passable
// (Laras opens them on arrival), without it she walks as close as she can.
export function setClickTarget(G, canvasX, canvasY) {
  const L = G.level;
  if (G.state !== 'play' || G.paused) return;
  const tx = Math.floor((canvasX - L.ox) / L.tile);
  const ty = Math.floor((canvasY - L.oy) / L.tile);
  if (!inGrid(L.cols, L.rows, tx, ty)) return;
  L.clickMark = { x: canvasX, y: canvasY };
  L.clickMarkT = 0.6;
  const blocked = new Set();
  for (const d of L.doors) if (!d.open && !L.hasKey) blocked.add(idx(L.cols, d.x, d.y));
  const from = { x: L.tileX, y: L.tileY };
  let goal = { x: tx, y: ty };
  if (L.grid[idx(L.cols, tx, ty)] === WALL || blocked.has(idx(L.cols, tx, ty))) {
    // Clicked a wall or locked door: head for the nearest reachable tile.
    const dist = bfsDistances(L.grid, L.cols, L.rows, from, blocked);
    let best = null;
    let bestScore = Infinity;
    for (let y = 1; y < L.rows - 1; y++) {
      for (let x = 1; x < L.cols - 1; x++) {
        const d = dist[idx(L.cols, x, y)];
        if (d < 0) continue;
        const score = Math.abs(x - tx) + Math.abs(y - ty) + d * 0.01;
        if (score < bestScore) { bestScore = score; best = { x, y }; }
      }
    }
    if (!best) return;
    goal = best;
    const door = L.doors.find((d) => !d.open && d.x === tx && d.y === ty);
    if (door && !L.hasKey) showHint(G, 'Butuh kunci kuningan!');
    if (L.cracked.has(idx(L.cols, tx, ty)) && !L.hammer) {
      showHint(G, 'Dinding retak — palu bisa menghancurkannya.');
    }
  }
  const path = bfsPath(L.grid, L.cols, L.rows, from, goal, blocked);
  if (path && path.length > 1) L.path = path.slice(1);
}

function pickup(G, item) {
  const L = G.level;
  item.taken = true;
  const c = tileCentre(L, item.x, item.y);
  if (item.kind === 'key') {
    L.hasKey = true;
    L.keyTaken = true;
    G.events.push('key');
    burst(L, c.x, c.y, '#ffe08a', 30, 120);
    floater(L, c.x, c.y - L.tile, 'Kunci kuningan!', '#ffe08a');
    showHint(G, 'Kunci kuningan didapat — buka pintu batu!');
  } else if (item.kind === 'gem') {
    L.gems++;
    G.events.push('gem');
    burst(L, c.x, c.y, '#9fe8ff', 16, 90);
    floater(L, c.x, c.y - L.tile * 0.7, '+100', '#9fe8ff');
  } else if (item.kind === 'oil') {
    L.oil = clamp(L.oil + 65, 0, 100);
    L.oilBonus = Math.min(2.2, L.oilBonus + 0.9);
    L.toolScore = (L.toolScore || 0) + SCORE.tool;
    G.events.push('tool');
    burst(L, c.x, c.y, '#ffb35c', 22, 100);
    floater(L, c.x, c.y - L.tile, 'Minyak obor!', '#ffb35c');
    showHint(G, 'Obor menyala lebih terang — kabut mundur.');
  } else if (item.kind === 'scroll') {
    // The map scroll paints a wide chunk of the minimap at once.
    revealAround(G, L.tileX, L.tileY, 9);
    revealAround(G, L.exit.x, L.exit.y, 3);
    L.toolScore = (L.toolScore || 0) + SCORE.tool;
    G.events.push('scroll');
    burst(L, c.x, c.y, '#ecd9a8', 24, 100);
    floater(L, c.x, c.y - L.tile, 'Gulungan peta!', '#ecd9a8');
    showHint(G, 'Gulungan peta — peta bertambah luas!');
  } else if (item.kind === 'boots') {
    L.boots = true;
    L.toolScore = (L.toolScore || 0) + SCORE.tool;
    G.events.push('tool');
    burst(L, c.x, c.y, '#7fe0c3', 20, 100);
    floater(L, c.x, c.y - L.tile, 'Sepatu gesit!', '#7fe0c3');
    showHint(G, 'Sepatu gesit — Laras berlari lebih cepat.');
  } else if (item.kind === 'hammer') {
    L.hammer = true;
    L.toolScore = (L.toolScore || 0) + SCORE.tool;
    G.events.push('tool');
    burst(L, c.x, c.y, '#d8c9a3', 20, 100);
    floater(L, c.x, c.y - L.tile, 'Palu batu!', '#d8c9a3');
    showHint(G, 'Palu batu — tabrak dinding retak untuk jalan pintas.');
  }
}

function springTrap(G, trap) {
  const L = G.level;
  trap.armed = false;
  trap.sprungT = 0.9;
  L.trapsHit++;
  L.penalty += SCORE.trapTime;
  G.events.push('trap');
  G.shake = Math.max(G.shake, 6);
  const c = tileCentre(L, trap.x, trap.y);
  burst(L, c.x, c.y, '#e5484d', 24, 130);
  floater(L, c.x, c.y - L.tile, `Jebakan! +${SCORE.trapTime} dtk`, '#ff9a9e');
  showHint(G, trap.kind === 'spikes'
    ? 'Jebakan duri! Waktu bertambah 5 detik.'
    : 'Batu jatuh! Waktu bertambah 5 detik.');
}

function finishLevel(G) {
  const L = G.level;
  const levelTime = L.time + L.penalty;
  const timeBonus = Math.max(0, Math.round((L.spec.par - levelTime) * SCORE.timeBonusPerSec));
  const levelScore = L.gems * SCORE.gem + L.trapsHit * SCORE.trap
    + (L.keyTaken ? SCORE.key : 0)
    + L.doors.filter((d) => d.open).length * SCORE.door
    + (L.toolScore || 0) + timeBonus;
  G.totalTime += levelTime;
  G.totalSteps += L.steps;
  G.totalGems += L.gems;
  G.totalTraps += L.trapsHit;
  G.baseScore += levelScore;
  G.events.push('gong');
  const c = tileCentre(L, L.exit.x, L.exit.y);
  burst(L, c.x, c.y, '#ffe08a', 70, 190);
  if (G.levelIndex >= LEVELS.length - 1) {
    G.finalScore = Math.max(0, G.baseScore);
    G.rank = rankTitle(G.finalScore, G.totalTraps);
    G.state = 'finish';
    G.events.push('fanfare');
  } else {
    G.summary = {
      level: G.levelIndex + 1, time: levelTime, steps: L.steps,
      gems: L.gems, traps: L.trapsHit, timeBonus, levelScore,
    };
    G.state = 'summary';
  }
}

export function advance(G) {
  if (G.state === 'summary') loadLevel(G, G.levelIndex + 1);
  else if (G.state === 'finish') startRun(G, G.seed + 1);
}

export function updateGame(G, dt, input) {
  const L = G.level;
  if (!L) return;
  // Particles and floaters always animate, even on summary/finish screens.
  for (const p of L.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 160 * dt;
  }
  L.particles = L.particles.filter((p) => p.t < p.life);
  for (const f of L.floaters) { f.t += dt; f.y -= 26 * dt; }
  L.floaters = L.floaters.filter((f) => f.t < 1.6);
  if (G.hintT > 0) G.hintT -= dt;
  if (G.bannerT > 0) G.bannerT -= dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
  if (L.clickMarkT > 0) L.clickMarkT -= dt;
  for (const t of L.traps) if (t.sprungT > 0) t.sprungT -= dt;
  if (G.state !== 'play' || G.paused || G.frozen) return;

  L.time += dt;
  L.oil = clamp(L.oil - OIL_DRAIN * dt, 0, 100);
  L.hintCooldown = Math.max(0, L.hintCooldown - dt);
  L.thudCooldown = Math.max(0, L.thudCooldown - dt);

  const speed = (L.boots ? BOOTS_SPEED : PLAYER_SPEED) * L.tile;
  const dir = input.dir();
  L.moving = false;
  if (dir.x !== 0 || dir.y !== 0) {
    L.path = []; // keyboard takes over from click-to-move
    if (dir.x !== 0) L.facing = dir.x > 0 ? 1 : -1;
    L.moving = tryMove(G, dir.x * speed * dt, dir.y * speed * dt);
  } else if (L.path.length > 0) {
    const next = L.path[0];
    const c = tileCentre(L, next.x, next.y);
    const dx = c.x - L.px;
    const dy = c.y - L.py;
    const d = Math.hypot(dx, dy);
    const step = speed * dt;
    if (d <= step || d < 2) {
      // Arrive exactly, unless a door still blocks the tile centre.
      if (!collides(G, c.x, c.y)) { L.px = c.x; L.py = c.y; }
      L.path.shift();
      L.moving = true;
    } else {
      if (dx !== 0) L.facing = dx > 0 ? 1 : -1;
      L.moving = tryMove(G, (dx / d) * step, (dy / d) * step);
      if (!L.moving) L.path = []; // blocked (a door just shut us out)
    }
  }

  if (L.moving) {
    L.walkPhase += dt * 11;
    L.stepSoundT -= dt;
    if (L.stepSoundT <= 0) {
      G.events.push('step');
      L.stepSoundT = L.boots ? 0.24 : 0.31;
      if (Math.random() < 0.6) {
        L.particles.push({
          x: L.px + (Math.random() - 0.5) * 10, y: L.py + L.tile * 0.32,
          vx: (Math.random() - 0.5) * 24, vy: -12 - Math.random() * 16,
          life: 0.55, t: 0, color: '#cbb98d', size: 2.5,
        });
      }
    }
  }

  // Tile bookkeeping: steps counted, fog revealed, dead ends felt.
  const tx = Math.floor((L.px - L.ox) / L.tile);
  const ty = Math.floor((L.py - L.oy) / L.tile);
  if (tx !== L.tileX || ty !== L.tileY) {
    L.tileX = tx;
    L.tileY = ty;
    L.steps++;
    revealAround(G, tx, ty, torchRadius(G));
    const i = idx(L.cols, tx, ty);
    if (floorNeighbours(L.grid, L.cols, L.rows, tx, ty) === 1
      && !(tx === L.start.x && ty === L.start.y)
      && !L.visitedDeadEnds.has(i)) {
      L.visitedDeadEnds.add(i);
      const c = tileCentre(L, tx, ty);
      burst(L, c.x, c.y, '#b8a888', 12, 60);
      if (!L.items.some((it) => !it.taken && it.x === tx && it.y === ty)) {
        showHint(G, 'Jalan buntu — peta bertambah.');
      }
    }
  } else {
    revealAround(G, tx, ty, torchRadius(G));
  }

  // Pickups, traps and the exit gate trigger on the tile Laras stands on.
  for (const item of L.items) {
    if (item.taken) continue;
    const c = tileCentre(L, item.x, item.y);
    if (Math.hypot(L.px - c.x, L.py - c.y) < L.tile * 0.55) pickup(G, item);
  }
  for (const trap of L.traps) {
    if (trap.x === tx && trap.y === ty && trap.armed) springTrap(G, trap);
    if (!(trap.x === tx && trap.y === ty)) trap.armed = true;
  }
  if (tx === L.exit.x && ty === L.exit.y) {
    const mainDoor = L.doors.find((d) => d.main);
    if (mainDoor && mainDoor.open) {
      finishLevel(G);
    } else if (L.hasKey && mainDoor) {
      mainDoor.open = true;
      finishLevel(G);
    } else if (L.hintCooldown <= 0) {
      G.events.push('locked');
      showHint(G, 'Gerbang terkunci — cari kunci kuningan!');
      L.hintCooldown = 1.8;
    }
  }
}
