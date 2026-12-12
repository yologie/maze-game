// Labirin Candi — every sound is synthesised with WebAudio, no audio files.
// Soft footsteps on stone, a brass key chime, a rumbling stone door, a trap
// clank, a gem sparkle and the great gong when a gate opens.

let ctx = null;
let master = null;

function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

// Browsers only allow audio after a gesture; main.js calls this on the
// first key press or click.
export function unlockAudio() {
  ensureCtx();
}

function tone(freq, dur, type, gain, slideTo, delay = 0) {
  if (!ensureCtx()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain, filterFreq, delay = 0, type = 'lowpass') {
  if (!ensureCtx()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
}

const SOUNDS = {
  step() { noise(0.07, 0.05, 700); },
  thud() { tone(82, 0.14, 'sine', 0.16, 48); noise(0.08, 0.06, 300); },
  key() {
    tone(1318, 0.16, 'triangle', 0.14);
    tone(1760, 0.22, 'triangle', 0.14, null, 0.09);
    tone(2637, 0.3, 'sine', 0.08, null, 0.18);
  },
  door() {
    noise(0.7, 0.16, 220);
    tone(58, 0.7, 'sine', 0.2, 40);
    tone(392, 0.2, 'triangle', 0.08, null, 0.55);
  },
  locked() { tone(196, 0.12, 'square', 0.05); tone(185, 0.16, 'square', 0.05, null, 0.12); },
  trap() {
    noise(0.18, 0.2, 2600, 0, 'highpass');
    tone(220, 0.25, 'sawtooth', 0.1, 110);
    tone(1244, 0.12, 'square', 0.05, 830, 0.03);
  },
  gem() {
    tone(1568, 0.12, 'sine', 0.1);
    tone(2093, 0.18, 'sine', 0.1, null, 0.06);
  },
  tool() {
    tone(659, 0.14, 'triangle', 0.12);
    tone(988, 0.2, 'triangle', 0.12, null, 0.1);
  },
  crack() { noise(0.35, 0.22, 900); tone(70, 0.3, 'sine', 0.18, 42); },
  scroll() { noise(0.3, 0.07, 1800, 0, 'bandpass'); tone(880, 0.2, 'sine', 0.06, 1320, 0.08); },
  gong() {
    // A struck gong: a low fundamental with inharmonic partials, long decay.
    for (const [freq, gain] of [[98, 0.3], [147, 0.18], [196, 0.14], [294, 0.08], [415, 0.05]]) {
      tone(freq, 2.4, 'sine', gain);
    }
    noise(0.25, 0.08, 500);
  },
  fanfare() {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((f, i) => tone(f, 0.34, 'triangle', 0.13, null, i * 0.15));
  },
};

export function playSound(name) {
  const fn = SOUNDS[name];
  if (fn) {
    try { fn(); } catch { /* audio is decoration, never fatal */ }
  }
}
