

import { C, base, PCOL, txt, pill, skeleton, hudBar, laneBg, fmtTime, glass, clamp, Pops, Shards, FX } from '../ui.js';
import { CAM_W, CAM_H } from '../pose.js';

const DUR = 30;
const CFG = { radius: 0.70, size: 0.70, lifeMs: 2700 };
const HIT_R = 0.10 * CAM_W * CFG.radius;
const ZONES = { solo: [0.15, 0.85], first: [0.08, 0.42], second: [0.58, 0.92] };
const TOP = [0.42, 0.82];

const MATS = {
  brick: { name: '벽돌', bits: ['#B5523B', '#8E3B29', '#D9775C', '#F3C6B4'] },
  board: { name: '송판', bits: ['#E2B877', '#C48F4A', '#F5DDB0', '#8A5A26'] },
  tile:  { name: '기와', bits: ['#4B5563', '#6B7280', '#1F2937', '#9CA3AF'] },
  ice:   { name: '얼음', bits: ['#BAE6FD', '#E0F2FE', '#7DD3FC', '#FFFFFF'] },
  gold:  { name: '황금 벽돌', bits: ['#FACC15', '#FDE68A', '#CA8A04', '#FFFFFF'] }
};
const MAT_IDS = (() => {
  const q = new URLSearchParams(location.search).get('mat');
  const ids = q ? q.split(',').filter(k => MATS[k]) : [];
  return ids.length ? ids : ['board'];
})();

function footPoint(P, ids) {
  let x = 0, y = 0, n = 0;
  for (const i of ids) { const p = P[i]; if (p) { x += p.x; y += p.y; n++; } }
  return n ? { x: x / n, y: y / n } : null;
}
function kickFoot(P) {
  const L = footPoint(P, [27, 29, 31]), R = footPoint(P, [28, 30, 32]);
  if (!L) return R; if (!R) return L;
  return L.y < R.y ? L : R;
}

