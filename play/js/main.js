

import { Camera, Tracker, Sim, mapPlayer, CAM_W, CAM_H } from './pose.js';
import { C, CAM, PCOL, PNAME, PSHORT, W, H, bg, glass, txt, eb, ring, rr, skeleton, measure, tag, clamp, dist, FX, Shards } from './ui.js';
import { drawScene } from './scenes.js';
import { unlock, snd } from './sound.js';
import Break from './games/break.js';
import SpeedKick from './games/speedkick.js';
import Race from './games/race.js';
import Wall from './games/wall.js';
import Fight from './games/fight.js';
import Dodge from './games/dodge.js';
import JumpRace from './games/jumprace.js';
import Escape from './games/escape.js';
import { GAME_IDS, ZONE, saveZone, resetZone } from './config.js';
import { startLicense, LOCAL } from './license.js';
import * as usage from './usage.js';

const ALL_GAMES = [Break, SpeedKick, Fight, Wall, Race, Dodge, JumpRace, Escape];

const GAMES = GAME_IDS ? GAME_IDS.map(id => ALL_GAMES.find(G => G.id === id)).filter(Boolean) : ALL_GAMES;
const ANIMALS = ['호랑이', '토끼', '곰', '용', '여우', '펭귄', '사자', '고래', '부엉이', '치타'];
const VERSION = '0.1.9';
const RESULT_S = 5;
const SPIN_S = 2.6;

const CARD_COL = { break: '#FF8A1F', jumprace: '#FACC15', wall: '#2DD4BF', speedkick: '#A78BFA', fight: '#F472B6', race: '#A3E635', dodge: '#DF33EB', escape: '#4ADE80' };
const colOf = G => CARD_COL[G.id] || C.lit;

const Q = new URLSearchParams(location.search);

const STORE = { name: (LOCAL && Q.get('store')) || '', lic: (LOCAL && Q.get('lic')) || 'beta', logo: Q.get('logo') || null };
const imgPlay = new Image(); imgPlay.src = './img/naruunplay-w.png';
const imgStore = STORE.logo ? Object.assign(new Image(), { src: STORE.logo }) : null;

const cv = document.getElementById('cv');
const g = cv.getContext('2d');
let view = { s: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  const s = Math.min(innerWidth / W, innerHeight / H);
  view = { s: s * dpr, ox: (innerWidth - W * s) / 2 * dpr, oy: (innerHeight - H * s) / 2 * dpr, css: s, cx: (innerWidth - W * s) / 2, cy: (innerHeight - H * s) / 2 };
}
addEventListener('resize', resize); resize();

const tracker = new Tracker();
let cam = null, sim = null;
const perf = { frame: 16, ai: 0 };
const app = {
  state: 'boot', t: 0, st: 0, game: null, gi: -1, slots: [], result: null,
  hover: { i: -1, t: 0 }, lock: false, presentT: 0, absentT: 0, active: 0, help: false, mouse: null, fps: 60, spinT: 0
};
function go(s) {
  if (app.state === 'play' && s !== 'result') usage.endRound('left', null);
  if (s === 'play') usage.beginRound(GAMES[app.gi].id, app.slots.length, ZONE);
  app.state = s; app.st = app.t;
  if (s === 'attract') { app.spinT = 0; pickReset(); dp.pos = Math.round(dp.pos); }
  if (s !== 'count' && s !== 'play') tracker.unlock();
}
window.NP = { app, tracker };

const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function loadBest() { try { return JSON.parse(localStorage.getItem('naruunplay.best.' + today())) || {}; } catch (e) { return {}; } }
function saveBest(b) { try { localStorage.setItem('naruunplay.best.' + today(), JSON.stringify(b)); } catch (e) {} }

function makeEnv(slots) {
  const solo = slots.length === 1;
  const lane = s => solo ? { x: 0, y: 0, w: W, h: H } : (s === slots[0] ? { x: 0, y: 0, w: 639, h: H } : { x: 641, y: 0, w: 639, h: H });
  const region = s => solo ? [0, CAM_W] : (s === slots[0] ? [0, CAM_W / 2] : [CAM_W / 2, CAM_W]);
  return {
    slots, solo, lane, region, snd, sim, log: usage.log,
    pl: s => tracker.pl[s],
    map: (s, o = {}) => mapPlayer(tracker.pl[s], o.lane || lane(s), { ...o, region: region(s) }),
    events: s => tracker.pl[s].events,
    present: s => tracker.pl[s].present
  };
}
function startGame(i) {
  app.gi = i;

  app.slots = tracker.slots().filter(s => app.t - tracker.pl[s].lastSeen < 0.25);
  if (!app.slots.length) app.slots = tracker.slots().slice(0, 1);
  if (!app.slots.length) app.slots = ['p1'];
  tracker.lock(app.slots);
  app.game = GAMES[i].create(makeEnv(app.slots));
  snd.pick();
  go('count');
}

