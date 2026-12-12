

import { C, base, PCOL, PSHORT, glass, txt, eb, tag, skeleton, helpRow, fmtTime, lerp, clamp, Pops, Shards, FX } from '../ui.js';
import { T as PT } from '../pose.js';

const DUR = 60;
const TT0 = 2.7, TT1 = 1.9;
const ROCK_FROM = 15;
const WIN_PRE = 0.3, WIN_POST = 0.1;
const Z = 5, F = 1.5;
const HORIZON = 360;
const FAR = 0.45;
const COL = { log: '#F59E0B', birds: '#C084FC', rock: '#FACC15', gem: '#F472B6' };
const SAY = { log: '점프!', birds: '숙여!', gem: '보석!' };
const RUN_FULL = 3.0;
const RUN_PTS = 0.5;
const COMBO_N = 5, COMBO_PTS = 3;
const START_CUE = 2.0;

export default {
  id: 'escape', en: 'JUNGLE ESCAPE', name: '정글 탈출', how: '통나무는 점프 · 새는 숙이기 · 바위는 옆으로', tint: '#14532D',
  hint: '통나무는 점프 · 새 떼는 숙이기 · 바위는 옆으로 한 걸음 · 보석은 그 자리에서 먹기',
  create(env) {
    const two = env.slots.length === 2;
    const S = {};
    for (const s of env.slots) S[s] = { score: 0, obs: [], dodged: 0, hits: 0, combo: 0, best: 0, gems: 0, hitT: 0, run: 0, runAcc: 0, runPts: 0, scroll: 0 };
    const pops = new Pops(), fx = new FX(), shards = new Shards();
    let el = 0, next = 2.4, last = null;
    const self = { done: false, S };

    function pickType() {
      const r = Math.random();
      const rock = !two && el >= ROCK_FROM;
      let t = r < 0.12 ? 'gem' : rock && r < 0.36 ? 'rock' : Math.random() < 0.5 ? 'log' : 'birds';
      if (t === last && t !== 'gem' && Math.random() < 0.6) t = t === 'log' ? 'birds' : 'log';
      last = t;
      return t;
    }
    function spawn() {
      const k = el / DUR, type = pickType();
      const tt = lerp(TT0, TT1, k);
      for (const s of env.slots) {
        const st = S[s];
        if (!env.present(s)) continue;
        const m = env.map(s), L = env.lane(s), T = m.base.torso, hx = m.fx(m.f.hipX);
        const o = { type, t: tt, tt, at: performance.now(), rise: 0, duck: 0, seen: 0, ok: false, judged: false, gone: 0 };
        if (type === 'rock' || type === 'gem') {

          const cx = L.x + L.w / 2;
          o.dir = Math.abs(hx - cx) < 0.3 * T ? (Math.random() < 0.5 ? 1 : -1) : (hx < cx ? 1 : -1);
          if (type === 'rock') { o.R = 1.15 * T; o.x = hx - o.dir * 0.3 * T; }
          else o.x = two ? hx : hx + o.dir * 0.8 * T;
        }
        st.obs.push(o);
      }
      next = lerp(1.7, 0.95, k);
    }

    const kOf = o => o.t >= 0 ? F / (clamp(o.t / o.tt, 0, 1) * Z + F) : 1 + (-o.t) * 0.8;

    function judge(s, o, m) {
      const st = S[s], T = m.base.torso, L = env.lane(s);
      const hx = m.fx(m.f.hipX), hy = m.base.hipY;
      o.judged = true;
      const rec = ok => env.log?.({ s, k: o.type, ok: ok ? 1 : 0, set: o.tt, sec: (performance.now() - o.at) / 1000, rise: o.rise, riseT: o.riseT ?? null, duck: o.duck, duckT: o.duckT ?? null, dx: (hx - (o.x ?? hx)) / T, run: st.run, seen: o.seen });
      if (o.type === 'gem') {
        rec(Math.abs(hx - o.x) < 0.6 * T);
        if (Math.abs(hx - o.x) < 0.6 * T) {
          st.gems++; st.score += 3; env.snd.coin();
          pops.add('+3', o.x, m.base.shY, COL.gem, 52); fx.glow(o.x, m.base.shY, 2 * T, COL.gem, 0.4);
          shards.burst(o.x, m.base.shY, [COL.gem, '#FFFFFF', '#FDE68A'], 22, 520, 0.8);
          o.gone = 1;
        }
        return;
      }
      if (o.type === 'rock') o.ok = (hx - o.x) * o.dir > o.R * 0.9;
      rec(o.ok);
      if (o.ok) {
        st.dodged++; st.score += 1; st.combo++; st.best = Math.max(st.best, st.combo);
        const bonus = st.combo % COMBO_N === 0;
        if (bonus) { st.score += COMBO_PTS; env.snd.big(); } else env.snd.ok();
        const y = o.type === 'birds' ? m.base.shY - 0.6 * T : o.type === 'log' ? hy + 1.6 * T : hy;
        pops.add('+1', hx, y - 0.4 * T, C.lime, 46);
        fx.wave(hx, y, 1.6 * T, C.lime, 0.45, 10); fx.edge(L, C.lime, 0.3);
        if (bonus) {
          pops.add(st.combo + '연속! +' + COMBO_PTS, L.x + L.w / 2, 250, '#FACC15', two ? 56 : 72);
          shards.burst(L.x + L.w / 2, 300, [C.lime, '#FACC15', '#FFFFFF', '#4ADE80'], 40, 700, 1.1);
          fx.wave(hx, hy, 2.6 * T, '#FACC15', 0.5, 14);
        }
      } else {
        st.hits++; st.combo = 0; st.hitT = 0.9; env.snd.bad();
        const y = o.type === 'birds' ? m.base.shY - 0.42 * T : o.type === 'log' ? hy + 1.6 * T : hy;
        pops.add('OUCH', hx, y - 0.3 * T, C.miss, 56);
        shards.burst(hx, y, [COL[o.type], '#FFFFFF', 'rgba(0,0,0,.5)'], 24, 560, 1);
        fx.edge(L, C.miss); fx.shake(s, 12); fx.wave(hx, y, 1.8 * T, C.miss, 0.45, 12);
        o.gone = 1;
      }
    }

    self.update = (dt) => {
      el += dt; pops.update(dt); fx.update(dt); shards.update(dt);
      next -= dt;
      if (next <= 0 && el < DUR - TT1 - 0.2) spawn();
      for (const s of env.slots) {
        const st = S[s];
        st.hitT = Math.max(0, st.hitT - dt);
        if (!env.present(s)) continue;
        const m = env.map(s), f = m.f;

        const cad = f.cadence || 0;
        st.run += (clamp(cad / RUN_FULL, 0, 1) - st.run) * Math.min(1, dt * 3);
        st.scroll += dt * Z / lerp(TT0, TT1, el / DUR);
        st.runAcc += dt * RUN_PTS * st.run;
        if (st.runAcc >= 1) { st.runAcc -= 1; st.runPts++; st.score++; }
        for (const o of st.obs) {
          o.t -= dt;
          if (o.gone) { o.gone += dt; continue; }
          if (o.t < 0.8 && !o.judged) {
            o.seen++;
            if (f.hipRise > o.rise) { o.rise = f.hipRise; o.riseT = o.t; }
            if (f.duckAmt > o.duck) { o.duck = f.duckAmt; o.duckT = o.t; }
          }

          if (o.t <= WIN_PRE && o.t >= -WIN_POST) {
            if (o.type === 'log' && f.hipRise > PT.JUMP_RISE * 0.7) o.ok = true;
            if (o.type === 'birds' && f.duckAmt > PT.DUCK * 0.85) o.ok = true;
          }
          const at = o.type === 'rock' || o.type === 'gem' ? 0 : -WIN_POST;
          if (!o.judged && o.t <= at) judge(s, o, m);
        }
        st.obs = st.obs.filter(o => o.t > -0.4 && (!o.gone || o.gone < 0.01));
      }
      if (el >= DUR) { el = Math.min(el, DUR); self.done = true; }
    };

    function edge2(g, w, path) {
      g.save(); g.lineJoin = 'round';
      path(); g.strokeStyle = 'rgba(5,13,24,.95)'; g.lineWidth = w * 2.2; g.stroke();
      path(); g.strokeStyle = '#FFFFFF'; g.lineWidth = w; g.stroke();
      g.restore();
    }
    function drawLog(g, x, y, len, th, a) {
      g.save(); g.globalAlpha = a;
      const x0 = x - len / 2, x1 = x + len / 2;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + th * 0.62, len * 0.5, th * 0.18, 0, 0, Math.PI * 2); g.fill();
      const gr = g.createLinearGradient(0, y - th / 2, 0, y + th / 2);
      gr.addColorStop(0, '#FFC46B'); gr.addColorStop(0.45, '#F08A1D'); gr.addColorStop(1, '#A34E08');
      g.fillStyle = gr; g.fillRect(x0, y - th / 2, len, th);
      g.strokeStyle = 'rgba(40,18,4,.55)'; g.lineWidth = Math.max(1.5, th * 0.06);
      for (let i = 1; i < 6; i++) { const yy = y - th / 2 + th * i / 6; g.beginPath(); g.moveTo(x0 + th * 0.4, yy); g.lineTo(x1 - th * 0.4, yy + (i % 2 ? 1 : -1) * th * 0.04); g.stroke(); }
      for (const ex of [x0, x1]) {
        g.beginPath(); g.ellipse(ex, y, th * 0.28, th / 2, 0, 0, Math.PI * 2); g.fillStyle = '#E8B57A'; g.fill();
        g.strokeStyle = '#8A4E1C'; g.lineWidth = Math.max(1, th * 0.05);
        for (const r of [0.33, 0.66]) { g.beginPath(); g.ellipse(ex, y, th * 0.28 * r, th / 2 * r, 0, 0, Math.PI * 2); g.stroke(); }
      }
      edge2(g, Math.max(4, th * 0.12), () => { g.beginPath(); g.rect(x0, y - th / 2, len, th); });
      g.restore();
    }
    function drawBirds(g, x, y, span, sz, a, t) {
      g.save(); g.globalAlpha = a;
      for (let i = -1; i <= 1; i++) {
        const bx = x + i * span / 2, by = y + (i === 0 ? -sz * 0.35 : 0), fl = Math.sin(t * 16 + i) * 0.6;
        g.save(); g.translate(bx, by);
        g.lineJoin = 'round';
        const wing = sd => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(sd * sz * 0.6, -sz * (0.35 + fl), sd * sz * 1.25, -sz * (0.1 + fl * 0.9)); g.quadraticCurveTo(sd * sz * 0.6, sz * 0.3, 0, sz * 0.25); g.closePath(); };
        const body = () => { g.beginPath(); g.ellipse(0, sz * 0.08, sz * 0.42, sz * 0.36, 0, 0, Math.PI * 2); };
        for (const pt of [() => wing(-1), () => wing(1), body]) edge2(g, Math.max(3, sz * 0.1), pt);
        g.fillStyle = '#A21CFF'; g.strokeStyle = '#A21CFF'; g.lineWidth = 1;
        for (const sd of [-1, 1]) { wing(sd); g.fill(); }
        body(); g.fillStyle = '#C026FF'; g.fill();
        g.fillStyle = '#FFFFFF'; for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * sz * 0.13, 0, sz * 0.12, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#111827'; for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * sz * 0.13, sz * 0.01, sz * 0.06, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#F59E0B'; g.beginPath(); g.moveTo(-sz * 0.07, sz * 0.12); g.lineTo(sz * 0.07, sz * 0.12); g.lineTo(0, sz * 0.27); g.closePath(); g.fill();
        g.restore();
      }
      g.restore();
    }
    function drawRock(g, x, y, R, a) {
      g.save(); g.globalAlpha = a;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + R * 0.98, R * 0.95, R * 0.16, 0, 0, Math.PI * 2); g.fill();
      const rockPath = () => {
        g.beginPath();
      for (let i = 0; i < 11; i++) { const an = i / 11 * Math.PI * 2, rr2 = R * (0.9 + 0.1 * Math.sin(i * 2.7)); const px = x + Math.cos(an) * rr2, py = y + Math.sin(an) * rr2 * 0.95; i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath();
      };
      edge2(g, Math.max(4, R * 0.07), rockPath); rockPath();
      const gr = g.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R * 1.05);
      gr.addColorStop(0, '#F1F5F9'); gr.addColorStop(0.55, '#94A3B8'); gr.addColorStop(1, '#475569');
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(30,41,59,.7)'; g.lineWidth = Math.max(1.5, R * 0.035);
      g.beginPath(); g.moveTo(x - R * 0.2, y - R * 0.5); g.lineTo(x, y - R * 0.1); g.lineTo(x - R * 0.12, y + R * 0.3); g.moveTo(x, y - R * 0.1); g.lineTo(x + R * 0.35, y); g.stroke();
      g.restore();
    }
    function drawGem(g, x, y, r, a, t) {
      g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(1 + 0.06 * Math.sin(t * 8), 1);
      g.shadowColor = COL.gem; g.shadowBlur = r * 1.2;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.85, -r * 0.25); g.lineTo(0, r); g.lineTo(-r * 0.85, -r * 0.25); g.closePath();
      const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, '#FFE4F3'); gr.addColorStop(0.5, COL.gem); gr.addColorStop(1, '#9D174D');
      g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
      g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(1.5, r * 0.08); g.stroke();
      g.beginPath(); g.moveTo(-r * 0.85, -r * 0.25); g.lineTo(r * 0.85, -r * 0.25); g.moveTo(0, -r); g.lineTo(-r * 0.3, -r * 0.25); g.lineTo(0, r); g.lineTo(r * 0.3, -r * 0.25); g.lineTo(0, -r); g.stroke();
      g.restore();
    }

    function drawPath(g, L, V, yb, sc) {
      const bw = L.w * 0.46;

      const sg = g.createLinearGradient(L.x, 0, L.x + L.w, 0);
      sg.addColorStop(0, 'rgba(6,60,30,.8)'); sg.addColorStop(0.3, 'rgba(6,60,30,.12)'); sg.addColorStop(0.7, 'rgba(6,60,30,.12)'); sg.addColorStop(1, 'rgba(6,60,30,.8)');
      g.fillStyle = sg; g.fillRect(L.x, L.y, L.w, L.h);
      g.beginPath(); g.moveTo(V.x - 18, V.y); g.lineTo(V.x + 18, V.y); g.lineTo(V.x + bw, yb); g.lineTo(V.x - bw, yb); g.closePath();
      const pg = g.createLinearGradient(0, V.y, 0, yb); pg.addColorStop(0, 'rgba(101,67,28,.25)'); pg.addColorStop(1, 'rgba(101,60,20,.5)');
      g.fillStyle = pg; g.fill();
      g.strokeStyle = 'rgba(34,197,94,.95)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(V.x - 18, V.y); g.lineTo(V.x - bw, yb); g.moveTo(V.x + 18, V.y); g.lineTo(V.x + bw, yb); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.26)'; g.lineWidth = 2.5; g.beginPath();
      for (let n = 0; n < 12; n++) {
        const z = ((n * 0.8 - sc) % 9.6 + 9.6) % 9.6, k = F / (z + F);
        const y = V.y + (yb - V.y) * k, hw = 18 + (bw - 18) * k;
        g.moveTo(V.x - hw, y); g.lineTo(V.x + hw, y);
      }
      g.stroke();

      for (let n = 0; n < 6; n++) {
        const z = ((n * 1.6 - sc) % 9.6 + 9.6) % 9.6, k = F / (z + F);
        const y = V.y + (yb - V.y) * k, hw = 18 + (bw - 18) * k, r = 46 * k;
        for (const sd of [-1, 1]) {
          const x = V.x + sd * (hw + r * 1.2);
          g.fillStyle = `rgba(21,94,48,${0.75 + 0.2 * k})`;
          g.beginPath(); g.arc(x, y - r * 0.6, r, Math.PI, 0); g.arc(x + sd * r * 0.7, y - r * 0.3, r * 0.7, Math.PI, 0); g.fill();
          g.strokeStyle = 'rgba(5,46,22,.9)'; g.lineWidth = Math.max(1, 4 * k); g.stroke();
        }
      }
    }

    self.draw = (g) => {
      base(g);
      for (const s of env.slots) {
        const L = env.lane(s), st = S[s];
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        const o0 = fx.off(s); g.translate(o0.x, o0.y);
        const m = env.present(s) ? env.map(s) : null;
        const V = { x: L.x + L.w / 2, y: HORIZON };
        const yb = m ? m.base.hipY + 1.85 * m.base.torso : 640;
        drawPath(g, L, V, Math.min(L.y + L.h, yb + 60), st.scroll);

        const list = [...st.obs].filter(o => !o.gone).sort((a, b) => b.t - a.t);
        let warn = null;
        for (const o of list) {
          if (!m) break;
          const T = m.base.torso, k = kOf(o), a = o.t >= 0 ? 1 : Math.max(0, 1 - (-o.t) / 0.4);
          const hipX = m.fx(m.f.hipX);
          let tx, ty;
          if (o.type === 'log') { tx = V.x; ty = m.base.hipY + 1.62 * T; }
          else if (o.type === 'birds') { tx = hipX; ty = m.base.shY - 0.5 * T; }
          else if (o.type === 'rock') { tx = o.x; ty = m.base.hipY + 0.15 * T; }
          else { tx = o.x; ty = m.base.shY + 0.25 * T; }
          const past = Math.max(0, -o.t);
          const x = V.x + (tx - V.x) * k, y = V.y + (ty - V.y) * k + (o.type === 'birds' ? -500 : 260) * past;
          const z = o.t >= 0 ? FAR + (1 - FAR) * k : k;

          if (o.t >= 0) {
            const by = V.y + (Math.min(L.y + L.h, yb + 60) - V.y) * k, bw = 18 + (L.w * 0.46 - 18) * k, bh = 8 + 34 * k;
            g.save(); g.globalAlpha = 0.75; g.fillStyle = COL[o.type]; g.beginPath(); g.moveTo(V.x - bw, by); g.lineTo(V.x + bw, by); g.lineTo(V.x + bw * 1.04, by + bh); g.lineTo(V.x - bw * 1.04, by + bh); g.closePath(); g.fill(); g.restore();
          }
          if (o.type === 'log') drawLog(g, x, y, L.w * 0.86 * k, 0.5 * T * z, a);
          else if (o.type === 'birds') drawBirds(g, x, y, 2.1 * T * z, 0.55 * T * z, a, el);
          else if (o.type === 'rock') drawRock(g, x, y, o.R * z, a);
          else drawGem(g, x, y, 0.5 * T * z, a, el);
          if (!o.judged && o.t < 1.15 && (!warn || o.t < warn.t)) warn = o;
        }
        if (m) {
          const blink = st.hitT > 0 && Math.floor(st.hitT * 5) % 2 === 0;
          skeleton(g, m.P, PCOL[s], { alpha: blink ? 0.35 : 1 });
          if (warn) {
            const T = m.base.torso, hipX = m.fx(m.f.hipX);
            const w = warn.type === 'rock' ? (warn.dir > 0 ? '오른쪽으로 →' : '← 왼쪽으로') : SAY[warn.type];
            const col = warn.type === 'rock' ? C.amber : COL[warn.type];
            const k = 1 + 0.12 * Math.sin(el * 14);
            tag(g, w, hipX, m.base.shY - 1.35 * T, col, { size: Math.round(30 * k), align: 'center' });
          }
        } else txt(g, '발판 위로 돌아와 주세요', L.x + L.w / 2, L.y + L.h / 2, { size: 28, color: C.muted, align: 'center' });

        {
          const gx = L.x + 24, gy = 114, gw = 230;
          glass(g, gx, gy, gw, 52, 12, 'rgba(5,13,24,.72)');
          txt(g, 'RUN', gx + 16, gy + 27, { size: 15, w: 800, num: true, color: '#4ADE80', base: 'middle', ls: 1.5 });
          g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(gx + 62, gy + 21, 110, 12);
          const rg = g.createLinearGradient(gx + 62, 0, gx + 172, 0); rg.addColorStop(0, '#22C55E'); rg.addColorStop(1, '#BEF264');
          g.fillStyle = rg; g.fillRect(gx + 62, gy + 21, 110 * st.run, 12);
          txt(g, '+' + st.runPts, gx + gw - 14, gy + 27, { size: 22, w: 800, num: true, align: 'right', base: 'middle', color: st.run > 0.15 ? '#BEF264' : C.muted });
        }

        if (el < START_CUE) {
          const p = el / START_CUE, a = p < 0.75 ? 1 : 1 - (p - 0.75) / 0.25, k = p < 0.15 ? 0.6 + 0.4 * p / 0.15 : 1 + 0.05 * Math.sin(el * 12);
          g.save(); g.globalAlpha = a;
          txt(g, '달려라!', L.x + L.w / 2, 300, { size: Math.round((two ? 84 : 120) * k), w: 900, color: '#4ADE80', align: 'center', base: 'middle' });
          txt(g, '제자리에서 달리며 피해요', L.x + L.w / 2, 380, { size: two ? 24 : 30, w: 800, color: C.ink, align: 'center', base: 'middle' });
          g.restore();
        }
        g.restore();
      }
      if (two) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(639, 96, 2, 552); }
      fx.drawGlow(g); fx.drawWaves(g); fx.drawEdges(g); shards.draw(g); pops.draw(g);

      glass(g, 24, 20, 1232, 76, 14);
      const side = (s, right) => {
        const st = S[s];
        const x0 = right ? 1232 : 48, sgn = right ? -1 : 1;
        txt(g, PSHORT[s], x0, 58, { size: 20, w: 800, num: true, color: PCOL[s], align: right ? 'right' : 'left', base: 'middle' });
        txt(g, st.score, x0 + sgn * 46, 60, { size: 44, w: 800, num: true, align: right ? 'right' : 'left', base: 'middle' });
        txt(g, '피한 것 ' + st.dodged + (st.combo >= 2 ? ' · ' + st.combo + '연속' : ''), x0 + sgn * 150, 59, { size: 22, w: 800, color: st.combo >= 2 ? '#FACC15' : C.ink, align: right ? 'right' : 'left', base: 'middle' });
      };
      side(env.slots[0], false);
      if (env.slots[1]) side(env.slots[1], true);
      eb(g, 'JUNGLE ESCAPE', 640, 46, 'center', '#4ADE80');
      txt(g, fmtTime(DUR - el), 640, 86, { size: 38, w: 800, num: true, align: 'center' });
      helpRow(g, two
        ? [['통나무 ', '점프'], ['새 떼 ', '숙이기'], ['보석 ', '+3'], ['달리면 ', '덤 점수']]
        : [['통나무 ', '점프'], ['새 떼 ', '숙이기'], ['바위 ', '옆으로 한 걸음'], ['보석 ', '+3'], ['달리면 ', '덤 점수']], 652);
    };

    self.result = () => {
      const cards = {}, record = {};
      for (const s of env.slots) {
        const st = S[s];
        cards[s] = { big: String(st.score), unit: '점', stars: st.score >= 60 ? 3 : st.score >= 40 ? 2 : st.score >= 20 ? 1 : 0, rows: [['피한 것', st.dodged + ' / ' + (st.dodged + st.hits)], ['최고 연속', st.best], ['보석 · 달리기', '+' + st.gems * 3 + ' · +' + st.runPts]] };
        record[s] = { score: st.score, text: String(st.score) };
      }
      let winner = null;
      if (two) { const [a, b] = env.slots; if (S[a].score !== S[b].score) winner = S[a].score > S[b].score ? a : b; }
      return { winner, title: two ? '무승부' : (q => `${q.dodged + q.hits}개 중 ${q.dodged}개 피했어요!`)(S[env.slots[0]]), cards, record };
    };
    return self;
  }
};
