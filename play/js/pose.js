

import { ZONE } from './config.js';
import { createJumpEngine } from './jumpengine.js';

const BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/vision_bundle.mjs';

export const CAM_W = 1280, CAM_H = 720;
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const MODEL = {
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
};

export const T = {
  KICK_H: -0.35,
  KICK_V: 2.4,
  KICK_RESET: -1.1,
  JUMP_RISE: 0.2,
  JUMP_RESET: 0.08,
  DUCK: 0.28,
  STEP_UP: -0.62,
  STEP_DOWN: -0.8,
  KNEE_HIGH: -0.3,
  PUNCH_V: 4.0,
  PUNCH_EXT: 0.8,
  SPECIAL_GAP: 0.65,
  SPECIAL_HOLD: 0.2
};

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Player {
  constructor(slot) {
    this.slot = slot;
    this.present = false;
    this.lastSeen = -9;
    this.lastT = 0;
    this.P = null; this.prev = null;
    this.events = [];
    this.f = {};
    this.base = null;
    this.torso = 0;
    this.rope = createJumpEngine();
    this.rope.counting = true;
    this.resetMotion();
  }
  resetMotion() {
    this.steps = [];
    this.ready = { kickL: true, kickR: true, kneeL: true, kneeR: true, punchL: true, punchR: true, jump: true, special: true };
    this.knUp = { L: false, R: false };
    this.lastStepSide = null; this.lastStepT = -9;
    this.specialT = 0;
  }
  feed(raw, t) {
    const fresh = !this.P || t - this.lastSeen > 0.6;
    if (fresh && t - this.lastSeen > 2.5) this.rope.recalibrate();

    const shYn = (raw[11].y + raw[12].y) / 2 / CAM_H, hipYn = (raw[23].y + raw[24].y) / 2 / CAM_H;
    this.rope.feed((shYn + hipYn) / 2, hipYn - shYn, t * 1000, ev => this.events.push({ type: 'rope', n: ev.type === 'jump' ? 1 : ev.n, t: ev.t / 1000 }));
    if (fresh) {
      this.P = raw.map(p => ({ x: p.x, y: p.y, v: p.v }));
      this.prev = raw.map(p => ({ x: p.x, y: p.y }));
      this.base = null; this.torso = 0; this.resetMotion();
      this.lastT = t - 1 / 30;
    } else {
      this.prev = this.P.map(p => ({ x: p.x, y: p.y }));
      for (let i = 0; i < raw.length; i++) {
        const p = this.P[i], r = raw[i];
        p.x += (r.x - p.x) * 0.65; p.y += (r.y - p.y) * 0.65; p.v = r.v;
      }
    }
    const dt = Math.max(1 / 120, Math.min(0.2, t - this.lastT));
    this.lastT = t; this.lastSeen = t; this.present = true;
    this.compute(t, dt);
  }
  compute(t, dt) {
    const P = this.P, f = this.f, ev = this.events;
    const sh = mid(P[11], P[12]), hp = mid(P[23], P[24]);
    const tor = Math.max(30, dist(sh, hp));
    this.torso = this.torso ? this.torso + (tor - this.torso) * 0.1 : tor;
    const Tt = this.torso;
    if (!this.base) this.base = { hipY: hp.y, shY: sh.y, hipX: hp.x, torso: Tt };
    const B = this.base;

    f.hipRise = (B.hipY - hp.y) / Tt;
    f.duckAmt = (sh.y - B.shY) / Tt;
    f.duck = f.duckAmt > T.DUCK;
    f.inAir = f.hipRise > T.JUMP_RISE * 0.7;

    const quiet = Math.abs(f.hipRise) < 0.12 && Math.abs(f.duckAmt) < 0.12;
    const k = 1 - Math.exp(-dt / (quiet ? 1.2 : 8));
    B.hipY += (hp.y - B.hipY) * k; B.shY += (sh.y - B.shY) * k;
    B.hipX += (hp.x - B.hipX) * (1 - Math.exp(-dt / 0.6));
    B.torso += (Tt - B.torso) * k;
    f.hipX = hp.x; f.hipY = hp.y; f.shX = sh.x; f.shY = sh.y; f.torso = Tt;

    if (this.ready.jump && f.hipRise > T.JUMP_RISE) { ev.push({ type: 'jump' }); this.ready.jump = false; }
    if (!this.ready.jump && f.hipRise < T.JUMP_RESET) this.ready.jump = true;

    for (const [s, knI, anI] of [['L', 25, 27], ['R', 26, 28]]) {
      const an = P[anI], anP = this.prev[anI], kn = P[knI];
      const anH = (hp.y - an.y) / Tt, knH = (hp.y - kn.y) / Tt;
      const v = Math.hypot(an.x - anP.x, an.y - anP.y) / dt / Tt;
      f['an' + s + 'H'] = anH; f['kn' + s + 'H'] = knH; f['an' + s + 'V'] = v;
      const rk = 'kick' + s;
      if (this.ready[rk] && anH > T.KICK_H && v > T.KICK_V && (an.v ?? 1) > 0.3) {
        ev.push({ type: 'kick', side: s, x: an.x, y: an.y, dir: Math.sign(an.x - hp.x) || 1 });
        this.ready[rk] = false;
      }
      if (!this.ready[rk] && anH < T.KICK_RESET) this.ready[rk] = true;
      const rq = 'knee' + s;
      if (this.ready[rq] && knH > T.KNEE_HIGH) { ev.push({ type: 'knee', side: s }); this.ready[rq] = false; }
      if (!this.ready[rq] && knH < T.KNEE_HIGH - 0.35) this.ready[rq] = true;
      if (!this.knUp[s] && knH > T.STEP_UP) {
        this.knUp[s] = true;
        if (this.lastStepSide !== s || t - this.lastStepT > 0.7) {
          this.steps.push(t); this.lastStepSide = s; this.lastStepT = t;
          ev.push({ type: 'step', side: s });
        }
      }
      if (this.knUp[s] && knH < T.STEP_DOWN) this.knUp[s] = false;
    }
    while (this.steps.length && t - this.steps[0] > 1.6) this.steps.shift();
    f.cadence = this.steps.length / 1.6;

    for (const [s, shI, elI, wrI] of [['L', 11, 13, 15], ['R', 12, 14, 16]]) {
      const S = P[shI], E = P[elI], Wr = P[wrI], Wp = this.prev[wrI];
      const ext = dist(S, Wr) / Math.max(1, dist(S, E) + dist(E, Wr));
      const vx = (Wr.x - Wp.x) / dt / Tt;
      f['ext' + s] = ext;
      const rp = 'punch' + s;
      if (this.ready[rp] && Math.abs(vx) > T.PUNCH_V && ext > T.PUNCH_EXT &&
          Math.abs(Wr.y - S.y) < 0.7 * Tt && Math.abs(Wr.x - S.x) > 0.6 * Tt) {
        ev.push({ type: 'punch', side: s, dir: Math.sign(vx), x: Wr.x, y: Wr.y });
        this.ready[rp] = false;
      }
      if (!this.ready[rp] && ext < 0.65) this.ready[rp] = true;
    }

    const wl = P[15], wr = P[16];
    const together = dist(wl, wr) < T.SPECIAL_GAP * Tt && Math.abs(wl.y - sh.y) < 0.8 * Tt && Math.abs(wr.y - sh.y) < 0.8 * Tt;
    const off = ((wl.x + wr.x) / 2 - sh.x) / Tt;
    f.special = together && Math.abs(off) > 0.7;
    if (f.special) {
      this.specialT += dt;
      if (this.ready.special && this.specialT > T.SPECIAL_HOLD) { ev.push({ type: 'special', dir: Math.sign(off) }); this.ready.special = false; }
    } else { this.specialT = 0; this.ready.special = true; }

    const ang = (a, b) => ((Math.atan2(P[b].y - P[a].y, P[b].x - P[a].x) * 180 / Math.PI) + 360) % 360;
    f.ang = { lUp: ang(11, 13), lFo: ang(13, 15), rUp: ang(12, 14), rFo: ang(14, 16), lTh: ang(23, 25), lSn: ang(25, 27), rTh: ang(24, 26), rSn: ang(26, 28) };
    f.legVis = Math.min(P[25].v ?? 1, P[26].v ?? 1, P[27].v ?? 1, P[28].v ?? 1);
  }
}