function update(dt, t) {
  const slots = tracker.slots();
  if (app.state === 'attract') {
    app.spinT += dt;
    if (app.spinT > SPIN_S) { app.spinT = 0; dp.pos = Math.round(dp.pos) + 1; }
    dp.shown += (dp.pos - dp.shown) * Math.min(1, dt * 4);
    selFx.update(dt); selShards.update(dt);
    if (app.lock) {
      if (!slots.length) { app.absentT += dt; if (app.absentT > 1) app.lock = false; } else app.absentT = 0;
      for (const s of slots) { const P = tracker.pl[s].P; if (P[15].y < P[0].y || P[16].y < P[0].y) app.lock = false; }
    } else {
      app.presentT = slots.length ? app.presentT + dt : 0;
      if (app.presentT > 1.2) { app.presentT = 0; app.hover = { i: -1, t: 0 }; app.active = t; snd.pick(); go('select'); }
    }
  } else if (app.state === 'select') {
    if (pickUpdate(dt, t)) return;
    if (t - app.active > 10) { app.lock = true; app.absentT = 0; pickReset(); go('attract'); }
    if (!slots.length && !sim) { app.absentT += dt; if (app.absentT > 2) { pickReset(); go('attract'); } } else app.absentT = 0;
  } else if (app.state === 'count') {
    const left = 3 - (t - app.st);
    if (Math.ceil(left) !== Math.ceil(left + dt) && left > 0) snd.count();
    if (left <= 0) { snd.go(); go('play'); }
  } else if (app.state === 'play') {
    app.game.update(dt, t);
    if (app.game.done) finish();
    if (!slots.length) { app.absentT += dt; if (app.absentT > 6) go('attract'); } else app.absentT = 0;
  } else if (app.state === 'result') {
    if (t - app.st > RESULT_S) { if (slots.length) { app.active = t; app.hover = { i: -1, t: 0 }; go('select'); } else go('attract'); }
  }
}
function finish() {
  const r = app.game.result();
  const G = GAMES[app.gi];
  const best = loadBest();
  r.newRec = {};
  for (const s of Object.keys(r.record || {})) {
    const rec = r.record[s];
    const cur = best[G.id];
    const better = !cur || (G.lowerBetter ? rec.score < cur.score : rec.score > cur.score);
    if (better && rec.score > 0) {
      best[G.id] = { score: rec.score, text: rec.text, animal: ANIMALS[Math.floor(Math.random() * ANIMALS.length)] };
      r.newRec[s] = true;
    }
  }
  saveBest(best);
  app.result = r;
  usage.endRound('done', r);
  snd.win();
  go('result');
}

function draw(t) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  g.setTransform(view.s, 0, 0, view.s, view.ox, view.oy);
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  CAM.on = drawCam();
  if (app.state === 'boot') bg(g, 'flow');
  else if (app.state === 'attract' || app.state === 'select') drawSelect(t);
  else if (app.state === 'count') { app.game.draw(g, t); drawCount(t); }
  else if (app.state === 'play') app.game.draw(g, t);
  else if (app.state === 'result') drawResult(t);
  if (app.zone) drawZone();
  if (app.help) drawHelp();
  g.restore();
}

function drawCam() {
  const v = cam && cam.video;
  if (!v || v.readyState < 2 || !v.videoWidth) return false;
  const sc = H / v.videoHeight, w = v.videoWidth * sc, x = (W - w) / 2;
  g.save(); g.translate(x + w, 0); g.scale(-1, 1);

  const b = ZONE.bright || 1;
  if (b !== 1) g.filter = `brightness(${b}) contrast(1.06) saturate(1.1)`;
  g.drawImage(v, 0, 0, w, H);
  g.filter = 'none';
  g.restore();
  return true;
}
function liveSkeletons(alpha = 0.22, w = 4) {
  for (const s of tracker.slots()) {
    const m = mapPlayer(tracker.pl[s], { x: 0, y: 0, w: W, h: H }, {});
    if (m) skeleton(g, m.P, PCOL[s], { w, alpha });
  }
}

function standCheck(s) {
  const pl = tracker.pl[s];
  if (!pl.present || !pl.P) return null;
  const P = pl.P, vis = i => P[i].v ?? 1;
  if (Math.min(vis(27), vis(28)) < 0.5 || Math.max(P[27].y, P[28].y) > CAM_H - 6) return ['뒤로 조금 · 발까지 보이게', C.amber];
  if (vis(0) < 0.5 || P[0].y < 10) return ['뒤로 조금 · 머리까지 보이게', C.amber];
  if (pl.torso < 60) return ['앞으로 조금 와 주세요', C.amber];
  return ['잘 서 있어요', C.lime];
}

function clip(s, size, maxW) {
  if (measure(g, s, size) <= maxW) return s;
  while (s.length > 1 && measure(g, s + '…', size) > maxW) s = s.slice(0, -1);
  return s + '…';
}
function titleBlock() {
  let x = 60;
  const y = 44;
  if (imgStore && imgStore.complete && imgStore.naturalWidth) {
    const w = 40 * imgStore.naturalWidth / imgStore.naturalHeight;
    g.drawImage(imgStore, x, y, w, 40); x += w + 12;
  }

  const name = STORE.name && STORE.name !== '나른플레이' ? STORE.name : '';
  if (name) txt(g, clip(name, 24, 400 - (x - 60)), x, y + 21, { size: 24, base: 'middle' });
  const ly = name ? y + 50 : y;
  if (imgPlay.complete && imgPlay.naturalWidth) {
    const w = 20 * imgPlay.naturalWidth / imgPlay.naturalHeight;
    g.drawImage(imgPlay, 58, ly, w, 20);
    txt(g, 'v' + VERSION, 58 + w + 8, ly + 16, { size: 14, w: 700, num: true, color: C.muted });
  } else txt(g, 'NARUUN PLAY v' + VERSION, 60, ly + 16, { size: 14, w: 700, num: true, color: C.muted });
}

function wrap(s, size, maxW) {
  const lines = []; let cur = '';
  const fits = t => measure(g, t, size, 700) <= maxW;
  for (const word of s.split(' ')) {
    const next = cur ? cur + ' ' + word : word;
    if (fits(next)) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = '';
    for (const ch of word) { if (!fits(cur + ch) && cur) { lines.push(cur); cur = ch; } else cur += ch; }
  }
  if (cur) lines.push(cur);
  return lines;
}