export default {
  id: 'break', en: 'BREAK', name: '격파', how: '나타나는 송판을 발로 차서 격파', tint: '#145055',
  hint: '송판 1장 = 1점 · 2.7초 안에 차기 · 30초',
  create(env) {
    const S = {};
    const zoneOf = s => env.solo ? ZONES.solo : (s === env.slots[0] ? ZONES.first : ZONES.second);
    for (const s of env.slots) S[s] = { score: 0, combo: 0, best: 0, missed: 0, targets: [], flash: 0 };
    const pops = new Pops(), shards = new Shards(), fx = new FX();
    let time = DUR;
    const self = { done: false };

    const toScr = (s) => {
      const L = env.lane(s), [x0, x1] = env.region(s), k = L.h / CAM_H, cx = (x0 + x1) / 2;
      return { x: x => L.x + L.w / 2 + (x - cx) * k, y: y => L.y + y * k, k };
    };

    function spawn(s) {
      const [a, b] = zoneOf(s);
      S[s].targets.push({ x: CAM_W * (a + Math.random() * (b - a)), y: CAM_H * (TOP[0] + Math.random() * (TOP[1] - TOP[0])), age: 0, at: null, near: 9, ph: Math.random() * 6, mat: MAT_IDS[Math.floor(Math.random() * MAT_IDS.length)] });
    }
    for (const s of env.slots) { spawn(s); spawn(s); }

    function hit(s, i) {
      const st = S[s], tg = st.targets[i], M = toScr(s);
      st.targets.splice(i, 1);
      env.log?.({ s, k: 'hit', sec: (performance.now() - tg.at) / 1000, x: tg.x / CAM_W, y: tg.y / CAM_H });
      st.score++; st.combo++; st.best = Math.max(st.best, st.combo);
      const X = M.x(tg.x), Y = M.y(tg.y);

      shards.burst(X, Y, MATS[tg.mat].bits, 28, 560, 1.4);
      fx.wave(X, Y, 170, '#FFFFFF', 0.45, 14);
      fx.wave(X, Y, 120, C.lit, 0.35, 8);
      fx.glow(X, Y, 170, C.lit);
      fx.shake(s, 9, 0.28);
      const five = st.combo > 0 && st.combo % 5 === 0;
      pops.add(five ? st.combo + ' COMBO!' : '+1', X, Y - 60, five ? C.lime : C.lit, five ? 58 : 64);
      if (five) { fx.edge(env.lane(s), C.lime); env.snd.big(); } else env.snd.hit();
      st.flash = 0.2;
      spawn(s);
    }

    self.update = (dt) => {
      time -= dt; pops.update(dt); shards.update(dt); fx.update(dt);
      for (const s of env.slots) {
        const st = S[s];
        st.flash = Math.max(0, st.flash - dt);
        for (let i = st.targets.length - 1; i >= 0; i--) {
          const tg = st.targets[i];
          tg.age += dt; tg.at ??= performance.now() - dt * 1000;
          if (tg.age * 1000 > CFG.lifeMs) {
            st.targets.splice(i, 1); st.combo = 0; st.missed++;
            env.log?.({ s, k: 'miss', sec: (performance.now() - tg.at) / 1000, near: tg.near, x: tg.x / CAM_W, y: tg.y / CAM_H });
            const M = toScr(s); pops.add('놓침', M.x(tg.x), M.y(tg.y), C.miss, 34); fx.wave(M.x(tg.x), M.y(tg.y), 80, C.miss, 0.35, 6);
            spawn(s);
          }
        }
        if (!env.present(s)) continue;
        const pl = env.pl(s); if (!pl.P) continue;
        const f = kickFoot(pl.P); if (!f) continue;
        for (let i = st.targets.length - 1; i >= 0; i--) {
          const tg = st.targets[i];
          const d = Math.hypot(f.x - tg.x, f.y - tg.y) / HIT_R;
          tg.near = Math.min(tg.near, d);
          if (d < 1) hit(s, i);
        }
      }
      if (time <= 0) { time = 0; self.done = true; }
    };

    function drawMat(g, mat, w, h, t) {
      g.shadowColor = '#000'; g.shadowBlur = 14; g.shadowOffsetY = 6;
      if (mat === 'board') {
        const lg = g.createLinearGradient(0, -h / 2, 0, h / 2); lg.addColorStop(0, '#F1CF94'); lg.addColorStop(1, '#C8964F');
        g.fillStyle = lg; g.fillRect(-w / 2, -h / 2, w, h); g.shadowBlur = 0; g.shadowOffsetY = 0;
        g.strokeStyle = 'rgba(122,74,30,.55)'; g.lineWidth = 1.6;
        for (let i = 1; i < 5; i++) { const y = -h / 2 + i * h / 5; g.beginPath(); g.moveTo(-w / 2, y); g.bezierCurveTo(-w / 6, y - 4, w / 6, y + 4, w / 2, y - 1); g.stroke(); }
        g.beginPath(); g.ellipse(w * 0.2, h * 0.08, 7, 4, 0, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = 'rgba(255,245,225,.85)'; g.lineWidth = 2.5; g.strokeRect(-w / 2, -h / 2, w, h);
      } else if (mat === 'tile') {
        for (let i = 0; i < 3; i++) {
          const y = -h / 2 + i * h * 0.3, hh = h * 0.42;
          g.beginPath(); g.moveTo(-w / 2, y + hh); g.lineTo(-w / 2, y + hh * 0.35); g.quadraticCurveTo(0, y - hh * 0.35, w / 2, y + hh * 0.35); g.lineTo(w / 2, y + hh); g.quadraticCurveTo(0, y + hh * 0.3, -w / 2, y + hh); g.closePath();
          g.fillStyle = ['#6B7280', '#4B5563', '#374151'][i]; g.fill(); if (i === 0) { g.shadowBlur = 0; g.shadowOffsetY = 0; }
          g.strokeStyle = 'rgba(229,231,235,.8)'; g.lineWidth = 2; g.stroke();
        }
      } else if (mat === 'ice') {
        g.fillStyle = 'rgba(186,230,253,.78)'; g.fillRect(-w / 2, -h / 2, w, h); g.shadowBlur = 0; g.shadowOffsetY = 0;
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(-w / 2 + 8, -h / 2 + 6); g.lineTo(-w / 2 + 30, -h / 2 + 6); g.lineTo(-w / 2 + 8, h / 2 - 10); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w * 0.05, -h / 2); g.lineTo(w * 0.15, -h * 0.05); g.lineTo(w * 0.32, h * 0.12); g.stroke();
        g.strokeStyle = '#E0F2FE'; g.lineWidth = 3; g.strokeRect(-w / 2, -h / 2, w, h);
      } else if (mat === 'gold') {
        const lg = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); lg.addColorStop(0, '#FDE68A'); lg.addColorStop(0.5, '#FACC15'); lg.addColorStop(1, '#B45309');
        g.fillStyle = lg; g.fillRect(-w / 2, -h / 2, w, h); g.shadowBlur = 0; g.shadowOffsetY = 0;
        const sx = ((t * 1.4) % 2 - 0.5) * w * 1.4;
        g.save(); g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip();
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(sx - 10, -h / 2); g.lineTo(sx + 8, -h / 2); g.lineTo(sx - 12, h / 2); g.lineTo(sx - 30, h / 2); g.closePath(); g.fill(); g.restore();
        g.strokeStyle = '#FFF7D6'; g.lineWidth = 3; g.strokeRect(-w / 2, -h / 2, w, h);
      } else {
        g.fillStyle = '#B5523B'; g.fillRect(-w / 2, -h / 2, w, h);
        g.shadowBlur = 0; g.shadowOffsetY = 0;
        g.strokeStyle = 'rgba(255,230,210,.55)'; g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0);
        g.moveTo(0, -h / 2); g.lineTo(0, 0);
        g.moveTo(-w / 4, 0); g.lineTo(-w / 4, h / 2); g.moveTo(w / 4, 0); g.lineTo(w / 4, h / 2);
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2.5; g.strokeRect(-w / 2, -h / 2, w, h);
      }
    }
    function drawBrick(g, X, Y, k, tg) {
      const w = 110 * k, h = 58 * k;
      const life = 1 - tg.age * 1000 / CFG.lifeMs;
      const bob = Math.sin(tg.ph + tg.age * 4.3) * 5 * k;
      const pop = Math.min(1, tg.age / 0.18);
      g.save();
      g.translate(X, Y + bob); g.scale(0.5 + 0.5 * pop, 0.5 + 0.5 * pop);

      const R = HIT_R * k * 0.86;
      g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(5,13,24,.72)'; g.lineWidth = 20 * k; g.stroke();
      g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, life));
      g.strokeStyle = life < 0.3 ? C.miss : C.lit; g.lineWidth = 14 * k; g.stroke();
      drawMat(g, tg.mat, w, h, tg.age + tg.ph);
      g.restore();
    }

    self.draw = (g) => {
      base(g);
      for (const s of env.slots) {
        const L = env.lane(s), st = S[s], M = toScr(s);
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        laneBg(g, L, this.tint);
        const o = fx.off(s); g.translate(o.x, o.y);
        const m = env.present(s) ? env.map(s) : null;
        for (const tg of st.targets) drawBrick(g, M.x(tg.x), M.y(tg.y), M.k, tg);
        if (m) skeleton(g, m.P, PCOL[s], { flash: st.flash });
        else txt(g, '발판 위로 돌아와 주세요', L.x + L.w / 2, L.y + L.h / 2, { size: 28, color: C.muted, align: 'center' });
        g.restore();
        glass(g, L.x + 24, L.y + L.h - 160, 180, 84, 14);
        txt(g, st.combo, L.x + 46, L.y + L.h - 100, { size: 48, w: 800, num: true });
        txt(g, 'COMBO', L.x + 112, L.y + L.h - 104, { size: 14, w: 800, num: true, color: C.muted, ls: 2 });
      }
      fx.drawGlow(g); fx.drawWaves(g); fx.drawEdges(g);
      if (env.slots.length === 2) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(639, 0, 2, 720); }
      shards.draw(g); pops.draw(g);
      const sc = {}; for (const s of env.slots) sc[s] = S[s].score;
      hudBar(g, { label: 'BREAK', timer: fmtTime(time), slots: env.slots, scores: sc });
      pill(g, '송판을 발로 차서 깨기 · 2.7초 안에 · 30초', 640, 660);
    };

    self.result = () => {
      const cards = {}, record = {};
      for (const s of env.slots) {
        const st = S[s];
        cards[s] = { big: String(st.score), unit: '개', stars: st.score >= 20 ? 3 : st.score >= 12 ? 2 : st.score >= 5 ? 1 : 0, rows: [['최고 연속', st.best], ['놓친 송판', st.missed]] };
        record[s] = { score: st.score, text: st.score + '개' };
      }
      let winner = null;
      if (env.slots.length === 2) { const [a, b] = env.slots; if (S[a].score !== S[b].score) winner = S[a].score > S[b].score ? a : b; }
      return { winner, title: env.slots.length === 2 ? '무승부' : '격파 끝!', cards, record };
    };
    return self;
  }
};