export function mapPlayer(pl, lane, o = {}) {
  if (!pl || !pl.P || !pl.base) return null;
  let s, fx, fy;
  if (o.anchor) {
    s = o.anchor.torso / pl.base.torso;
    const rx = pl.base.hipX, ry = pl.base.hipY;
    fx = x => o.anchor.x + (x - rx) * s;
    fy = y => o.anchor.y + (y - ry) * s;
  } else {
    const [x0, x1] = o.region || [0, CAM_W];
    s = lane.h / CAM_H;
    const cx = (x0 + x1) / 2;
    fx = x => lane.x + lane.w / 2 + (x - cx) * s;
    fy = y => lane.y + y * s;
  }
  const P = pl.P.map(p => ({ x: fx(p.x), y: fy(p.y), v: p.v }));
  return { P, s, torso: pl.torso * s, fx, fy, f: pl.f, base: { hipX: fx(pl.base.hipX), hipY: fy(pl.base.hipY), shY: fy(pl.base.shY), torso: pl.base.torso * s } };
}

export class Tracker {
  constructor() { this.pl = { p1: new Player('p1'), p2: new Player('p2') }; this.locked = null; this.seen = []; }
  lock(slots) { this.locked = slots.slice(); }
  unlock() { this.locked = null; }
  feed(persons, t) {
    this.raw = persons; this.rawT = t;
    const seen = persons.map(L => judge(L));
    const inZ = seen.filter(o => o.ok);
    const maxT = Math.max(0, ...inZ.map(o => o.torso));
    for (const o of inZ) if (o.torso < maxT * ZONE.relTorso) { o.ok = false; o.why = '뒤쪽 사람'; }
    let ok = seen.filter(o => o.ok).sort((a, b) => b.torso - a.torso);
    if (ok.length > 2) for (const o of ok.slice(2)) { o.ok = false; o.why = '세 번째 사람'; }
    ok = ok.slice(0, 2).sort((a, b) => a.hx - b.hx);
    this.seen = seen;

    const asg = {};
    const p1 = this.pl.p1, p2 = this.pl.p2;
    const L = this.locked;
    const near = (pl, o) => pl.P ? Math.abs(pl.f.hipX - o.hx) : 0;
    if (L && L.length === 1) {

      const pl = this.pl[L[0]];
      const o = ok.slice().sort((a, b) => pl.P ? near(pl, a) - near(pl, b) : b.torso - a.torso)[0];
      if (o && (!pl.present || near(pl, o) < CAM_W * 0.35)) asg[L[0]] = o;
    } else if (ok.length === 2) { asg.p1 = ok[0]; asg.p2 = ok[1]; }
    else if (ok.length === 1) {
      const o = ok[0];
      if (p1.present && !p2.present) asg.p1 = o;
      else if (p2.present && !p1.present) asg.p2 = o;
      else if (p1.present && p2.present) asg[near(p1, o) < near(p2, o) ? 'p1' : 'p2'] = o;
      else asg[o.hx < CAM_W / 2 ? 'p1' : 'p2'] = o;
    }
    for (const k of ['p1', 'p2']) {
      if (asg[k] && (!L || L.includes(k))) { this.pl[k].feed(asg[k].L, t); asg[k].slot = k; }
    }
    for (const o of seen) if (o.ok && !o.slot && L) { o.ok = false; o.why = '판 진행 중'; }
    this.tick(t);
  }
  tick(t) {
    for (const k of ['p1', 'p2']) { const p = this.pl[k]; if (p.present && t - p.lastSeen > 0.6) p.present = false; }
  }
  slots() { return ['p1', 'p2'].filter(k => this.pl[k].present); }
  clearEvents() { for (const k of ['p1', 'p2']) this.pl[k].events.length = 0; }
}