const DRAG = { GRAB_S: 0.3, STILL: 0.18, HSTEP: 0.95, OUT_S: 0.25, TOP: 0.6, BOTTOM: 1.3, SIDE: 2.4, START_S: 1.0, UP: 0.3 };
const NG = GAMES.length;
const wrapI = i => ((i % NG) + NG) % NG;
const dp = { ph: 'none', armT: 0, ax: 0, ay: 0, lx: 0, ly: 0, outT: 0, pos: 0, shown: 0, snap: null, lastR: 0, tx: null, ty: null, upT: 0, mouse: null, selT: -9 };

const selFx = new FX(), selShards = new Shards();
window.NP.pick = dp;
const pickIdx = () => wrapI(Math.round(dp.shown));
function pickReset() { dp.ph = 'none'; dp.snap = null; dp.tx = null; dp.upT = 0; dp.mouse = null; }
function pickHands() {
  const out = [];
  for (const s of tracker.slots()) {
    const P = tracker.pl[s].P, sw = dist(P[11], P[12]);
    if (sw < 20) continue;
    const cx = (P[11].x + P[12].x) / 2, shY = (P[11].y + P[12].y) / 2;
    for (const [wi, ei] of [[15, 13], [16, 14]]) {
      const w = P[wi], e = P[ei];
      if ((w.v ?? 1) < 0.5) continue;
      const z = w.y >= shY - DRAG.TOP * sw && w.y <= shY + DRAG.BOTTOM * sw && Math.abs(w.x - cx) <= DRAG.SIDE * sw && w.y <= e.y + 0.15 * sw;
      const up = w.y < P[0].y - DRAG.UP * sw;
      out.push({ x: w.x * W / CAM_W, y: w.y * H / CAM_H, z, up, sw: sw * W / CAM_W, slot: s });
    }
  }
  return out;
}
function pickRelease() { dp.ph = 'none'; dp.snap = Math.round(dp.pos); dp.tx = null; }
function pickUpdate(dt, t) {
  const hs = pickHands();
  let h = null;
  if (dp.ph !== 'none' && dp.tx != null) {
    let best = 1e9;
    for (const c of hs) { const d = Math.hypot(c.x - dp.tx, c.y - dp.ty); if (d < best && d < c.sw * 1.2) { best = d; h = c; } }
  } else h = hs.find(c => c.z) || null;
  const z = !!(h && h.z);
  if (h) { dp.tx = h.x; dp.ty = h.y; }
  if (dp.ph === 'none') {
    if (z) { dp.ph = 'arm'; dp.armT = t; dp.ax = h.x; dp.ay = h.y; }
  } else if (dp.ph === 'arm') {
    if (!z) { dp.ph = 'none'; dp.tx = null; }
    else if (Math.hypot(h.x - dp.ax, h.y - dp.ay) > DRAG.STILL * h.sw) { dp.armT = t; dp.ax = h.x; dp.ay = h.y; }
    else if (t - dp.armT >= DRAG.GRAB_S) { dp.ph = 'grab'; dp.lx = h.x; dp.ly = h.y; dp.outT = 0; dp.snap = null; snd.pick(); app.active = t; }
  } else if (dp.ph === 'grab') {
    if (!z) { if (!dp.outT) dp.outT = t; if (t - dp.outT > DRAG.OUT_S) pickRelease(); }
    else {
      dp.outT = 0; app.active = t;
      const dx = h.x - dp.lx, dy = h.y - dp.ly; dp.lx = h.x; dp.ly = h.y;
      if (Math.abs(dy) <= Math.abs(dx) * 1.2) dp.pos -= dx / (DRAG.HSTEP * h.sw);
    }
  }

  if (dp.ph !== 'grab' && dp.snap != null && !dp.mouse) {
    dp.pos += (dp.snap - dp.pos) * Math.min(1, dt * 11);
    if (Math.abs(dp.snap - dp.pos) < 0.003) {
      dp.pos = dp.snap = wrapI(dp.snap); dp.shown = dp.pos; dp.snap = null; snd.select();
      dp.selT = t;
      const sc = colOf(GAMES[pickIdx()]);
      selFx.wave(640, CY, 300, sc, 0.55, 16); selFx.wave(640, CY, 220, '#FFFFFF', 0.45, 8); selFx.glow(640, CY, 260, sc, 0.4);
      selShards.burst(640, CY - 60, [sc, sc, '#FFFFFF', C.lime], 30, 620, 1);
    }
  }
  selFx.update(dt); selShards.update(dt);
  const r = Math.round(dp.pos); if (r !== dp.lastR) { dp.lastR = r; snd.tick(); }
  dp.shown += (dp.pos - dp.shown) * Math.min(1, dt * 14);

  if (dp.ph === 'none' && dp.snap == null && hs.some(c => c.up)) {
    dp.upT += dt; app.active = t;
    if (dp.upT >= DRAG.START_S) { const i = pickIdx(); pickReset(); startGame(i); return true; }
  } else dp.upT = Math.max(0, dp.upT - dt * 2);
  return false;
}

