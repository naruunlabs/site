

import { C, PCOL, base, glass, txt, eb, tag, ring, skeleton, hudBar, laneBg, rr, measure, Pops, Shards, FX } from '../ui.js';

const DIFF = {
  TOL: 34,
  RATIO: 0.7,
  JUDGE: 0.6,
  TRAVEL: 2.5,
  FAST_FROM: 6,
  TRAVEL_FAST: 2.1,
  GAP: 0.7
};
const N = 10;

const WA = {
  UP: [[-.5, -1.6, -.55, -2.2], [.5, -1.6, .55, -2.2]],
  T: [[-.95, -.98, -1.5, -.98], [.95, -.98, 1.5, -.98]],
  HIPS: [[-.8, -.55, -.32, -.12], [.8, -.55, .32, -.12]],
  PRAY: [[-.5, -1.62, -.06, -2.12], [.5, -1.62, .06, -2.12]],
  STAR: [[-.82, -1.33, -1.24, -1.68], [.82, -1.33, 1.24, -1.68]],
  DOWN: [[-.82, -.63, -1.24, -.28], [.82, -.63, 1.24, -.28]],
  GOAL: [[-.95, -.98, -.95, -1.55], [.95, -.98, .95, -1.55]]
};
const WL = {
  STAND: [[-.3, .95, -.4, 1.9], [.3, .95, .4, 1.9]],
  WIDE: [[-.8, .85, -1.25, 1.65], [.8, .85, 1.25, 1.65]],
  LUNGE: [[-.95, .45, -.97, 1.3], [.95, .45, .97, 1.3]]
};
const MOVES = [
  { name: '만세', arms: WA.UP },
  { name: '팔 옆으로 벌리기', arms: WA.T },
  { name: '왼쪽 옆구리 늘리기', arms: [WA.HIPS[0], [.5, -1.65, -.15, -2.1]] },
  { name: '오른쪽 옆구리 늘리기', arms: [[-.5, -1.65, .15, -2.1], WA.HIPS[1]] },
  { name: '다리 벌리고 손 허리', arms: WA.HIPS, legs: WL.WIDE },
  { name: '나무 자세 (왼쪽)', arms: WA.PRAY, legs: [[-.75, .5, -.02, .88], WL.STAND[1]] },
  { name: '나무 자세 (오른쪽)', arms: WA.PRAY, legs: [WL.STAND[0], [.75, .5, .02, .88]] },
  { name: '별 모양', arms: WA.STAR, legs: WL.WIDE },
  { name: '대각선 (왼팔 위)', arms: [WA.STAR[0], WA.DOWN[1]] },
  { name: '대각선 (오른팔 위)', arms: [WA.DOWN[0], WA.STAR[1]] },
  { name: '골대 팔', arms: WA.GOAL },
  { name: '옆 런지 (왼쪽 무릎)', arms: WA.T, legs: [WL.LUNGE[0], [.83, .65, 1.49, 1.3]] },
  { name: '옆 런지 (오른쪽 무릎)', arms: WA.T, legs: [[-.83, .65, -1.49, 1.3], WL.LUNGE[1]] }
];
const dir = (x1, y1, x2, y2) => ((Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI) + 360) % 360;
function toAng(mv) {
  const A = mv.arms, L = mv.legs || WL.STAND;
  return {
    lUp: dir(-.4, -.98, A[0][0], A[0][1]), lFo: dir(A[0][0], A[0][1], A[0][2], A[0][3]),
    rUp: dir(.4, -.98, A[1][0], A[1][1]), rFo: dir(A[1][0], A[1][1], A[1][2], A[1][3]),
    lTh: dir(-.17, 0, L[0][0], L[0][1]), lSn: dir(L[0][0], L[0][1], L[0][2], L[0][3]),
    rTh: dir(.17, 0, L[1][0], L[1][1]), rSn: dir(L[1][0], L[1][1], L[1][2], L[1][3])
  };
}
export const POSES = MOVES.map(mv => ({ name: mv.name, legs: !!mv.legs, ang: toAng(mv) }));
const PART = { lUp: '왼팔', lFo: '왼팔', rUp: '오른팔', rFo: '오른팔', lTh: '왼다리', lSn: '왼다리', rTh: '오른다리', rSn: '오른다리' };
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

