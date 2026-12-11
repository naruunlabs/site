

let ac = null;
export function unlock() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
  if (ac.state === 'suspended') ac.resume();
}
const VOL = 2.2;
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (!ac) return;
  vol = Math.min(0.5, vol * VOL);
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  gn.gain.setValueAtTime(0.0001, t0);
  gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(gn); gn.connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
export const snd = {
  tick: () => tone(880, 0.05, 'sine', 0.06),
  count: () => tone(660, 0.12, 'sine', 0.14),
  go: () => { tone(880, 0.1, 'square', 0.08); tone(1320, 0.18, 'sine', 0.12, 0, 0.08); },
  pick: () => { tone(740, 0.08, 'sine', 0.1); tone(1110, 0.12, 'sine', 0.1, 0, 0.07); },
  hit: () => { tone(220, 0.08, 'square', 0.08, -120); tone(900, 0.07, 'triangle', 0.1, 300); },
  big: () => { tone(160, 0.14, 'sawtooth', 0.08, -80); tone(1200, 0.12, 'triangle', 0.1, 400, 0.04); },
  select: () => { tone(523, 0.09, 'triangle', 0.12); tone(784, 0.09, 'triangle', 0.12, 0, 0.08); tone(1046, 0.2, 'triangle', 0.13, 0, 0.16); },
  ok: () => { tone(660, 0.08, 'sine', 0.1); tone(990, 0.14, 'sine', 0.1, 0, 0.07); },
  bad: () => tone(200, 0.22, 'sawtooth', 0.07, -60),
  coin: () => { tone(1320, 0.06, 'square', 0.06); tone(1760, 0.12, 'sine', 0.08, 0, 0.05); },
  win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.1, 0, i * 0.11)); }
};
