// Small Web Audio sounds, synthesised (no audio files). Silent until the first click unlocks audio.
let ctx = null;
const unlock = () => { try { ctx = ctx || new AudioContext(); ctx.resume(); } catch (e) { ctx = null; } };
addEventListener('pointerdown', unlock, { capture: true });
addEventListener('keydown', unlock, { capture: true });

function noiseBuffer(sec) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * sec), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export function drumroll(ms = 900) {
  if (!ctx) return;
  const t0 = ctx.currentTime, end = t0 + ms / 1000, buf = noiseBuffer(0.05);
  for (let t = t0, i = 0; t < end; t += 0.045, i++) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 180 + (i % 2) * 40; f.Q.value = 0.8;
    const v = 0.15 + 0.35 * ((t - t0) / (end - t0));
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f).connect(g).connect(ctx.destination); s.start(t);
  }
}

export function ting(delayMs = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delayMs / 1000;
  [1318.5, 1975.5, 2637].forEach((hz, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 / (i + 1), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 1.7);
  });
}
