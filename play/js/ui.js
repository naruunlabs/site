

export const C = {
  navy: '#0A1628', deep: '#050D18', box: '#0C2136', teal: '#14B8A6', lit: '#5EEAD4',
  lime: '#A3E635', blue: '#38BDF8', red: '#FB7185', amber: '#FB923C', miss: '#EF4444',
  ink: '#EAF4F1', muted: '#9FB3CB', line: 'rgba(255,255,255,.14)'
};

export const PCOL = { p1: C.blue, p2: C.red, cpu: C.red };
export const PNAME = { p1: 'PLAYER 1', p2: 'PLAYER 2', cpu: 'CPU' };
export const PSHORT = { p1: 'P1', p2: 'P2', cpu: 'CPU' };

export const W = 1280, H = 720;

export const CAM = { on: false, veil: 0.5 };
export function base(g) {
  g.fillStyle = CAM.on ? 'rgba(5,13,24,.25)' : C.deep;
  g.fillRect(0, 0, W, H);
}

export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;

export function font(px, w = 900, num = false) {
  return num ? `${w} ${px}px Archivo, sans-serif` : `${w} ${px}px "Noto Sans KR", sans-serif`;
}
function setFont(g, size, w, num) {
  g.font = font(size, w, num);
  try { g.fontStretch = num ? 'semi-condensed' : 'normal'; } catch (e) {}
}
export function measure(g, s, size, w = 900, num = false) {
  setFont(g, size, w, num);
  return g.measureText(String(s)).width;
}
export function txt(g, s, x, y, o = {}) {
  const { size = 18, w = 900, num = false, color = C.ink, align = 'left', base = 'alphabetic', ls = 0, alpha = 1 } = o;
  setFont(g, size, w, num);
  g.save();
  g.globalAlpha *= alpha;
  try { g.letterSpacing = ls + 'px'; } catch (e) {}
  g.fillStyle = color; g.textAlign = align; g.textBaseline = base;
  g.fillText(String(s), x, y);
  g.restore();
}

export function eb(g, s, x, y, align = 'left', color = C.lit) {
  txt(g, s, x, y, { size: 14, w: 800, num: true, color, align, ls: 3 });
}
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
export function glass(g, x, y, w, h, r = 14, fill = 'rgba(5,13,24,.82)', stroke = C.line) {
  rr(g, x, y, w, h, r);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke();
}
export function pill(g, s, cx, y, o = {}) {
  const { size = 18, color = C.muted } = o;
  const w = measure(g, s, size, 700) + 44;
  glass(g, cx - w / 2, y, w, size + 22, 999);
  txt(g, s, cx, y + (size + 22) / 2 + 1, { size, w: 700, color, align: 'center', base: 'middle' });
}

