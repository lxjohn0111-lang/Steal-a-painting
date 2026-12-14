// Procedural WebAudio: sound effects + an adaptive sneaky-jazz soundtrack.
let ctx = null, master = null, sfxBus = null, musicBus = null, comp = null;
let muted = false, unlocked = false;
let noiseBuf = null;
const music = { on: false, tension: 0, party: false, next: 0, step: 0, bar: 0, timer: null, chord: 0, vol: 0.5 };

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 4;
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9;
  musicBus = ctx.createGain(); musicBus.gain.value = 0.32;
  sfxBus.connect(comp); musicBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function unlockAudio() {
  init();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  unlocked = true;
}
export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
}
export function isMuted() { return muted; }

// --- primitives ---
function env(g, t, a, peak, d, end = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + d);
}
function tone(freq, dur, { type = 'sine', vol = 0.3, attack = 0.005, slide = 0, t = 0, bus = sfxBus, filter = 0, detune = 0 } = {}) {
  if (!ctx || !unlocked) return;
  const t0 = ctx.currentTime + t;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (detune) o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t0 + dur);
  const g = ctx.createGain();
  env(g, t0, attack, vol, dur);
  let node = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
  node.connect(g); g.connect(bus);
  o.start(t0); o.stop(t0 + attack + dur + 0.05);
}
function noise(dur, { vol = 0.3, t = 0, type = 'bandpass', freq = 1000, q = 1, attack = 0.003, slideTo = 0, bus = sfxBus } = {}) {
  if (!ctx || !unlocked) return;
  const t0 = ctx.currentTime + t;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  const g = ctx.createGain(); env(g, t0, attack, vol, dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t0, Math.random() * 0.5); s.stop(t0 + attack + dur + 0.05);
}
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// --- sound effects ---
export const sfx = {
  step(vol = 1) { noise(0.06, { vol: 0.05 * vol, freq: 600 + Math.random() * 300, q: 0.8 }); },
  click() { tone(880, 0.05, { type: 'triangle', vol: 0.18 }); },
  hover() { tone(1200, 0.03, { type: 'sine', vol: 0.06 }); },
  shutter() { noise(0.04, { vol: 0.35, freq: 3500, q: 0.7 }); noise(0.06, { vol: 0.25, freq: 2200, q: 0.9, t: 0.07 }); tone(1800, 0.03, { type: 'square', vol: 0.05, t: 0.0 }); },
  pickup() { tone(660, 0.08, { type: 'triangle', vol: 0.22 }); tone(990, 0.12, { type: 'triangle', vol: 0.2, t: 0.06 }); },
  drop() { tone(220, 0.12, { type: 'sine', vol: 0.3, slide: 0.6 }); noise(0.05, { vol: 0.1, freq: 400 }); },
  drawer(open = true) { noise(0.25, { vol: 0.18, freq: open ? 500 : 700, q: 2, slideTo: open ? 900 : 400, attack: 0.02 }); tone(120, 0.06, { vol: 0.2, t: 0.22 }); },
  door() { noise(0.4, { vol: 0.08, freq: 300, q: 6, slideTo: 600, attack: 0.05 }); tone(90, 0.1, { vol: 0.2, t: 0.35 }); },
  locked() { tone(160, 0.08, { type: 'square', vol: 0.12, filter: 800 }); tone(140, 0.08, { type: 'square', vol: 0.12, filter: 800, t: 0.1 }); },
  unlock() { tone(1200, 0.05, { type: 'triangle', vol: 0.15 }); tone(1600, 0.05, { type: 'triangle', vol: 0.15, t: 0.07 }); noise(0.08, { vol: 0.1, freq: 3000, t: 0.12 }); },
  cutTick() { noise(0.07, { vol: 0.12, freq: 2500 + Math.random() * 1500, q: 3 }); },
  rip() { noise(0.35, { vol: 0.3, freq: 1500, q: 0.8, slideTo: 4000 }); },
  hangTick() { tone(300 + Math.random() * 80, 0.05, { type: 'triangle', vol: 0.1 }); },
  thunk() { tone(140, 0.15, { vol: 0.35, slide: 0.5 }); noise(0.06, { vol: 0.15, freq: 300 }); },
  whoosh() { noise(0.35, { vol: 0.25, freq: 400, q: 1.2, slideTo: 2200, attack: 0.05 }); },
  charge(p) { tone(300 + p * 500, 0.05, { type: 'triangle', vol: 0.05 }); },
  secured() {
    [0, 4, 7, 12].forEach((s, i) => tone(NOTE(72 + s), 0.25, { type: 'triangle', vol: 0.22, t: i * 0.07 }));
    noise(0.6, { vol: 0.08, freq: 6000, q: 0.5, t: 0.25, type: 'highpass' });
    tone(NOTE(96), 0.5, { type: 'sine', vol: 0.08, t: 0.28 });
  },
  cash() { tone(NOTE(88), 0.08, { type: 'square', vol: 0.05, filter: 3000 }); tone(NOTE(93), 0.15, { type: 'square', vol: 0.05, filter: 3000, t: 0.06 }); },
  tick() { tone(1500 + Math.random() * 200, 0.02, { type: 'square', vol: 0.03, filter: 4000 }); },
  question() { tone(700, 0.08, { type: 'sine', vol: 0.12 }); tone(900, 0.12, { type: 'sine', vol: 0.12, t: 0.08 }); },
  alert() { tone(NOTE(79), 0.12, { type: 'sawtooth', vol: 0.12, filter: 2500 }); tone(NOTE(84), 0.3, { type: 'sawtooth', vol: 0.14, filter: 2500, t: 0.1 }); },
  whistle() { tone(2200, 0.25, { type: 'sine', vol: 0.18, slide: 1.15 }); tone(2500, 0.4, { type: 'sine', vol: 0.18, t: 0.28, slide: 0.95 }); },
  grab() { tone(180, 0.25, { type: 'square', vol: 0.12, slide: 2.2, filter: 1200 }); noise(0.1, { vol: 0.15, freq: 800 }); },
  boing() { tone(220, 0.35, { type: 'sine', vol: 0.25, slide: 2.5 }); },
  wrong() { tone(NOTE(60), 0.2, { type: 'sawtooth', vol: 0.1, filter: 1200 }); tone(NOTE(56), 0.35, { type: 'sawtooth', vol: 0.1, filter: 1200, t: 0.18 }); },
  clank() { tone(110, 0.3, { type: 'square', vol: 0.12, filter: 600 }); noise(0.15, { vol: 0.2, freq: 1800, q: 4 }); },
  jingle() { for (let i = 0; i < 5; i++) tone(2500 + Math.random() * 1500, 0.05, { type: 'triangle', vol: 0.06, t: i * 0.05 }); },
  alarm() { for (let i = 0; i < 6; i++) { tone(880, 0.22, { type: 'square', vol: 0.06, filter: 2000, t: i * 0.5 }); tone(660, 0.22, { type: 'square', vol: 0.06, filter: 2000, t: i * 0.5 + 0.25 }); } },
  sneeze() { noise(0.25, { vol: 0.08, freq: 1200, q: 1, attack: 0.2 }); noise(0.18, { vol: 0.4, freq: 2500, q: 0.6, t: 0.42 }); tone(500, 0.12, { type: 'sawtooth', vol: 0.06, filter: 1500, t: 0.42, slide: 0.6 }); },
  coo() { tone(420, 0.18, { type: 'sine', vol: 0.1, slide: 0.8 }); tone(380, 0.25, { type: 'sine', vol: 0.1, slide: 0.85, t: 0.22 }); },
  snore() { noise(0.7, { vol: 0.06, freq: 220, q: 2, attack: 0.3 }); },
  levelUp() { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(NOTE(67 + s), 0.3, { type: 'triangle', vol: 0.16, t: i * 0.06 })); },
  drumroll(dur = 1.6) { const n = Math.floor(dur / 0.045); for (let i = 0; i < n; i++) noise(0.04, { vol: 0.05 + 0.12 * i / n, freq: 900, q: 0.7, t: i * 0.045 }); },
  reveal(r) {
    const base = [55, 60, 64, 67, 72, 76][r] || 60;
    const chord = r >= 3 ? [0, 4, 7, 11, 14] : [0, 4, 7];
    chord.forEach((s, i) => tone(NOTE(base + s), 0.6 + r * 0.2, { type: 'triangle', vol: 0.12, t: i * 0.03 }));
    if (r >= 2) chord.forEach((s, i) => tone(NOTE(base + 12 + s), 0.5, { type: 'sine', vol: 0.06, t: 0.2 + i * 0.05 }));
    if (r >= 4) { noise(1.2, { vol: 0.08, freq: 7000, type: 'highpass', t: 0.1 }); for (let i = 0; i < 8; i++) tone(NOTE(base + 24 + [0, 4, 7, 12][i % 4]), 0.15, { type: 'triangle', vol: 0.06, t: 0.3 + i * 0.07 }); }
    if (r === 0) { tone(NOTE(48), 0.4, { type: 'sawtooth', vol: 0.08, filter: 600, slide: 0.7 }); }
  },
  error() { tone(200, 0.12, { type: 'square', vol: 0.08, filter: 900 }); },
  paintDab() { noise(0.05, { vol: 0.03, freq: 500 + Math.random() * 400, q: 1.5 }); },
  van() { noise(1.6, { vol: 0.12, freq: 120, q: 1.5, slideTo: 260, attack: 0.2 }); tone(60, 1.5, { type: 'sawtooth', vol: 0.06, filter: 300, slide: 1.8 }); },
  honk() { tone(400, 0.25, { type: 'square', vol: 0.08, filter: 1500 }); tone(500, 0.25, { type: 'square', vol: 0.06, filter: 1500 }); },
};