function judge(L) {
  const v = i => L[i].v ?? 1;
  const hx = (L[23].x + L[24].x) / 2;
  const torso = dist(mid(L[11], L[12]), mid(L[23], L[24]));
  const ankVis = Math.min(v(27), v(28)) >= 0.5;
  const ankY = Math.max(L[27].y, L[28].y);
  const o = { L, hx, torso, ankY: ankVis ? ankY : null, ok: false, why: '' };
  if (Math.min(v(11), v(12), v(23), v(24)) < 0.5 || torso < 35) o.why = '몸이 다 안 보임';
  else if (torso < ZONE.minTorso) o.why = '너무 멀리';
  else if (hx < ZONE.xMargin || hx > CAM_W - ZONE.xMargin) o.why = '화면 끝';
  else if (ZONE.footLine && ankVis && ankY < ZONE.footLine) o.why = '발이 구역 밖(뒤쪽)';
  else o.ok = true;
  return o;
}

export class Camera {
  constructor() { this.video = null; this.lm = null; this.lastVT = -1; this.kind = 'full'; }
  async start(video) {
    const st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
    video.srcObject = st; await video.play(); this.video = video;
  }
  async load(kind = 'full') {
    const { PoseLandmarker, FilesetResolver } = await import(BUNDLE);
    const vision = await FilesetResolver.forVisionTasks(WASM);
    const mk = delegate => PoseLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: MODEL[kind], delegate }, runningMode: 'VIDEO', numPoses: 4 });
    try { this.lm = await mk('GPU'); } catch (e) { console.warn('GPU 실패 → CPU', e); this.lm = await mk('CPU'); }
    this.kind = kind;
  }
  detect(nowMs) {
    const v = this.video;
    if (!v || !this.lm || v.readyState < 2 || v.currentTime === this.lastVT) return null;
    this.lastVT = v.currentTime;
    const r = this.lm.detectForVideo(v, nowMs);
    const vw = v.videoWidth, vh = v.videoHeight;
    const sc = CAM_H / vh, offX = (CAM_W - vw * sc) / 2;
    return (r.landmarks || []).map(L => L.map(p => ({ x: offX + (1 - p.x) * vw * sc, y: p.y * CAM_H, v: p.visibility ?? 1 })));
  }
}

