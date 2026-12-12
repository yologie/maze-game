// Labirin Candi — game loop and wiring.
// Keyboard (WASD / arrows) or click-to-move; Enter advances after a level,
// R starts a fresh labyrinth, P pauses. ?shot=1..4 poses the deterministic
// screenshot scenes and sets window.__shotReady once painted.

import { W, H } from './config.js';
import { createGame, startRun, updateGame, setClickTarget, advance } from './world.js';
import { createInput } from './input.js';
import { draw } from './render.js';
import { applyShot } from './shots.js';
import { playSound, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const G = createGame();
startRun(G, 20261212);

const params = new URLSearchParams(window.location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) applyShot(G, shot);

const input = createInput(canvas, {
  onKey(code) {
    unlockAudio();
    if (G.frozen) return;
    if (code === 'KeyP' || code === 'Escape') {
      if (G.state === 'play') G.paused = !G.paused;
    } else if (code === 'Enter' || code === 'Space') {
      if (G.state === 'summary' || G.state === 'finish') advance(G);
    } else if (code === 'KeyR') {
      startRun(G, G.seed + 1);
    }
  },
  onClick(x, y) {
    unlockAudio();
    if (G.frozen) return;
    if (G.state === 'summary' || G.state === 'finish') {
      advance(G);
      return;
    }
    setClickTarget(G, x, y);
  },
});

// Debug handle for playtesting (state only; the game needs no console).
window.__labirin = G;

let last = performance.now();
let animT = shot ? 2.35 : 0; // fixed clock for screenshot scenes
let statusT = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!G.frozen) {
    animT += dt;
    updateGame(G, dt, input);
    for (const name of G.events) playSound(name);
    G.events = [];
    // Keep the screen-reader status line roughly current.
    statusT -= dt;
    if (status && statusT <= 0) {
      statusT = 1;
      const L = G.level;
      status.textContent = G.state === 'finish'
        ? `Selesai. Skor akhir ${G.finalScore}. ${G.rank}.`
        : `Level ${G.levelIndex + 1} dari 3. ${L && L.hasKey ? 'Kunci di tangan.' : 'Cari kunci kuningan.'}`;
    }
  }
  draw(ctx, G, animT);
  if (shot && !window.__shotReady) {
    // Two painted frames, then signal the screenshot driver.
    requestAnimationFrame(() => {
      draw(ctx, G, animT);
      window.__shotReady = true;
    });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
