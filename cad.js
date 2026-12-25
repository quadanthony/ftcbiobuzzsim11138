/* Shrinks big STL robot models to something a browser can draw: grid clustering while streaming, hidden-part removal,
   then quadric edge collapse. Used in the page for uploads and offline for the built-in 11138 robot. */
(function (root) {
'use strict';
const tick = () => new Promise(r => setTimeout(r, 0));
const triples = () => { // numbers every different (x, y, z) of whole numbers from 0 up
  let cap = 1 << 16, tab = new Int32Array(cap), X = new Int32Array(cap >> 1), Y = new Int32Array(cap >> 1), Z = new Int32Array(cap >> 1); const o = { n: 0, get X() { return X; }, get Y() { return Y; }, get Z() { return Z; } };
  const spot = (x, y, z) => { let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ h >>> 13) & (cap - 1); }, grow = a => { const b = new Int32Array(cap >> 1); b.set(a); return b; };
  o.add = (x, y, z) => {
    let h = spot(x, y, z), v; while ((v = tab[h])) { v--; if (X[v] === x && Y[v] === y && Z[v] === z) return v; h = (h + 1) & (cap - 1); }
    if (o.n + 1 > cap >> 1) { cap *= 2; X = grow(X); Y = grow(Y); Z = grow(Z); tab = new Int32Array(cap); for (let i = 0; i < o.n; i++) { let k = spot(X[i], Y[i], Z[i]); while (tab[k]) k = (k + 1) & (cap - 1); tab[k] = i + 1; } h = spot(x, y, z); while (tab[h]) h = (h + 1) & (cap - 1); }
    X[o.n] = x; Y[o.n] = y; Z[o.n] = z; tab[h] = ++o.n; return o.n - 1;
  }; return o;
};
// read(offset, length) -> ArrayBuffer. opt.part(cx, cy, cz, color) -> part index or -1 to drop.
async function shrink(read, size, opt = {}, onProgress = () => {}) {
  const head = new Uint8Array(await read(0, Math.min(size, 84))), txt = String.fromCharCode(...head), dv = new DataView(head.buffer);
  const n = size >= 84 ? dv.getUint32(80, true) : 0; let src, count;
  if (n > 0 && 84 + n * 50 <= size + 2) { count = n; src = async (i, m) => { const d = new DataView(await read(84 + i * 50, m * 50)); return { d, m }; }; }
  else { // text STL
    if (!/^\s*solid/i.test(txt)) throw new Error('That is not an STL file.');
    if (size > 2e8) throw new Error('Text STL files over 200 MB are too big. Export it as binary STL.');
    const s = new TextDecoder().decode(await read(0, size)), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, v = []; let q; while ((q = re.exec(s))) v.push(+q[1], +q[2], +q[3]);
    count = v.length / 9 | 0; const b = new DataView(new ArrayBuffer(count * 50)); for (let i = 0; i < count; i++) for (let k = 0; k < 9; k++) b.setFloat32(i * 50 + 12 + k * 4, v[i * 9 + k], true);
    src = async (i, m) => ({ d: new DataView(b.buffer, i * 50, m * 50), m });
  }
  if (!count) throw new Error('No triangles found in that file.');
  const colored = /COLOR=/.test(txt), CH = 200000, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < count; i += CH) {
    const { d, m } = await src(i, Math.min(CH, count - i));
    for (let t = 0; t < m; t++) for (let k = 0; k < 9; k++) { const x = d.getFloat32(t * 50 + 12 + k * 4, true), a = k % 3; if (x < mn[a]) mn[a] = x; if (x > mx[a]) mx[a] = x; }
    onProgress(0.3 * i / count); await tick();
  }
  const dim = mn.map((a, i) => mx[i] - a), big = Math.max(...dim); if (!(big > 0) || !isFinite(big)) throw new Error('That model has no size.');
  const cell = big / (opt.grid || 150), N = dim.map(d => Math.floor(d / cell) + 1), parts = [];
  const whole = opt.pieces ? await solids(src, count, mn, big, CH) : null;   // which separate solid each triangle belongs to
  const color = a => { let r, g, b; if (colored) { if (a & 0x8000) return -1; r = a & 31; g = a >> 5 & 31; b = a >> 10 & 31; } else { if (!(a & 0x8000)) return -1; b = a & 31; g = a >> 5 & 31; r = a >> 10 & 31; } return r << 10 | g << 5 | b; };
  const P = i => parts[i] || (parts[i] = { id: triples(), sx: [], sy: [], sz: [], w: [], tri: [], col: [], seen: triples() });
  for (let i = 0; i < count; i += CH) {
    const { d, m } = await src(i, Math.min(CH, count - i)), v = new Float64Array(9), id = [0, 0, 0];
    for (let t = 0; t < m; t++) {
      for (let k = 0; k < 9; k++) v[k] = d.getFloat32(t * 50 + 12 + k * 4, true);
      const c = color(d.getUint16(t * 50 + 48, true)), pi = opt.part ? opt.part((v[0] + v[3] + v[6]) / 3, (v[1] + v[4] + v[7]) / 3, (v[2] + v[5] + v[8]) / 3, c) : 0; if (pi < 0) continue;
      const one = whole ? whole[i + t] : 0; if (one < 0) continue;   // too small to see
      const p = P(pi), K = [0, 1, 2].map(j => Math.floor((v[j * 3] - mn[0]) / cell) + N[0] * (Math.floor((v[j * 3 + 1] - mn[1]) / cell) + N[1] * Math.floor((v[j * 3 + 2] - mn[2]) / cell)));
      if (K[0] === K[1] || K[1] === K[2] || K[0] === K[2]) continue;
      for (let j = 0; j < 3; j++) { const q = p.id.add(K[j], one, 0); if (q === p.w.length) { p.sx.push(0); p.sy.push(0); p.sz.push(0); p.w.push(0); } p.sx[q] += v[j * 3]; p.sy[q] += v[j * 3 + 1]; p.sz[q] += v[j * 3 + 2]; p.w[q]++; id[j] = q; }
      const a = Math.min(id[0], id[1], id[2]), z = Math.max(id[0], id[1], id[2]), had = p.seen.n; if (p.seen.add(a, id[0] + id[1] + id[2] - a - z, z) < had) continue;
      p.tri.push(id[0], id[1], id[2]); p.col.push(whole ? one * 65536 + c + 1 : c);
    }
    onProgress(0.3 + 0.4 * i / count); await tick();
  }
  const M = parts.map(p => { if (!p) return null; const nv = p.w.length, pos = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { pos[i * 3] = p.sx[i] / p.w[i]; pos[i * 3 + 1] = p.sy[i] / p.w[i]; pos[i * 3 + 2] = p.sz[i] / p.w[i]; } return { pos, tri: p.tri, col: p.col }; });
  cull(M, mn, mx, cell); onProgress(0.75); await tick();
  const tot = M.reduce((s, m) => s + (m ? m.col.length : 0), 0), target = opt.target || 40000;
  for (let i = 0; i < M.length; i++) if (M[i]) { await simplify(M[i], Math.max(80, Math.round(target * M[i].col.length / tot))); onProgress(0.75 + 0.25 * (i + 1) / M.length); await tick(); }
  if (whole) for (const m of M) if (m) { m.pc = Array.from(m.col, v => v >>> 16); m.col = Array.from(m.col, v => (v & 65535) - 1); }
  return { parts: M, mn, mx, count };
}
// Pieces of a CAD file: triangles that share corners belong to the same solid. Numbered from 1, biggest first; 0 is the crumbs past the last number.
const find = (up, i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
async function solids(src, count, mn, big, CH) { // -1 is a piece too small to see, like a screw
  if (count > 60e6) return null; const V = triples(), q = 2e6 / big, one = new Int32Array(count); let up = new Int32Array(1 << 16);
  for (let i = 0; i < count; i += CH) {
    const { d, m } = await src(i, Math.min(CH, count - i)), v = [0, 0, 0];
    for (let t = 0; t < m; t++) {
      for (let j = 0; j < 3; j++) { const o = t * 50 + 12 + j * 12, n = V.n, a = v[j] = V.add(Math.round((d.getFloat32(o, true) - mn[0]) * q), Math.round((d.getFloat32(o + 4, true) - mn[1]) * q), Math.round((d.getFloat32(o + 8, true) - mn[2]) * q)); if (a === n) { if (n >= up.length) { const u = new Int32Array(up.length * 2); u.set(up); up = u; } up[n] = n; } }
      const a = find(up, v[0]); up[find(up, v[1])] = a; up[find(up, v[2])] = a; one[i + t] = v[0];
    }
    await tick();
  }
  const n = V.n, size = new Int32Array(n), lo = [0, 1, 2].map(() => new Int32Array(n).fill(2e9)), hi = [0, 1, 2].map(() => new Int32Array(n)), A = [V.X, V.Y, V.Z]; for (let i = 0; i < count; i++) size[one[i] = find(up, one[i])]++;
  for (let i = 0; i < n; i++) { const w = find(up, i); for (let a = 0; a < 3; a++) { const x = A[a][i]; if (x < lo[a][w]) lo[a][w] = x; if (x > hi[a][w]) hi[a][w] = x; } }
  const L = [], dia = i => Math.hypot(hi[0][i] - lo[0][i], hi[1][i] - lo[1][i], hi[2][i] - lo[2][i]); let sum = 0, tiny = 0; for (let i = 0; i < n; i++) if (size[i]) { const d = dia(i), a = d * d; sum += a; if (d < 2e6 * 0.02) tiny += a; L.push(i); }
  const least = tiny < sum * 0.4 ? 2e6 * 0.02 : 0, no = new Int32Array(n), D = new Float64Array(n); for (const i of L) D[i] = dia(i); L.sort((a, b) => D[b] - D[a]).forEach((v, i) => { no[v] = D[v] < least ? -1 : i < 32000 ? i + 1 : 0; });
  for (let i = 0; i < count; i++) one[i] = no[one[i]]; return one;
}
// The same for a model that is already packed. Older uploads did not keep their piece numbers.
function pieces(m) {
  const n = m.tri.length / 3; if (m.pc && m.pc.length === n) return m.pc; const up = Int32Array.from({ length: m.pos.length / 3 }, (_, i) => i);
  for (let t = 0; t < n; t++) { const a = find(up, m.tri[t * 3]); up[find(up, m.tri[t * 3 + 1])] = a; up[find(up, m.tri[t * 3 + 2])] = a; }
  const no = new Map(); return Uint16Array.from({ length: n }, (_, t) => { const a = find(up, m.tri[t * 3]); if (!no.has(a)) no.set(a, Math.min(65535, no.size + 1)); return no.get(a); });
}
function cull(M, mn, mx, cell) { // keep what can be seen from outside
  const dirs = []; for (let i = 0; i < 40; i++) { const y = 1 - (i + 0.5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([r * Math.cos(a), y, r * Math.sin(a)]); }
  const c = mn.map((a, i) => (a + mx[i]) / 2), R = Math.hypot(...mn.map((a, i) => mx[i] - a)) / 2, px = cell * 1.05, W = Math.ceil(2 * R / px) + 2, vis = M.map(m => m && new Uint8Array(m.col.length));
  for (const f of dirs) {
    const h = Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let u = [h[1] * f[2] - h[2] * f[1], h[2] * f[0] - h[0] * f[2], h[0] * f[1] - h[1] * f[0]]; const l = Math.hypot(...u); u = u.map(x => x / l);
    const w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], Z = new Float32Array(W * W).fill(-1e9);
    for (const pass of [0, 1]) M.forEach((m, mi) => { if (!m) return; const p = m.pos, T = m.tri; for (let t = 0; t < m.col.length; t++) { if (pass && vis[mi][t]) continue; const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, e = T[t * 3 + 2] * 3;
      const x = (p[a] + p[b] + p[e]) / 3 - c[0], y = (p[a + 1] + p[b + 1] + p[e + 1]) / 3 - c[1], z = (p[a + 2] + p[b + 2] + p[e + 2]) / 3 - c[2], k = Math.floor((x * u[0] + y * u[1] + z * u[2] + R) / px) + W * Math.floor((x * w[0] + y * w[1] + z * w[2] + R) / px), d = x * f[0] + y * f[1] + z * f[2];
      if (!pass) { if (d > Z[k]) Z[k] = d; } else if (d > Z[k] - cell * 1.6) vis[mi][t] = 1; } });
  }
  M.forEach((m, mi) => { if (!m) return; const T = [], C = []; for (let t = 0; t < m.col.length; t++) if (vis[mi][t]) { T.push(m.tri[t * 3], m.tri[t * 3 + 1], m.tri[t * 3 + 2]); C.push(m.col[t]); } m.tri = T; m.col = C; });
}
async function simplify(m, target) { // half-edge collapse, cheapest first, many independent collapses per pass
  const P = m.pos, nv = P.length / 3; let T = Int32Array.from(m.tri), C = Int32Array.from(m.col), nt = C.length;
  const Q = new Float64Array(nv * 10), norm = (a, b, c) => { a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  const plane = (v, x, y, z, d, w) => { const q = v * 10; Q[q] += w * x * x; Q[q + 1] += w * x * y; Q[q + 2] += w * x * z; Q[q + 3] += w * x * d; Q[q + 4] += w * y * y; Q[q + 5] += w * y * z; Q[q + 6] += w * y * d; Q[q + 7] += w * z * z; Q[q + 8] += w * z * d; Q[q + 9] += w * d * d; };
  const E = new Map(), ek = (a, b) => a < b ? a * nv + b : b * nv + a;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const e = ek(T[t * 3 + k], T[t * 3 + (k + 1) % 3]), g = E.get(e); if (g === undefined) E.set(e, t); else if (g >= 0) E.set(e, C[g] === C[t] ? -1 : -2); }
  for (let t = 0; t < nt; t++) {
    const v = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], n = norm(...v), l = Math.hypot(...n); if (l < 1e-9) continue; const x = n[0] / l, y = n[1] / l, z = n[2] / l, a = v[0] * 3, d = -(x * P[a] + y * P[a + 1] + z * P[a + 2]);
    for (const q of v) plane(q, x, y, z, d, l / 2);
    for (let k = 0; k < 3; k++) { const p = v[k], q = v[(k + 1) % 3], g = E.get(ek(p, q)); if (g === -1) continue; // borders and colour seams resist moving
      const ex = P[q * 3] - P[p * 3], ey = P[q * 3 + 1] - P[p * 3 + 1], ez = P[q * 3 + 2] - P[p * 3 + 2]; let bx = y * ez - z * ey, by = z * ex - x * ez, bz = x * ey - y * ex; const L = Math.hypot(bx, by, bz) || 1; bx /= L; by /= L; bz /= L;
      const dd = -(bx * P[p * 3] + by * P[p * 3 + 1] + bz * P[p * 3 + 2]), w = (ex * ex + ey * ey + ez * ez) * 2; plane(p, bx, by, bz, dd, w); plane(q, bx, by, bz, dd, w); }
  }
  E.clear();
  const cost = (u, v) => { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let s = 0; for (const o of [u * 10, v * 10]) s += Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9]; const dx = P[u * 3] - x, dy = P[u * 3 + 1] - y, dz = P[u * 3 + 2] - z; return Math.abs(s) + 1e-4 * (dx * dx + dy * dy + dz * dz); };
  for (let pass = 0; pass < 60 && nt > target; pass++) {
    const cnt = new Int32Array(nv + 1); for (let i = 0; i < nt * 3; i++) cnt[T[i] + 1]++; for (let i = 0; i < nv; i++) cnt[i + 1] += cnt[i];
    const fill = cnt.slice(), adj = new Int32Array(nt * 3); for (let i = 0; i < nt * 3; i++) adj[fill[T[i]]++] = i / 3 | 0;
    const U = [], V = [], K = []; for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = T[t * 3 + k], b = T[t * 3 + (k + 1) % 3], x = cost(a, b), y = cost(b, a); if (x <= y) { U.push(a); V.push(b); K.push(x); } else { U.push(b); V.push(a); K.push(y); } }
    const o = new Uint32Array(U.length).map((_, i) => i).sort((a, b) => K[a] - K[b]), lock = new Uint8Array(nv), to = new Int32Array(nv).map((_, i) => i); let gone = 0; const need = nt - target, limit = K[o[Math.min(o.length - 1, Math.max(need * 2, o.length * 0.35 | 0))]];
    for (const e of o) {
      if (gone >= need || K[e] > limit) break; const u = U[e], v = V[e]; if (lock[u] || lock[v]) continue; let bad = false, rm = 0;
      for (let i = cnt[u]; i < cnt[u + 1] && !bad; i++) { const t = adj[i], a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === v || b === v || c === v) { rm++; continue; } const n0 = norm(a, b, c), n1 = norm(a === u ? v : a, b === u ? v : b, c === u ? v : c), d = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]; if (d <= 0.2 * Math.hypot(...n0) * Math.hypot(...n1)) bad = true; }
      if (bad) continue; to[u] = v; for (let k = 0; k < 10; k++) Q[v * 10 + k] += Q[u * 10 + k];
      for (let i = cnt[u]; i < cnt[u + 1]; i++) { const t = adj[i] * 3; lock[T[t]] = lock[T[t + 1]] = lock[T[t + 2]] = 1; } lock[v] = 1; gone += rm;
    }
    if (!gone) break; let w = 0; for (let t = 0; t < nt; t++) { const a = to[T[t * 3]], b = to[T[t * 3 + 1]], c = to[T[t * 3 + 2]]; if (a === b || b === c || a === c) continue; T[w * 3] = a; T[w * 3 + 1] = b; T[w * 3 + 2] = c; C[w++] = C[t]; } nt = w; await tick();
  }
  const map = new Int32Array(nv).fill(-1), pos = [], tri = []; for (let i = 0; i < nt * 3; i++) { const v = T[i]; if (map[v] < 0) { map[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } tri.push(map[v]); } m.pos = pos; m.tri = tri; m.col = Array.from(C.subarray(0, nt));
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const un64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
// xf(x, y, z) -> robot coordinates in inches: forward, up, right. Packs positions to 16 bits.
function pack(res, xf, names) {
  const parts = res.parts.map((m, i) => m && m.col.length ? { m, name: names ? names[i] : 'body' } : null).filter(Boolean), out = [];
  for (const { m, name } of parts) {
    const n = m.pos.length / 3, q = new Int16Array(n * 3); for (let i = 0; i < n; i++) xf(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]).forEach((v, k) => { q[i * 3 + k] = Math.max(-32767, Math.min(32767, Math.round(v * 800))); });
    const pal = [...new Set(m.col)], wide = n > 65535, ix = wide ? new Uint32Array(m.tri) : new Uint16Array(m.tri), c = new Uint8Array(m.col.map(x => Math.min(255, pal.indexOf(x))));
    out.push({ name, pal: pal.slice(0, 256), wide, p: b64(new Uint8Array(q.buffer)), i: b64(new Uint8Array(ix.buffer)), c: b64(c), ...(m.pc ? { s: b64(new Uint8Array(new Uint16Array(m.pc).buffer)) } : {}) });
  }
  return out;
}
function unpack(p) { const a = un64(p.p), b = un64(p.i); return { name: String(p.name), pos: Float32Array.from(new Int16Array(a.buffer), v => v / 800), tri: p.wide ? new Uint32Array(b.buffer) : new Uint16Array(b.buffer), col: un64(p.c), pal: p.pal.map(Number), pc: p.s ? new Uint16Array(un64(p.s).buffer) : null, lab: p.l ? un64(p.l) : null }; }   // pc: piece number of each triangle, lab: what the player says it is
const api = { shrink, pack, unpack, pieces, b64 }; if (typeof module !== 'undefined') module.exports = api; else root.CAD = api;
})(this);
