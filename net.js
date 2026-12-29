/* Online matches: packs the whole field into one small text message, and unpacks it. No page or network code here, so it runs in Node too. */
(function (root) {
'use strict';
const PHASES = ['pre', 'auto', 'trans', 'teleop', 'settle', 'done', 'practice'], SCORE = ['autoTips', 'teleTips', 'leave', 'autoPark', 'park', 'cell', 'garden', 'flower', 'bottom', 'fouls', 'total'];
const STATE = ['free', 'held', 'flower', 'out'], COL = ['yellow', 'red', 'blue'], TAU = Math.PI * 2;
const lim = (v, a, b) => v < a ? a : v > b ? b : v;
function pack(sim) { // returns { b: base64 field, s: status lines }
  const u = [], b8 = v => u.push(lim(Math.round(v) || 0, 0, 255)), b16 = v => { v = lim(Math.round(v) || 0, 0, 65535); u.push(v & 255, v >> 8); }, pos = v => b16((v + 160) * 200), ang = v => b16(((v % TAU) + TAU) % TAU / TAU * 65535), unit = v => b8(v * 200);
  b16(sim.t * 100 % 65536); b8(PHASES.indexOf(sim.phase)); b16(Math.max(0, sim.clock) * 100);
  for (const h of sim.hives) { b16((h.th + 1) * 30000); b8((h.stable > 0 ? 1 : 0) + (h.go ? 2 : 0)); }
  for (const a of ['red', 'blue']) for (const k of SCORE) b16(sim.score[a][k]);
  b8(sim.robots.length);
  for (const r of sim.robots) {
    b8(r.seat); pos(r.x); pos(r.z); ang(r.h); ang(r.tur); unit((r.hood || 1) / 2); unit(r.arm); unit(r.lift); unit(r.spin); unit(r.pull || 0); b8(r.intake + 1); b8((r.w + 16) * 7.9); b16(r.shots);
    b8((r.left ? 1 : 0) + (r.parked ? 2 : 0) + (r.sol && r.sol.ok ? 4 : 0) + (r.ai ? 8 : 0) + (r.wall > 0.5 ? 16 : 0) + (r.s.two ? 32 : 0)); b8(r.held.length); for (const b of r.held) b8(b.id); if (r.s.two) { ang(r.tur2 || 0); unit((r.hood2 || 1) / 2); }
  }
  b8(sim.balls.length);
  for (const b of sim.balls) { b8(STATE.indexOf(b.st) + 4 * COL.indexOf(b.col)); if (b.st === 'free' || b.st === 'flower') { pos(b.x); pos(b.z); b16((b.y + 5) * 200); } }
  let t = ''; for (const v of u) t += String.fromCharCode(v);
  return { b: btoa(t), s: sim.robots.map(r => r.status || (r.sol && !r.sol.ok && r.sol.why ? '~' + r.sol.why : '')) };
}
function unpack(m) { // throws on a damaged message
  const t = atob(m.b), n = t.length; let i = 0; const b8 = () => { if (i >= n) throw new Error('short'); return t.charCodeAt(i++); }, b16 = () => b8() + b8() * 256, pos = () => b16() / 200 - 160, ang = () => { const v = b16() / 65535 * TAU; return v > Math.PI ? v - TAU : v; }, unit = () => b8() / 200;
  const o = { t: b16() / 100, phase: PHASES[b8()] || 'pre', clock: b16() / 100, hives: [], score: {}, robots: [], balls: [] };
  for (let k = 0; k < 2; k++) { const th = b16() / 30000 - 1, f = b8(); o.hives.push({ th, stable: f & 1 ? 1 : -1, go: f & 2 ? 1 : 0 }); }
  for (const a of ['red', 'blue']) { const q = o.score[a] = {}; for (const k of SCORE) q[k] = b16(); }
  for (let k = b8(); k > 0; k--) {
    const r = { seat: b8(), x: pos(), z: pos(), h: ang(), tur: ang(), hood: unit() * 2, arm: unit(), lift: unit(), spin: unit(), pull: unit(), intake: b8() - 1, w: b8() / 7.9 - 16, shots: b16() }, f = b8();
    r.left = !!(f & 1); r.parked = !!(f & 2); r.ok = !!(f & 4); r.ai = !!(f & 8); r.up = !!(f & 16); r.held = []; for (let q = b8(); q > 0; q--) r.held.push(b8()); if (f & 32) { r.tur2 = ang(); r.hood2 = unit() * 2; } const s = m.s && m.s[o.robots.length]; r.status = typeof s === 'string' ? s.slice(0, 80) : ''; o.robots.push(r);
  }
  for (let k = b8(); k > 0; k--) { const f = b8(), st = STATE[f & 3], b = { st, col: COL[f >> 2] || 'yellow' }; if (st === 'free' || st === 'flower') { b.x = pos(); b.z = pos(); b.y = b16() / 200 - 5; } o.balls.push(b); }
  return o;
}
const mix = (a, b, k) => a + (b - a) * k, turn = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };
function show(sim, A, B, k, dt) { // draw the moment k of the way from message A to message B onto a sim that is never stepped
  sim.phase = B.phase; sim.clock = A.phase === B.phase ? mix(A.clock, B.clock, k) : B.clock; sim.t = B.t;
  sim.hives.forEach((h, i) => { h.th = mix(A.hives[i].th, B.hives[i].th, k); h.stable = B.hives[i].stable; h.go = B.hives[i].go; });
  for (const a of ['red', 'blue']) Object.assign(sim.score[a], B.score[a]);
  for (let i = sim.balls.length; i < B.balls.length; i++) sim.ball(B.balls[i].col === 'yellow' ? 'pollen' : 'nectar', B.balls[i].col, 0, -20, 0);
  B.balls.forEach((q, i) => {
    const b = sim.balls[i], p = A.balls[i]; b.st = q.st; if (q.x === undefined) return; let x = q.x, y = q.y, z = q.z;
    if (p && p.x !== undefined && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 60) { x = mix(p.x, x, k); y = mix(p.y, y, k); z = mix(p.z, z, k); }
    if (dt > 0) { b.vx = (x - b.x) / dt; b.vz = (z - b.z) / dt; if (Math.hypot(b.vx, b.vz) > 500) b.vx = b.vz = 0; } b.x = x; b.y = y; b.z = z;
  });
  for (const q of B.robots) {
    const r = sim.robots.find(o => o.seat === q.seat), p = A.robots.find(o => o.seat === q.seat) || q; if (!r) continue; const x = mix(p.x, q.x, k), z = mix(p.z, q.z, k);
    if (dt > 0) { r.vx = lim((x - r.x) / dt, -200, 200); r.vz = lim((z - r.z) / dt, -200, 200); } r.x = x; r.z = z; r.h = turn(p.h, q.h, k); r.tur = turn(p.tur, q.tur, k); if (q.tur2 !== undefined) { r.tur2 = turn(p.tur2 === undefined ? q.tur2 : p.tur2, q.tur2, k); r.hood2 = q.hood2; }
    for (const f of ['hood', 'arm', 'lift', 'spin', 'pull', 'w']) r[f] = mix(p[f], q[f], k); r.wall = lim((r.wall || 0) + (q.up ? 4 : -4) * dt, 0, 1); r.intake = q.intake; r.shots = q.shots; r.left = q.left; r.parked = q.parked; r.ai = q.ai;
    r.held = q.held.map(id => sim.balls[id]).filter(Boolean); r.sol = q.ok ? { ok: true } : q.status[0] === '~' ? { why: q.status.slice(1) } : null; r.status = q.status[0] === '~' ? '' : q.status;
  }
}
// A guest's own robot moves the moment they push the stick. The host still decides where it really is: each host message says which of our
// controls it had used, so the difference from where we thought we were at that moment is pulled in gently.
class Ghost {
  constructor(r) { Object.assign(this, { s: r.s, quick: true, x: r.x, z: r.z, h: r.h, vx: 0, vz: 0, w: 0, past: [], sent: new Map() }); }
  step(sim, c, dt, now, real) { // c: this moment's controls; real: the host's robot as drawn, for the moves the host makes by itself
    c = { ...c }; if (c.world) { const a = Math.cos(this.h), b = Math.sin(this.h), x = c.f, z = c.s; c.f = x * a + z * b; c.s = -x * b + z * a; }
    const e = 1 - Math.exp(-9 * dt), aim = c.shoot && this.s.fixed && this.s.align && real.held.length, put = (c.placeP || c.placeN && sim.endgame()) && this.s.lift;
    if (put) { this.x = mix(this.x, real.x, e); this.z = mix(this.z, real.z, e); this.h = turn(this.h, real.h, e); this.vx = this.vz = this.w = 0; }
    else { if (aim) c.r = 0; for (let n = Math.max(1, Math.round(dt * 120)), i = 0; i < n; i++) { sim.drive(this, c, dt / n); sim.bump(this, real); sim.fieldCollide(this); } if (aim) { this.w = 0; this.h = turn(this.h, real.h, e); } }
    this.easy = aim || put; this.past.push({ t: now, x: this.x, z: this.z, h: this.h }); if (this.past.length > 200) this.past.shift();
  }
  hear(q, seq, age) { // q: the host's robot; it had used our message `seq` for `age` ms
    const at = this.sent.get(seq); if (at === undefined || !this.past.length) return; const t = at + age; let i = this.past.length - 1; while (i > 0 && this.past[i].t > t) i--; const p = this.past[i], n = this.past[i + 1], f = n ? lim((t - p.t) / (n.t - p.t || 1), 0, 1) : 0;
    const dx = q.x - (n ? mix(p.x, n.x, f) : p.x), dz = q.z - (n ? mix(p.z, n.z, f) : p.z), hh = n ? turn(p.h, n.h, f) : p.h, far = Math.hypot(dx, dz), k = far > 24 ? 1 : 0.18, dh = this.easy ? 0 : (turn(hh, q.h, 1) - hh) * k;
    for (const o of [this, ...this.past]) { o.x += dx * k; o.z += dz * k; o.h += dh; } for (const s of this.sent.keys()) if (s < seq) this.sent.delete(s);
  }
}
// How far behind a guest draws the match. Pictures of the field never arrive evenly, so a guest waits just long enough for the late ones:
// little on a good connection, more on a bad one. It grows quickly when pictures come late and shrinks slowly.
class Lag {
  constructor(first) { this.delay = first; this.q = []; }
  add(at, t) { // at: when a picture arrived; t: its moment in the match, both in ms
    const q = this.q, l = q[q.length - 1]; if (l && t < l.t) return this.delay; q.push({ at, t }); if (q.length > 60) q.shift(); if (q.length < 8) return this.delay;
    let off = Infinity; for (const p of q) off = Math.min(off, p.at - p.t); const late = q.map(p => p.at - p.t - off).sort((a, b) => a - b), gaps = q.slice(1).map((p, i) => p.t - q[i].t).sort((a, b) => a - b), want = lim(late[Math.floor(q.length * 0.95)] + gaps[Math.floor(gaps.length * 0.8)] + 8, 60, 320);
    this.delay += (want - this.delay) * (want > this.delay ? 0.25 : 0.05); return this.delay;
  }
}
const num = (v, a, b) => { v = +v; return Number.isFinite(v) ? lim(v, a, b) : 0; };
const cleanInput = q => { q = Array.isArray(q) ? q : []; return { f: num(q[0], -1, 1), s: num(q[1], -1, 1), r: num(q[2], -1, 1), shoot: !!q[3], placeP: !!q[4], placeN: !!q[5], intake: num(q[6], -1, 1), power: num(q[7], 150, 330) || 205, world: !!q[8], block: !!q[9], fire: q[10] === undefined ? null : num(q[10], 0, 2) }; };   // fire: the autoshooter. null: an older version that does not send it
// Robot colours travel as one short text: a hex colour or nothing for each part, in this order.
const PARTS = ['frame', 'panels', 'base', 'wheels', 'intake', 'shooter', 'arm', 'lift', 'wall'];
const cleanCol = v => { const L = String(typeof v === 'string' ? v : '').toLowerCase().split(','), o = PARTS.map((_, i) => /^[0-9a-f]{6}$/.test(L[i] || '') ? L[i] : ''); return o.some(Boolean) ? o.join(',') : ''; };
const cleanSeat = (q, BB) => { // another player's robot and settings: nothing in it is trusted, and only legal robots get through. Driving in auto is allowed here for fun, though real FTC rules (G401) do not
  q = q && typeof q === 'object' ? q : {}; const bot = typeof q.bot === 'string' && Object.prototype.hasOwnProperty.call(BB.BASES, q.bot) ? q.bot : 'turret', st = q.startAt;
  return { bot, params: BB.legal(BB.cleanParams(bot, q.params)), autoAim: q.autoAim !== false, playerAuto: !!q.playerAuto && !q.playerDrive, playerDrive: !!q.playerDrive, playerFire: !!q.playerFire, enough: !!q.enough, startAt: st && Number.isFinite(st.at) && Number.isFinite(st.h) ? { at: lim(st.at, 0, BB.START_LEN), h: lim(st.h, -180, 180) } : null, name: cleanName(q.name), team: String(q.team || '').replace(/\D/g, '').slice(0, 5), col: cleanCol(q.col) };
};
const cleanName = v => String(v || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16) || 'Player';
const slimSeat = (q, BB) => { const d = BB.BASES[q.bot].p, params = {}; for (const k in q.params) if (q.params[k] !== d[k]) params[k] = q.params[k]; if ('acc' in params) params.accm = q.params.accm; return { ...q, params, col: q.col || undefined }; };   // only what differs from the stock robot
// ---- match chat ---- checked by whoever writes, by the host and by whoever reads. Bad words become stars; links, emails and phone numbers are not sent. It can't catch everything
const LINK = /https?:|www\.|\S@\S|[\p{L}\p{N}-]\.(com|net|org|gg|io|dev|me|co|app|xyz|tv|ly|us|link|site)\b/iu, NUMBER = /(?:\d[\s().-]*){7,}/;
const SWEAR = /^(f+u+c+k|s+h+i+t|b+i+t+c+h|n+i+g+g|f+a+g+(g?o?t)?s?$|c+u+n+t|r+a+p+(e|ist)|p+o+r+n|p+e+n+i+s|v+a+g+i+n|w+h+o+r+e|s+l+u+t|r+e+t+a+r+d|motherf)/;
const badSay = t => LINK.test(t) ? 'Links and emails are not allowed in chat.' : NUMBER.test(t) ? 'Phone numbers are not allowed in chat.' : '';
const cleanSay = s => { s = (typeof s === 'string' ? s.slice(0, 400).normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim() : '').slice(0, 120); return badSay(s) ? '' : s.replace(/\S+/g, w => SWEAR.test(w.toLowerCase().replace(/[013457$@!]/g, d => 'oieastsai'['013457$@!'.indexOf(d)]).replace(/[^a-z]/g, '')) ? '****' : w); };
const cleanChat = l => (Array.isArray(l) ? l.slice(-10) : []).map(m => m && typeof m === 'object' && Number.isSafeInteger(m.k) && m.k > 0 && typeof m.i === 'string' ? { k: m.k, i: m.i.slice(0, 64), n: String(m.n || 'Player').replace(/[^\p{L}\p{N} _.'&!,-]/gu, '').slice(0, 40) || 'Player', t: cleanSay(m.t) } : null).filter(m => m && m.t);
const api = { Lag, badSay, cleanSay, cleanChat, Ghost, pack, unpack, show, cleanInput, cleanSeat, cleanCol, PARTS, cleanName, slimSeat, SCORE };
if (typeof module !== 'undefined') module.exports = api; else root.NET = api;
})(typeof self !== 'undefined' ? self : this);
