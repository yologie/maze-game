// Labirin Candi — procedural maze generation and grid pathfinding.
// A recursive-backtracker labyrinth on an odd lattice, lightly braided with
// loops so a wrong turn is a detour rather than a dead sentence. Every maze
// is seeded, so a run is reproducible, and solvability is checked with BFS
// before anything is placed in it.

export const WALL = 1;
export const FLOOR = 0;

export const idx = (cols, x, y) => y * cols + x;
export const inGrid = (cols, rows, x, y) => x >= 0 && y >= 0 && x < cols && y < rows;

const DIRS = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
];

// Carve a perfect maze, then knock out `braid` extra walls to make loops.
export function generateMaze(cols, rows, rng, braid) {
  const grid = new Uint8Array(cols * rows).fill(WALL);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 1, y: 1 }];
  grid[idx(cols, 1, 1)] = FLOOR;
  visited[idx(cols, 1, 1)] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.x * 2;
      const ny = cur.y + d.y * 2;
      if (inGrid(cols, rows, nx, ny) && !visited[idx(cols, nx, ny)]) {
        options.push({ x: nx, y: ny, wx: cur.x + d.x, wy: cur.y + d.y });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(rng() * options.length)];
    grid[idx(cols, next.wx, next.wy)] = FLOOR;
    grid[idx(cols, next.x, next.y)] = FLOOR;
    visited[idx(cols, next.x, next.y)] = 1;
    stack.push({ x: next.x, y: next.y });
  }
  // Braid: remove interior walls that join two corridors, making loops.
  let removed = 0;
  let guard = 0;
  while (removed < braid && guard < braid * 60) {
    guard++;
    const x = 1 + Math.floor(rng() * (cols - 2));
    const y = 1 + Math.floor(rng() * (rows - 2));
    if (grid[idx(cols, x, y)] !== WALL) continue;
    const horiz = grid[idx(cols, x - 1, y)] === FLOOR && grid[idx(cols, x + 1, y)] === FLOOR;
    const vert = grid[idx(cols, x, y - 1)] === FLOOR && grid[idx(cols, x, y + 1)] === FLOOR;
    if (horiz !== vert) {
      grid[idx(cols, x, y)] = FLOOR;
      removed++;
    }
  }
  return grid;
}

// Breadth-first distances over floor tiles. `blocked` is a Set of tile
// indexes treated as solid (a locked door, a cracked wall) for this search.
export function bfsDistances(grid, cols, rows, start, blocked) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [start];
  dist[idx(cols, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist[idx(cols, cur.x, cur.y)];
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (!inGrid(cols, rows, nx, ny)) continue;
      const ni = idx(cols, nx, ny);
      if (dist[ni] !== -1 || grid[ni] === WALL) continue;
      if (blocked && blocked.has(ni)) continue;
      dist[ni] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Shortest tile path from start to goal (both inclusive), or null.
export function bfsPath(grid, cols, rows, start, goal, blocked) {
  const prev = new Int32Array(cols * rows).fill(-2);
  const queue = [start];
  prev[idx(cols, start.x, start.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === goal.x && cur.y === goal.y) break;
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (!inGrid(cols, rows, nx, ny)) continue;
      const ni = idx(cols, nx, ny);
      if (prev[ni] !== -2 || grid[ni] === WALL) continue;
      if (blocked && blocked.has(ni)) continue;
      prev[ni] = idx(cols, cur.x, cur.y);
      queue.push({ x: nx, y: ny });
    }
  }
  const goalI = idx(cols, goal.x, goal.y);
  if (prev[goalI] === -2) return null;
  const path = [];
  let at = goalI;
  while (at !== -1) {
    path.push({ x: at % cols, y: Math.floor(at / cols) });
    at = prev[at];
  }
  path.reverse();
  return path;
}

// How many floor neighbours a tile has: 1 is a dead end, 3+ a junction.
export function floorNeighbours(grid, cols, rows, x, y) {
  let n = 0;
  for (const d of DIRS) {
    const nx = x + d.x;
    const ny = y + d.y;
    if (inGrid(cols, rows, nx, ny) && grid[idx(cols, nx, ny)] === FLOOR) n++;
  }
  return n;
}

// All dead-end floor tiles, the natural hiding places for keys and gems.
export function deadEnds(grid, cols, rows) {
  const out = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[idx(cols, x, y)] === FLOOR && floorNeighbours(grid, cols, rows, x, y) === 1) {
        out.push({ x, y });
      }
    }
  }
  return out;
}

// Pick `count` tiles from candidates, far apart and far from `avoid`,
// using the seeded rng so placement is stable for a given maze.
export function scatter(candidates, count, rng, minGap) {
  const pool = candidates.slice();
  // Fisher-Yates with the seeded rng.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const picked = [];
  for (const c of pool) {
    if (picked.length >= count) break;
    let ok = true;
    for (const p of picked) {
      if (Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < minGap) { ok = false; break; }
    }
    if (ok) picked.push(c);
  }
  // Top up without the gap rule if the maze is too small to space them out.
  for (const c of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked;
}