const CW = 380, CH = 200;
function drawCard(G, i, held, center) {
  const r = { x: 0, y: 0, w: CW, h: CH }, col = colOf(G);
  g.save();
  g.shadowColor = col; g.shadowBlur = held ? 50 : center ? 30 : 0;
  rr(g, r.x, r.y, r.w, r.h, 20);
  g.fillStyle = center ? 'rgba(10,24,40,.88)' : (CAM.on ? 'rgba(10,24,40,.62)' : 'rgba(10,24,40,.86)'); g.fill();
  g.restore();
  g.save(); rr(g, r.x, r.y, r.w, r.h, 20); g.clip();
  const lg = g.createLinearGradient(0, 0, 230, 0);
  lg.addColorStop(0, col + (center ? '55' : '33')); lg.addColorStop(1, col + '00');
  g.fillStyle = lg; g.fillRect(0, 0, 230, r.h);
  g.fillStyle = col; g.fillRect(0, 0, 8, r.h);
  drawScene(g, G.id, 14, 6, col, 0.74);
  g.restore();
  rr(g, r.x, r.y, r.w, r.h, 20); g.strokeStyle = held ? '#FFFFFF' : center ? col : col + '88'; g.lineWidth = held ? 4 : center ? 3 : 1.5; g.stroke();
  const tx = 160;
  eb(g, G.en, tx, 50);
  txt(g, G.name, tx, 96, { size: 36, color: center ? '#FFFFFF' : C.ink });
  wrap(G.how, 17, r.w - tx - 18).forEach((ln, k) => txt(g, ln, tx, 132 + k * 23, { size: 17, w: 700, color: C.muted }));
  txt(g, '0' + (i + 1), r.w - 18, r.h - 16, { size: 14, w: 800, num: true, color: col, align: 'right' });
}
const CY = 380, CS = 1.0;
const cardPos = d => { const ad = Math.abs(d); return { x: 640 + Math.sign(d) * (Math.min(1, ad) * 400 + Math.max(0, ad - 1) * 220), s: CS - 0.24 * Math.min(1, ad) - 0.15 * Math.max(0, Math.min(1, ad - 1)), a: Math.max(0, 1 - 0.25 * ad - 0.75 * Math.max(0, ad - 1)) }; };
function drawSelect(t) {
  const idle = app.state === 'attract';
  bg(g, 'flow');
  if (!CAM.on) liveSkeletons(0.12);

  const partial = !tracker.slots().length && tracker.raw && tracker.raw.length && app.t - tracker.rawT < 0.5;
  if (partial) for (const L of tracker.raw) skeleton(g, L, C.muted, { w: 4, alpha: 0.7, head: false });
  titleBlock();
  const slots = tracker.slots();
  if (idle) {
    eb(g, 'STEP ON THE PAD', 1220, 60, 'right');
    txt(g, '화면 앞에 서 보세요', 1220, 108, { size: 44, align: 'right' });
    if (!slots.length) txt(g, '혼자 서면 1인 게임 · 둘이 서면 자동으로 대결', 1220, 148, { size: 20, w: 700, color: C.muted, align: 'right' });
    if (!slots.length) drawBest();
  } else {
    eb(g, 'SELECT GAME', 1220, 60, 'right');
    txt(g, '손을 앞으로 내밀어 카드를 잡고 옆으로 밀어요', 1220, 102, { size: 32, align: 'right' });
  }
  let bx = 1220;
  const badge = (s, col, filled) => {
    const w = measure(g, s, 18, 700) + (filled ? 32 : 46);
    bx -= w;
    rr(g, bx, 120, w, 36, 999);
    g.fillStyle = filled ? 'rgba(94,234,212,.12)' : 'rgba(12,33,54,.82)'; g.fill();
    g.strokeStyle = filled ? C.lit : C.line; g.lineWidth = 1.5; g.stroke();
    if (!filled) { g.beginPath(); g.arc(bx + 18, 138, 5, 0, Math.PI * 2); g.fillStyle = col; g.fill(); }
    txt(g, s, bx + (filled ? w / 2 : 30), 139, { size: 18, w: 700, color: filled ? C.lit : C.ink, align: filled ? 'center' : 'left', base: 'middle' });
    bx -= 8;
  };
  if (slots.length) badge(slots.length >= 2 ? '2인 대결' : '1인 게임', null, true);
  for (const s of [...slots].reverse()) badge(PSHORT[s] + ' 인식', PCOL[s], false);

  const c = pickIdx(), held = dp.ph === 'grab' || !!(dp.mouse && dp.mouse.moved);
  const list = GAMES.map((G, i) => { let d = ((i - dp.shown) % NG + NG) % NG; if (d >= NG / 2) d -= NG; return { G, i, d }; })
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  for (const { G, i, d } of list) {
    const p = cardPos(d);
    if (p.a <= 0.01) continue;
    g.save(); g.globalAlpha = p.a;
    const sp = app.t - dp.selT, pulse = i === c && sp < 0.4 ? 1 + 0.14 * Math.sin(Math.PI * sp / 0.4) : 1;
    g.translate(p.x, CY); g.scale(p.s * (held && i === c ? 1.04 : 1) * pulse, p.s * pulse); g.translate(-CW / 2, -CH / 2);
    drawCard(G, i, held && i === c, i === c && Math.abs(d) < 0.5);
    g.restore();
  }
  selFx.drawGlow(g); selFx.drawWaves(g); selShards.draw(g);
  const since = app.t - dp.selT;
  if (since < 1.6 && dp.ph !== 'grab') {
    const p = cardPos(0), a = since < 1.2 ? 1 : 1 - (since - 1.2) / 0.4;
    const k = since < 0.2 ? 1 + 0.5 * Math.sin(Math.PI * since / 0.2) : 1;
    g.save(); g.globalAlpha = a;
    const lab = '✓ ' + GAMES[pickIdx()].name + ' 선택!', sz = Math.round(30 * k), w = measure(g, lab, sz) + 44;
    const ly = CY - CH / 2 * p.s - sz - 40;
    rr(g, 640 - w / 2, ly, w, sz + 26, 999); g.fillStyle = colOf(GAMES[pickIdx()]); g.fill();
    txt(g, lab, 640, ly + (sz + 26) / 2 + 1, { size: sz, color: '#05202a', align: 'center', base: 'middle' });
    g.restore();
  }

  if (dp.upT > 0) {
    const p = cardPos(0), rx = p.x + CW / 2 * p.s - 34, ry = CY - CH / 2 * p.s + 34;
    ring(g, rx, ry, 24, dp.upT / DRAG.START_S, C.lime, 5);
    txt(g, 'GO', rx, ry + 1, { size: 15, w: 800, num: true, color: C.lime, align: 'center', base: 'middle' });
  }
  if (CAM.on) liveSkeletons(0.6, 4);

  const hs = pickHands();
  for (const hnd of hs) {
    if (dp.ph !== 'none' && dp.tx != null && Math.hypot(hnd.x - dp.tx, hnd.y - dp.ty) < 1) continue;
    g.save(); g.globalAlpha = hnd.z || hnd.up ? 0.9 : 0.35;
    g.beginPath(); g.arc(hnd.x, hnd.y, 9, 0, Math.PI * 2); g.fillStyle = PCOL[hnd.slot]; g.fill();
    g.restore();
  }
  if (dp.tx != null && dp.ph !== 'none') {
    const x = dp.tx, y = dp.ty, r = 28;
    g.save(); g.translate(x, y); g.shadowColor = '#00e1ff'; g.shadowBlur = 12; g.lineCap = 'round';
    if (dp.ph === 'arm') {
      const p = Math.min(1, (t - dp.armT) / DRAG.GRAB_S);
      g.strokeStyle = 'rgba(111,242,255,.25)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#7ff5ff'; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); g.stroke();
      const k = r * (1.9 - 0.7 * p); g.lineWidth = 2.5; g.strokeStyle = 'rgba(111,242,255,.85)';
      for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2 + Math.PI / 4); g.beginPath(); g.moveTo(k, -7); g.lineTo(k, 0); g.lineTo(k - 7, 0); g.stroke(); g.restore(); }
    } else {
      g.fillStyle = 'rgba(120,245,255,.18)'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#e9fdff'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
      g.save(); g.rotate(t * 2.5); g.strokeStyle = 'rgba(111,242,255,.7)'; g.lineWidth = 2; g.setLineDash([5, 7]); g.beginPath(); g.arc(0, 0, r * 1.45, 0, Math.PI * 2); g.stroke(); g.restore();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fill();
      const a = (t * 4.5) % 1; g.fillStyle = `rgba(191,248,255,${1 - a})`;
      for (const s of [-1, 1]) { const axx = s * (r * 1.8 + a * 12); g.beginPath(); g.moveTo(axx + s * 10, 0); g.lineTo(axx, -9); g.lineTo(axx, 9); g.closePath(); g.fill(); }
      txt(g, 'GRAB', 0, -r * 1.75, { size: 14, w: 800, num: true, color: '#bff8ff', align: 'center' });
    }
    g.restore();
  }

  let warn = partial ? '뒤로 2~3걸음 · 발끝까지 보이게' : null;
  for (const s of slots) { const ck = standCheck(s); if (ck && ck[1] === C.amber) { warn = ck[0]; break; } }
  const msg = warn ? warn
    : idle ? (app.lock && slots.length ? '손을 머리 위로 들면 시작' : slots.length ? '잠깐만요 · 인식 중…' : '발판 위에 서면 시작해요')
    : dp.ph === 'grab' ? '옆으로 밀어서 고르고 · 손을 내리면 놓여요' : '고른 다음 한 손을 머리 위로 들면 시작!';
  const mc = warn ? C.amber : dp.ph === 'grab' ? C.lit : C.lime;
  const mw = measure(g, msg, 22) + 40;
  rr(g, 640 - mw / 2, 640, mw, 44, 999); g.fillStyle = 'rgba(5,13,24,.82)'; g.fill(); g.strokeStyle = mc; g.lineWidth = 2; g.stroke();
  txt(g, msg, 640, 663, { size: 22, align: 'center', base: 'middle', color: mc });
  if (!idle) {
    const left = Math.max(0, 10 - (app.t - app.active));
    txt(g, Math.ceil(left) + '초 동안 안 고르면 카드가 다시 혼자 돌아요', 60, 702, { size: 15, w: 700, color: C.muted });
  }
  if (!CAM.on && !sim) txt(g, '카메라 화면을 기다리는 중…', 640, 300, { size: 22, w: 700, color: C.muted, align: 'center' });
}

