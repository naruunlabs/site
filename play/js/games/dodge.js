

import { C, base, PCOL, PSHORT, glass, txt, eb, tag, skeleton, laneBg, heart, helpRow, fmtTime, lerp, mid, dist, Pops, FX } from '../ui.js';

const DUR = 60, FEVER = 10, MAXBALLS = 3;
const BODY = [11, 12, 23, 24, 25, 26, 27, 28];

export default {
  id: 'dodge', en: 'DODGE', name: '공 피하기', how: '점프·숙이기·옆걸음으로 피하기', tint: '#52381A',
  hint: '낮은 공 점프 · 높은 공 숙이기 · 떨어지는 공 옆으로 · 황금 공은 손으로',
  create(env) {
    const S = {};
    for (const s of env.slots) S[s] = { hearts: 3, score: 0, out: false, inv: 0, balls: [], next: 1.2, gold: 0, dodged: 0, bonus: 0 };
    const pops = new Pops(), fx = new FX();
    let time = DUR;
    const self = { done: false };
    const fever = () => time <= FEVER;

    function spawn(s, m) {
      const L = env.lane(s), st = S[s], T = m.base.torso;
      const el = DUR - time, f = 1 + (el / DUR) * 0.6 + (fever() ? 0.25 : 0);
      const headY = m.base.shY - 0.42 * T, ankleY = m.base.hipY + 1.75 * T;
      const hasGold = st.balls.some(b => b.type === 'gold');
      let r = Math.random(), type = r < 0.3 ? 'high' : r < 0.6 ? 'low' : r < 0.85 ? 'drop' : 'gold';
      if (type === 'gold' && hasGold) type = 'high';
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sx = dir > 0 ? L.x - 40 : L.x + L.w + 40;
      const hx = mid(m.P[23], m.P[24]).x;
      const b = { type, warn: 0, ankleY };
      if (type === 'high') Object.assign(b, { x: sx, y: headY - 0.25 * T, vx: dir * 360 * f, vy: 0, r: 0.28 * T });
      else if (type === 'low') Object.assign(b, { x: sx, y: ankleY - 0.15 * T, vx: dir * 340 * f, vy: 0, r: 0.22 * T });
      else if (type === 'drop') Object.assign(b, { x: hx, y: L.y + 110, vx: 0, vy: 420 * f, r: 0.32 * T, warn: 0.6 });
      else Object.assign(b, { x: sx, y: m.base.shY + 0.1 * T, vx: dir * 200, vy: 0, r: 0.24 * T });
      st.balls.push(b);
    }

    self.update = (dt) => {
      time -= dt; pops.update(dt); fx.update(dt);
      for (const s of env.slots) {
        const st = S[s];
        st.inv = Math.max(0, st.inv - dt);
        if (st.out) { st.balls.length = 0; continue; }
        const m = env.present(s) ? env.map(s) : null;
        if (!m) continue;
        const L = env.lane(s), T = m.base.torso;
        st.next -= dt;
        if (st.next <= 0 && st.balls.length < MAXBALLS) {
          spawn(s, m);
          st.next = lerp(1.4, 0.75, (DUR - time) / DUR) * (fever() ? 0.7 : 1);
        }
        for (const b of st.balls) {
          if (b.warn > 0) { b.warn -= dt; continue; }
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.type === 'gold') {
            for (const i of [15, 16]) if (dist(m.P[i], b) < b.r + 0.12 * T) { b.gone = true; st.gold++; st.score += 5; pops.add('+5', b.x, b.y, C.amber, 40); fx.glow(b.x, b.y, b.r * 3, C.amber); env.snd.coin(); break; }
          } else if (st.inv <= 0) {
            let hit = dist(m.P[0], b) < b.r + 0.22 * T;
            if (!hit) for (const i of BODY) if (dist(m.P[i], b) < b.r + 0.06 * T) { hit = true; break; }
            if (hit) {
              b.gone = true; st.hearts--; st.inv = 1.2; env.snd.bad();
              pops.add('OUCH', b.x, b.y, C.miss, 36); fx.edge(L, C.miss);
              if (st.hearts <= 0) { st.out = true; fx.shake(s); }
            }
          }
          const off = b.x < L.x - 80 || b.x > L.x + L.w + 80 || b.y > b.ankleY + 0.4 * T;
          if (!b.gone && off) {
            b.gone = true;
            if (b.type !== 'gold') { st.dodged++; st.score += fever() ? 2 : 1; }
          }
        }
        st.balls = st.balls.filter(b => !b.gone);
      }
      if (time <= 0 || env.slots.every(s => S[s].out)) {
        time = Math.max(0, time);
        for (const s of env.slots) { const st = S[s]; if (!st.out) { st.bonus = 10 + 5 * st.hearts; st.score += st.bonus; } }
        self.done = true;
      }
    };

    self.draw = (g) => {
      base(g);
      for (const s of env.slots) {
        const L = env.lane(s), st = S[s];
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        laneBg(g, L, this.tint);
        const o = fx.off(s); g.translate(o.x, o.y);
        if (fever()) { g.fillStyle = `rgba(163,230,53,${0.04 + 0.03 * Math.sin(performance.now() / 120)})`; g.fillRect(L.x, L.y, L.w, L.h); }
        const m = env.present(s) ? env.map(s) : null;
        if (m) { g.fillStyle = 'rgba(94,234,212,.26)'; g.fillRect(L.x, m.base.hipY + 1.75 * m.base.torso + 8, L.w, 2); }

        let threat = null, td = 1e9;
        for (const b of st.balls) {
          if (b.type === 'drop') {
            g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(b.x, b.ankleY + 10, b.r * 1.1, b.r * 0.25, 0, 0, Math.PI * 2); g.fill();
            if (b.warn > 0) { g.save(); g.setLineDash([6, 6]); g.strokeStyle = C.lit; g.lineWidth = 3; g.globalAlpha = 0.5 + 0.5 * Math.sin(performance.now() / 60); g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke(); g.restore(); continue; }
          }
          const gold = b.type === 'gold';
          const gr = g.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, 1, b.x, b.y, b.r);
          gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, gold ? C.amber : C.lit); gr.addColorStop(1, gold ? 'rgba(251,146,60,.25)' : 'rgba(20,184,166,.25)');
          g.save(); g.shadowColor = gold ? C.amber : C.lit; g.shadowBlur = 18;
          g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fillStyle = gr; g.fill(); g.restore();
          if (b.vx) { g.strokeStyle = gold ? 'rgba(251,146,60,.35)' : 'rgba(94,234,212,.35)'; g.lineWidth = 3; g.setLineDash([5, 7]); g.beginPath(); g.moveTo(b.x - Math.sign(b.vx) * b.r * 1.4, b.y); g.lineTo(b.x - Math.sign(b.vx) * b.r * 6, b.y); g.stroke(); g.setLineDash([]); }
          if (gold) txt(g, '손으로 잡기', b.x, b.y - b.r - 12, { size: 20, w: 900, color: C.amber, align: 'center' });
          if (m && !gold) { const d = Math.abs(b.x - m.base.hipX) + (b.type === 'drop' ? 0 : 0); const toward = b.type === 'drop' || Math.sign(m.base.hipX - b.x) === Math.sign(b.vx); if (toward && d < td && d < 360) { td = d; threat = b; } }
        }
        if (m) {
          const blink = st.inv > 0 && Math.floor(st.inv * 5) % 2 === 0;
          skeleton(g, m.P, PCOL[s], { alpha: blink ? 0.35 : 1 });
          if (threat && !st.out) {
            const w = threat.type === 'high' ? '숙여!' : threat.type === 'low' ? '점프!' : '옆으로!';
            tag(g, w, m.base.hipX, m.base.shY - 1.25 * m.base.torso, threat.type === 'high' ? PCOL[s] : threat.type === 'low' ? C.lime : C.amber, { size: 24, align: 'center' });
          }
        } else txt(g, '발판 위로 돌아와 주세요', L.x + L.w / 2, L.y + L.h / 2, { size: 28, color: C.muted, align: 'center' });
        if (st.out) {
          g.fillStyle = 'rgba(5,13,24,.6)'; g.fillRect(L.x, L.y, L.w, L.h);
          txt(g, 'OUT', L.x + L.w / 2, 340, { size: 96, w: 900, num: true, color: C.miss, align: 'center' });
          txt(g, '점수 ' + st.score, L.x + L.w / 2, 400, { size: 28, w: 700, color: C.muted, align: 'center' });
        }
        g.restore();
      }
      if (env.slots.length === 2) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(639, 96, 2, 552); }
      fx.drawGlow(g); fx.drawEdges(g); pops.draw(g);

      glass(g, 24, 20, 1232, 76, 14);
      const side = (s, right) => {
        const st = S[s];
        const x0 = right ? 1232 : 48, sgn = right ? -1 : 1;
        txt(g, PSHORT[s], x0, 58, { size: 20, w: 800, num: true, color: PCOL[s], align: right ? 'right' : 'left', base: 'middle' });
        for (let i = 0; i < 3; i++) heart(g, x0 + sgn * (48 + i * 34) - (right ? 28 : 0), 45, 28, PCOL[s], i < st.hearts);
        txt(g, st.score, x0 + sgn * 168, 60, { size: 44, w: 800, num: true, align: right ? 'right' : 'left', base: 'middle' });
      };
      side(env.slots[0], false);
      if (env.slots[1]) side(env.slots[1], true);
      eb(g, fever() ? 'DODGE · FEVER' : 'DODGE', 640, 46, 'center', fever() ? C.lime : C.lit);
      txt(g, fmtTime(time), 640, 86, { size: 38, w: 800, num: true, align: 'center', color: fever() ? C.lime : C.ink });

      helpRow(g, [['낮은 공 ', '점프'], ['높은 공 ', '숙이기'], ['떨어지는 공 ', '옆으로'], ['황금 공 ', '손으로 잡기'], ['하트 3개 · 60초 버티면 ', '보너스']], 652);
    };

    self.result = () => {
      const cards = {}, record = {};
      for (const s of env.slots) {
        const st = S[s];
        cards[s] = { big: String(st.score), unit: '점', stars: st.score >= 60 ? 3 : st.score >= 35 ? 2 : st.score >= 15 ? 1 : 0, rows: [['남은 하트', st.out ? 'OUT' : st.hearts], ['황금 공', st.gold], ['피한 공', st.dodged]] };
        record[s] = { score: st.score, text: String(st.score) };
      }
      let winner = null;
      if (env.slots.length === 2) { const [a, b] = env.slots; if (S[a].score !== S[b].score) winner = S[a].score > S[b].score ? a : b; }
      return { winner, title: env.slots.length === 2 ? '무승부' : '피하기 끝!', cards, record };
    };
    return self;
  }
};
