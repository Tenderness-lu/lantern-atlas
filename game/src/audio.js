// All sound is synthesised with WebAudio — no audio files, no
// network. A soft two-oscillator pad under everything, short
// plucked notes for pickups, a wooden knock for walls.

let ctx = null;
let master = null;
let muted = false;
let padNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startPad();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export function isMuted() { return muted; }

function startPad() {
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  const a = ctx.createOscillator(); a.type = 'triangle'; a.frequency.value = 110;
  const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = 164.8;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 140;
  lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
  a.connect(filter); b.connect(filter); filter.connect(gain); gain.connect(master);
  a.start(); b.start(); lfo.start();
  padNodes = { a, b, lfo };
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, freq) {
  if (!ctx || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start();
}

export const sfx = {
  step() { noiseBurst(0.05, 0.05, 700 + Math.random() * 300); },
  bump() { tone(96, 0.09, 'triangle', 0.14, 64); noiseBurst(0.04, 0.06, 320); },
  shard(n) { tone(660 * Math.pow(1.122, n % 8), 0.22, 'sine', 0.15); tone(1320 * Math.pow(1.122, n % 8), 0.16, 'sine', 0.06); },
  flask() { tone(420, 0.18, 'sine', 0.13, 720); },
  key() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.24, 'triangle', 0.14, null, i * 0.07)); },
  door() { tone(180, 0.4, 'sawtooth', 0.05, 90); noiseBurst(0.3, 0.08, 240); tone(523, 0.3, 'triangle', 0.1, null, 0.18); },
  pad() { tone(300, 0.45, 'sine', 0.14, 1200); tone(1200, 0.3, 'sine', 0.07, 500, 0.12); },
  compass() { [1046, 1318].forEach((f, i) => tone(f, 0.2, 'sine', 0.12, null, i * 0.08)); },
  hint() { tone(784, 0.3, 'sine', 0.1); tone(988, 0.34, 'sine', 0.1, null, 0.1); },
  gloom() { tone(220, 0.55, 'sawtooth', 0.1, 55); noiseBurst(0.4, 0.1, 180); },
  locked() { tone(196, 0.14, 'square', 0.06); tone(196, 0.14, 'square', 0.06, null, 0.16); },
  complete() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.15, null, i * 0.11)); },
  victory() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.65, 'triangle', 0.16, null, i * 0.14)); },
  click() { tone(740, 0.07, 'triangle', 0.08); },
};