function drawBest() {
  const x = 60, y = 476, w = 300, h = 74 + GAMES.length * 38;
  glass(g, x, y, w, h, 16, 'rgba(10,24,40,.72)');
  eb(g, "TODAY'S BEST", x + 22, y + 32);
  txt(g, '오늘의 최고 기록', x + 22, y + 60, { size: 20 });
  const best = loadBest();
  GAMES.forEach((G, i) => {
    const yy = y + 98 + i * 38, b = best[G.id], col = colOf(G);
    g.beginPath(); g.arc(x + 36, yy, 13, 0, Math.PI * 2); g.strokeStyle = col; g.lineWidth = 2; g.stroke();
    txt(g, b ? b.animal[0] : '·', x + 36, yy + 1, { size: 14, color: b ? col : C.muted, align: 'center', base: 'middle' });
    txt(g, G.name, x + 58, yy + 1, { size: 17, w: 700, base: 'middle' });
    txt(g, b ? b.text : '—', x + w - 22, yy + 1, { size: 19, w: 800, num: true, align: 'right', base: 'middle', color: b ? C.ink : C.muted });
  });
}
function drawCount(t) {
  const left = 3 - (t - app.st);
  g.fillStyle = 'rgba(5,13,24,.3)'; g.fillRect(0, 0, W, H);
  const G = GAMES[app.gi];
  eb(g, G.en, 640, 222, 'center');
  txt(g, G.name, 640, 284, { size: 52, align: 'center' });
  const n = Math.max(1, Math.ceil(left));
  ring(g, 640, 418, 92, 1 - (left % 1), C.lit, 6);
  txt(g, n, 640, 424, { size: 120, w: 800, num: true, align: 'center', base: 'middle' });
  txt(g, G.hint, 640, 576, { size: 20, w: 700, color: C.muted, align: 'center' });
}
function drawResult(t) {
  bg(g, 'flow');
  const r = app.result, G = GAMES[app.gi];
  titleBlock();
  eb(g, G.en + ' · RESULT', 640, 70, 'center');
  if (r.winner) {
    const a = PSHORT[r.winner], b = ' 승리';
    const wa = measure(g, a, 52, 800, true), wb = measure(g, b, 52);
    txt(g, a, 640 - (wa + wb) / 2, 128, { size: 52, w: 800, num: true, color: PCOL[r.winner] });
    txt(g, b, 640 - (wa + wb) / 2 + wa, 128, { size: 52 });
  } else txt(g, r.title || '끝!', 640, 128, { size: 52, align: 'center' });
  const keys = Object.keys(r.cards);
  const cw = 440, ch = 380, gap = 40;
  const x0 = 640 - (keys.length * cw + (keys.length - 1) * gap) / 2;
  keys.forEach((s, i) => {
    const c = r.cards[s], x = x0 + i * (cw + gap), y = 172;
    const win = r.winner === s;
    glass(g, x, y, cw, ch, 18, win ? 'rgba(12,33,54,.94)' : 'rgba(12,33,54,.8)', win ? PCOL[s] : C.line);
    if (win) { rr(g, x, y, cw, ch, 18); g.strokeStyle = PCOL[s]; g.lineWidth = 3; g.stroke(); }
    txt(g, PNAME[s], x + 36, y + 50, { size: 20, w: 800, num: true, color: PCOL[s], ls: 2 });
    if (r.newRec && r.newRec[s]) tag(g, '오늘 신기록', x + cw - 36 - measure(g, '오늘 신기록', 18) - 32, y + 24, C.amber, { size: 18 });
    const bw = measure(g, c.big, 96, 800, true);
    txt(g, c.big, x + 36, y + 150, { size: 96, w: 800, num: true });
    txt(g, c.unit, x + 46 + bw, y + 150, { size: 22, w: 700, color: C.muted });
    for (let k = 0; k < 3; k++) {
      const sx = x + 48 + k * 36, sy = y + 192;
      g.save(); g.translate(sx, sy); g.beginPath();
      for (let j = 0; j < 10; j++) { const rad = j % 2 ? 6 : 13, a = -Math.PI / 2 + j * Math.PI / 5; g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
      g.closePath();
      if (k < c.stars) { g.fillStyle = C.lime; g.fill(); } else { g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.5; g.stroke(); }
      g.restore();
    }
    c.rows.forEach(([lab, val], k) => {
      const ry = y + 232 + k * 46;
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 36, ry, cw - 72, 1.5);
      txt(g, lab, x + 36, ry + 32, { size: 20, w: 700, color: C.muted });
      txt(g, val, x + cw - 36, ry + 32, { size: 28, w: 800, num: true, align: 'right' });
    });
  });
  const left = Math.max(0, RESULT_S - (t - app.st));
  ring(g, 400, 626, 22, left / RESULT_S, C.lit, 4);
  txt(g, Math.ceil(left), 400, 627, { size: 18, w: 800, num: true, align: 'center', base: 'middle' });
  txt(g, '초 뒤 게임 고르기로 · 아무도 없으면 대기 화면', 436, 627, { size: 20, w: 700, color: C.muted, base: 'middle' });
}
function drawHelp() {
  glass(g, 130, 110, 1020, 500, 18, 'rgba(5,13,24,.95)');
  eb(g, 'KEYBOARD TEST', 170, 160);
  txt(g, '키보드 시험 모드 · 카메라 없이 흐름 확인', 170, 200, { size: 28 });
  const rows = [
    ['P1', 'A·D 옆으로 · W 점프 · S 숙이기 · Q 발차기 · E 주먹'],
    ['', 'R 필살기(누르고 있기) · F 달리기 켜기/끄기 · G 무릎 높이 · Z 벽 자세 맞추기'],
    ['P2', 'J·L 옆으로 · I 점프 · K 숙이기 · U 발차기 · O 주먹'],
    ['', 'P 필살기 · ; 달리기 · H 무릎 높이 · M 벽 자세 맞추기'],
    ['사람', '` 키: P1 들어오기/나가기 · Tab: P2 들어오기/나가기 · B: 뒤쪽 구경꾼'],
    ['화면', '숫자 게임 바로 시작 · Enter 다음 · Esc 대기 · C 구역 점검(밝기 - =) · 두 번 클릭 전체 화면'],
    ['', 'F1 이 안내 닫기']
  ];
  rows.forEach(([a, b], i) => {
    txt(g, a, 170, 256 + i * 48, { size: 18, w: 800, num: true, color: a === 'P1' ? C.blue : a === 'P2' ? C.red : C.lit });
    txt(g, b, 250, 256 + i * 48, { size: 18, w: 700 });
  });
}