// --- adaptive music: walking bass, brushes and vibraphone comping ---
const PROG = [[50, [62, 65, 69, 72]], [55, [62, 65, 67, 71]], [48, [60, 64, 67, 71]], [57, [61, 64, 67, 69]]]; // Dm7 G7 Cmaj7 A7
const PARTY = [[45, [57, 60, 64]], [41, [57, 60, 65]], [48, [55, 60, 64]], [43, [55, 59, 62]]];

function schedule() {
  if (!music.on || !ctx) return;
  const bpm = music.party ? 124 : 96 + music.tension * 36;
  const spb = 60 / bpm / 2; // eighth notes
  while (music.next < ctx.currentTime + 0.25) {
    const t = music.next - ctx.currentTime;
    const s = music.step % 16;
    const prog = music.party ? PARTY : PROG;
    const [root, chord] = prog[music.bar % prog.length];
    const swing = (s % 2 === 1 && !music.party) ? spb * 0.28 : 0;
    const tt = t + swing;
    if (music.party) {
      if (s % 4 === 0) { tone(55, 0.18, { vol: 0.5, slide: 0.4, bus: musicBus, t: tt }); }
      if (s % 4 === 2) noise(0.05, { vol: 0.12, freq: 8000, type: 'highpass', bus: musicBus, t: tt });
      if (s % 8 === 4) noise(0.12, { vol: 0.2, freq: 1800, q: 0.6, bus: musicBus, t: tt });
      if (s % 2 === 0) tone(NOTE(root + (s % 4 === 0 ? 0 : 12)), 0.12, { type: 'sawtooth', vol: 0.12, filter: 900, bus: musicBus, t: tt });
      if (s % 4 === 2) chord.forEach(n => tone(NOTE(n + 12), 0.1, { type: 'square', vol: 0.03, filter: 2500, bus: musicBus, t: tt }));
    } else {
      // walking bass on quarters
      if (s % 2 === 0) {
        const walk = [0, 3, 5, 7, 12, 10, 7, 5][(s / 2) % 8];
        tone(NOTE(root - 12 + walk), spb * 1.8, { type: 'triangle', vol: 0.32, filter: 700, bus: musicBus, t: tt });
      }
      // brushes
      noise(0.08, { vol: s % 4 === 2 ? 0.05 : 0.025, freq: 5000, type: 'highpass', bus: musicBus, t: tt });
      if (s % 8 === 6 && music.tension > 0.3) noise(0.06, { vol: 0.04, freq: 2000, q: 0.5, bus: musicBus, t: tt });
      // vibes comping
      if (s === 3 || s === 10 || (music.tension > 0.5 && s === 14)) {
        chord.forEach((n, i) => tone(NOTE(n), 0.5, { type: 'sine', vol: 0.05, bus: musicBus, t: tt + i * 0.01 }));
        chord.forEach((n) => tone(NOTE(n) * 4, 0.15, { type: 'sine', vol: 0.006, bus: musicBus, t: tt }));
      }
      // sneaky melody fragment
      if (music.bar % 4 === 1 && (s === 0 || s === 3 || s === 6)) tone(NOTE(chord[[0, 2, 3][s / 3 | 0]] + 12), 0.2, { type: 'triangle', vol: 0.05, filter: 3000, bus: musicBus, t: tt });
    }
    music.next += spb;
    music.step++;
    if (music.step % 16 === 0) music.bar++;
  }
}

export function startMusic() {
  init();
  if (!ctx || music.on) return;
  music.on = true;
  music.next = ctx.currentTime + 0.1;
  music.timer = setInterval(schedule, 60);
}
export function stopMusic() { music.on = false; clearInterval(music.timer); }
export function setTension(t) { music.tension = Math.max(0, Math.min(1, t)); }
export function setParty(p) { music.party = p; }
export function setMusicVolume(v) { if (musicBus) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.3); }
export function audioTime() { return ctx ? ctx.currentTime : 0; }