function match(f, pose) {
  const ang = pose.ang;
  if (!f.ang) return { ok: null, bad: null };
  const keys = ['lUp', 'lFo', 'rUp', 'rFo'];
  if (pose.legs) {
    if ((f.legVis ?? 1) < 0.35) return { ok: null, bad: '다리까지 보이게 뒤로' };
    keys.push('lTh', 'lSn', 'rTh', 'rSn');
  }
  let worst = null, wd = 0;
  for (const k of keys) { const d = angDiff(f.ang[k], ang[k]); if (d > wd) { wd = d; worst = k; } }
  if (wd <= DIFF.TOL) return { ok: true, bad: null };
  const r = x => x * Math.PI / 180;
  const ty = Math.sin(r(ang[worst])), cy = Math.sin(r(f.ang[worst]));
  const tx = Math.cos(r(ang[worst])), cx = Math.cos(r(f.ang[worst]));
  const left = worst[0] === 'l';
  let how;
  if (worst.endsWith('Th') || worst.endsWith('Sn')) how = (left ? tx < cx : tx > cx) ? '더 벌리기' : '모으기';
  else if (ty < cy - 0.25) how = '조금 더 위로';
  else if (ty > cy + 0.25) how = '조금 더 아래로';
  else how = (left ? tx < cx : tx > cx) ? '더 바깥으로' : '더 안쪽으로';
  return { ok: false, bad: PART[worst] + ' ' + how, seg: worst };
}

function poseBones(ang, cx, shY, hipY, T) {
  const P = {};
  const p = (k, x, y) => { P[k] = { x, y }; };
  p('ls', cx - 0.28 * T, shY); p('rs', cx + 0.28 * T, shY); p('lh', cx - 0.18 * T, hipY); p('rh', cx + 0.18 * T, hipY);
  const seg = (from, to, a, L) => { const r = a * Math.PI / 180; p(to, P[from].x + Math.cos(r) * L, P[from].y + Math.sin(r) * L); };
  seg('ls', 'le', ang.lUp, 0.55 * T); seg('le', 'lw', ang.lFo, 0.5 * T);
  seg('rs', 're', ang.rUp, 0.55 * T); seg('re', 'rw', ang.rFo, 0.5 * T);
  seg('lh', 'lk', ang.lTh, 0.92 * T); seg('lk', 'la', ang.lSn, 0.86 * T);
  seg('rh', 'rk', ang.rTh, 0.92 * T); seg('rk', 'ra', ang.rSn, 0.86 * T);
  return { P, head: { x: cx, y: shY - 0.42 * T, r: 0.24 * T } };
}
const LINES = [['ls', 'le'], ['le', 'lw'], ['rs', 're'], ['re', 'rw'], ['ls', 'rs'], ['ls', 'lh'], ['rs', 'rh'], ['lh', 'rh'], ['lh', 'lk'], ['lk', 'la'], ['rh', 'rk'], ['rk', 'ra']];

