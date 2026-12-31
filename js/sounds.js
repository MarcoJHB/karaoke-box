// Buzzer sounds, all made on the spot. Each one gets (audio context, output, start time).
function tone(c, out, t, { type = 'sine', from, to = from, for: d, vol = 0.4, attack = 0.005 }) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, d * 0.6));
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + d + 0.02);
}
function ring(c, out, t, freq, d, vol) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + d);
}
function noise(c, out, t, { from, to = from, for: d, vol = 0.5, q = 1, type = 'bandpass' }) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * d), c.sampleRate);
  const x = b.getChannelData(0);
  for (let i = 0; i < x.length; i += 1) x[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  const f = c.createBiquadFilter();
  const g = c.createGain();
  s.buffer = b; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f).connect(g).connect(out);
  s.start(t);
}

export const SOUNDS = [
  { id: 'gameshow', name: 'Game show buzzer', play(c, o, t) { for (const f of [110, 116.5, 220]) tone(c, o, t, { type: 'sawtooth', from: f, for: 0.75, vol: 0.2 }); } },
  { id: 'scratch', name: 'Record scratch', play(c, out, t) { const o = c.createGain(); o.gain.value = 2.4; o.connect(out); noise(c, o, t, { from: 700, to: 3600, for: 0.13, vol: 1, q: 3 }); noise(c, o, t + 0.13, { from: 3800, to: 500, for: 0.2, vol: 1, q: 3 }); noise(c, o, t + 0.34, { from: 900, to: 2600, for: 0.1, vol: 0.8, q: 3 }); } },
  { id: 'airhorn', name: 'Air horn', play(c, o, t) { for (const [s, d] of [[0, 0.14], [0.18, 0.14], [0.36, 0.6]]) for (const f of [415, 523, 622]) tone(c, o, t + s, { type: 'sawtooth', from: f * 0.94, to: f, for: d, vol: 0.15 }); } },
  { id: 'bell', name: 'Reception bell', play(c, o, t) { ring(c, o, t, 1760, 1.2, 0.4); ring(c, o, t, 4435, 0.7, 0.18); ring(c, o, t, 7100, 0.3, 0.08); } },
  { id: 'duck', name: 'Duck', play(c, o, t) {
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 2.5; f.connect(o);
    for (const s of [0, 0.22]) { tone(c, f, t + s, { type: 'sawtooth', from: 330, to: 210, for: 0.17, vol: 0.95 }); tone(c, f, t + s, { type: 'square', from: 336, to: 214, for: 0.17, vol: 0.5 }); }
  } },
  { id: 'laser', name: 'Laser', play(c, o, t) { tone(c, o, t, { type: 'square', from: 2200, to: 110, for: 0.35, vol: 0.25 }); tone(c, o, t + 0.12, { type: 'square', from: 1800, to: 90, for: 0.35, vol: 0.2 }); } },
  { id: 'boing', name: 'Boing', play(c, o, t) { let f = 170; for (let i = 0; i < 6; i += 1) { tone(c, o, t + i * 0.09, { type: 'triangle', from: f, to: f * 2.1, for: 0.09, vol: 0.55 * 0.8 ** i }); f *= 1.09; } } },
  { id: 'arcade', name: 'Arcade', play(c, o, t) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(c, o, t + i * 0.055, { type: 'square', from: f, for: i === 4 ? 0.3 : 0.06, vol: 0.2 })); } },
  { id: 'drums', name: 'Ba dum tss', play(c, o, t) { for (const [s, f] of [[0, 200], [0.16, 130]]) { tone(c, o, t + s, { from: f, to: f * 0.5, for: 0.16, vol: 0.8 }); noise(c, o, t + s, { from: 1800, for: 0.09, vol: 0.4 }); } noise(c, o, t + 0.42, { from: 7000, for: 0.8, vol: 0.6, type: 'highpass', q: 0.5 }); } },
];

// A clock tick for the last seconds. The final one is higher.
const TICK = { id: 'tick', play(c, o, t) { tone(c, o, t, { type: 'square', from: 1150, for: 0.05, vol: 0.5 }); noise(c, o, t, { from: 3200, for: 0.04, vol: 0.6 }); } };
const LAST = { id: 'last', play(c, o, t) { tone(c, o, t, { type: 'square', from: 1720, for: 0.09, vol: 0.5 }); noise(c, o, t, { from: 4200, for: 0.05, vol: 0.6 }); } };

let ctx;
export function playSound(id, volume = 100) {
  try {
    ctx ||= new AudioContext();
    ctx.resume?.();
    const out = ctx.createGain();
    out.gain.value = Math.max(0.05, volume / 100) * 0.8;
    out.connect(ctx.destination);
    ([...SOUNDS, TICK, LAST].find((s) => s.id === id) || SOUNDS[0]).play(ctx, out, ctx.currentTime + 0.01);
    setTimeout(() => out.disconnect(), 2500);
  } catch { /* silent is fine */ }
}
