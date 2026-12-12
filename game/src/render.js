// Labirin Candi — all painting: sandstone walls, torch fog, Laras, the
// glowing exit gate, the parchment minimap that fills as she explores, and
// the HUD (level, timer, steps, score, gems, key, torch oil). Every pixel
// is drawn in code; there are no image files.

import {
  W, H, HUD_H, VIEW, PANEL, PALETTE, GEM_COLORS,
  hash2, clamp, lerp, fmtTime,
} from './config.js';
import { WALL, idx, floorNeighbours } from './maze.js';
import { tileCentre, torchRadius, exploredFraction, liveScore } from './world.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function draw(ctx, G, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#171021');
  bg.addColorStop(0.5, '#100b18');
  bg.addColorStop(1, '#0a0712');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Faint stars / dust motes over the temple roof void.
  for (let i = 0; i < 70; i++) {
    const x = hash2(i, 7, 3) * W;
    const y = hash2(i, 13, 5) * H;
    ctx.fillStyle = `rgba(255,240,200,${0.05 + 0.1 * hash2(i, 3, 9)})`;
    ctx.fillRect(x, y, 2, 2);
  }

  if (G.state === 'finish') {
    drawFinish(ctx, G, t);
    drawHud(ctx, G, t);
    return;
  }

  const L = G.level;
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  drawMazeBase(ctx, G, t);
  drawItems(ctx, G, t);
  drawFog(ctx, G, t);
  drawBeacons(ctx, G, t);
  drawLaras(ctx, G, t);
  drawCompass(ctx, G, t);
  drawParticles(ctx, G);
  ctx.restore();

  // Stone frame around the labyrinth viewport.
  ctx.strokeStyle = '#6d5233';
  ctx.lineWidth = 3;
  rr(ctx, VIEW.x - 5, VIEW.y - 5, VIEW.w + 10, VIEW.h + 10, 10);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(242,193,78,0.35)';
  ctx.lineWidth = 1;
  rr(ctx, VIEW.x - 9, VIEW.y - 9, VIEW.w + 18, VIEW.h + 18, 12);
  ctx.stroke();

  drawPanel(ctx, G, t);
  drawHud(ctx, G, t);
  drawBannerAndHint(ctx, G, t);
  if (G.state === 'summary') drawSummary(ctx, G, t);
  if (G.paused) drawPaused(ctx);
}

const WALL_SHADES = ['#8a6a45', '#96754e', '#7d5f3d', '#a07a52', '#86643f'];