function zoneKey(e) {
  const k = e.key;
  if (k === 'ArrowUp') ZONE.footLine = Math.max(0, ZONE.footLine - 10);
  else if (k === 'ArrowDown') ZONE.footLine = Math.min(CAM_H, ZONE.footLine + 10);
  else if (k === '[') ZONE.minTorso = Math.max(20, ZONE.minTorso - 5);
  else if (k === ']') ZONE.minTorso = Math.min(200, ZONE.minTorso + 5);
  else if (k === '-') ZONE.bright = Math.max(0.8, Math.round((ZONE.bright - 0.1) * 10) / 10);
  else if (k === '=' || k === '+') ZONE.bright = Math.min(2.2, Math.round((ZONE.bright + 0.1) * 10) / 10);
  else if (k === '0') { resetZone(); return true; }
  else return false;
  saveZone(); return true;
}
function drawZone() {
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H);
  if (ZONE.footLine) {
    g.setLineDash([10, 8]); g.strokeStyle = C.amber; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, ZONE.footLine); g.lineTo(W, ZONE.footLine); g.stroke(); g.setLineDash([]);
    txt(g, '발 기준선 · 이 선 아래에 발이 있어야 플레이어', 20, ZONE.footLine - 10, { size: 16, w: 800, color: C.amber });
  }
  g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, 0, ZONE.xMargin, H); g.fillRect(W - ZONE.xMargin, 0, ZONE.xMargin, H);
  let nOk = 0, nNo = 0;
  for (const o of tracker.seen || []) {
    const col = o.ok ? (o.slot ? PCOL[o.slot] : C.lime) : 'rgba(170,180,195,.9)';
    skeleton(g, o.L, col, { w: o.ok ? 5 : 3, alpha: 0.95, head: false });
    const hy = Math.min(...[0, 11, 12].map(i => o.L[i].y)) - 18;
    const label = (o.ok ? (o.slot ? PSHORT[o.slot] + ' 플레이어' : '플레이어') : '제외 · ' + o.why) + ' · 몸통 ' + Math.round(o.torso);
    const w = measure(g, label, 15, 800) + 20;
    tag(g, label, o.hx - w / 2, Math.max(8, hy - 24), o.ok ? C.lime : C.muted, { size: 15 });
    o.ok ? nOk++ : nNo++;
  }
  glass(g, 20, 20, 660, 182, 14, 'rgba(5,13,24,.92)');
  eb(g, 'ZONE CHECK', 40, 52);
  txt(g, `플레이어 ${nOk}명 · 제외 ${nNo}명` + (tracker.locked ? ` · 판 진행 중(${tracker.locked.length}인 고정)` : ''), 40, 86, { size: 22 });
  txt(g, `발 기준선 ${ZONE.footLine || '끔'} (↑↓) · 최소 몸통 ${ZONE.minTorso} ([ ]) · 밝기 ${ZONE.bright.toFixed(1)} (- =) · 0 처음값`, 40, 118, { size: 16, w: 700, color: C.muted });
  txt(g, 'C 키로 닫기 · 값은 이 PC 에 저장됩니다', 40, 146, { size: 15, w: 700, color: C.muted });
  const fps = 1000 / perf.frame;
  txt(g, `속도 1초 ${fps.toFixed(0)}장면 · 몸 인식 ${perf.ai.toFixed(0)}ms` + (fps < 12 ? ' · 느림' : ''), 40, 180, { size: 20, w: 800, color: fps < 12 ? C.miss : C.lime });
}

