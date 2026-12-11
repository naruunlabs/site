

import { Player, SimBody, mapPlayer } from '../pose.js';
import { C, CAM, PCOL, PSHORT, glass, txt, eb, skeleton, bar, helpRow, Pops, Shards, FX, mid } from '../ui.js';

const ROUND_T = 45, HP = 100, WINDUP = 0.12, SPECIAL_TRAVEL = 0.55, ATK_GAP = 0.25;
const DMG = { kick: 12, punch: 5, special: 25 };
const NAME = { kick: '발차기', punch: '주먹', special: '필살기' };
const ANCH = { torso: 110, y: 440 };

export default {
  id: 'fight', en: 'FIGHT', name: '겨루기', how: '발차기·주먹으로 상대 체력 깎기', tint: '#4A1F45',
  hint: '발차기·주먹으로 공격 · 숙이면 피하기 · 두 손 모아 내밀면 필살기',
  create(env) {
    const solo = env.solo;
    const A = env.slots[0], B = solo ? 'cpu' : env.slots[1];
    if (solo) PCOL.cpu = A === 'p1' ? C.red : C.blue;
    const cpuBody = solo ? new SimBody('p2', 880) : null;
    const cpuPl = solo ? new Player('cpu') : null;
    const pl = k => k === 'cpu' ? cpuPl : env.pl(k);
    const evs = k => k === 'cpu' ? cpuPl.events : env.events(k);
    const other = k => k === A ? B : A;
    const F = {};
    for (const [k, x] of [[A, 400], [B, 880]]) F[k] = { hp: HP, wins: 0, gauge: 0, hits: 0, dodges: 0, specials: 0, combo: 0, comboT: -9, flash: 0, lastAtk: -9, x };
    let round = 1, rt = ROUND_T, phase = 'intro', pt = 0, banner = '', now = 0;
    const pend = [], shots = [];
    const pops = new Pops(), sparks = new Shards(), fx = new FX();
    const ai = { next: 1.4, duckUntil: 0, specialUntil: 0 };
    const self = { done: false };

    const mapK = k => {
      const p = pl(k); if (!p || !p.present) return null;
      return mapPlayer(p, null, { anchor: { x: F[k].x, y: ANCH.y, torso: ANCH.torso } });
    };
    const chest = k => { const m = mapK(k); return m ? mid(mid(m.P[11], m.P[12]), mid(m.P[23], m.P[24])) : { x: F[k].x, y: ANCH.y - 60 }; };

    function cpuAI(dt, t) {
      cpuBody.duck = phase === 'fight' && t < ai.duckUntil;
      if (cpuBody.special && t > ai.specialUntil) cpuBody.special = false;
      if (phase !== 'fight') return;
      ai.next -= dt;
      if (ai.next > 0) return;
      ai.next = 0.9 + Math.random() * 1.0;
      const r = Math.random();
      if (F.cpu.gauge >= 100 && r < 0.5) { cpuBody.special = true; ai.specialUntil = t + 0.5; }
      else if (r < 0.45) cpuBody.act('punch', t);
      else if (r < 0.8) cpuBody.act('kick', t);
      else ai.duckUntil = t + 0.7;
    }
    function land(from, to, type) {
      const d = F[to], a = F[from], c = chest(to);
      const def = pl(to);
      const dodged = type === 'special' ? (def && def.f.inAir) : (def && def.f.duck);
      if (dodged) { d.dodges++; pops.add('피함!', c.x, c.y - 90, C.lit, 32); env.snd.tick(); return; }
      d.hp = Math.max(0, d.hp - DMG[type]);
      a.hits++;
      a.combo = now - a.comboT < 1.2 ? a.combo + 1 : 1; a.comboT = now;
      a.gauge = Math.min(100, a.gauge + 12); d.gauge = Math.min(100, d.gauge + 8);
      d.flash = 0.18;
      sparks.burst(c.x, c.y, type === 'special' ? C.lime : C.lit, type === 'kick' ? 12 : 7, 300);
      pops.add(NAME[type] + ' −' + DMG[type], c.x, c.y - 70, type === 'special' ? C.lime : C.miss, 28);
      fx.glow(c.x, c.y, type === 'punch' ? 60 : 90, type === 'special' ? C.lime : C.lit);
      if (type === 'special') fx.shake('stage');
      if (a.combo >= 2) pops.add(a.combo + ' HIT', c.x + (to === A ? -10 : 10), c.y - 120, C.lit, 40);
      if (type === 'punch') env.snd.hit(); else env.snd.big();
    }
    function endRound(winner, why) {
      if (winner) F[winner].wins++;
      banner = why; phase = 'ko'; pt = 0;
      if (why === 'K.O.') fx.shake('stage');
      pend.length = 0; shots.length = 0;
      env.snd.win();
    }

    self.update = (dt, t) => {
      now = t; pt += dt;
      pops.update(dt); sparks.update(dt); fx.update(dt);
      for (const k of [A, B]) F[k].flash = Math.max(0, F[k].flash - dt);
      if (solo) { cpuAI(dt, t); cpuPl.feed(cpuBody.build(t, dt), t); }
      if (phase === 'intro') { banner = pt < 1.0 ? 'ROUND ' + round : 'FIGHT!'; if (pt > 1.6) { phase = 'fight'; pt = 0; banner = ''; } }
      else if (phase === 'fight') {
        rt -= dt;
        for (const k of [A, B]) {
          const me = F[k], p = pl(k);
          if (!p || !p.present) continue;
          for (const e of evs(k)) {
            if (e.type === 'kick' || e.type === 'punch') {
              if (t - me.lastAtk < ATK_GAP) continue;
              me.lastAtk = t; pend.push({ from: k, to: other(k), type: e.type, at: t + WINDUP });
            } else if (e.type === 'special' && me.gauge >= 100) {
              me.gauge = 0; me.specials++;
              const c = chest(k);
              shots.push({ from: k, to: other(k), p: 0, x0: c.x, y0: c.y });
              env.snd.big();
            }
          }
        }
        for (let i = pend.length - 1; i >= 0; i--) if (pend[i].at <= t) { const h = pend[i]; pend.splice(i, 1); land(h.from, h.to, h.type); }
        for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.p += dt / SPECIAL_TRAVEL; if (s.p >= 1) { shots.splice(i, 1); land(s.from, s.to, 'special'); } }
        if (F[A].hp <= 0 || F[B].hp <= 0) endRound(F[A].hp <= 0 ? B : A, 'K.O.');
        else if (rt <= 0) { rt = 0; endRound(F[A].hp === F[B].hp ? null : (F[A].hp > F[B].hp ? A : B), 'TIME'); }
      } else if (phase === 'ko' && pt > 2.2) {
        if (F[A].wins >= 2 || F[B].wins >= 2 || round >= 3) { self.done = true; return; }
        round++; rt = ROUND_T; phase = 'intro'; pt = 0;
        for (const k of [A, B]) { F[k].hp = HP; F[k].combo = 0; }
      }
      if (solo) cpuPl.events.length = 0;
    };

    self.draw = (g) => {
      const gr = g.createRadialGradient(640, 216, 10, 640, 216, 900);
      gr.addColorStop(0, this.tint); gr.addColorStop(0.55, C.navy); gr.addColorStop(1, C.deep);
      g.save(); if (CAM.on) g.globalAlpha = CAM.veil; g.fillStyle = gr; g.fillRect(0, 0, 1280, 720); g.restore();
      g.save(); const o = fx.off('stage'); g.translate(o.x, o.y);
      const fy = ANCH.y + 1.75 * ANCH.torso + 10;
      const lg = g.createLinearGradient(0, 0, 1280, 0);
      lg.addColorStop(0, 'rgba(94,234,212,0)'); lg.addColorStop(0.5, 'rgba(94,234,212,.35)'); lg.addColorStop(1, 'rgba(94,234,212,0)');
      g.fillStyle = lg; g.fillRect(0, fy, 1280, 2);
      for (const k of [A, B]) {
        const m = mapK(k);
        if (m) skeleton(g, m.P, PCOL[k], { flash: F[k].flash });
        else txt(g, '발판 위로 돌아와 주세요', F[k].x, 360, { size: 28, color: C.muted, align: 'center' });
        if (m && m.f.special && F[k].gauge >= 100) { const c = chest(k); g.beginPath(); g.arc(c.x, c.y, 70, 0, Math.PI * 2); g.strokeStyle = 'rgba(163,230,53,.6)'; g.lineWidth = 3; g.stroke(); }
      }
      for (const s of shots) {
        const c = chest(s.to), x = s.x0 + (c.x - s.x0) * s.p, y = s.y0 + (c.y - s.y0) * s.p;
        const rg = g.createRadialGradient(x, y, 2, x, y, 34);
        rg.addColorStop(0, '#fff'); rg.addColorStop(0.4, C.lime); rg.addColorStop(1, 'rgba(163,230,53,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(x, y, 34, 0, Math.PI * 2); g.fill();
      }
      sparks.draw(g); fx.drawGlow(g); pops.draw(g);
      g.restore();

      glass(g, 24, 20, 1232, 112, 14);
      const side = (k, right) => {
        const f = F[k], x0 = right ? 750 : 48, w = 482;
        txt(g, right ? f.hp : PSHORT[k], x0, 48, { size: right ? 24 : 20, w: 800, num: true, color: right ? C.ink : PCOL[k], base: 'middle' });
        txt(g, right ? PSHORT[k] : f.hp, x0 + w, 48, { size: right ? 20 : 24, w: 800, num: true, color: right ? PCOL[k] : C.ink, align: 'right', base: 'middle' });
        bar(g, x0, 66, w, 14, f.hp / HP, PCOL[k], right);
        const gx = right ? x0 + w - 70 - 170 : x0 + 70;
        txt(g, '필살기', right ? x0 + w : x0, 109, { size: 16, w: 700, color: C.muted, align: right ? 'right' : 'left', base: 'middle' });
        bar(g, gx, 104, 170, 8, f.gauge / 100, f.gauge >= 100 ? C.lime : C.lit, right);
        if (f.gauge >= 100) txt(g, 'READY', right ? gx - 12 : gx + 182, 109, { size: 16, w: 800, num: true, color: C.lime, align: right ? 'right' : 'left', base: 'middle' });
      };
      side(A, false); side(B, true);
      eb(g, 'FIGHT · ROUND ' + round, 640, 46, 'center', C.lit);
      txt(g, Math.ceil(rt), 640, 92, { size: 44, w: 800, num: true, align: 'center' });
      for (let i = 0; i < 3; i++) {
        const x = 612 + i * 28, who = i < F[A].wins ? A : (i >= 3 - F[B].wins ? B : null);
        g.beginPath(); g.arc(x, 116, 6, 0, Math.PI * 2);
        if (who) { g.fillStyle = PCOL[who]; g.fill(); } else { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.stroke(); }
      }
      if (banner) {
        g.fillStyle = 'rgba(5,13,24,.4)'; g.fillRect(0, 240, 1280, 160);
        txt(g, banner, 640, 322, { size: 104, w: 900, num: true, align: 'center', base: 'middle', color: banner === 'K.O.' ? C.miss : banner === 'FIGHT!' ? C.lime : C.ink, ls: 4 });
      }

      helpRow(g, [['발차기 ', '강공격'], ['주먹 ', '빠른 공격'], ['숙이기 ', '피하기'], ['두 손 모아 내밀기 ', '필살기']], 652, { tail: '막기 없음' });
    };

    self.result = () => {
      const cards = {}, record = {};
      for (const k of [A, B]) {
        const f = F[k];
        cards[k] = { big: String(f.wins), unit: '승', stars: f.wins >= 2 ? 3 : f.wins === 1 ? 2 : f.hits >= 5 ? 1 : 0, rows: [['공격 성공', f.hits], ['피한 공격', f.dodges], ['필살기', f.specials]] };
        if (k !== 'cpu') record[k] = { score: f.hits, text: f.hits + ' HIT' };
      }
      const winner = F[A].wins === F[B].wins ? null : (F[A].wins > F[B].wins ? A : B);
      return { winner, title: '무승부', cards, record };
    };
    return self;
  }
};