function drawMazeBase(ctx, G, t) {
  const L = G.level;
  const ts = L.tile;
  // Floor shadow bed under the whole maze.
  ctx.fillStyle = '#241a10';
  ctx.fillRect(L.ox - 4, L.oy - 4, ts * L.cols + 8, ts * L.rows + 8);
  for (let y = 0; y < L.rows; y++) {
    for (let x = 0; x < L.cols; x++) {
      const px = L.ox + x * ts;
      const py = L.oy + y * ts;
      const h1 = hash2(x, y, G.levelIndex + 1);
      if (L.grid[idx(L.cols, x, y)] === WALL) {
        ctx.fillStyle = WALL_SHADES[Math.floor(h1 * WALL_SHADES.length)];
        ctx.fillRect(px, py, ts, ts);
        // Bevelled top face and carved block lines.
        ctx.fillStyle = 'rgba(255,225,170,0.16)';
        ctx.fillRect(px + 1, py + 1, ts - 2, Math.max(3, ts * 0.22));
        ctx.fillStyle = 'rgba(40,24,10,0.35)';
        ctx.fillRect(px, py + ts - 3, ts, 3);
        ctx.strokeStyle = 'rgba(52,34,16,0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, py + ts * 0.52);
        ctx.lineTo(px + ts, py + ts * 0.52);
        const vx = px + ts * (h1 > 0.5 ? 0.34 : 0.68);
        ctx.moveTo(vx, py);
        ctx.lineTo(vx, py + ts * 0.52);
        ctx.moveTo(px + ts - (vx - px), py + ts * 0.52);
        ctx.lineTo(px + ts - (vx - px), py + ts);
        ctx.stroke();
        // Moss creeping over old stone.
        if (h1 > 0.62) {
          ctx.fillStyle = 'rgba(84,128,62,0.5)';
          for (let i = 0; i < 3; i++) {
            const mx = px + hash2(x, y, 20 + i) * ts;
            const my = py + hash2(x, y, 30 + i) * ts * 0.7;
            ctx.beginPath();
            ctx.arc(mx, my, 2.5 + hash2(x, y, 40 + i) * 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (L.cracked.has(idx(L.cols, x, y))) drawCracks(ctx, px, py, ts);
      } else {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#463a2a' : '#3e3325';
        ctx.fillRect(px, py, ts, ts);
        ctx.strokeStyle = 'rgba(20,14,8,0.5)';
        ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
        // Worn speckles and the odd carved ring in the floor.
        ctx.fillStyle = 'rgba(220,195,150,0.13)';
        ctx.fillRect(px + h1 * (ts - 4), py + hash2(x, y, 8) * (ts - 4), 3, 2);
        if (h1 > 0.93) {
          ctx.strokeStyle = 'rgba(201,168,106,0.35)';
          ctx.beginPath();
          ctx.arc(px + ts / 2, py + ts / 2, ts * 0.26, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Rubble and vines make dead ends feel like dead ends.
        if (floorNeighbours(L.grid, L.cols, L.rows, x, y) === 1
          && !(x === L.start.x && y === L.start.y)) {
          ctx.fillStyle = 'rgba(150,130,100,0.75)';
          for (let i = 0; i < 4; i++) {
            const rx = px + 4 + hash2(x, y, 50 + i) * (ts - 10);
            const ry = py + ts - 6 - hash2(x, y, 60 + i) * 6;
            ctx.beginPath();
            ctx.arc(rx, ry, 2.5 + hash2(x, y, 70 + i) * 3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(84,128,62,0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px + ts * 0.2, py);
          ctx.quadraticCurveTo(px + ts * 0.35, py + ts * 0.4, px + ts * 0.22, py + ts * 0.62);
          ctx.stroke();
        }
      }
    }
  }
}

function drawCracks(ctx, px, py, ts) {
  ctx.strokeStyle = 'rgba(24,14,6,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + ts * 0.5, py + 2);
  ctx.lineTo(px + ts * 0.38, py + ts * 0.34);
  ctx.lineTo(px + ts * 0.58, py + ts * 0.58);
  ctx.lineTo(px + ts * 0.44, py + ts - 2);
  ctx.moveTo(px + ts * 0.38, py + ts * 0.34);
  ctx.lineTo(px + ts * 0.14, py + ts * 0.48);
  ctx.moveTo(px + ts * 0.58, py + ts * 0.58);
  ctx.lineTo(px + ts * 0.86, py + ts * 0.72);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,224,138,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 2.5, py + 2.5, ts - 5, ts - 5);
}

function drawItems(ctx, G, t) {
  const L = G.level;
  const ts = L.tile;
  // Traps first, so pickups and Laras read on top of them.
  for (const trap of L.traps) {
    const c = tileCentre(L, trap.x, trap.y);
    const sprung = trap.sprungT > 0;
    ctx.fillStyle = sprung ? '#5a2e22' : '#4c4034';
    rr(ctx, c.x - ts * 0.4, c.y - ts * 0.4, ts * 0.8, ts * 0.8, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,200,150,0.35)';
    ctx.stroke();
    if (trap.kind === 'spikes') {
      ctx.fillStyle = sprung ? '#d8dee8' : '#9aa4b2';
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          const sx = c.x + i * ts * 0.24;
          const sy = c.y + j * ts * 0.24 + ts * 0.1;
          const hgt = ts * (sprung ? 0.3 : 0.17);
          ctx.beginPath();
          ctx.moveTo(sx - ts * 0.09, sy);
          ctx.lineTo(sx, sy - hgt);
          ctx.lineTo(sx + ts * 0.09, sy);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else {
      // Falling-stone trap: cracked plate with a boulder's shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + ts * 0.14, ts * 0.3, ts * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8d8578';
      ctx.beginPath();
      ctx.arc(c.x, c.y - ts * (sprung ? 0.02 : 0.22), ts * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(c.x - ts * 0.09, c.y - ts * (sprung ? 0.12 : 0.32), ts * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const item of L.items) {
    if (item.taken) continue;
    const c = tileCentre(L, item.x, item.y);
    const bob = Math.sin(t * 3 + item.x * 1.7 + item.y) * 2;
    drawPickup(ctx, item.kind, c.x, c.y + bob, ts, t, item);
  }
  for (const door of L.doors) drawDoor(ctx, G, door, t);
  drawExitGate(ctx, G, t);
}

function drawPickup(ctx, kind, x, y, ts, t, item) {
  const s = ts / 30;
  // Soft glow puddle so pickups read at a glance, even shrunk.
  const glow = ctx.createRadialGradient(x, y, 2, x, y, ts * 0.62);
  glow.addColorStop(0, 'rgba(255,220,140,0.34)');
  glow.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, ts * 0.62, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'key') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2.2) * 0.18 - 0.5);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 4.4 * s;
    ctx.beginPath();
    ctx.arc(-6 * s, 0, 6.5 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(15 * s, 0);
    ctx.moveTo(10 * s, 0);
    ctx.lineTo(10 * s, 6 * s);
    ctx.moveTo(15 * s, 0);
    ctx.lineTo(15 * s, 7 * s);
    ctx.stroke();
    ctx.restore();
    sparkle(ctx, x + 10 * s, y - 11 * s, 6 * s, t);
  } else if (kind === 'gem') {
    const color = GEM_COLORS[(item && item.hue) || 0];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - 11 * s);
    ctx.lineTo(x + 8 * s, y - 2 * s);
    ctx.lineTo(x, y + 12 * s);
    ctx.lineTo(x - 8 * s, y - 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(x, y - 11 * s);
    ctx.lineTo(x + 8 * s, y - 2 * s);
    ctx.lineTo(x - 8 * s, y - 2 * s);
    ctx.closePath();
    ctx.fill();
    sparkle(ctx, x + 8 * s, y - 10 * s, 5 * s, t + 1);
  } else if (kind === 'oil') {
    ctx.fillStyle = '#b85c28';
    rr(ctx, x - 7 * s, y - 4 * s, 14 * s, 15 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = '#8a421c';
    ctx.fillRect(x - 3 * s, y - 10 * s, 6 * s, 7 * s);
    ctx.fillStyle = '#ffb35c';
    ctx.beginPath();
    ctx.arc(x, y + 3 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'scroll') {
    ctx.fillStyle = PALETTE.parchment;
    rr(ctx, x - 11 * s, y - 7 * s, 22 * s, 14 * s, 6 * s);
    ctx.fill();
    ctx.strokeStyle = PALETTE.parchmentDark;
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.strokeStyle = '#8a6a42';
    ctx.beginPath();
    ctx.moveTo(x - 6 * s, y - 2 * s);
    ctx.lineTo(x + 5 * s, y - 2 * s);
    ctx.moveTo(x - 6 * s, y + 3 * s);
    ctx.lineTo(x + 2 * s, y + 3 * s);
    ctx.stroke();
  } else if (kind === 'boots') {
    for (const off of [-6, 5]) {
      ctx.fillStyle = '#2e7d74';
      ctx.beginPath();
      ctx.moveTo(x + (off - 4) * s, y - 10 * s);
      ctx.lineTo(x + (off + 4) * s, y - 10 * s);
      ctx.lineTo(x + (off + 4) * s, y + 3 * s);
      ctx.lineTo(x + (off + 9) * s, y + 8 * s);
      ctx.lineTo(x + (off - 4) * s, y + 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(x + (off - 4) * s, y - 12 * s, 8 * s, 3.4 * s);
    }
  } else if (kind === 'hammer') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6);
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-2.4 * s, -2 * s, 4.8 * s, 17 * s);
    ctx.fillStyle = '#9aa4b2';
    rr(ctx, -11 * s, -12 * s, 22 * s, 11 * s, 3 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-11 * s, -12 * s, 22 * s, 3.4 * s);
    ctx.restore();
  }
}

function sparkle(ctx, x, y, r, t) {
  const a = 0.45 + 0.55 * Math.abs(Math.sin(t * 4));
  ctx.strokeStyle = `rgba(255,240,190,${a})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();
}

function drawDoor(ctx, G, door, t) {
  const L = G.level;
  const ts = L.tile;
  const px = L.ox + door.x * ts;
  const py = L.oy + door.y * ts;
  if (door.open) {
    // The slab has rumbled aside: a dark threshold with gold trim remains.
    ctx.fillStyle = '#2c2114';
    ctx.fillRect(px, py, ts, ts);
    ctx.strokeStyle = 'rgba(242,193,78,0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
    return;
  }
  const grad = ctx.createLinearGradient(px, py, px, py + ts);
  grad.addColorStop(0, '#7a6a55');
  grad.addColorStop(1, '#57472f');
  ctx.fillStyle = grad;
  ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
  ctx.strokeStyle = '#3a2c18';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
  // Carved ring and a brass keyhole that catches the torchlight.
  const cx = px + ts / 2;
  const cy = py + ts / 2;
  ctx.strokeStyle = 'rgba(230,205,160,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, ts * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(cx, cy - ts * 0.07, ts * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - ts * 0.07, cy + ts * 0.2);
  ctx.lineTo(cx + ts * 0.07, cy + ts * 0.2);
  ctx.lineTo(cx + ts * 0.035, cy - ts * 0.04);
  ctx.lineTo(cx - ts * 0.035, cy - ts * 0.04);
  ctx.closePath();
  ctx.fill();
  sparkle(ctx, cx + ts * 0.3, cy - ts * 0.3, 5, t);
}

function drawExitGate(ctx, G, t) {
  const L = G.level;
  const ts = L.tile;
  const c = tileCentre(L, L.exit.x, L.exit.y);
  const pulse = 0.75 + 0.25 * Math.sin(t * 3.2);
  // Light spilling from the gate.
  const spill = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, ts * 2.1);
  spill.addColorStop(0, `rgba(255,214,110,${0.55 * pulse})`);
  spill.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = spill;
  ctx.beginPath();
  ctx.arc(c.x, c.y, ts * 2.1, 0, Math.PI * 2);
  ctx.fill();
  // Pillars and lintel of the golden gate.
  ctx.fillStyle = '#caa14f';
  ctx.fillRect(c.x - ts * 0.46, c.y - ts * 0.42, ts * 0.2, ts * 0.9);
  ctx.fillRect(c.x + ts * 0.26, c.y - ts * 0.42, ts * 0.2, ts * 0.9);
  ctx.fillStyle = '#e8bc5e';
  ctx.fillRect(c.x - ts * 0.52, c.y - ts * 0.58, ts * 1.04, ts * 0.2);
  ctx.fillStyle = '#8a6a2a';
  ctx.fillRect(c.x - ts * 0.52, c.y - ts * 0.42, ts * 1.04, 3);
  // The bright doorway itself.
  const doorGrad = ctx.createLinearGradient(c.x, c.y - ts * 0.4, c.x, c.y + ts * 0.48);
  doorGrad.addColorStop(0, '#fff6cf');
  doorGrad.addColorStop(1, '#ffb84d');
  ctx.fillStyle = doorGrad;
  ctx.fillRect(c.x - ts * 0.26, c.y - ts * 0.4, ts * 0.52, ts * 0.88);
  // Floating marker diamond, bobbing above the lintel.
  const my = c.y - ts * 0.95 + Math.sin(t * 3.2) * 3;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.moveTo(c.x, my - 9);
  ctx.lineTo(c.x + 7, my);
  ctx.lineTo(c.x, my + 9);
  ctx.lineTo(c.x - 7, my);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a6a2a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// Fog of war: deep blue-black beyond the torch, dim memory where Laras has
// already walked, clear light around her. The maze silhouette stays faintly
// readable so the way out is worth finding, never impossible.
function drawFog(ctx, G, t) {
  const L = G.level;
  const ts = L.tile;
  const radius = torchRadius(G);
  const ptx = (L.px - L.ox) / ts - 0.5;
  const pty = (L.py - L.oy) / ts - 0.5;
  for (let y = 0; y < L.rows; y++) {
    for (let x = 0; x < L.cols; x++) {
      const d = Math.hypot(x - ptx, y - pty);
      const explored = L.explored[idx(L.cols, x, y)] === 1;
      const far = explored ? L.spec.fogAlpha * 0.52 : L.spec.fogAlpha;
      const a = d <= radius * 0.55 ? 0
        : lerp(0, far, clamp((d - radius * 0.55) / (radius * 0.85), 0, 1));
      if (a <= 0.01) continue;
      ctx.fillStyle = `rgba(5,8,22,${a.toFixed(3)})`;
      ctx.fillRect(L.ox + x * ts, L.oy + y * ts, ts, ts);
    }
  }
  // Torch warmth over the lit circle.
  const warm = ctx.createRadialGradient(L.px, L.py, 4, L.px, L.py, radius * ts * 0.95);
  warm.addColorStop(0, 'rgba(255,190,90,0.20)');
  warm.addColorStop(0.6, 'rgba(255,160,70,0.07)');
  warm.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(L.px, L.py, radius * ts * 0.95, 0, Math.PI * 2);
  ctx.fill();
  // Wall torches flicker where Laras has explored.
  for (let y = 1; y < L.rows - 1; y++) {
    for (let x = 1; x < L.cols - 1; x++) {
      if (L.grid[idx(L.cols, x, y)] !== WALL) continue;
      if (hash2(x, y, 77) > 0.055) continue;
      if (!L.explored[idx(L.cols, x, y)]) continue;
      const c = tileCentre(L, x, y);
      const flick = 0.8 + 0.2 * Math.sin(t * 11 + x * 3.1 + y * 1.7);
      const glow = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, ts * 1.5 * flick);
      glow.addColorStop(0, 'rgba(255,180,80,0.4)');
      glow.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c.x, c.y, ts * 1.5 * flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(c.x - 2, c.y, 4, ts * 0.34);
      flame(ctx, c.x, c.y - 4, ts * 0.3 * flick, t + x);
    }
  }
}

function flame(ctx, x, y, h, t) {
  const sway = Math.sin(t * 9) * h * 0.14;
  const grad = ctx.createLinearGradient(x, y, x, y - h);
  grad.addColorStop(0, '#ff7a2e');
  grad.addColorStop(0.55, '#ffb84d');
  grad.addColorStop(1, '#fff3b0');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.3, y);
  ctx.quadraticCurveTo(x - h * 0.34, y - h * 0.55, x + sway, y - h);
  ctx.quadraticCurveTo(x + h * 0.34, y - h * 0.55, x + h * 0.3, y);
  ctx.quadraticCurveTo(x, y + h * 0.16, x - h * 0.3, y);
  ctx.fill();
}

// Markers that shine through the fog: the exit beacon always, the key and
// door once explored — the way out is marked and worth finding.
function drawBeacons(ctx, G, t) {
  const L = G.level;
  const ts = L.tile;
  const exitC = tileCentre(L, L.exit.x, L.exit.y);
  // The golden gate itself shines through the fog: the way out is marked.
  drawExitGate(ctx, G, t);
  const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
  ctx.strokeStyle = `rgba(255,224,138,${0.55 * pulse})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(exitC.x, exitC.y, ts * (0.72 + 0.1 * Math.sin(t * 3.2)), 0, Math.PI * 2);
  ctx.stroke();
  const labelY = Math.max(VIEW.y + 13, exitC.y - ts * 1.3);
  ctx.fillStyle = 'rgba(28,18,8,0.82)';
  rr(ctx, exitC.x - 34, labelY - 11, 68, 22, 11);
  ctx.fill();
  text(ctx, 'KELUAR', exitC.x, labelY + 1, `700 13px ${SANS}`, PALETTE.goldBright, 'center');
  const key = L.items.find((i) => i.kind === 'key' && !i.taken);
  if (key && L.explored[idx(L.cols, key.x, key.y)]) {
    const c = tileCentre(L, key.x, key.y);
    sparkle(ctx, c.x, c.y - ts * 0.55, 8, t);
  }
  if (L.clickMark && L.clickMarkT > 0) {
    const a = clamp(L.clickMarkT / 0.6, 0, 1);
    ctx.strokeStyle = `rgba(255,224,138,${a})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(L.clickMark.x, L.clickMark.y, 12 - a * 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The click-to-move route, dotted in gold.
  if (L.path.length > 0) {
    ctx.fillStyle = 'rgba(255,224,138,0.75)';
    for (const p of L.path) {
      const c = tileCentre(L, p.x, p.y);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawLaras(ctx, G, t) {
  const L = G.level;
  const ts = L.tile;
  const s = ts / 25;
  const x = L.px;
  const bob = L.moving ? Math.abs(Math.sin(L.walkPhase)) * 2.2 * s : Math.sin(t * 2.4) * 0.8 * s;
  const y = L.py - bob;
  // Gold ring under her so she is never lost in the dark.
  ctx.strokeStyle = `rgba(242,193,78,${0.75 + 0.25 * Math.sin(t * 4)})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(x, L.py + ts * 0.36, ts * 0.34, ts * 0.15, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, L.py + ts * 0.38, ts * 0.28, ts * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  const legSwing = L.moving ? Math.sin(L.walkPhase) * 6 * s : 0;
  // Legs and boots.
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 4.6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 3.4 * s, y + 6 * s);
  ctx.lineTo(x - 3.4 * s + legSwing, y + 14 * s);
  ctx.moveTo(x + 3.4 * s, y + 6 * s);
  ctx.lineTo(x + 3.4 * s - legSwing, y + 14 * s);
  ctx.stroke();
  // Teal tunic with a woven sash.
  ctx.fillStyle = PALETTE.teal;
  rr(ctx, x - 7.5 * s, y - 6 * s, 15 * s, 14 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = '#e8bc5e';
  ctx.fillRect(x - 7.5 * s, y + 2.6 * s, 15 * s, 3 * s);
  // Satchel.
  ctx.fillStyle = '#8a5a33';
  rr(ctx, x - L.facing * 10.5 * s - 3.4 * s, y + 1 * s, 7 * s, 8 * s, 2.4 * s);
  ctx.fill();
  // Torch arm, held out toward her facing.
  const handX = x + L.facing * 11 * s;
  const handY = y - 3 * s;
  ctx.strokeStyle = '#c98a5e';
  ctx.lineWidth = 4.2 * s;
  ctx.beginPath();
  ctx.moveTo(x + L.facing * 6 * s, y - 3 * s);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.strokeStyle = '#6d4525';
  ctx.lineWidth = 3.6 * s;
  ctx.beginPath();
  ctx.moveTo(handX, handY + 5 * s);
  ctx.lineTo(handX + L.facing * 2 * s, handY - 8 * s);
  ctx.stroke();
  const flick = 0.86 + 0.14 * Math.sin(t * 12) + 0.06 * Math.sin(t * 23);
  flame(ctx, handX + L.facing * 2.4 * s, handY - 8 * s, 15 * s * flick, t);
  // Head with the red headscarf.
  ctx.fillStyle = '#d99a68';
  ctx.beginPath();
  ctx.arc(x, y - 11.5 * s, 6.8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.red;
  ctx.beginPath();
  ctx.arc(x, y - 13.4 * s, 7.2 * s, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(x, y - 8.6 * s, x - 7.2 * s, y - 12.6 * s);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - L.facing * 6.4 * s, y - 14 * s);
  ctx.lineTo(x - L.facing * 11 * s, y - 6 * s + Math.sin(t * 5) * 1.6 * s);
  ctx.lineTo(x - L.facing * 4.6 * s, y - 8.4 * s);
  ctx.closePath();
  ctx.fill();
  // Eyes, looking where she walks.
  ctx.fillStyle = '#241408';
  ctx.beginPath();
  ctx.arc(x + L.facing * 2.6 * s - 2.2 * s, y - 11 * s, 1.15 * s, 0, Math.PI * 2);
  ctx.arc(x + L.facing * 2.6 * s + 2.2 * s, y - 11 * s, 1.15 * s, 0, Math.PI * 2);
  ctx.fill();
}

// A gold compass arrow circling Laras, always hinting the exit direction.
function drawCompass(ctx, G, t) {
  const L = G.level;
  const exitC = tileCentre(L, L.exit.x, L.exit.y);
  const ang = Math.atan2(exitC.y - L.py, exitC.x - L.px);
  const r = L.tile * 1.05 + Math.sin(t * 3.4) * 2;
  const ax = L.px + Math.cos(ang) * r;
  const ay = L.py + Math.sin(ang) * r;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = PALETTE.gold;
  ctx.strokeStyle = '#7a5510';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-6, -6.4);
  ctx.lineTo(-2.4, 0);
  ctx.lineTo(-6, 6.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, G) {
  const L = G.level;
  for (const p of L.particles) {
    const a = clamp(1 - p.t / p.life, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of L.floaters) {
    const a = clamp(1 - f.t / 1.6, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = `800 19px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,12,4,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// The parchment panel: minimap that fills as Laras explores, her quest
// checklist, tools in hand, legend and controls.
function drawPanel(ctx, G, t) {
  const L = G.level;
  const grad = ctx.createLinearGradient(PANEL.x, PANEL.y, PANEL.x, PANEL.y + PANEL.h);
  grad.addColorStop(0, '#e9d3a0');
  grad.addColorStop(1, '#d9bc82');
  ctx.fillStyle = grad;
  rr(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 3;
  rr(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
  ctx.stroke();
  // Parchment stains.
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = 'rgba(160,120,70,0.12)';
    ctx.beginPath();
    ctx.arc(PANEL.x + hash2(i, 4, 2) * PANEL.w, PANEL.y + hash2(i, 9, 6) * PANEL.h,
      18 + hash2(i, 2, 8) * 30, 0, Math.PI * 2);
    ctx.fill();
  }

  text(ctx, 'PETA LABIRIN', PANEL.x + PANEL.w / 2, PANEL.y + 26,
    `700 23px ${SERIF}`, '#4a2f14', 'center');
  const pct = Math.round(exploredFraction(G) * 100);
  text(ctx, `Peta terisi ${pct}%`, PANEL.x + PANEL.w / 2, PANEL.y + 52,
    `700 16px ${SANS}`, '#7a5510', 'center');

  // The minimap itself: dark where unknown, parchment corridors where walked.
  const mapW = PANEL.w - 32;
  const mapH = 182;
  const scale = Math.min(mapW / L.cols, mapH / L.rows);
  const mw = scale * L.cols;
  const mh = scale * L.rows;
  const mx = PANEL.x + (PANEL.w - mw) / 2;
  const my = PANEL.y + 66;
  ctx.fillStyle = '#241a10';
  rr(ctx, mx - 5, my - 5, mw + 10, mh + 10, 7);
  ctx.fill();
  for (let y = 0; y < L.rows; y++) {
    for (let x = 0; x < L.cols; x++) {
      if (!L.explored[idx(L.cols, x, y)]) continue;
      ctx.fillStyle = L.grid[idx(L.cols, x, y)] === WALL ? '#9a7a4e' : '#f6e7bc';
      ctx.fillRect(mx + x * scale, my + y * scale, Math.ceil(scale), Math.ceil(scale));
    }
  }
  const mark = (tx, ty, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mx + (tx + 0.5) * scale, my + (ty + 0.5) * scale, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const item of L.items) {
    if (item.taken || !L.explored[idx(L.cols, item.x, item.y)]) continue;
    if (item.kind === 'gem') mark(item.x, item.y, '#4d8de5', 2.6);
    if (item.kind === 'key') mark(item.x, item.y, '#e8a00c', 4.4);
  }
  for (const door of L.doors) {
    if (L.explored[idx(L.cols, door.x, door.y)]) {
      ctx.fillStyle = door.open ? '#7fae5c' : '#b85c28';
      ctx.fillRect(mx + door.x * scale - 1, my + door.y * scale - 1, scale + 2, scale + 2);
    }
  }
  // Exit star, always marked; Laras a pulsing red dot.
  const ex = mx + (L.exit.x + 0.5) * scale;
  const ey = my + (L.exit.y + 0.5) * scale;
  ctx.fillStyle = '#e8a00c';
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(t * 1.6);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 7.5 : 3.2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  mark(L.tileX, L.tileY, '#c63b2e', 5);
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mx + (L.tileX + 0.5) * scale, my + (L.tileY + 0.5) * scale, 6.4, 0, Math.PI * 2);
  ctx.stroke();

  // Quest checklist.
  let cy = my + mh + 34;
  const mainDoor = L.doors.find((d) => d.main);
  const checks = [
    ['Kunci kuningan', L.keyTaken],
    ['Pintu batu terbuka', !!(mainDoor && mainDoor.open)],
    ['Gerbang emas', false],
  ];
  text(ctx, 'MISI', PANEL.x + 22, cy, `700 16px ${SERIF}`, '#4a2f14');
  cy += 8;
  for (const [label, done] of checks) {
    cy += 22;
    ctx.strokeStyle = '#7a5510';
    ctx.lineWidth = 2;
    rr(ctx, PANEL.x + 24, cy - 8, 16, 16, 3);
    ctx.stroke();
    if (done) {
      ctx.strokeStyle = '#3f7d2e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(PANEL.x + 27, cy);
      ctx.lineTo(PANEL.x + 31.5, cy + 5);
      ctx.lineTo(PANEL.x + 39, cy - 6);
      ctx.stroke();
    }
    text(ctx, label, PANEL.x + 50, cy, `600 17px ${SANS}`, done ? '#3f7d2e' : '#4a2f14');
  }

  // Tools in hand.
  cy += 32;
  text(ctx, 'ALAT', PANEL.x + 22, cy, `700 16px ${SERIF}`, '#4a2f14');
  cy += 26;
  const tools = [];
  if (L.boots) tools.push(['boots', 'Sepatu gesit']);
  if (L.hammer) tools.push(['hammer', 'Palu batu']);
  if (tools.length === 0) {
    text(ctx, '— belum ada —', PANEL.x + 24, cy, `italic 600 15px ${SANS}`, '#8a6a42');
  } else {
    let tx = PANEL.x + 40;
    for (const [kind, label] of tools) {
      drawPickup(ctx, kind, tx, cy, 30, t, null);
      text(ctx, label, tx + 20, cy, `600 15px ${SANS}`, '#4a2f14');
      tx += 148;
    }
  }

  // Scoring notes, so a wrong turn's cost is never a surprise.
  cy += 36;
  text(ctx, 'CATATAN', PANEL.x + 22, cy, `700 16px ${SERIF}`, '#4a2f14');
  const notes = [
    'Permata ◆ +100 · cepat: bonus waktu',
    'Jebakan: +5 detik, −50 skor',
  ];
  notes.forEach((note, i) => {
    text(ctx, note, PANEL.x + 24, cy + 26 + i * 23, `600 15px ${SANS}`, '#5a3a20');
  });

  // Legend + controls pinned to the panel foot.
  const ly = PANEL.y + PANEL.h - 80;
  ctx.strokeStyle = 'rgba(122,85,16,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PANEL.x + 20, ly - 14);
  ctx.lineTo(PANEL.x + PANEL.w - 20, ly - 14);
  ctx.stroke();
  const legend = [
    ['#c63b2e', 'Laras'], ['#e8a00c', 'Kunci / gerbang'],
    ['#b85c28', 'Pintu batu'], ['#4d8de5', 'Permata'],
  ];
  legend.forEach(([color, label], i) => {
    const lx = PANEL.x + 26 + (i % 2) * 152;
    const yy = ly + Math.floor(i / 2) * 24;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lx, yy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, label, lx + 12, yy, `600 14.5px ${SANS}`, '#4a2f14');
  });
  text(ctx, 'WASD / panah: jalan   Klik: tuju koridor',
    PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 22,
    `700 14.5px ${SANS}`, '#5a3a20', 'center');
}

// Top HUD: level, timer, steps and score are always on screen — the run is
// timed and counted — plus gems, the key and the torch-oil bar.
function drawHud(ctx, G, t) {
  const L = G.level;
  const grad = ctx.createLinearGradient(0, 0, 0, HUD_H);
  grad.addColorStop(0, '#4a2f18');
  grad.addColorStop(1, '#33200f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, HUD_H);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, HUD_H - 3, W, 3);

  text(ctx, 'LABIRIN CANDI', 22, HUD_H / 2, `700 25px ${SERIF}`, PALETTE.goldBright);
  const finish = G.state === 'finish';
  const time = finish ? G.totalTime : (L ? L.time + L.penalty : 0);
  const steps = finish ? G.totalSteps : (L ? L.steps : 0);
  const score = finish ? G.finalScore : liveScore(G);
  const gems = finish ? G.totalGems : (L ? L.gems : 0);

  const stat = (label, value, x) => {
    text(ctx, label, x, 19, `700 12.5px ${SANS}`, '#c9a86a');
    text(ctx, value, x, 44, `800 25px ${SANS}`, PALETTE.cream);
  };
  stat('LEVEL', `${G.levelIndex + 1} / 3`, 252);
  stat('WAKTU', fmtTime(time), 372);
  stat('LANGKAH', String(steps), 492);
  stat('SKOR', String(score), 632);
  stat('PERMATA', `◆ ${gems}`, 762);

  // Key icon: grey until held, gold when held.
  const kx = 922;
  ctx.save();
  ctx.translate(kx, HUD_H / 2);
  ctx.rotate(-0.5);
  ctx.strokeStyle = L && L.hasKey ? PALETTE.gold : '#7d7466';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.arc(-8, 0, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(19, 0);
  ctx.moveTo(13, 0);
  ctx.lineTo(13, 7);
  ctx.moveTo(19, 0);
  ctx.lineTo(19, 8);
  ctx.stroke();
  ctx.restore();
  text(ctx, L && L.hasKey ? 'KUNCI ✓' : 'KUNCI', kx - 48, 19,
    `700 12.5px ${SANS}`, L && L.hasKey ? PALETTE.goldBright : '#c9a86a');

  // Torch-oil bar.
  const ox = 982;
  text(ctx, 'OBOR', ox, 19, `700 12.5px ${SANS}`, '#c9a86a');
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, ox, 32, 220, 17, 8);
  ctx.fill();
  const oil = L ? L.oil / 100 : 1;
  const oilGrad = ctx.createLinearGradient(ox, 0, ox + 220, 0);
  oilGrad.addColorStop(0, '#ff7a2e');
  oilGrad.addColorStop(1, '#ffd166');
  ctx.fillStyle = oilGrad;
  if (oil > 0.01) {
    rr(ctx, ox + 2, 34, Math.max(10, 216 * oil), 13, 6);
    ctx.fill();
  }
  flame(ctx, ox + 232, 48, 17 * (0.85 + 0.15 * Math.sin(t * 11)), t);
}

function drawBannerAndHint(ctx, G, t) {
  if (G.bannerT > 0 && G.state === 'play') {
    const a = clamp(Math.min(G.bannerT, 2.6 - G.bannerT + 0.4), 0, 1);
    ctx.globalAlpha = a;
    ctx.font = `700 40px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(20,12,4,0.85)';
    const bx = VIEW.x + VIEW.w / 2;
    ctx.strokeText(G.banner, bx, VIEW.y + 44);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(G.banner, bx, VIEW.y + 44);
    ctx.globalAlpha = 1;
  }
  if (G.hintT > 0 && G.state === 'play') {
    const a = clamp(G.hintT, 0, 1);
    ctx.font = `700 20px ${SANS}`;
    const w = ctx.measureText(G.hint).width + 44;
    const x = VIEW.x + (VIEW.w - w) / 2;
    const y = VIEW.y + VIEW.h - 52;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(28,18,8,0.88)';
    rr(ctx, x, y, w, 40, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.7)';
    ctx.lineWidth = 1.5;
    rr(ctx, x, y, w, 40, 20);
    ctx.stroke();
    text(ctx, G.hint, VIEW.x + VIEW.w / 2, y + 21, `700 20px ${SANS}`, PALETTE.cream, 'center');
    ctx.globalAlpha = 1;
  }
}

function drawSummary(ctx, G, t) {
  const s = G.summary;
  ctx.fillStyle = 'rgba(8,5,14,0.62)';
  ctx.fillRect(0, 0, W, H);
  const w = 520;
  const h = 400;
  const x = (W - w) / 2;
  const y = (H - h) / 2 + 24;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#f0dcab');
  grad.addColorStop(1, '#dec088');
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 3;
  rr(ctx, x, y, w, h, 16);
  ctx.stroke();
  text(ctx, `LEVEL ${s.level} SELESAI!`, W / 2, y + 52, `700 36px ${SERIF}`, '#4a2f14', 'center');
  const rows = [
    ['Waktu', fmtTime(s.time)],
    ['Langkah', String(s.steps)],
    ['Permata', `◆ ${s.gems}`],
    ['Jebakan kena', String(s.traps)],
    ['Bonus waktu', `+${s.timeBonus}`],
    ['Skor level', String(s.levelScore)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 112 + i * 38;
    text(ctx, label, x + 70, ry, `600 21px ${SANS}`, '#5a3a20');
    text(ctx, value, x + w - 70, ry, `800 23px ${SANS}`, '#4a2f14', 'right');
  });
  const pulse = 0.7 + 0.3 * Math.sin(t * 4);
  ctx.globalAlpha = pulse;
  text(ctx, 'Enter / klik — turun lebih dalam', W / 2, y + h - 36,
    `700 20px ${SANS}`, '#7a5510', 'center');
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,5,14,0.66)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'JEDA', W / 2, H / 2 - 24, `700 54px ${SERIF}`, PALETTE.goldBright, 'center');
  text(ctx, 'P — lanjutkan penjelajahan', W / 2, H / 2 + 30,
    `600 21px ${SANS}`, PALETTE.cream, 'center');
}

// The finish: Laras before the golden Arca Emas, with the whole run counted.
function drawFinish(ctx, G, t) {
  // Temple chamber backdrop: tiered candi silhouettes and hanging lanterns.
  const grad = ctx.createLinearGradient(0, HUD_H, 0, H);
  grad.addColorStop(0, '#241536');
  grad.addColorStop(0.65, '#171021');
  grad.addColorStop(1, '#0d0817');
  ctx.fillStyle = grad;
  ctx.fillRect(0, HUD_H, W, H - HUD_H);
  ctx.fillStyle = 'rgba(46,32,66,0.85)';
  for (const [cx, base, wdt] of [[150, 640, 300], [1130, 640, 300], [640, 660, 420]]) {
    let w = wdt;
    let y = base;
    for (let tier = 0; tier < 5; tier++) {
      ctx.fillRect(cx - w / 2, y - 46, w, 46);
      w *= 0.78;
      y -= 46;
    }
    ctx.beginPath();
    ctx.moveTo(cx - 16, y);
    ctx.lineTo(cx, y - 64);
    ctx.lineTo(cx + 16, y);
    ctx.closePath();
    ctx.fill();
  }
  // Stone floor with a gold carpet to the statue.
  ctx.fillStyle = '#2e2418';
  ctx.fillRect(0, 612, W, H - 612);
  ctx.fillStyle = '#7a2e28';
  ctx.beginPath();
  ctx.moveTo(430, H);
  ctx.lineTo(560, 612);
  ctx.lineTo(720, 612);
  ctx.lineTo(850, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Hanging lanterns and braziers flanking the carpet.
  for (const lx of [210, 420, 860]) {
    ctx.strokeStyle = 'rgba(201,168,106,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, HUD_H);
    ctx.lineTo(lx, 196);
    ctx.stroke();
    const lg = ctx.createRadialGradient(lx, 216, 2, lx, 216, 64);
    lg.addColorStop(0, 'rgba(255,190,90,0.5)');
    lg.addColorStop(1, 'rgba(255,160,70,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, 216, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a00c';
    rr(ctx, lx - 13, 198, 26, 36, 9);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    rr(ctx, lx - 7, 205, 14, 22, 6);
    ctx.fill();
  }
  for (const bx of [452, 828]) {
    ctx.fillStyle = '#4a2f18';
    ctx.beginPath();
    ctx.moveTo(bx - 26, 636);
    ctx.lineTo(bx + 26, 636);
    ctx.lineTo(bx + 13, 664);
    ctx.lineTo(bx - 13, 664);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(bx - 4, 664, 8, 34);
    flame(ctx, bx, 638, 40 * (0.9 + 0.1 * Math.sin(t * 10 + bx)), t + bx);
  }

  drawStatue(ctx, 640, 612, t);
  // Laras, small before the statue, torch raised.
  drawLarasFigure(ctx, 500, 648, 1.5, t);
  // Gold burst motes drifting up.
  for (let i = 0; i < 46; i++) {
    const x = 380 + hash2(i, 5, 1) * 520;
    const y = 620 - ((hash2(i, 8, 2) * 480 + t * (14 + hash2(i, 3, 4) * 22)) % 500);
    ctx.fillStyle = `rgba(255,214,110,${0.25 + 0.5 * hash2(i, 6, 3)})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.8 + hash2(i, 9, 5) * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  text(ctx, 'ARCA EMAS DITEMUKAN!', W / 2, 116, `700 46px ${SERIF}`, PALETTE.goldBright, 'center');
  text(ctx, 'Laras menembus tiga labirin candi', W / 2, 154,
    `italic 600 20px ${SERIF}`, '#e8d5a8', 'center');

  // Run totals panel, right side.
  const px = 884;
  const py = 196;
  const pw = 352;
  const ph = 392;
  const pgrad = ctx.createLinearGradient(px, py, px, py + ph);
  pgrad.addColorStop(0, '#f0dcab');
  pgrad.addColorStop(1, '#dec088');
  ctx.fillStyle = pgrad;
  rr(ctx, px, py, pw, ph, 16);
  ctx.fill();
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 3;
  rr(ctx, px, py, pw, ph, 16);
  ctx.stroke();
  text(ctx, 'HASIL PENJELAJAHAN', px + pw / 2, py + 36, `700 21px ${SERIF}`, '#4a2f14', 'center');
  const rows = [
    ['Total waktu', fmtTime(G.totalTime)],
    ['Total langkah', String(G.totalSteps)],
    ['Permata', `◆ ${G.totalGems}`],
    ['Jebakan kena', String(G.totalTraps)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = py + 86 + i * 40;
    text(ctx, label, px + 34, ry, `600 20px ${SANS}`, '#5a3a20');
    text(ctx, value, px + pw - 34, ry, `800 23px ${SANS}`, '#4a2f14', 'right');
  });
  ctx.strokeStyle = 'rgba(122,85,16,0.55)';
  ctx.beginPath();
  ctx.moveTo(px + 30, py + 252);
  ctx.lineTo(px + pw - 30, py + 252);
  ctx.stroke();
  text(ctx, 'SKOR AKHIR', px + pw / 2, py + 280, `700 16px ${SANS}`, '#7a5510', 'center');
  text(ctx, String(G.finalScore), px + pw / 2, py + 320, `800 52px ${SANS}`, '#4a2f14', 'center');
  text(ctx, G.rank, px + pw / 2, py + 360, `700 23px ${SERIF}`, '#a8740c', 'center');

  const pulse = 0.7 + 0.3 * Math.sin(t * 4);
  ctx.globalAlpha = pulse;
  text(ctx, 'R — jelajahi labirin baru', 300, 676, `700 21px ${SANS}`, PALETTE.cream, 'center');
  ctx.globalAlpha = 1;
  drawParticles(ctx, G);
}

function drawStatue(ctx, cx, baseY, t) {
  const glow = ctx.createRadialGradient(cx, baseY - 190, 10, cx, baseY - 190, 300);
  glow.addColorStop(0, `rgba(255,205,90,${0.4 + 0.08 * Math.sin(t * 2.6)})`);
  glow.addColorStop(1, 'rgba(255,190,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, baseY - 190, 300, 0, Math.PI * 2);
  ctx.fill();
  // Tiered pedestal.
  ctx.fillStyle = '#6d5233';
  ctx.fillRect(cx - 150, baseY - 26, 300, 26);
  ctx.fillStyle = '#7d5f3d';
  ctx.fillRect(cx - 118, baseY - 58, 236, 34);
  ctx.fillStyle = '#8a6a45';
  ctx.fillRect(cx - 88, baseY - 88, 176, 32);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(cx - 118, baseY - 58, 236, 34);
  const gold = ctx.createLinearGradient(cx - 80, 0, cx + 80, 0);
  gold.addColorStop(0, '#b8860b');
  gold.addColorStop(0.38, '#f2c14e');
  gold.addColorStop(0.55, '#ffe9a8');
  gold.addColorStop(0.75, '#e8a00c');
  gold.addColorStop(1, '#9a6d10');
  ctx.fillStyle = gold;
  // Seated figure: crossed legs, torso, arms in blessing, crowned head.
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 104, 92, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 52, baseY - 108);
  ctx.quadraticCurveTo(cx - 58, baseY - 210, cx - 34, baseY - 252);
  ctx.lineTo(cx + 34, baseY - 252);
  ctx.quadraticCurveTo(cx + 58, baseY - 210, cx + 52, baseY - 108);
  ctx.quadraticCurveTo(cx, baseY - 88, cx - 52, baseY - 108);
  ctx.fill();
  // Arms resting open on the knees.
  ctx.strokeStyle = gold;
  ctx.lineWidth = 27;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 40, baseY - 238);
  ctx.quadraticCurveTo(cx - 92, baseY - 190, cx - 78, baseY - 118);
  ctx.moveTo(cx + 40, baseY - 238);
  ctx.quadraticCurveTo(cx + 92, baseY - 190, cx + 78, baseY - 118);
  ctx.stroke();
  // Chest jewel and carved sash lines.
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.moveTo(cx, baseY - 228);
  ctx.lineTo(cx + 15, baseY - 204);
  ctx.lineTo(cx, baseY - 178);
  ctx.lineTo(cx - 15, baseY - 204);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,85,16,0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 44, baseY - 160);
  ctx.quadraticCurveTo(cx, baseY - 140, cx + 44, baseY - 160);
  ctx.moveTo(cx - 48, baseY - 132);
  ctx.quadraticCurveTo(cx, baseY - 112, cx + 48, baseY - 132);
  ctx.stroke();
  // Head, serene face, tiered crown with a ruby.
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.arc(cx, baseY - 288, 37, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx - 40, baseY - 272, 9, 22, 0.16, 0, Math.PI * 2);
  ctx.ellipse(cx + 40, baseY - 272, 9, 22, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6a10';
  ctx.beginPath();
  ctx.arc(cx - 14, baseY - 292, 3.6, 0, Math.PI * 2);
  ctx.arc(cx + 14, baseY - 292, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a10';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, baseY - 276, 13, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.fillStyle = gold;
  let cw = 58;
  let cy = baseY - 318;
  for (let tier = 0; tier < 4; tier++) {
    ctx.fillRect(cx - cw / 2, cy - 17, cw, 17);
    cw *= 0.72;
    cy -= 17;
  }
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy);
  ctx.lineTo(cx, cy - 34);
  ctx.lineTo(cx + 8, cy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.arc(cx, baseY - 330, 7, 0, Math.PI * 2);
  ctx.fill();
  sparkle(ctx, cx - 96, baseY - 300, 11, t);
  sparkle(ctx, cx + 104, baseY - 210, 9, t + 2);
  sparkle(ctx, cx + 70, baseY - 350, 8, t + 4);
}

// A larger standing Laras for the finish scene.
function drawLarasFigure(ctx, x, groundY, s, t) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, groundY + 4, 30 * s * 0.7, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = groundY - 30 * s;
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 5 * s, y + 8 * s);
  ctx.lineTo(x - 6 * s, groundY);
  ctx.moveTo(x + 5 * s, y + 8 * s);
  ctx.lineTo(x + 7 * s, groundY);
  ctx.stroke();
  ctx.fillStyle = PALETTE.teal;
  rr(ctx, x - 11 * s, y - 12 * s, 22 * s, 22 * s, 7 * s);
  ctx.fill();
  ctx.fillStyle = '#e8bc5e';
  ctx.fillRect(x - 11 * s, y + 3 * s, 22 * s, 4 * s);
  // Raised torch arm.
  const handX = x + 17 * s;
  const handY = y - 22 * s;
  ctx.strokeStyle = '#c98a5e';
  ctx.lineWidth = 5.6 * s;
  ctx.beginPath();
  ctx.moveTo(x + 9 * s, y - 8 * s);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.strokeStyle = '#6d4525';
  ctx.lineWidth = 4.6 * s;
  ctx.beginPath();
  ctx.moveTo(handX, handY + 7 * s);
  ctx.lineTo(handX + 3 * s, handY - 11 * s);
  ctx.stroke();
  flame(ctx, handX + 3.4 * s, handY - 11 * s, 21 * s * (0.9 + 0.1 * Math.sin(t * 12)), t);
  const glow = ctx.createRadialGradient(handX, handY - 16 * s, 2, handX, handY - 16 * s, 74 * s);
  glow.addColorStop(0, 'rgba(255,190,90,0.32)');
  glow.addColorStop(1, 'rgba(255,160,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(handX, handY - 16 * s, 74 * s, 0, Math.PI * 2);
  ctx.fill();
  // Head and red headscarf.
  ctx.fillStyle = '#d99a68';
  ctx.beginPath();
  ctx.arc(x, y - 21 * s, 9.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.red;
  ctx.beginPath();
  ctx.arc(x, y - 23.6 * s, 10.2 * s, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(x, y - 16.6 * s, x - 10.2 * s, y - 22.6 * s);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y - 24 * s);
  ctx.lineTo(x - 15 * s, y - 12 * s + Math.sin(t * 5) * 1.6 * s);
  ctx.lineTo(x - 6.4 * s, y - 15.4 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#241408';
  ctx.beginPath();
  ctx.arc(x + 1 * s, y - 20.4 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.arc(x + 6.4 * s, y - 20.4 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.fill();
}