export function helpRow(g, items, y = 652, o = {}) {
  const { size = 18, gap = 28, tail = null } = o;
  let total = 0;
  const ws = items.map(([a, b]) => { const wa = measure(g, a, size, 700), wb = measure(g, b, size, 900); total += wa + wb; return [wa, wb]; });
  total += gap * (items.length - 1);
  const tw = tail ? measure(g, tail, size, 900) + gap * 1.5 : 0;
  const bw = total + tw + 56, x0 = 640 - bw / 2;
  glass(g, x0, y, bw, size + 26, 14);
  let x = x0 + 28;
  const cy = y + (size + 26) / 2 + 1;
  items.forEach(([a, b], i) => {
    txt(g, a, x, cy, { size, w: 700, color: C.muted, base: 'middle' });
    txt(g, b, x + ws[i][0], cy, { size, w: 900, base: 'middle' });
    x += ws[i][0] + ws[i][1] + gap;
  });
  if (tail) txt(g, tail, x0 + bw - 28, cy, { size, w: 900, color: C.lit, align: 'right', base: 'middle' });
}
export function tag(g, s, x, y, color, o = {}) {
  const { size = 20, align = 'left' } = o;
  const w = measure(g, s, size, 900) + 32, h = size + 18;
  const x0 = align === 'center' ? x - w / 2 : x;
  rr(g, x0, y, w, h, 999);
  g.fillStyle = 'rgba(5,13,24,.82)'; g.fill();
  g.strokeStyle = color; g.lineWidth = 2; g.stroke();
  txt(g, s, x0 + w / 2, y + h / 2 + 1, { size, color, align: 'center', base: 'middle' });
}
export function ring(g, cx, cy, r, p, color, w = 4) {
  g.save();
  g.lineCap = 'round';
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = w; g.stroke();
  if (p > 0) {
    g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p, 0, 1));
    g.strokeStyle = color; g.stroke();
  }
  g.restore();
}
export function bar(g, x, y, w, h, p, color, right = false) {
  rr(g, x, y, w, h, h / 2); g.fillStyle = 'rgba(255,255,255,.1)'; g.fill();
  const pw = w * clamp(p, 0, 1);
  if (pw > 0.5) { rr(g, right ? x + w - pw : x, y, pw, h, h / 2); g.fillStyle = color; g.fill(); }
}
export function heart(g, x, y, s, color, filled) {
  g.save(); g.translate(x, y); g.scale(s / 20, s / 20);
  g.beginPath();
  g.moveTo(10, 17); g.bezierCurveTo(10, 17, 1, 11, 1, 5.5);
  g.bezierCurveTo(1, 1, 7.5, -0.5, 10, 3); g.bezierCurveTo(12.5, -0.5, 19, 1, 19, 5.5);
  g.bezierCurveTo(19, 11, 10, 17, 10, 17); g.closePath();
  if (filled) { g.fillStyle = color; g.fill(); } else { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.stroke(); }
  g.restore();
}
export function bg(g, kind = 'flow') {
  g.save(); if (CAM.on) g.globalAlpha = CAM.veil;
  if (kind === 'flow') {
    const gr = g.createRadialGradient(640, 0, 0, 640, 0, 900);
    gr.addColorStop(0, '#123b3f'); gr.addColorStop(0.62, C.navy); gr.addColorStop(1, C.deep);
    g.fillStyle = gr;
  } else g.fillStyle = C.deep;
  g.fillRect(0, 0, W, H);
  g.restore();
  if (CAM.on) {
    const t = g.createLinearGradient(0, 0, 0, 220); t.addColorStop(0, 'rgba(5,13,24,.7)'); t.addColorStop(1, 'rgba(5,13,24,0)');
    g.fillStyle = t; g.fillRect(0, 0, W, 220);
    const b = g.createLinearGradient(0, H - 170, 0, H); b.addColorStop(0, 'rgba(5,13,24,0)'); b.addColorStop(1, 'rgba(5,13,24,.7)');
    g.fillStyle = b; g.fillRect(0, H - 170, W, 170);
  }
}

export function laneBg(g, L, tint = '#123b3f') {
  const gr = g.createRadialGradient(L.x + L.w / 2, L.y + L.h * 0.35, 10, L.x + L.w / 2, L.y + L.h * 0.35, L.w * 0.85);
  gr.addColorStop(0, tint); gr.addColorStop(0.6, C.navy); gr.addColorStop(1, C.deep);
  g.save(); if (CAM.on) g.globalAlpha = CAM.veil;
  g.fillStyle = gr; g.fillRect(L.x, L.y, L.w, L.h);
  g.restore();
}
export function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

