

import { C, base, PCOL, PSHORT, glass, txt, eb, pill, skeleton, hudBar, laneBg, fmtTime, rr, Pops, Shards, FX } from '../ui.js';

const TARGET = 50, LIMIT = 45, TIE = 0.06, END_WAIT = 1.5;
const TOP = 150, BOT = 590;

export default {
  id: 'jumprace', en: 'JUMP RACE', name: '점프 레이스', how: '제자리 점프로 자동차를 결승선까지', tint: '#3B2A68',
  hint: '점프 50번이면 결승선 · 둘이면 먼저 도착하면 우승',
  lowerBetter: true,
  create(env) {
    const S = {};
    for (const s of env.slots) {
      S[s] = { count: 0, fin: null, flash: 0, boost: 0, shown: 0, jumped: 0 };
      const pl = env.pl(s); pl.rope.resetCount(); pl.rope.markStart(performance.now());
    }
    const pops = new Pops(), fx = new FX(), shards = new Shards();
    let el = 0, endAt = null;
    const self = { done: false };
    const two = env.slots.length === 2;

    const TW = 120;
    const trackX = s => two ? (s === env.slots[0] ? 640 - 10 - TW : 640 + 10) : 1280 - 48 - TW;

    function winner() {
      const done = env.slots.filter(s => S[s].fin != null);
      if (!done.length) return { w: null };
      if (done.length === 2 && Math.abs(S[done[0]].fin - S[done[1]].fin) <= TIE) return { w: null, tie: true };
      return { w: done.sort((a, b) => S[a].fin - S[b].fin)[0] };
    }

    self.update = (dt) => {
      el += dt; pops.update(dt); fx.update(dt); shards.update(dt);
      for (const s of env.slots) {
        const st = S[s];
        st.flash = Math.max(0, st.flash - dt); st.boost = Math.max(0, st.boost - dt);
        st.shown += (st.count - st.shown) * Math.min(1, dt * 10);
        if (st.fin != null) continue;
        for (const ev of env.events(s)) {
          if (ev.type !== 'rope' || st.fin != null) continue;
          st.count = Math.min(TARGET, st.count + ev.n);
          env.log?.({ s, k: 'jump', n: ev.n, c: st.count });
          st.boost = 0.3; st.flash = 0.16; st.jumped++;
          if (st.count >= TARGET) {
            st.fin = el;
            env.snd.big(); fx.edge(env.lane(s), PCOL[s]);
            pops.add('완주!', trackX(s) + TW / 2, TOP + 60, C.lime, 44);
            if (env.slots.every(k => S[k].fin != null)) endAt = el + END_WAIT;
          } else {
            env.snd.hit();
            if (st.count % 10 === 0) { pops.add(st.count + '!', trackX(s) + TW / 2, BOT - 40 - st.count / TARGET * (BOT - TOP - 60), C.lime, 52); env.snd.coin(); }
          }
        }
      }
      if ((endAt != null && el >= endAt) || el >= LIMIT) { el = Math.min(el, LIMIT); self.done = true; }
    };

    function drawCar(g, cx, cy, col, glow) {
      g.save(); g.translate(cx, cy);
      if (glow) { g.shadowColor = col; g.shadowBlur = 22; }
      g.fillStyle = '#06101c';
      for (const [x, y] of [[-37, -38], [22, -38], [-37, 22], [22, 22]]) { rr(g, x, y, 15, 26, 5); g.fill(); }
      g.beginPath();
      g.moveTo(-15, -60); g.quadraticCurveTo(0, -68, 15, -60); g.lineTo(25, -32); g.lineTo(24, 46); g.quadraticCurveTo(0, 60, -24, 46); g.lineTo(-25, -32); g.closePath();
      g.fillStyle = col; g.fill(); g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#092035'; g.beginPath(); g.moveTo(-15, -26); g.lineTo(15, -26); g.lineTo(19, 0); g.lineTo(-19, 0); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(-5, -58, 10, 26);
      g.restore();
    }

    self.draw = (g) => {
      base(g);
      for (const s of env.slots) {
        const L = env.lane(s);
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        laneBg(g, L, this.tint);
        const m = env.present(s) ? env.map(s) : null;
        if (m) {
          skeleton(g, m.P, PCOL[s], { flash: S[s].flash, alpha: 0.9 });

          for (; S[s].jumped > 0; S[s].jumped--) {
            const fx0 = (m.P[27].x + m.P[28].x) / 2, fy0 = Math.max(m.P[27].y, m.P[28].y) + 10;
            fx.wave(fx0, fy0, 120, PCOL[s], 0.4, 10); fx.wave(fx0, fy0, 70, '#FFFFFF', 0.3, 6);
            shards.burst(fx0, fy0, [PCOL[s], '#FFFFFF', C.lime], 10, 380, 0.8);
          }
        }
        else txt(g, '발판 위로 돌아와 주세요', L.x + L.w / 2, L.y + 200, { size: 26, color: C.muted, align: 'center' });
        g.restore();
      }
      if (two) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(639, 0, 2, 720); }
      const W = winner();
      for (const s of env.slots) {
        const st = S[s], x = trackX(s), col = PCOL[s];

        glass(g, x, TOP - 30, TW, BOT - TOP + 70, 20, 'rgba(7,20,33,.6)', st.fin != null ? col : 'rgba(138,187,216,.36)');
        g.setLineDash([10, 10]); g.strokeStyle = 'rgba(255,255,255,.27)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x + TW / 2, TOP); g.lineTo(x + TW / 2, BOT); g.stroke(); g.setLineDash([]);
        for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#12202b' : '#fff'; g.fillRect(x + 6 + i * (TW - 12) / 6, TOP - 22 + j * 9, (TW - 12) / 6, 9); }
        txt(g, 'START', x + TW / 2, BOT + 30, { size: 12, w: 800, num: true, color: 'rgba(255,255,255,.45)', align: 'center', ls: 3 });
        txt(g, PSHORT[s] === 'P1' ? 'BLUE' : 'RED', x + TW / 2, TOP - 44, { size: 18, w: 800, num: true, color: col, align: 'center', ls: 2 });

        const p = Math.min(1, st.shown / TARGET), cy = BOT - 20 - p * (BOT - TOP - 60);
        const hop = st.boost > 0 ? -Math.sin((0.3 - st.boost) / 0.3 * Math.PI) * 18 : 0;
        if (st.boost > 0) {
          g.save(); g.globalAlpha = st.boost / 0.3; g.strokeStyle = col; g.lineWidth = 4; g.lineCap = 'round';
          for (const dx of [-18, 0, 18]) { g.beginPath(); g.moveTo(x + TW / 2 + dx, cy + hop + 62); g.lineTo(x + TW / 2 + dx, cy + hop + 62 + 40 * st.boost / 0.3); g.stroke(); }
          g.restore();
        }
        drawCar(g, x + TW / 2, cy + hop, col, st.fin != null || st.boost > 0);
        const lbl = st.count + ' / ' + TARGET;
        glass(g, x + TW / 2 - 44, cy + 66, 88, 30, 15, 'rgba(6,18,33,.92)', col);
        txt(g, lbl, x + TW / 2, cy + 82, { size: 17, w: 900, num: true, align: 'center', base: 'middle' });

        const left = TARGET - st.count;
        const msg = st.fin != null ? (W.tie ? '공동 우승!' : two ? (W.w === s ? '우승!' : '완주!') : st.fin.toFixed(1) + '초 완주!')
          : env.slots.some(k => S[k].fin != null) ? '끝까지 달려요!' : st.count === 0 ? '점프하면 출발!' : left <= 5 ? '앞으로 ' + left + '번!' : '결승까지 ' + left + '번';
        txt(g, msg, x + TW / 2, BOT + 66, { size: two ? 17 : 22, w: 900, color: col, align: 'center' });
      }
      fx.drawWaves(g); fx.drawEdges(g); shards.draw(g); pops.draw(g);
      const sc = {}; for (const s of env.slots) sc[s] = S[s].count;
      hudBar(g, { label: 'JUMP RACE · ' + TARGET + '회', timer: fmtTime(LIMIT - el), slots: env.slots, scores: sc });
      if (el < 3 && S[env.slots[0]].count === 0) pill(g, '제자리에서 점프! 한 번 뛸 때마다 자동차가 앞으로', 640, 660);
    };

    self.result = () => {
      const cards = {}, record = {};
      const W = winner();
      for (const s of env.slots) {
        const st = S[s];
        const fin = st.fin != null;
        cards[s] = {
          big: fin ? st.fin.toFixed(1) : String(st.count), unit: fin ? '초 완주' : '회',
          stars: fin ? (st.fin <= 20 ? 3 : st.fin <= 28 ? 2 : 1) : (st.count >= 35 ? 1 : 0),
          rows: [['점프', st.count + '회'], ['결과', fin ? '결승선 도착' : '결승까지 ' + (TARGET - st.count) + '회']]
        };

        record[s] = fin ? { score: Math.round(st.fin * 10) / 10, text: st.fin.toFixed(1) + '초' } : { score: 1000 + TARGET - st.count, text: st.count + '회' };
      }
      const title = two ? (W.tie ? '공동 우승!' : '시간 종료') : (S[env.slots[0]].fin != null ? '완주!' : '시간 종료');
      return { winner: W.w, title, cards, record };
    };
    return self;
  }
};
