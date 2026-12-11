

import { C, PCOL, PSHORT, glass, txt, eb, pill, skeleton, hudBar, laneBg, rr, FX } from '../ui.js';

const ROUNDS_2P = 5, WIN_NEED = 3, TRIES_1P = 5;
const LEAD = 0.8, STEP = 0.8, WAIT_MIN = 0.5, WAIT_MAX = 2.5, TIMEOUT = 4, MIN_MS = 300, FS_LIMIT = 2;
const TH_H = -0.75;
const EARLY_H = -1.35;
const bucket = ms => Math.round(ms / 10);
const fmt = ms => ms == null ? '—' : (bucket(ms) / 100).toFixed(2);

export default {
  id: 'speedkick', en: 'SPEED KICK', name: '스피드 킥', how: '불이 꺼지면 바로 발차기 · 속도 대결', tint: '#2E2860',
  hint: '빨간불 3개가 다 꺼지면 바로 발차기 · 미리 차면 부정출발',
  lowerBetter: true,
  create(env) {
    const two = env.slots.length === 2;
    const S = {};
    for (const s of env.slots) S[s] = { rec: null, times: [], wins: 0, fs: 0, fsRound: 0, prev: null, lastFt: -1, msg: null, msgT: 0 };
    let phase = 'lead', pt = 0, lights = 0, hold = 0, goT = 0, round = 1, tries = 0, banner = '', flashT = 0;
    const self = { done: false }, fx = new FX();
    self.dbg = () => ({ phase, round, tries, banner, S });
    const say = (s, text, color) => { S[s].msg = { text, color }; S[s].msgT = 1.4; };

    function startRound() {
      phase = 'lead'; pt = 0; lights = 0; banner = '';
      for (const s of env.slots) { S[s].rec = null; S[s].prev = null; }
    }
    function falseStart(s, tooFast) {
      const st = S[s];
      st.fs++; env.snd.bad();
      say(s, tooFast ? '너무 빨라요!' : '부정출발!', C.miss);
      fx.edge(env.lane(s), C.miss);
      if (two) {
        st.fsRound++;
        if (st.fsRound >= FS_LIMIT) { endRound(env.slots.find(k => k !== s), PSHORT[s] + ' 부정출발 2회'); return; }
      }
      phase = 'fs'; pt = 0; lights = 0;
    }
    function endRound(forced, why) {
      phase = 'show'; pt = 0; lights = 0;
      if (!two) {
        const s = env.slots[0], r = S[s].rec;
        if (r != null) S[s].times.push(r);
        tries++;
        banner = r != null ? fmt(r) + '초!' : '기록 없음';
        return;
      }
      const [a, b] = env.slots, ra = S[a].rec, rb = S[b].rec;
      for (const s of env.slots) if (S[s].rec != null) S[s].times.push(S[s].rec);
      let w = forced || null;
      if (!w) {
        if (ra != null && rb != null) w = bucket(ra) === bucket(rb) ? null : (bucket(ra) < bucket(rb) ? a : b);
        else if (ra != null) w = a; else if (rb != null) w = b;
      }
      if (w) S[w].wins++;
      banner = (w ? PSHORT[w] + ' 승' : '무승부') + (why ? ' · ' + why : (ra != null || rb != null ? ' · ' + fmt(ra) + ' vs ' + fmt(rb) : ''));
      for (const s of env.slots) S[s].fsRound = 0;
      env.snd.ok();
    }

    self.update = (dt, t) => {
      pt += dt; flashT = Math.max(0, flashT - dt); fx.update(dt);
      for (const s of env.slots) S[s].msgT = Math.max(0, S[s].msgT - dt);

      for (const s of env.slots) {
        const pl = env.pl(s), st = S[s];
        if (!pl.present || pl.lastT === st.lastFt) continue;
        st.lastFt = pl.lastT;
        const h = Math.max(pl.f.anLH ?? -2, pl.f.anRH ?? -2), ft = pl.lastT;
        if (phase === 'lights' || phase === 'hold') {
          if (h > EARLY_H) { falseStart(s, false); return; }
        } else if (phase === 'go' && st.rec == null && h >= TH_H) {
          let tc = ft;
          const p = st.prev;
          if (p && p.h < TH_H && h > p.h && ft > p.t) tc = p.t + (ft - p.t) * (TH_H - p.h) / (h - p.h);
          const ms = Math.max(0, Math.round((tc - goT) * 1000));
          if (ms < MIN_MS) { falseStart(s, true); return; }
          st.rec = ms; env.snd.hit(); say(s, fmt(ms) + '초', C.lime);
          fx.edge(env.lane(s), C.lime);
        }
        st.prev = { h, t: ft };
      }
      if (phase === 'lead' && pt >= LEAD) { phase = 'lights'; pt = STEP; }
      if (phase === 'lights' && pt >= STEP) {
        lights++; pt = 0; env.snd.count();
        if (lights >= 3) { phase = 'hold'; hold = WAIT_MIN + Math.random() * (WAIT_MAX - WAIT_MIN); }
      } else if (phase === 'hold' && pt >= hold) {
        phase = 'go'; pt = 0; lights = 0; goT = t; flashT = 0.6; env.snd.go();
      } else if (phase === 'go') {
        if (env.slots.every(s => S[s].rec != null) || pt > TIMEOUT) endRound(null, pt > TIMEOUT && env.slots.some(s => S[s].rec == null) ? '' : '');
      } else if (phase === 'fs' && pt > 1.4) startRound();
      else if (phase === 'show' && pt > 2.0) {
        const over = two ? (env.slots.some(s => S[s].wins >= WIN_NEED) || round >= ROUNDS_2P) : tries >= TRIES_1P;
        if (over) { self.done = true; return; }
        round++; startRound();
      }
    };

    self.draw = (g) => {
      g.fillStyle = C.deep; g.fillRect(0, 0, 1280, 720);
      for (const s of env.slots) {
        const L = env.lane(s), st = S[s];
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        laneBg(g, L, this.tint);
        const m = env.present(s) ? env.map(s) : null;
        if (m) {
          const y = m.base.hipY - TH_H * m.base.torso, x0 = m.base.hipX - 1.6 * m.base.torso, x1 = m.base.hipX + 1.6 * m.base.torso;
          g.save(); g.setLineDash([10, 9]); g.strokeStyle = 'rgba(251,146,60,.7)'; g.lineWidth = 2.5;
          g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.restore();
          txt(g, '이 높이까지 차기', x0, y - 10, { size: 18, w: 700, color: C.amber });
          skeleton(g, m.P, PCOL[s]);
        } else txt(g, '발판 위로 돌아와 주세요', L.x + L.w / 2, L.y + L.h / 2, { size: 28, color: C.muted, align: 'center' });
        if (st.msgT > 0 && st.msg) txt(g, st.msg.text, L.x + L.w / 2, 300, { size: st.msg.color === C.lime ? 72 : 48, w: 900, num: st.msg.color === C.lime, color: st.msg.color, align: 'center', alpha: Math.min(1, st.msgT * 2) });

        const n = two ? ROUNDS_2P : TRIES_1P;
        const bw = 96, gx = L.x + L.w / 2 - (n * bw + (n - 1) * 10) / 2;
        for (let i = 0; i < n; i++) {
          const v = st.times[i];
          rr(g, gx + i * (bw + 10), L.y + L.h - 132, bw, 54, 12);
          g.fillStyle = v != null ? 'rgba(12,33,54,.9)' : 'rgba(5,13,24,.6)'; g.fill();
          g.strokeStyle = C.line; g.lineWidth = 1.5; g.stroke();
          txt(g, v != null ? fmt(v) : '·', gx + i * (bw + 10) + bw / 2, L.y + L.h - 104, { size: 26, w: 800, num: true, align: 'center', base: 'middle', color: v != null ? C.ink : C.muted });
        }
        g.restore();
      }
      if (two) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(639, 0, 2, 720); }
      fx.drawEdges(g);

      glass(g, 640 - 160, 110, 320, 100, 18);
      for (let i = 0; i < 3; i++) {
        const x = 640 - 86 + i * 86, on = i < lights;
        g.save();
        if (on) { g.shadowColor = C.red; g.shadowBlur = 26; }
        g.beginPath(); g.arc(x, 160, 30, 0, Math.PI * 2);
        g.fillStyle = on ? C.red : 'rgba(255,255,255,.08)'; g.fill();
        g.restore();
        g.beginPath(); g.arc(x, 160, 30, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2; g.stroke();
      }
      if (flashT > 0) txt(g, '찻!', 640, 284, { size: 80, w: 900, color: C.lime, align: 'center', alpha: Math.min(1, flashT * 3) });
      if (phase === 'show' && banner) { glass(g, 290, 330, 700, 84, 16, 'rgba(5,13,24,.9)'); txt(g, banner, 640, 373, { size: 32, w: 900, align: 'center', base: 'middle' }); }
      if (phase === 'fs') txt(g, '다시 합니다', 640, 276, { size: 28, w: 700, color: C.muted, align: 'center' });
      const sc = {};
      for (const s of env.slots) sc[s] = two ? S[s].wins + '승' : (S[s].times.length ? fmt(Math.min(...S[s].times)) : '—');
      const lab = two ? 'SPEED KICK · ROUND ' + round + ' / ' + ROUNDS_2P : 'SPEED KICK · ' + Math.min(TRIES_1P, tries + 1) + ' / ' + TRIES_1P;
      const state = phase === 'go' ? 'GO' : phase === 'show' ? 'END' : 'READY';
      hudBar(g, { label: lab, timer: state, slots: env.slots, scores: sc });
      pill(g, '빨간불 3개가 다 꺼지면 바로 발차기 · 미리 차면 부정출발', 640, 660);
    };

    self.result = () => {
      const cards = {}, record = {};
      for (const s of env.slots) {
        const st = S[s], best = st.times.length ? Math.min(...st.times) : null;
        const avg = st.times.length ? st.times.reduce((a, b) => a + b, 0) / st.times.length : null;
        const stars = best == null ? 0 : best < 550 ? 3 : best < 700 ? 2 : best < 900 ? 1 : 0;
        cards[s] = two
          ? { big: String(st.wins), unit: '승', stars, rows: [['최고 기록', fmt(best) + (best != null ? '초' : '')], ['평균', fmt(avg) + (avg != null ? '초' : '')], ['부정출발', st.fs]] }
          : { big: fmt(best), unit: best != null ? '초 · 최고 기록' : '', stars, rows: [['평균', fmt(avg) + (avg != null ? '초' : '')], ['성공', st.times.length + ' / ' + TRIES_1P], ['부정출발', st.fs]] };
        if (best != null) record[s] = { score: bucket(best) / 100, text: fmt(best) + 's' };
      }
      let winner = null;
      if (two) { const [a, b] = env.slots; if (S[a].wins !== S[b].wins) winner = S[a].wins > S[b].wins ? a : b; }
      return { winner, title: two ? '무승부' : '스피드 킥 끝!', cards, record };
    };
    return self;
  }
};
