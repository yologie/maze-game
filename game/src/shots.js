// Labirin Candi — deterministic ?shot=1..4 scenes for screenshots.
// Each scene is a real game state (same maze generator, same rules) posed
// mid-run: 1 the cover run, 2 fog + key + locked door, 3 the deep third
// labyrinth, 4 the Arca Emas finish. The clock is frozen and the animation
// time fixed, so every render is identical.

import { idx } from './maze.js';
import {
  loadLevel, tileCentre, revealAround, showHint, showBanner,
} from './world.js';

function placePlayer(G, tile) {
  const L = G.level;
  const c = tileCentre(L, tile.x, tile.y);
  L.px = c.x;
  L.py = c.y;
  L.tileX = tile.x;
  L.tileY = tile.y;
  L.facing = 1;
}

// Mark the minimap as explored along a stretch of the solution route,
// the way a real run paints it, plus a torch-radius fringe.
function exploreRoute(G, uptoFraction, fringe) {
  const L = G.level;
  const path = L.solution;
  const upto = Math.floor(path.length * uptoFraction);
  for (let i = 0; i <= upto && i < path.length; i++) {
    revealAround(G, path[i].x, path[i].y, fringe);
  }
  return path[Math.min(upto, path.length - 1)];
}

function takeItems(G, kind, count) {
  let taken = 0;
  for (const item of G.level.items) {
    if (taken >= count) break;
    if (item.kind === kind && !item.taken) {
      item.taken = true;
      taken++;
    }
  }
  return taken;
}

export function applyShot(G, shot) {
  G.frozen = true;
  G.events = [];
  if (shot === 1) {
    // Cover: level 1 mid-run, key in hand, golden gate glowing ahead,
    // minimap partly filled, timer / steps / score all live in the HUD.
    loadLevel(G, 0);
    const L = G.level;
    const at = exploreRoute(G, 0.58, 3.2);
    placePlayer(G, at);
    L.hasKey = true;
    L.keyTaken = true;
    takeItems(G, 'key', 1);
    L.gems = takeItems(G, 'gem', 2);
    L.time = 83;
    L.steps = 148;
    L.oil = 78;
    G.baseScore = 350;
    G.bannerT = 0;
    showHint(G, 'Gerbang emas di timur laut — ikuti panah kompas!');
    G.hintT = 99;
  } else if (shot === 2) {
    // Level 2 fog of war: Laras reaches the brass key with the locked
    // stone door just ahead in her torchlight.
    loadLevel(G, 1);
    const L = G.level;
    const door = L.doors.find((d) => d.main);
    const doorAt = L.solution.findIndex((p) => p.x === door.x && p.y === door.y);
    const playerAt = L.solution[Math.max(1, doorAt - 4)];
    const keyAt = L.solution[Math.max(2, doorAt - 2)];
    exploreRoute(G, (doorAt - 4) / L.solution.length, 2.4);
    placePlayer(G, playerAt);
    revealAround(G, playerAt.x, playerAt.y, 4.6);
    // Pose the key on the corridor between Laras and the door.
    const key = L.items.find((i) => i.kind === 'key');
    key.x = keyAt.x;
    key.y = keyAt.y;
    key.taken = false;
    L.key = { x: keyAt.x, y: keyAt.y };
    L.hasKey = false;
    L.keyTaken = false;
    L.gems = takeItems(G, 'gem', 3);
    L.time = 127;
    L.steps = 236;
    L.oil = 54;
    G.baseScore = 620;
    G.bannerT = 0;
    showHint(G, 'Kunci kuningan! Pintu batu terkunci di depan.');
    G.hintT = 99;
  } else if (shot === 3) {
    // Level 3, the deep labyrinth: largest maze, door already opened,
    // traps and gems about, minimap mostly filled, tools on screen.
    loadLevel(G, 2);
    const L = G.level;
    const at = exploreRoute(G, 0.66, 3.4);
    // A long run has painted most of the map; leave one dark corner.
    for (let y = 0; y < L.rows; y++) {
      for (let x = 0; x < L.cols; x++) {
        if (x < L.cols - 7 || y > 6) L.explored[idx(L.cols, x, y)] = 1;
      }
    }
    placePlayer(G, at);
    L.hasKey = true;
    L.keyTaken = true;
    takeItems(G, 'key', 1);
    const mainDoor = L.doors.find((d) => d.main);
    if (mainDoor) mainDoor.open = true;
    L.gems = takeItems(G, 'gem', 4) + 2;
    L.trapsHit = 2;
    L.time = 214;
    L.penalty = 10;
    L.steps = 412;
    L.oil = 82;
    L.boots = true;
    L.hammer = true;
    // Pose an oil flask and swift boots on the corridor near Laras.
    const near = L.solution[Math.min(L.solution.length - 1,
      Math.floor(L.solution.length * 0.66) + 3)];
    const near2 = L.solution[Math.max(0,
      Math.floor(L.solution.length * 0.66) - 3)];
    const oil = L.items.find((i) => i.kind === 'oil' && !i.taken);
    if (oil && near) { oil.x = near.x; oil.y = near.y; }
    const boots = L.items.find((i) => i.kind === 'boots' && !i.taken);
    if (boots && near2) { boots.x = near2.x; boots.y = near2.y; }
    G.baseScore = 1240;
    G.bannerT = 0;
    showHint(G, 'Labirin terakhir — Arca Emas menunggu di gerbang!');
    G.hintT = 99;
  } else if (shot === 4) {
    // Finish: Laras before the golden statue, the whole run counted.
    loadLevel(G, 2);
    const L = G.level;
    L.hasKey = true;
    L.keyTaken = true;
    L.oil = 46;
    G.levelIndex = 2;
    G.totalTime = 347;
    G.totalSteps = 986;
    G.totalGems = 14;
    G.totalTraps = 3;
    G.finalScore = 2840;
    G.rank = 'Penjelajah Legendaris';
    G.state = 'finish';
    G.bannerT = 0;
    G.hintT = 0;
  }
  // No banner over a posed scene; the hint toast tells the story instead.
  if (shot !== 4) showBanner(G, '');
  G.bannerT = 0;
}