export default {
  id: 'wall', en: 'WALL', name: '벽 통과', how: '벽 구멍 모양대로 자세 잡기', tint: '#1F4A24',
  hint: '벽 10장 · 구멍 모양대로 스트레칭 자세 · 벽이 닿을 때까지 버티기',
  create(env) {
    const order = [POSES[0]];
    while (order.length < N) {
      const p = POSES[1 + Math.floor(Math.random() * (POSES.length - 1))];
      if (p !== order[order.length - 1] && order.filter(o => o === p).length < 2) order.push(p);
    }
    const S = {};
    for (const s of env.slots) S[s] = { passed: 0, hist: [], rate: 0, ok: false, streak: 0, best: 0, bad: null, seg: null, matched: false, lastOk: null };
    const travel = () => wi + 1 >= DIFF.FAST_FROM ? DIFF.TRAVEL_FAST : DIFF.TRAVEL;
    const pops = new Pops(), fx = new FX(), shards = new Shards();

    const off = document.createElement('canvas'); off.width = 1280; off.height = 720;
    const og = off.getContext('2d');
    let wi = 0, wt = 0, phase = 'come', at0 = null;
    const self = { done: false };
    if (env.sim) env.sim.wallPose = order[0].ang;

    self.update = (dt) => {
      wt += dt; at0 ??= performance.now() - dt * 1000; pops.update(dt); fx.update(dt); shards.update(dt);
      const pose = order[wi];
      if (env.sim) env.sim.wallPose = pose.ang;
      if (phase === 'come') {
        const TR = travel();
        for (const s of env.slots) {
          const st = S[s];
          if (!env.present(s)) { st.bad = null; continue; }
          const r = match(env.pl(s).f, pose);
          st.matched = !!r.ok; st.bad = r.bad; st.seg = r.seg;
          if (r.ok !== null) st.hist.push({ t: wt, ok: r.ok });
          const h = st.hist.filter(x => wt - x.t <= DIFF.JUDGE);
          st.rate = h.length ? h.filter(x => x.ok).length / h.length : 0;
        }
        if (wt >= TR) {
          for (const s of env.slots) {
            const st = S[s];
            const h = st.hist.filter(x => wt - x.t <= DIFF.JUDGE);
            st.ok = h.length >= 2 && h.filter(x => x.ok).length / h.length >= DIFF.RATIO;
            st.lastOk = st.ok;
            env.log?.({ s, k: 'wall', n: wi + 1, pose: pose.name, ok: st.ok ? 1 : 0, rate: st.rate, seen: h.length, bad: st.ok ? null : st.bad, set: TR, sec: (performance.now() - at0) / 1000 });

            const L = env.lane(s), cx = L.x + L.w / 2, cy = 330;
            if (st.ok) {
              st.passed++; st.streak++; st.best = Math.max(st.best, st.streak);
              fx.edge(L, C.lime); fx.wave(cx, cy, 320, C.lime, 0.5, 16); fx.wave(cx, cy, 200, '#FFFFFF', 0.4, 8);
              shards.burst(cx, cy, [C.lime, C.lit, '#FACC15', '#FFFFFF', C.blue], 40, 700, 1.1);
              if (st.streak >= 3) pops.add(st.streak + '연속!', cx, 420, C.lime, 44);
            } else { st.streak = 0; fx.edge(L, C.miss); fx.shake(s, 12, 0.4); fx.wave(cx, cy, 240, C.miss, 0.4, 12); }
          }
          if (env.slots.some(s => S[s].ok)) env.snd.ok();
          if (env.slots.some(s => !S[s].ok)) env.snd.bad();
          phase = 'show'; wt = 0;
        }
      } else if (wt >= DIFF.GAP) {
        wi++;
        if (wi >= N) { wi = N - 1; self.done = true; if (env.sim) env.sim.wallPose = null; return; }
        phase = 'come'; wt = 0; at0 = performance.now();
        for (const s of env.slots) { S[s].ok = false; S[s].hist = []; S[s].rate = 0; S[s].bad = null; }
      }
    };

    function drawGuide(g, pose, x, y, ok) {
      glass(g, x, y, 132, 178, 16, 'rgba(5,13,24,.8)', ok ? C.lime : C.line);
      eb(g, 'POSE', x + 66, y + 22, 'center');
      const B = poseBones(pose.ang, x + 66, y + 74, y + 104, 30);
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = ok ? C.lime : '#FFFFFF'; g.lineWidth = 7;
      g.beginPath(); for (const [a, b] of LINES) { g.moveTo(B.P[a].x, B.P[a].y); g.lineTo(B.P[b].x, B.P[b].y); } g.stroke();
      g.beginPath(); g.arc(B.head.x, B.head.y, B.head.r, 0, Math.PI * 2); g.fillStyle = g.strokeStyle; g.fill();
      g.restore();
    }

    self.draw = (g) => {
      base(g);
      const pose = order[wi];
      const k = phase === 'come' ? Math.pow(Math.min(1, wt / travel()), 1.3) : 1;
      for (const s of env.slots) {
        const L = env.lane(s), st = S[s];
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        laneBg(g, L, this.tint);
        const m = env.present(s) ? env.map(s) : null;
        const cx = m ? m.base.hipX : L.x + L.w / 2;
        const T = m ? m.base.torso : 110;
        const shY = m ? m.base.shY : 300, hipY = m ? m.base.hipY : 410;
        const ccx = L.x + L.w / 2, ccy = (shY + hipY) / 2 + 40;
        const failed = phase === 'show' && !st.lastOk, passed = phase === 'show' ? st.lastOk : st.ok;
        const col = failed ? C.miss : C.lime;
        const o = fx.off(s); g.translate(o.x, o.y);

        og.setTransform(1, 0, 0, 1, 0, 0); og.clearRect(0, 0, 1280, 720);
        og.translate(ccx, ccy); og.scale(0.4 + 0.6 * k, 0.4 + 0.6 * k); og.translate(-ccx, -ccy);
        const wx = L.x + 30, wy = 112, ww = L.w - 60, wh = L.h - 180;
        og.beginPath(); og.roundRect(wx, wy, ww, wh, 18);

        og.fillStyle = failed ? 'rgba(185,28,28,.88)' : passed ? 'rgba(77,124,15,.88)' : 'rgba(15,118,110,.88)'; og.fill();
        og.save(); og.clip(); og.strokeStyle = 'rgba(255,255,255,.22)'; og.lineWidth = 2;
        for (let yy = wy + 40, r = 0; yy < wy + wh; yy += 40, r++) { og.beginPath(); og.moveTo(wx, yy); og.lineTo(wx + ww, yy); og.stroke(); for (let xx = wx + (r % 2 ? 40 : 0); xx < wx + ww; xx += 80) { og.beginPath(); og.moveTo(xx, yy - 40); og.lineTo(xx, yy); og.stroke(); } }
        og.restore();
        og.strokeStyle = col; og.lineWidth = 6; og.beginPath(); og.roundRect(wx, wy, ww, wh, 18); og.stroke();
        const B = poseBones(pose.ang, cx, shY, hipY, T);
        og.lineCap = 'round'; og.lineJoin = 'round';
        const HW = T * 0.36;
        const holePath = (wid, c, mode) => {
          og.globalCompositeOperation = mode; og.strokeStyle = c; og.fillStyle = c; og.lineWidth = wid; og.beginPath();
          for (const [a, b] of LINES) { og.moveTo(B.P[a].x, B.P[a].y); og.lineTo(B.P[b].x, B.P[b].y); }
          og.stroke(); og.beginPath(); og.arc(B.head.x, B.head.y, B.head.r + (wid - HW) / 2, 0, Math.PI * 2); og.fill();
        };
        holePath(HW + 16, '#FFFFFF', 'source-over');
        holePath(HW, '#000', 'destination-out');
        og.globalCompositeOperation = 'source-over';
        g.save(); g.globalAlpha = 0.6 + 0.4 * k; g.drawImage(off, 0, 0, 1280, 720); g.restore();
        if (m) {
          skeleton(g, m.P, PCOL[s]);
          if (st.seg && phase === 'come' && !st.matched) {
            const SEG = { lUp: [11, 13], lFo: [13, 15], rUp: [12, 14], rFo: [14, 16], lTh: [23, 25], lSn: [25, 27], rTh: [24, 26], rSn: [26, 28] }[st.seg];
            g.save(); g.strokeStyle = C.miss; g.lineWidth = 8; g.lineCap = 'round';
            g.beginPath(); g.moveTo(m.P[SEG[0]].x, m.P[SEG[0]].y); g.lineTo(m.P[SEG[1]].x, m.P[SEG[1]].y); g.stroke(); g.restore();
          }
          if (st.bad && phase === 'come' && wt > 1.2 && !st.matched) tag(g, st.bad, L.x + L.w / 2, L.y + L.h - 172, C.miss, { size: 24, align: 'center' });
        } else txt(g, '발판 위로 돌아와 주세요', L.x + L.w / 2, L.y + L.h / 2, { size: 28, color: C.muted, align: 'center' });

        const rx = (env.slots.length === 2 && s === env.slots[0]) ? L.x + 72 : L.x + L.w - 72, ry = 164;
        glass(g, rx - 48, ry - 48, 96, 96, 48);

        const good = st.rate >= DIFF.RATIO;
        ring(g, rx, ry, 34, phase === 'show' ? (passed ? 1 : 0) : st.rate, passed || good ? C.lime : C.lit, 5);
        txt(g, phase === 'show' ? (passed ? 'OK' : '—') : Math.round(st.rate * 100) + '%', rx, ry + 1, { size: 24, w: 800, num: true, align: 'center', base: 'middle', color: passed ? C.lime : C.ink });
        if (phase === 'show') {
          const pk = wt < 0.2 ? 1 + 0.5 * Math.sin(Math.PI * wt / 0.2) : 1;
          g.save(); g.font = `900 ${Math.round(110 * pk)}px Archivo, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round';
          g.strokeStyle = 'rgba(5,13,24,.85)'; g.lineWidth = 14; g.strokeText(st.lastOk ? 'PASS' : 'MISS', L.x + L.w / 2, 290);
          g.fillStyle = st.lastOk ? C.lime : C.miss; g.fillText(st.lastOk ? 'PASS' : 'MISS', L.x + L.w / 2, 290); g.restore();
        }
        g.restore();

        if (env.slots.length === 1) drawGuide(g, pose, L.x + 24, 120, st.matched);
      }
      if (env.slots.length === 2) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(639, 0, 2, 720); drawGuide(g, pose, 640 - 66, 150, false); }
      fx.drawWaves(g); fx.drawEdges(g); shards.draw(g); pops.draw(g);
      const sc = {}; for (const s of env.slots) sc[s] = S[s].passed;
      hudBar(g, { label: 'WALL · ' + (wi + 1) + ' / ' + N, timer: Math.max(0, phase === 'come' ? travel() - wt : 0).toFixed(1), slots: env.slots, scores: sc });
      tag(g, pose.name, 640, 106, C.lime, { size: 26, align: 'center' });
      glass(g, 24, 640, 1232, 60, 14);
      eb(g, 'NEXT', 48, 675);
      let x = 116;
      for (let i = wi + 1; i < Math.min(N, wi + 5); i++) {
        const nm = order[i].name, w = measure(g, nm, 18, 700) + 30;
        rr(g, x, 652, w, 36, 999); g.strokeStyle = C.line; g.lineWidth = 1.5; g.stroke();
        txt(g, nm, x + w / 2, 671, { size: 18, w: 700, align: 'center', base: 'middle' });
        x += w + 8;
      }
      txt(g, '벽이 닿을 때까지 버티기', 1232, 671, { size: 18, w: 700, color: C.muted, align: 'right', base: 'middle' });
    };

    self.result = () => {
      const cards = {}, record = {};
      for (const s of env.slots) {
        const st = S[s];
        cards[s] = { big: String(st.passed), unit: '/ ' + N + ' 통과', stars: st.passed >= 9 ? 3 : st.passed >= 6 ? 2 : st.passed >= 3 ? 1 : 0, rows: [['최고 연속 통과', st.best], ['놓친 벽', N - st.passed]] };
        record[s] = { score: st.passed, text: st.passed + '/' + N };
      }
      let winner = null;
      if (env.slots.length === 2) { const [a, b] = env.slots; if (S[a].passed !== S[b].passed) winner = S[a].passed > S[b].passed ? a : b; }
      return { winner, title: env.slots.length === 2 ? '무승부' : '벽 10장 끝!', cards, record };
    };
    return self;
  }
};
