

import { LOCAL, authInfo } from './license.js';

const URL_ = 'https://ebgoolsymyzkftvavpyj.supabase.co/functions/v1/lab-records';
const LS_Q = 'npl_usage_q', LS_ON = 'npl_usage_on';
const MAX_Q = 200, BATCH = 40, OLD_MS = 15 * 60000, IDLE_MS = 2 * 60000, FRESH_MS = 90000;

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const r2 = v => typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : v;
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let ver = '', busy = () => false, idleMs = () => 0;
let cur = null, okAt = 0, sending = false, retryAt = 0;

function device() {
  const ua = navigator.userAgent, d = {
    os: /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /iPad|iPhone|Mac/.test(ua) ? 'Apple' : 'other',
    cores: navigator.hardwareConcurrency || null, mem: navigator.deviceMemory || null,
    screen: screen.width + 'x' + screen.height, dpr: r2(devicePixelRatio || 1)
  };
  try {
    const gl = document.createElement('canvas').getContext('webgl'), x = gl && gl.getExtension('WEBGL_debug_renderer_info');
    d.gpu = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)).slice(0, 80) : null;
    gl && gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) {}
  return d;
}

export function beginRound(game, players, zone) {
  cur = { game, players, at: new Date().toISOString(), t0: performance.now(), ev: [], n: 0, sum: 0, max: 0, aiN: 0, aiSum: 0, aiMax: 0, zone: { ...zone } };
}

export function log(o) {
  if (!cur || cur.ev.length >= 400) return;
  const e = { t: r2((performance.now() - cur.t0) / 1000) };
  for (const k in o) e[k] = r2(o[k]);
  cur.ev.push(e);
}

export function frame(ms, ai) {
  if (!cur) return;
  cur.n++; cur.sum += ms; cur.max = Math.max(cur.max, ms);
  if (ai != null) { cur.aiN++; cur.aiSum += ai; cur.aiMax = Math.max(cur.aiMax, ai); }
}

export function endRound(how, result) {
  const c = cur; cur = null;
  if (!c || LOCAL || !allowed()) return;
  const cards = {};
  for (const s in (result && result.cards) || {}) cards[s] = { big: result.cards[s].big, stars: result.cards[s].stars, rows: result.cards[s].rows };
  const q = read(LS_Q, []);
  q.push({
    id: rid(), game: c.game, players: c.players, at: c.at, sec: r2((performance.now() - c.t0) / 1000), end: how, ver,
    fps: c.sum ? r2(c.n * 1000 / c.sum) : null, maxMs: Math.round(c.max), ai: c.aiN ? r2(c.aiSum / c.aiN) : null, aiMax: Math.round(c.aiMax), aiPerSec: c.sum ? r2(c.aiN * 1000 / c.sum) : null,
    zone: c.zone, winner: (result && result.winner) || null, cards, ev: c.ev
  });
  while (q.length > MAX_Q) q.shift();
  while (!write(LS_Q, q) && q.length) q.splice(0, 20);
}

const allowed = () => !!authInfo() && read(LS_ON, false) === true;
async function checkConsent() {
  const a = authInfo(); if (!a) return;
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'consent-status', license_key: a.key, device_id: a.device }) });
    const j = await r.json(); if (!j || !j.ok) { if (r.status === 403) off(); return; }
    if (j.enabled && j.consent) { write(LS_ON, true); okAt = Date.now(); } else off();
  } catch (e) {  }
}
function off() { okAt = 0; write(LS_ON, false); try { localStorage.removeItem(LS_Q); } catch (e) {} }
async function gzip(text) { return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); }
function b64(str) { let s = ''; for (const b of new TextEncoder().encode(str)) s += String.fromCharCode(b); return btoa(s); }

async function flush() {
  const a = authInfo();
  if (sending || !a || Date.now() - okAt > FRESH_MS || Date.now() < retryAt || typeof CompressionStream === 'undefined') return;
  const rounds = read(LS_Q, []).slice(0, BATCH); if (!rounds.length) return;
  sending = true;
  try {
    const text = JSON.stringify({ app: 'play', kind: 'play-usage', ver, device: device(), rounds });

    const meta = { id: 'npl-' + rounds[0].id, kind: 'play-usage', role: 'usage', label: rounds.length + '판', created: new Date().toISOString(), raw_bytes: text.length };
    const r = await fetch(URL_ + '?action=upload', { method: 'POST', headers: { 'Content-Type': 'application/gzip', 'x-lab-key': a.key, 'x-lab-device': a.device, 'x-lab-meta': b64(JSON.stringify(meta)) }, body: await gzip(text) });
    const j = await r.json(); if (!j || !j.ok) throw new Error('fail');
    const sent = new Set(rounds.map(x => x.id));
    write(LS_Q, read(LS_Q, []).filter(x => !sent.has(x.id)));
  } catch (e) { retryAt = Date.now() + 2 * 60000; }
  sending = false;
}
function tick() {
  if (busy()) return;
  const q = read(LS_Q, []); if (!q.length) return;
  if (q.length >= BATCH || idleMs() > IDLE_MS || Date.now() - Date.parse(q[0].at) > OLD_MS) flush();
}
export function startUsage(o) {
  ver = o.version; busy = o.busy; idleMs = o.idleMs;
  if (LOCAL) return;
  checkConsent();
  setInterval(checkConsent, 60000);
  setInterval(tick, 20000);
  addEventListener('online', checkConsent);
}
