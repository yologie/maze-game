// Labirin Candi — keyboard and mouse input.
// WASD / arrow keys walk Laras directly; clicking a corridor pathfinds her
// there. Both answer instantly and either one cancels the other.

const KEY_DIRS = {
  KeyW: { x: 0, y: -1 }, ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 }, ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 }, ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

export function createInput(canvas, hooks) {
  const held = new Set();
  const input = {
    // Current keyboard direction, normalised; {0,0} when nothing is held.
    dir() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const d = KEY_DIRS[code];
        if (d) { x += d.x; y += d.y; }
      }
      const len = Math.hypot(x, y);
      if (len === 0) return { x: 0, y: 0 };
      return { x: x / len, y: y / len };
    },
    anyMoveKey() {
      for (const code of held) if (KEY_DIRS[code]) return true;
      return false;
    },
  };

  window.addEventListener('keydown', (ev) => {
    if (KEY_DIRS[ev.code] || ev.code === 'Space') ev.preventDefault();
    if (ev.repeat) return;
    held.add(ev.code);
    hooks.onKey(ev.code);
  });
  window.addEventListener('keyup', (ev) => {
    held.delete(ev.code);
  });
  window.addEventListener('blur', () => held.clear());

  // Mouse: convert the click into 1280x720 canvas coordinates (the canvas
  // is letterboxed by CSS, so scale by its on-screen rectangle).
  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((ev.clientY - rect.top) / rect.height) * canvas.height;
    hooks.onClick(x, y);
  });

  return input;
}