const lerpAng = (a, b, k) => { let d = ((b - a + 540) % 360) - 180; return (a + d * k + 360) % 360; };
const DEF = { lUp: 100, lFo: 96, rUp: 80, rFo: 84, lTh: 94, lSn: 92, rTh: 86, rSn: 88 };
export class SimBody {
  constructor(slot, x) {
    this.slot = slot; this.x = x; this.home = x;
    this.dir = slot === 'p1' ? 1 : -1;
    this.a = { jump: -9, kick: -9, punch: -9, knee: -9 };
    this.duck = false; this.special = false; this.run = false; this.pose = null; this.move = 0;
  }
  act(name, t) { this.a[name] = t; }
  build(t, dt = 1 / 60) {
    const Tl = 110;
    this.x = Math.max(120, Math.min(CAM_W - 120, this.x + this.move * 420 * dt));
    const A = { ...DEF };
    const len = { lTh: 1, rTh: 1 };
    if (this.pose) Object.assign(A, this.pose);
    let lift = 0, drop = 0, torsoK = 1;
    const pj = (t - this.a.jump) / 0.5;
    if (pj >= 0 && pj < 1) lift = 0.6 * Tl * Math.sin(Math.PI * pj);
    if (this.duck) { drop = 0.42 * Tl; torsoK = 0.8; A.lTh = 125; A.lSn = 62; A.rTh = 55; A.rSn = 118; }
    if (this.run) {
      const ph = Math.sin(t * Math.PI * 3);
      len.lTh = 1 - 0.65 * Math.max(0, ph); len.rTh = 1 - 0.65 * Math.max(0, -ph);
      lift += Math.abs(ph) * 4;
    }
    const legK = this.dir > 0 ? 'r' : 'l', armK = this.dir > 0 ? 'r' : 'l';
    const pq = (t - this.a.knee) / 0.45;
    if (pq >= 0 && pq < 1) len[legK + 'Th'] = 0.12;
    const pk = (t - this.a.kick) / 0.38;
    if (pk >= 0 && pk < 1) {
      const m = Math.sin(Math.PI * Math.min(1, pk * 1.4));
      const to = this.dir > 0 ? 350 : 190;
      A[legK + 'Th'] = lerpAng(A[legK + 'Th'], to, m); A[legK + 'Sn'] = lerpAng(A[legK + 'Sn'], to, m);
    }
    const pp = (t - this.a.punch) / 0.32;
    if (pp >= 0 && pp < 1) {
      const m = pp < 0.35 ? pp / 0.35 : 1 - (pp - 0.35) / 0.65;
      const to = this.dir > 0 ? 0 : 180;
      A[armK + 'Up'] = lerpAng(A[armK + 'Up'], to, m); A[armK + 'Fo'] = lerpAng(A[armK + 'Fo'], to, m);
    }
    if (this.special) {
      if (this.dir > 0) Object.assign(A, { lUp: 15, lFo: 0, rUp: 355, rFo: 0 });
      else Object.assign(A, { rUp: 165, rFo: 180, lUp: 185, lFo: 180 });
    }
    const hipY = 430 - lift + drop, cx = this.x;
    const P = Array.from({ length: 33 }, () => ({ x: cx, y: hipY - Tl * 1.4, v: 1 }));
    const set = (i, x, y) => { P[i] = { x, y, v: 1 }; };
    const shY = hipY - Tl * torsoK;
    set(11, cx - 0.28 * Tl, shY); set(12, cx + 0.28 * Tl, shY);
    set(23, cx - 0.18 * Tl, hipY); set(24, cx + 0.18 * Tl, hipY);
    set(0, cx, shY - 0.42 * Tl);
    const seg = (from, to, angDeg, L) => { const r = angDeg * Math.PI / 180; set(to, P[from].x + Math.cos(r) * L, P[from].y + Math.sin(r) * L); };
    seg(11, 13, A.lUp, 0.55 * Tl); seg(13, 15, A.lFo, 0.5 * Tl);
    seg(12, 14, A.rUp, 0.55 * Tl); seg(14, 16, A.rFo, 0.5 * Tl);
    seg(23, 25, A.lTh, 0.92 * Tl * len.lTh); seg(25, 27, A.lSn, 0.86 * Tl);
    seg(24, 26, A.rTh, 0.92 * Tl * len.rTh); seg(26, 28, A.rSn, 0.86 * Tl);
    set(31, P[27].x - 0.12 * Tl, P[27].y + 0.06 * Tl); set(32, P[28].x + 0.12 * Tl, P[28].y + 0.06 * Tl);
    set(29, P[27].x + 0.04 * Tl, P[27].y + 0.05 * Tl); set(30, P[28].x - 0.04 * Tl, P[28].y + 0.05 * Tl);
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) set(i, P[0].x + (i % 2 ? -1 : 1) * 0.1 * Tl, P[0].y - 0.05 * Tl);
    return P;
  }
}