addEventListener('keydown', e => {
  unlock();
  if (e.key === 'F1') { e.preventDefault(); app.help = !app.help; return; }
  if (e.key === 'c' || e.key === 'C') { app.zone = !app.zone; return; }
  if (app.zone && zoneKey(e)) { e.preventDefault(); return; }
  if (sim && sim.key(e, true, app.t)) { e.preventDefault(); return; }
  if (e.key === 'Escape') { app.lock = false; go('attract'); return; }
  if (e.key === 'Enter') {
    if (app.state === 'attract') { app.active = app.t; go('select'); }
    else if (app.state === 'select') { const i = pickIdx(); pickReset(); startGame(i); }
    else if (app.state === 'result') { app.active = app.t; go('select'); }
    else if (app.state === 'play') { app.game.done = true; }
    return;
  }
  if (app.state === 'select' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { dp.snap = Math.round(dp.snap ?? dp.pos) + (e.key === 'ArrowRight' ? 1 : -1); app.active = app.t; return; }
  if (/^[1-9]$/.test(e.key) && +e.key <= GAMES.length && (app.state === 'select' || app.state === 'attract' || app.state === 'result')) startGame(+e.key - 1);
});
addEventListener('keyup', e => { if (sim) sim.key(e, false, app.t); });
const toLogical = e => ({ x: (e.clientX - view.cx) / view.css, y: (e.clientY - view.cy) / view.css });
cv.addEventListener('pointermove', e => {
  if (app.state !== 'select' || !dp.mouse) return;
  const p = toLogical(e), dx = p.x - dp.mouse.lx; dp.mouse.lx = p.x;
  if (Math.abs(p.x - dp.mouse.x0) > 8) dp.mouse.moved = true;
  if (dp.mouse.moved) { dp.pos -= dx / 250; app.active = app.t; }
});
const mouseUp = e => {
  if (app.state !== 'select' || !dp.mouse) return;
  const m = dp.mouse; dp.mouse = null;
  if (m.moved) { dp.snap = Math.round(dp.pos); return; }
  const p = toLogical(e), cp = cardPos(0), half = CW / 2 * cp.s;
  if (Math.abs(p.x - cp.x) < half && Math.abs(p.y - CY) < CH / 2 * cp.s) { const i = pickIdx(); pickReset(); startGame(i); }
  else if (Math.abs(p.y - CY) < CH / 2 * cp.s) { dp.snap = Math.round(dp.pos) + (p.x > cp.x ? 1 : -1); app.active = app.t; }
};
cv.addEventListener('pointerup', mouseUp);
cv.addEventListener('pointerleave', () => { if (dp.mouse) { dp.mouse = null; dp.snap = Math.round(dp.pos); } });
cv.addEventListener('pointerdown', e => {
  unlock();
  const p = toLogical(e);
  if (app.state === 'select') { dp.mouse = { x0: p.x, lx: p.x, moved: false }; dp.snap = null; }
  else if (app.state === 'attract') { app.active = app.t; go('select'); }
});

const fsBtn = document.getElementById('fsBtn');
const isFull = () => !!document.fullscreenElement;
function enterFull() { if (!isFull()) document.documentElement.requestFullscreen?.().catch(() => {}); }
let fsAuto = true;
function autoFull() { if (fsAuto) { fsAuto = false; enterFull(); } }
addEventListener('pointerdown', () => { unlock(); autoFull(); }, true);
addEventListener('keydown', e => { unlock(); if (e.key !== 'Escape' && e.key !== 'F11') autoFull(); }, true);
let fsIdle = 0;
function fsShow() {
  fsBtn.hidden = isFull(); document.body.classList.remove('idle');
  clearTimeout(fsIdle); fsIdle = setTimeout(() => document.body.classList.add('idle'), 3000);
}
fsBtn.onclick = e => { e.stopPropagation(); fsAuto = false; enterFull(); };
document.addEventListener('fullscreenchange', fsShow);
addEventListener('pointermove', fsShow); fsShow();
cv.addEventListener('dblclick', () => { fsAuto = false; if (!isFull()) enterFull(); else document.exitFullscreen?.(); });

const boot = document.getElementById('boot'), bootMsg = document.getElementById('bootMsg');
function run() {
  let last = performance.now();
  const frame = now => {

    const t = now / 1000, real = (now - last) / 1000, dt = Math.min(1, real); last = now; app.t = t;
    let persons = null;
    const d0 = performance.now();
    if (sim) persons = sim.frame(t, Math.min(0.05, dt)); else if (cam) persons = cam.detect(now);
    const ai = persons ? performance.now() - d0 : null;
    if (persons) { tracker.feed(persons, t); perf.ai += (ai - perf.ai) * 0.1; }
    else tracker.tick(t);
    if (app.state === 'play') usage.frame(real * 1000, ai);
    if (real > 0 && real < 1) perf.frame += (real * 1000 - perf.frame) * 0.1;
    const n = Math.max(1, Math.ceil(dt / 0.05 - 1e-6)), step = dt / n;
    for (let i = 1; i <= n; i++) {
      app.t = t - (n - i) * step;
      update(step, app.t);
      tracker.clearEvents();
    }
    draw(t);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
function startSim() {
  sim = new Sim(); window.NP_SIM = sim;
  boot.style.display = 'none';
  go('attract'); app.help = true;
}
async function startCam() {
  try {
    bootMsg.textContent = '카메라 켜는 중…';
    cam = new Camera();
    await cam.start(document.getElementById('video'));
    bootMsg.textContent = 'AI 몸 인식 준비 중… (처음엔 10초쯤 걸립니다)';
    await cam.load('full');
    boot.style.display = 'none';
    go('attract');
  } catch (e) {
    console.error(e);
    cam = null;
    bootMsg.textContent = '카메라를 켜지 못했습니다. 카메라 연결·권한을 확인하거나, 키보드 시험 모드로 흐름만 확인해 보세요.';
  }
}
const simBtn = document.getElementById('simBtn');
simBtn.hidden = !LOCAL;
simBtn.onclick = () => { if (LOCAL) { unlock(); startSim(); } };
let granted = false;
usage.startUsage({ version: VERSION, busy: () => app.state === 'count' || app.state === 'play', idleMs: () => app.state === 'attract' ? (app.t - app.st) * 1000 : 0 });
document.fonts.load('800 20px Archivo').catch(() => {}).finally(() => {
  run();
  bootMsg.textContent = '라이선스 확인 중…';
  startLicense({
    gate: { box: document.getElementById('gate'), input: document.getElementById('gateKey'), button: document.getElementById('gateBtn'), err: document.getElementById('gateErr') },
    busy: () => app.state === 'count' || app.state === 'play',
    onGrant: info => {
      if (info.store) STORE.name = info.store;
      if (!info.local) STORE.lic = info.lic;
      if (granted) { boot.style.display = 'none'; go('attract'); return; }
      granted = true;
      if (LOCAL && Q.has('sim')) startSim(); else startCam();
    },
    onNeedKey: () => { bootMsg.textContent = '처음 한 번 라이선스 키를 넣어 주세요. 이 PC 에 기억됩니다.'; },
    onRenew: info => { if (info.store) STORE.name = info.store; STORE.lic = info.lic; },
    onLock: msg => { go('attract'); boot.style.display = ''; bootMsg.textContent = msg || '라이선스 키를 입력해 주세요.'; }
  });
});
