/* Replays: writes a match down as small pictures of the whole field, ten each second, and reads them back. It never plays the physics again,
   so a replay looks the same on every device and still works after the game changes. No page code here, so it runs in Node too. */
(function (root) {
'use strict';
const PHASES = ['pre', 'auto', 'trans', 'teleop', 'settle', 'done', 'practice'], SCORE = ['autoTips', 'teleTips', 'leave', 'autoPark', 'park', 'cell', 'garden', 'flower', 'bottom', 'fouls', 'total'];
const ST = ['free', 'held', 'flower', 'out'], COL = ['yellow', 'red', 'blue'], NG = 28, NR = 15, MOST = 1700, KEY = 50, GAP = 0.1, BIG = 24e6, TAU = Math.PI * 2;
const EVENTS = ['start', 'shot', 'grab', 'flower', 'tip', 'crash', 'autoEnd', 'count', 'teleop', 'endgame', 'twenty', 'ten', 'end', 'done', 'foul', 'pin', 'pinOff'];
const wrap = v => { v = (v || 0) % TAU; return v > Math.PI ? v - TAU : v < -Math.PI ? v + TAU : v; }, R = v => Math.round(v) || 0, lim = (v, a, b) => v < a ? a : v > b ? b : v;
const blank = robots => ({ g: new Int32Array(NG), r: Array.from({ length: robots }, () => new Int32Array(NR)), held: Array.from({ length: robots }, () => []), n: 0, st: new Uint8Array(MOST), x: new Int16Array(MOST), y: new Int16Array(MOST), z: new Int16Array(MOST) });
class Writer {
  constructor(robots) { this.s = blank(robots); this.buf = new Uint8Array(1 << 16); this.p = 0; this.n = 0; this.t = 0; this.full = false; this.u(robots); }
  b(v) { if (this.p >= this.buf.length) { const q = new Uint8Array(this.buf.length * 2); q.set(this.buf); this.buf = q; } this.buf[this.p++] = v; }
  u(v) { v = Math.max(0, v); while (v > 127) { this.b(v % 128 + 128); v = Math.floor(v / 128); } this.b(v); }
  z(v) { this.u(v < 0 ? -v * 2 - 1 : v * 2); }
  diff(old, now) { let m = 0; for (let i = 0; i < now.length; i++) if (old[i] !== now[i]) m += 2 ** i; this.u(m); for (let i = 0; i < now.length; i++) if (old[i] !== now[i]) { this.z(now[i] - old[i]); old[i] = now[i]; } }
  add(sim, t) { // t: seconds since the start
    if (this.full) return; const S = this.s, ms = Math.max(1, R((t - this.t) * 1000)); this.u(this.n ? ms : 0); this.t = this.n ? this.t + ms / 1000 : t; this.n++;
    const g = [PHASES.indexOf(sim.phase), R(Math.max(0, sim.clock) * 100)]; for (const h of sim.hives) g.push(R(h.th * 10000), (h.stable > 0 ? 1 : 0) + (h.go ? 2 : 0)); for (const a of ['red', 'blue']) for (const k of SCORE) g.push(R(sim.score[a][k])); this.diff(S.g, g);
    sim.robots.forEach((r, i) => {
      this.diff(S.r[i], [R(r.x * 20), R(r.z * 20), R(wrap(r.h) * 1000), R(wrap(r.tur) * 1000), R((r.hood || 1) * 200), R(r.arm * 100), R(r.lift * 100), R(r.spin * 50), R((r.pull || 0) * 100), R(r.w * 10), r.shots | 0, (r.left ? 1 : 0) + (r.parked ? 2 : 0) + (r.ai ? 4 : 0) + (r.wall > 0.5 ? 8 : 0) + (r.s.two ? 16 : 0), r.intake + 1, R(wrap(r.tur2) * 1000), R((r.hood2 || 1) * 200)]);
      const A = S.held[i], B = r.held.map(b => b.id).filter(d => d < MOST); let p = 0, q = 0; while (p < A.length && p < B.length && A[p] === B[p]) p++; while (q < A.length - p && q < B.length - p && A[A.length - 1 - q] === B[B.length - 1 - q]) q++;   // most of the time only the first or last ball changed
      if (p === A.length && p === B.length) this.u(0); else { this.u(1 + p); this.u(q); this.u(B.length - p - q); for (let k = p; k < B.length - q; k++) this.u(B[k]); S.held[i] = B; }
    });
    const n = Math.min(MOST, sim.balls.length), L = []; for (let i = 0; i < n; i++) {
      const b = sim.balls[i], k = Math.max(0, ST.indexOf(b.st === 'gone' ? 'out' : b.st)), st = k + 4 * COL.indexOf(b.col), x = R(lim(b.x, -1500, 1500) * 20), y = R(lim(b.y, -100, 1500) * 20), z = R(lim(b.z, -1500, 1500) * 20), here = k === 0 || k === 2;
      if (i >= S.n || S.st[i] !== st || here && (Math.abs(x - S.x[i]) > 1 || Math.abs(y - S.y[i]) > 1 || Math.abs(z - S.z[i]) > 1)) L.push([i, st, here, x, y, z]);
    }
    this.u(n); this.u(L.length); let was = 0; for (const [i, st, here, x, y, z] of L) { this.u(i - was); was = i; this.b(st); S.st[i] = st; if (here) { this.z(x - S.x[i]); this.z(y - S.y[i]); this.z(z - S.z[i]); S.x[i] = x; S.y[i] = y; S.z[i] = z; } } S.n = n;
    if (this.p > BIG) this.full = true;
  }
  done() { return this.buf.slice(0, this.p); }
}
class Reader { // throws on a damaged replay
  constructor(buf) {
    this.buf = buf; this.p = 0; const robots = this.u(); if (robots < 1 || robots > 4) throw new Error('robots'); this.robots = robots; this.s = blank(robots); this.times = []; this.keys = []; this.i = -1; let t = 0;
    while (this.p < buf.length) { const i = this.times.length; if (i % KEY === 0) this.keys.push(this.save()); if (i > 40000) throw new Error('long'); t += this.step() / 1000; this.times.push(t); } if (this.times.length < 2) throw new Error('empty'); this.length = t; this.load(this.keys[0], -1);
  }
  b() { if (this.p >= this.buf.length) throw new Error('short'); return this.buf[this.p++]; }
  u() { let v = 0, k = 1, b; do { b = this.b(); v += (b & 127) * k; k *= 128; if (k > 2 ** 49) throw new Error('number'); } while (b > 127); return v; }
  z() { const v = this.u(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  diff(a) { const m = this.u(); for (let i = 0; i < a.length; i++) if (Math.floor(m / 2 ** i) % 2) a[i] += this.z(); }
  step() { // reads the next picture
    const S = this.s, dt = this.u(); this.diff(S.g);
    for (let i = 0; i < this.robots; i++) { this.diff(S.r[i]); const p = this.u(); if (p) { const q = this.u(), n = this.u(), A = S.held[i], B = A.slice(0, p - 1); if (n > MOST || q > A.length) throw new Error('held'); for (let k = 0; k < n; k++) B.push(Math.min(MOST - 1, this.u())); S.held[i] = q ? B.concat(A.slice(A.length - q)) : B; } }
    const n = this.u(), L = this.u(); if (n > MOST || L > n) throw new Error('balls'); let i = 0; for (let k = 0; k < L; k++) { i += this.u(); if (i >= n) throw new Error('ball'); const f = S.st[i] = this.b(); if ((f & 3) === 0 || (f & 3) === 2) { S.x[i] += this.z(); S.y[i] += this.z(); S.z[i] += this.z(); } } S.n = n; return dt;
  }
  save() { const S = this.s; return { p: this.p, g: S.g.slice(), r: S.r.map(q => q.slice()), held: S.held.map(q => q.slice()), n: S.n, st: S.st.slice(), x: S.x.slice(), y: S.y.slice(), z: S.z.slice() }; }
  load(k, i) { this.p = k.p; this.s = { g: k.g.slice(), r: k.r.map(q => q.slice()), held: k.held.map(q => q.slice()), n: k.n, st: k.st.slice(), x: k.x.slice(), y: k.y.slice(), z: k.z.slice() }; this.i = i; }
  at(i) { // picture i, in the shape NET.show wants
    i = lim(i, 0, this.times.length - 1); if (i < this.i || i - this.i > KEY) { const k = Math.floor(i / KEY); this.load(this.keys[k], k * KEY - 1); } while (this.i < i) { this.step(); this.i++; }
    const S = this.s, g = S.g, o = { t: this.times[i], phase: PHASES[g[0]] || 'pre', clock: g[1] / 100, hives: [0, 1].map(k => ({ th: g[2 + k * 2] / 10000, stable: g[3 + k * 2] & 1 ? 1 : -1, go: g[3 + k * 2] & 2 ? 1 : 0 })), score: { red: {}, blue: {} }, robots: [], balls: new Array(S.n) };
    ['red', 'blue'].forEach((a, k) => SCORE.forEach((n, j) => { o.score[a][n] = g[6 + k * 11 + j]; }));
    S.r.forEach((r, k) => { const f = r[11], q = { x: r[0] / 20, z: r[1] / 20, h: r[2] / 1000, tur: r[3] / 1000, hood: r[4] / 200, arm: r[5] / 100, lift: r[6] / 100, spin: r[7] / 50, pull: r[8] / 100, w: r[9] / 10, shots: r[10], left: !!(f & 1), parked: !!(f & 2), ai: !!(f & 4), up: !!(f & 8), ok: false, intake: r[12] - 1, held: S.held[k].slice(), status: '' }; if (f & 16) { q.tur2 = r[13] / 1000; q.hood2 = r[14] / 200; } o.robots.push(q); });
    for (let k = 0; k < S.n; k++) { const f = S.st[k], b = o.balls[k] = { st: ST[f & 3], col: COL[f >> 2] || 'yellow' }; if ((f & 3) === 0 || (f & 3) === 2) { b.x = S.x[k] / 20; b.y = S.y[k] / 20; b.z = S.z[k] / 20; } }
    return o;
  }
  find(t) { let a = 0, b = this.times.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.times[m] <= t) a = m; else b = m - 1; } return a; }   // the last picture at or before t
}
// ---- one file: what the match was, then the pictures, squeezed ----
async function squeeze(bytes, way, most) { const S = root[way]; if (!S) throw new Error('old browser'); const r = new Blob([bytes]).stream().pipeThrough(new S('gzip')).getReader(), L = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel(); throw new Error('big'); } L.push(value); } const o = new Uint8Array(n); n = 0; for (const c of L) { o.set(c, n); n += c.length; } return o; }
async function pack(meta, body) { const m = new TextEncoder().encode(JSON.stringify(meta)), o = new Uint8Array(4 + m.length + body.length); new DataView(o.buffer).setUint32(0, m.length); o.set(m, 4); o.set(body, 4 + m.length); return squeeze(o, 'CompressionStream', 1e9); }
async function open(file, BB, NET) { const o = await squeeze(file, 'DecompressionStream', BIG * 1.5), n = new DataView(o.buffer).getUint32(0); if (n > o.length - 4) throw new Error('damaged'); return { meta: cleanMeta(JSON.parse(new TextDecoder().decode(o.subarray(4, 4 + n))), BB, NET), reader: new Reader(o.subarray(4 + n)) }; }
const num = (v, a, b) => { v = +v; return Number.isFinite(v) ? lim(v, a, b) : 0; };
function cleanMeta(m, BB, NET) { // a replay can come from another player, so nothing in it is trusted
  m = m && typeof m === 'object' ? m : {}; const seats = [0, 1, 2, 3].map(i => { const q = Array.isArray(m.seats) ? m.seats[i] : null; if (!q || typeof q !== 'object') return false; const bot = typeof q.bot === 'string' && Object.prototype.hasOwnProperty.call(BB.BASES, q.bot) ? q.bot : 'turret', boss = !!q.boss; return { bot, boss, hum: !!q.hum, params: boss ? BB.cpuParams(bot, true) : BB.cleanParams(bot, q.params), team: String(q.team || '').replace(/\D/g, '').slice(0, 5), col: NET.cleanCol(q.col) }; });
  if (!seats.some(Boolean)) throw new Error('robots'); const mine = num(m.mine, 0, 3) | 0;
  return { solo: !!m.solo, mine: seats[mine] ? mine : seats.findIndex(Boolean), seats, ev: (Array.isArray(m.ev) ? m.ev : []).slice(0, 30000).filter(q => Array.isArray(q) && q[1] && EVENTS.includes(q[1].type) && (['red', 'blue'].includes(q[1].a) || !['tip', 'foul'].includes(q[1].type))).map(([i, e]) => [num(i, 0, 40000) | 0, { type: e.type, ...(['red', 'blue'].includes(e.a) ? { a: e.a } : {}), id: num(e.id, -1, 3), rule: String(e.rule || '').slice(0, 90), pts: num(e.pts, 0, 1000), n: num(e.n, 0, 1000), v: num(e.v, -1000, 1000) }]) };
}
const api = { Writer, Reader, pack, open, cleanMeta, EVENTS, GAP };
if (typeof module !== 'undefined') module.exports = api; else root.TAPE = api;
})(typeof self !== 'undefined' ? self : globalThis);