export class Sim {
  constructor() {
    this.b = { p1: new SimBody('p1', 400), p2: new SimBody('p2', 880) };
    this.on = { p1: true, p2: false };
    this.wallPose = null;
    this.zHeld = { p1: false, p2: false };
    this.spec = false; this.specBody = new SimBody('p2', 640);
  }
  key(e, down, t) {
    const k = e.key.toLowerCase();
    const map = {
      p1: { a: 'L', d: 'R', w: 'jump', s: 'duck', q: 'kick', e: 'punch', r: 'special', f: 'run', g: 'knee', z: 'wall' },
      p2: { j: 'L', l: 'R', i: 'jump', k: 'duck', u: 'kick', o: 'punch', p: 'special', ';': 'run', h: 'knee', m: 'wall' }
    };
    if (down && k === '`') { this.on.p1 = !this.on.p1; return true; }
    if (down && e.key === 'Tab') { this.on.p2 = !this.on.p2; return true; }
    if (down && k === 'b') { this.spec = !this.spec; return true; }
    for (const s of ['p1', 'p2']) {
      const act = map[s][k]; if (!act) continue;
      const b = this.b[s];
      if (act === 'L') b.move = down ? -1 : (b.move < 0 ? 0 : b.move);
      else if (act === 'R') b.move = down ? 1 : (b.move > 0 ? 0 : b.move);
      else if (act === 'duck') b.duck = down;
      else if (act === 'special') b.special = down;
      else if (act === 'wall') this.zHeld[s] = down;
      else if (act === 'run') { if (down && !e.repeat) b.run = !b.run; }
      else if (down && !e.repeat) b.act(act, t);
      return true;
    }
    return false;
  }
  frame(t, dt) {
    const out = [];
    for (const s of ['p1', 'p2']) {
      if (!this.on[s]) continue;
      const b = this.b[s];
      b.pose = this.zHeld[s] ? this.wallPose : null;
      out.push(b.build(t, dt));
    }
    if (this.spec) {
      const sb = this.specBody, cx = 640 + Math.sin(t * 0.35) * 520;
      sb.x = cx; sb.move = 0;
      if (Math.floor(t / 3) % 3 === 0) sb.act('jump', Math.floor(t / 3) * 3);
      out.push(sb.build(t, dt).map(p => ({ x: cx + (p.x - cx) * 0.45, y: 90 + p.y * 0.45, v: p.v })));
    }
    return out;
  }
}