const BONES = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
export function skeleton(g, P, color, o = {}) {
  if (!P) return;
  const { w = 6, alpha = 1, head = true, joints = true, flash = 0 } = o;
  const sh = mid(P[11], P[12]), hp = mid(P[23], P[24]);
  const T = Math.max(10, dist(sh, hp));
  const r = Math.max(7, T * 0.2);
  g.save();
  g.globalAlpha = alpha;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = flash > 0 ? '#fff' : color; g.lineWidth = w;
  g.beginPath();
  for (const [a, b] of BONES) { g.moveTo(P[a].x, P[a].y); g.lineTo(P[b].x, P[b].y); }
  if (head) { g.moveTo(sh.x, sh.y); g.lineTo(lerp(sh.x, P[0].x, 0.55), lerp(sh.y, P[0].y, 0.55)); }
  g.stroke();
  if (head) {
    g.beginPath(); g.arc(P[0].x, P[0].y, r, 0, Math.PI * 2);
    g.fillStyle = C.navy; g.fill(); g.lineWidth = w * 0.8; g.stroke();
  }
  if (joints) {
    g.fillStyle = '#fff';
    for (const i of [11, 12, 13, 14, 23, 24, 25, 26]) { g.beginPath(); g.arc(P[i].x, P[i].y, Math.max(3, w * 1.05), 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
}

export const HUD_B = 96;
export function hudBar(g, o) {
  const { label, timer, slots, scores = {}, labelColor = C.lit } = o;
  glass(g, 24, 20, 1232, 76, 14);
  eb(g, label, 640, 46, 'center', labelColor);
  txt(g, timer, 640, 86, { size: 38, w: 800, num: true, align: 'center' });
  const left = slots[0], right = slots[1];
  if (left) {
    txt(g, PSHORT[left], 48, 58, { size: 20, w: 800, num: true, color: PCOL[left], base: 'middle' });
    txt(g, scores[left] ?? '', 48 + measure(g, PSHORT[left], 20, 800, true) + 18, 60, { size: 44, w: 800, num: true, base: 'middle' });
  }
  if (right) {
    const pw = measure(g, PSHORT[right], 20, 800, true);
    txt(g, PSHORT[right], 1232, 58, { size: 20, w: 800, num: true, color: PCOL[right], align: 'right', base: 'middle' });
    txt(g, scores[right] ?? '', 1232 - pw - 18, 60, { size: 44, w: 800, num: true, align: 'right', base: 'middle' });
  }
}

export class Pops {
  constructor() { this.a = []; }
  add(text, x, y, color = C.lit, size = 34) { this.a.push({ text, x, y, color, size, t: 0 }); }
  update(dt) { for (const p of this.a) p.t += dt; this.a = this.a.filter(p => p.t < 0.9); }
  draw(g) {
    for (const p of this.a) {
      const k = p.t < 0.15 ? 1 + 0.15 * Math.sin(Math.PI * p.t / 0.15) : 1;
      txt(g, p.text, p.x, p.y - p.t * 50, { size: Math.round(p.size * k), w: 900, num: /^[A-Z0-9+\-\s!.]+$/.test(p.text), color: p.color, align: 'center', alpha: 1 - p.t / 0.9 });
    }
  }
}

export class Shards {
  constructor() { this.a = []; }
  burst(x, y, color, n = 10, sp = 380) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.8);
      this.a.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12, s: 8 + Math.random() * 12, t: 0, color });
    }
  }
  update(dt) {
    for (const p of this.a) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.r += p.vr * dt; }
    this.a = this.a.filter(p => p.t < 0.8);
  }
  draw(g) {
    for (const p of this.a) {
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = 1 - p.t / 0.8;
      g.strokeStyle = p.color; g.lineWidth = 2.5; g.strokeRect(-p.s / 2, -p.s / 5, p.s, p.s / 2.5);
      g.restore();
    }
  }
}

export class FX {
  constructor() { this.sh = {}; this.gl = []; this.ed = []; }
  shake(key, amp = 6, dur = 0.25) { this.sh[key] = { amp: Math.min(6, amp), dur, t: 0 }; }
  off(key) {
    const s = this.sh[key];
    if (!s) return { x: 0, y: 0 };
    const a = s.amp * (1 - s.t / s.dur);
    return { x: (Math.random() * 2 - 1) * a, y: (Math.random() * 2 - 1) * a };
  }
  glow(x, y, r, color, dur = 0.15) { this.gl.push({ x, y, r, color, dur, t: 0 }); }
  edge(L, color, dur = 0.3) { this.ed.push({ L, color, dur, t: 0 }); }
  update(dt) {
    for (const k of Object.keys(this.sh)) { const s = this.sh[k]; s.t += dt; if (s.t >= s.dur) delete this.sh[k]; }
    for (const e of this.gl) e.t += dt;
    for (const e of this.ed) e.t += dt;
    this.gl = this.gl.filter(e => e.t < e.dur);
    this.ed = this.ed.filter(e => e.t < e.dur);
  }
  drawGlow(g) {
    for (const e of this.gl) {
      const gr = g.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r);
      gr.addColorStop(0, e.color); gr.addColorStop(1, e.color + '00');
      g.save(); g.globalAlpha = 0.35 * (1 - e.t / e.dur);
      g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y, e.r, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }
  drawEdges(g) {
    for (const e of this.ed) {
      g.save(); g.globalAlpha = 1 - e.t / e.dur;
      g.strokeStyle = e.color; g.lineWidth = 4;
      g.strokeRect(e.L.x + 2, e.L.y + 2, e.L.w - 4, e.L.h - 4);
      g.restore();
    }
  }
}
