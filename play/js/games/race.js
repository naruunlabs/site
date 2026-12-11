

import { C, CAM, base, PCOL, PSHORT, glass, txt, eb, tag, pill, skeleton, bar, rr, clamp, FX } from '../ui.js';

const LEN = 150, HURDLES = [18, 36, 54, 72, 90, 108, 126, 144], MAXT = 80, F = 6;
const SPEED_PER_STEP = 2.4, VMAX = 9;
const ANCHOR_T = 72;

export default {
  id: 'race', en: 'OBSTACLE RUN', name: '장애물 달리기', how: '제자리 달리기 + 장애물 뛰어넘기', tint: '#183A68',
  hint: '제자리에서 달리면 앞으로 · 장애물이 오면 뛰어넘기 (한 발·두 발 다 OK)',
  lowerBetter: true,
  create(env) {
    const S = {};
    for (const s of env.slots) S[s] = { d: 0, v: 0, hi: 0, cleared: 0, hits: 0, finish: null, slowT: 0, msg: null, msgT: 0 };
    let el = 0;
    const self = { done: false }, fx = new FX();
    const say = (st, text, color) => { st.msg = { text, color }; st.msgT = 0.9; };

    self.update = (dt) => {
      el += dt; fx.update(dt);
      for (const s of env.slots) {
        const st = S[s];
        st.msgT = Math.max(0, st.msgT - dt);
        if (st.finish != null) continue;
        const pl = env.pl(s);
        const cad = pl.present ? (pl.f.cadence || 0) : 0;
        const target = Math.min(VMAX, cad * SPEED_PER_STEP);
        const acc = target > st.v ? 5 : 3.5;
        st.v += clamp(target - st.v, -acc * dt, acc * dt);
        let v = st.v;
        if (st.slowT > 0) { st.slowT -= dt; v *= 0.35; }
        st.d += v * dt;
        const h = HURDLES[st.hi];
        if (h !== undefined) {
          const dist = h - st.d, win = Math.max(2.2, v * 0.45);
          const jumped = env.events(s).some(e => e.type === 'jump' || e.type === 'knee');
          if (jumped && dist < win && dist > -0.8) { st.cleared++; st.hi++; say(st, 'CLEAR', C.lime); fx.edge(env.lane(s), C.lime); env.snd.ok(); }
          else if (dist <= -0.8) { st.hits++; st.hi++; st.slowT = 1.2; say(st, '걸림!', C.miss); fx.shake(s); fx.edge(env.lane(s), C.miss); env.snd.bad(); }
        }
        if (st.d >= LEN) { st.d = LEN; st.finish = el; say(st, 'FINISH', C.lit); env.snd.go(); }
      }
      if (env.slots.every(s => S[s].finish != null) || el >= MAXT) self.done = true;
    };

    self.draw = (g) => {
      base(g);
      for (const s of env.slots) {
        const L0 = env.lane(s), st = S[s];
        const L = { x: L0.x, y: 104, w: L0.w, h: 616 };
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        const gr = g.createRadialGradient(L.x + L.w / 2, L.y + 60, 10, L.x + L.w / 2, L.y + 60, L.w);
        gr.addColorStop(0, this.tint); gr.addColorStop(0.55, C.navy); gr.addColorStop(1, C.deep);
        g.save(); if (CAM.on) g.globalAlpha = CAM.veil; g.fillStyle = gr; g.fillRect(L.x, L.y, L.w, L.h); g.restore();
        const o = fx.off(s); g.translate(o.x, o.y);
        const cx = L.x + L.w / 2, hy = L.y + 46, yb = L.y + L.h - 24, near = L.w * 0.34;
        const proj = z => { const k = F / (z + F); return { y: hy + (yb - hy) * k, hw: 14 + (near - 14) * k, k }; };

        const top = proj(400), bot = proj(0);
        g.beginPath(); g.moveTo(cx - top.hw, top.y); g.lineTo(cx + top.hw, top.y); g.lineTo(cx + bot.hw * 1.2, L.y + L.h); g.lineTo(cx - bot.hw * 1.2, L.y + L.h); g.closePath();
        const tg = g.createLinearGradient(0, hy, 0, L.y + L.h);
        tg.addColorStop(0, 'rgba(94,234,212,.02)'); tg.addColorStop(1, 'rgba(94,234,212,.13)');
        g.fillStyle = tg; g.fill();
        g.strokeStyle = 'rgba(94,234,212,.55)'; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(cx - top.hw, top.y); g.lineTo(cx - bot.hw * 1.2, L.y + L.h); g.moveTo(cx + top.hw, top.y); g.lineTo(cx + bot.hw * 1.2, L.y + L.h); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; g.beginPath();
        for (let n = 0; n < 16; n++) { const z = n * 4 - (st.d % 4); if (z < 0.1) continue; const p = proj(z); g.moveTo(cx - p.hw, p.y); g.lineTo(cx + p.hw, p.y); }
        g.stroke();

        const fz = LEN - st.d;
        if (fz > 0 && fz < 80) {
          const p = proj(fz);
          g.fillStyle = 'rgba(94,234,212,.5)'; g.fillRect(cx - p.hw, p.y - 2 * p.k, p.hw * 2, Math.max(1.5, 5 * p.k));
          txt(g, 'FINISH', cx, p.y - 14 * p.k - 4, { size: Math.max(14, 36 * p.k), w: 800, num: true, color: C.lit, align: 'center', ls: 2 });
        }

        for (let i = HURDLES.length - 1; i >= st.hi; i--) {
          const z = HURDLES[i] - st.d;
          if (z <= 0 || z > 70) continue;
          const p = proj(z), hw = p.hw * 0.78, hh = 110 * p.k;
          const isNext = i === st.hi;
          g.save();
          g.strokeStyle = isNext ? C.lime : 'rgba(163,230,53,.55)';
          g.lineWidth = Math.max(2.5, 8 * p.k); g.lineCap = 'round';
          g.beginPath(); g.moveTo(cx - hw, p.y); g.lineTo(cx - hw, p.y - hh); g.moveTo(cx + hw, p.y); g.lineTo(cx + hw, p.y - hh); g.moveTo(cx - hw - 4 * p.k, p.y - hh); g.lineTo(cx + hw + 4 * p.k, p.y - hh); g.stroke();
          if (isNext && z < 8) { g.globalAlpha = 0.18; g.lineWidth = 20 * p.k; g.beginPath(); g.moveTo(cx - hw, p.y - hh); g.lineTo(cx + hw, p.y - hh); g.stroke(); }
          g.restore();
        }

        const m = env.present(s) ? env.map(s, { anchor: { x: cx, y: yb - 1.75 * ANCHOR_T, torso: ANCHOR_T } }) : null;
        if (m) {
          g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(cx, yb + 6, 60, 9, 0, 0, Math.PI * 2); g.fill();
          skeleton(g, m.P, PCOL[s]);
        } else txt(g, '발판 위로 돌아와 주세요', cx, L.y + L.h / 2, { size: 28, color: C.muted, align: 'center' });
        g.restore();
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();

        glass(g, L.x + 20, L.y + 16, 330, 80, 14);
        txt(g, PSHORT[s], L.x + 40, L.y + 57, { size: 20, w: 800, num: true, color: PCOL[s], base: 'middle' });
        txt(g, '걸음 / 초', L.x + 92, L.y + 42, { size: 14, w: 700, color: C.muted, base: 'middle' });
        const cad = env.pl(s).present ? (env.pl(s).f.cadence || 0) : 0;
        bar(g, L.x + 92, L.y + 60, 150, 8, cad / 4.5, PCOL[s]);
        txt(g, cad.toFixed(1), L.x + 330, L.y + 58, { size: 32, w: 800, num: true, align: 'right', base: 'middle' });
        const h = HURDLES[st.hi];
        txt(g, st.finish != null ? 'DONE' : h !== undefined ? 'NEXT' : 'FINISH', L.x + L.w - 24, L.y + 40, { size: 14, w: 800, num: true, color: C.muted, align: 'right', ls: 1.5 });
        txt(g, st.finish != null ? st.finish.toFixed(1) + 's' : Math.max(0, Math.ceil((h ?? LEN) - st.d)) + 'm', L.x + L.w - 24, L.y + 76, { size: 32, w: 800, num: true, align: 'right' });
        if (h !== undefined && st.finish == null) {
          const dist = h - st.d, win = Math.max(2.2, st.v * 0.45);
          if (dist < win * 2.4 && dist > -0.8 && st.msgT <= 0) tag(g, '점프 준비!', cx, L.y + 220, C.lime, { size: 24, align: 'center' });
        }
        if (st.msgT > 0 && st.msg) txt(g, st.msg.text, cx, L.y + 210, { size: 64, w: 900, num: st.msg.text !== '걸림!', color: st.msg.color, align: 'center', alpha: Math.min(1, st.msgT * 2) });
        if (st.slowT > 0) txt(g, '잠깐 느려짐', cx, L.y + 250, { size: 22, w: 700, color: C.miss, align: 'center' });
        if (st.finish != null) {
          g.fillStyle = 'rgba(5,13,24,.6)'; g.fillRect(L.x, L.y, L.w, L.h);
          eb(g, 'FINISH', cx, L.y + 240, 'center');
          txt(g, st.finish.toFixed(1) + 's', cx, L.y + 330, { size: 96, w: 800, num: true, align: 'center' });
        }
        g.restore();
      }
      if (env.slots.length === 2) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(639, 104, 2, 616); }
      fx.drawEdges(g);

      glass(g, 24, 20, 1232, 76, 14);
      eb(g, 'OBSTACLE RUN', 48, 48);
      txt(g, '장애물 달리기', 48, 80, { size: 20 });
      txt(g, 'START', 230, 59, { size: 14, w: 800, num: true, color: C.muted, base: 'middle' });
      txt(g, 'FINISH', 1090, 59, { size: 14, w: 800, num: true, color: C.lit, base: 'middle', align: 'right' });
      const tx0 = 292, tx1 = 1020;
      rr(g, tx0, 56, tx1 - tx0, 6, 3); g.fillStyle = 'rgba(255,255,255,.14)'; g.fill();
      for (const s of env.slots) {
        const x = tx0 + (tx1 - tx0) * (S[s].d / LEN);
        g.beginPath(); g.arc(x, 59, 10, 0, Math.PI * 2); g.fillStyle = PCOL[s]; g.fill();
      }
      txt(g, el.toFixed(1), 1232, 59, { size: 38, w: 800, num: true, align: 'right', base: 'middle' });
      pill(g, '제자리 달리기 = 앞으로 · 장애물이 오면 뛰어넘기 · 무릎 크게 올려도 통과', 640, 660);
    };

    self.result = () => {
      const cards = {}, record = {};
      for (const s of env.slots) {
        const st = S[s], fin = st.finish != null;
        cards[s] = {
          big: fin ? st.finish.toFixed(1) : String(Math.floor(st.d)), unit: fin ? '초' : 'm',
          stars: fin ? (st.hits <= 1 ? 3 : st.hits <= 3 ? 2 : 1) : (st.d > LEN / 2 ? 1 : 0),
          rows: [['장애물 통과', st.cleared + ' / ' + HURDLES.length], ['걸린 횟수', st.hits]]
        };
        if (fin) record[s] = { score: +st.finish.toFixed(1), text: st.finish.toFixed(1) + 's' };
      }
      let winner = null;
      if (env.slots.length === 2) {
        const [a, b] = env.slots, A = S[a], B = S[b];
        if (A.finish != null && B.finish != null) winner = A.finish === B.finish ? null : (A.finish < B.finish ? a : b);
        else if (A.finish != null) winner = a; else if (B.finish != null) winner = b;
        else if (A.d !== B.d) winner = A.d > B.d ? a : b;
      }
      return { winner, title: env.slots.length === 2 ? '무승부' : '레이스 끝!', cards, record };
    };
    return self;
  }
};
