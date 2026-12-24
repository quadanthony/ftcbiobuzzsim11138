/* Tournaments: teams, the qualification schedule and the rankings. No drawing and no network here.
   T = { s: 'join' | 'quals' | 'pick' | 'play' | 'done', per: matches per team, t: teams [{ num, name, here, tag }], q: schedule [{ m: [red 1, red 2, blue 1, blue 2], x: surrogate seat bits }], r: results,
         a: playoff alliances [[captain, partner]], no: teams that declined, inv: invited team or -1, p: playoff results [[match, red score, blue score]] }.
   A seat is an index into t, or -1 for a computer robot. Ranking follows section 13.6 of the 2026-27 manual, alliance selection and the brackets section 13.7. */
(function (root) {
'use strict';
const MAX = 40, MOST = 10, STATES = ['join', 'quals', 'pick', 'play', 'done'];
const cleanNum = v => String(v === undefined || v === null ? '' : v).replace(/\D/g, '').replace(/^0+/, '').slice(0, 5);
const cleanTeam = v => String(v || '').replace(/[^\p{L}\p{N} _.'&!-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);
const tag = id => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); };   // short stand-in for a player's long id
const fresh = per => ({ s: 'join', per: Math.max(1, Math.min(MOST, per | 0 || 5)), t: [], q: [], r: [], a: [], no: [], inv: -1, p: [] });
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Random schedules are made many times over, and the best one is kept. The weights follow the order of section 13.6.2: time between matches, new partners, new opponents, even colours.
const WAYS = [[0, 1, 2, 3], [2, 3, 0, 1], [0, 2, 1, 3], [1, 3, 0, 2], [0, 3, 1, 2], [1, 2, 0, 3]];
function schedule(n, per, rnd = Math.random) {
  if (n < 2) return []; const size = Math.min(4, n), count = Math.ceil(n * per / size); let best = null, low = Infinity; const rest = n < 12 ? 6 : 1000;   // with few teams, never playing twice in a row would keep the same teams together all day
  for (let go = 0; go < Math.max(60, Math.min(400, 12000 / count)); go++) {
    const played = Array(n).fill(0), red = Array(n).fill(0), mate = new Map(), foe = new Map(), key = (a, b) => a < b ? a * n + b : b * n + a, get = (m, a, b) => m.get(key(a, b)) || 0, q = []; let cost = 0, last = [];
    for (let i = 0; i < count; i++) {
      const luck = Array.from({ length: n }, (_, k) => rnd() + (last.includes(k) ? n < 12 ? 0.3 : 0.7 : 0)), four = Array.from({ length: n }, (_, k) => k).sort((a, b) => played[a] - played[b] || luck[a] - luck[b]).slice(0, size); if (n > 4) cost += rest * four.filter(k => last.includes(k)).length; last = four.slice();
      while (four.length < 4) four.push(-1); shuffle(four, rnd); let pick = null, pc = Infinity;
      for (const w of WAYS) { const [a, b, c, d] = w.map(k => four[k]); let v = rnd() * 0.05; for (const [x, y] of [[a, b], [c, d]]) if (x >= 0 && y >= 0) v += 40 * get(mate, x, y) + (n === 2 ? 50 : 0); for (const x of [a, b]) for (const y of [c, d]) if (x >= 0 && y >= 0) v += get(foe, x, y); for (const x of [a, b]) if (x >= 0) v += 0.2 * Math.max(0, red[x] * 2 - played[x]); for (const x of [c, d]) if (x >= 0) v += 0.2 * Math.max(0, played[x] - red[x] * 2); if (v < pc) { pc = v; pick = [a, b, c, d]; } }
      cost += pc; const [a, b, c, d] = pick, add = (m, x, y) => { if (x >= 0 && y >= 0) m.set(key(x, y), get(m, x, y) + 1); }; add(mate, a, b); add(mate, c, d); for (const x of [a, b]) for (const y of [c, d]) add(foe, x, y); pick.forEach((k, s) => { if (k >= 0) { played[k]++; if (s < 2) red[k]++; } }); q.push({ m: pick, x: 0 });
    }
    if (cost < low) { low = cost; best = q; }
  }
  for (let k = 0; k < n; k++) { const mine = best.filter(o => o.m.includes(k)); if (mine.length > per) { const o = mine[Math.min(2, mine.length - 1)]; o.x |= 1 << o.m.indexOf(k); } }   // the extra match is the third one, and does not count
  return best;
}
// One result: [red score, blue score, red tips, blue tips, red RP, blue RP, red foul points, blue foul points, red auto points, blue auto points, seats that never showed up]
const result = (S, absent) => { const f = g => [g(S.red), g(S.blue)]; return [...f(s => s.total), ...f(s => s.autoTips + s.teleTips), ...f(s => s.rp.total), ...f(s => s.fouls), ...f(s => s.autoTips * 20 + s.leave + s.autoPark), absent | 0]; };
function rank(T) {
  const L = T.t.map((t, i) => ({ i, num: t.num, name: t.name, here: t.here, n: 0, rp: 0, pts: 0, pure: 0, tips: 0, auto: 0, w: 0, l: 0, d: 0 }));
  T.r.forEach((r, k) => { const q = T.q[k]; if (!q) return; q.m.forEach((i, s) => { const o = L[i]; if (!o || q.x >> s & 1) return; o.n++; if (r[10] >> s & 1) { o.l++; return; } const c = s > 1 ? 1 : 0; o.rp += r[4 + c]; o.pts += r[c]; o.pure += r[c] - r[6 + c]; o.tips += r[2 + c]; o.auto += r[8 + c]; const d = r[c] - r[1 - c]; if (d > 0) o.w++; else if (d < 0) o.l++; else o.d++; }); });
  for (const o of L) for (const k of ['rp', 'pts', 'pure', 'tips', 'auto']) { o['sum' + k] = o[k]; o[k] = o.n ? o[k] / o.n : 0; }
  const luck = JSON.stringify(T.q), dice = o => parseInt(tag(o.num + luck), 36);   // the last tiebreaker is random, but the same on everyone's screen
  L.sort((a, b) => b.rp - a.rp || b.pure - a.pure || b.tips - a.tips || b.auto - a.auto || (b.n > 0) - (a.n > 0) || (T.r.length ? dice(a) - dice(b) : 0) || a.num - b.num); L.forEach((o, i) => { o.place = i + 1; }); return L;
}
// small enough to travel with the match: at most about 1.5 KB for 16 teams
const pack = (T, deny) => ({ s: STATES.indexOf(T.s), p: T.per, t: T.t.map(t => [t.num, t.name, t.here ? 1 : 0, t.tag]), q: T.q.map(o => [...o.m, o.x]), r: T.r, a: T.a, no: T.no, i: T.inv, b: T.p, x: deny || [] });
const int = (v, a, b) => Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : 0, arr = v => Array.isArray(v) ? v : [];
function clean(o) { // from the host: nothing in it is trusted
  if (!o || typeof o !== 'object') return null; const T = fresh(int(o.p, 1, MOST)); T.s = STATES[int(o.s, 0, 4)];
  T.t = arr(o.t).slice(0, MAX).map(t => { t = arr(t); return { num: cleanNum(t[0]) || '0', name: cleanTeam(t[1]), here: !!t[2], tag: String(t[3]).slice(0, 8) }; });
  T.q = arr(o.q).slice(0, MAX * MOST / 4).map(q => { q = arr(q); return { m: [0, 1, 2, 3].map(k => int(q[k], -1, T.t.length - 1)), x: int(q[4], 0, 15) }; });
  T.r = arr(o.r).slice(0, T.q.length).map(r => { r = arr(r); return Array.from({ length: 11 }, (_, k) => int(r[k], 0, 99999)); });
  const idx = v => int(v, -1, T.t.length - 1); T.a = arr(o.a).slice(0, alliances(T.t.length)).map(a => { a = arr(a); return [idx(a[0]), idx(a[1])]; }); T.no = arr(o.no).slice(0, MAX).map(idx); T.inv = Number.isFinite(o.i) ? idx(o.i) : -1;
  if (T.s === 'play' && T.a.length !== alliances(T.t.length)) T.s = 'pick'; T.p = arr(o.b).slice(0, 60).map(b => { b = arr(b); return [int(b[0], 1, 15), int(b[1], 0, 99999), int(b[2], 0, 99999)]; });
  T.x = arr(o.x).slice(0, MAX).map(x => { x = arr(x); return [String(x[0]).slice(0, 8), ['taken', 'full', 'late', 'num'].includes(x[1]) ? x[1] : 'late']; }); return T;
}
// Host: match players with teams. people = [{ id, reg: { num, name } }]. Returns the players without a team and why.
function enroll(T, people, most = MAX) {
  const deny = [], here = new Set(people.map(p => p.id)); if (T.s === 'join') T.t = T.t.filter(t => here.has(t.id)); for (const t of T.t) t.here = here.has(t.id);
  for (const p of people) {
    const num = cleanNum(p.reg && p.reg.num), name = cleanTeam(p.reg && p.reg.name) || 'Team ' + num, own = T.t.find(t => t.id === p.id), other = T.t.find(t => t.num === num && t !== own), no = why => deny.push([tag(p.id), why]);
    if (T.s === 'join') { if (!num) no('num'); else if (other) no('taken'); else if (own) { own.num = num; own.name = name; } else if (T.t.length >= most) no('full'); else T.t.push({ id: p.id, num, name, here: true, tag: tag(p.id) }); }
    else if (!own) { if (other && !other.here) { other.old = other.id; other.id = p.id; other.tag = tag(p.id); other.here = true; } else no(other ? 'taken' : 'late'); }   // back after closing the page: same number, new id
  }
  return deny;
}
// ---- playoffs ----
const alliances = n => n < 4 ? 0 : n <= 10 ? 2 : n <= 20 ? 4 : n <= 30 ? 6 : 8;
// Alliance selection. The highest ranked team without an alliance is always the next captain, so when a captain joins someone else, everyone below moves up.
const free = T => rank(T).filter(o => !T.a.some(a => a.includes(o.i)));
const leads = T => { const f = free(T); return [...f.filter(o => T.t[o.i].here), ...f.filter(o => !T.t[o.i].here)].map(o => o.i); };   // a team that is away only leads when nobody else is left
const lead = T => T.s === 'pick' ? leads(T)[0] : -1;
const open = T => { const c = lead(T); return free(T).filter(o => o.i !== c && T.t[o.i].here && !T.no.includes(o.i)); };   // teams the captain may invite
function settle(T) { // host: carry on when nobody has to decide
  while (T.s === 'pick') {
    if (T.a.length >= alliances(T.t.length)) { T.s = 'play'; T.inv = -1; break; } const c = lead(T), o = open(T); if (T.inv >= 0 && !o.some(q => q.i === T.inv)) T.inv = -1;
    if (!o.length) { T.a.push([c, -1]); continue; } if (T.t[c].here) break; T.a.push([c, o[0].i]); T.inv = -1;
  }
}
function act(T, who, what, v) { // who: the team that decides. Returns whether it was allowed
  if (T.s !== 'pick') return false; const c = lead(T);
  if (what === 'inv' && who === c && T.inv < 0 && open(T).some(o => o.i === v)) T.inv = v;
  else if (what === 'yes' && T.inv >= 0 && who === T.inv) { T.a.push([c, T.inv]); T.inv = -1; }
  else if (what === 'no' && T.inv >= 0 && who === T.inv) { T.no.push(T.inv); T.inv = -1; }
  else return false; settle(T); return true;
}
const skip = T => { if (T.s !== 'pick') return; const o = open(T); if (T.inv < 0 && o.length) act(T, lead(T), 'inv', o[0].i); if (T.inv >= 0) act(T, T.inv, 'yes'); };   // host: decide for someone who does not answer
// Double elimination brackets, tables 13-3 to 13-6: [part, red, blue, place of the loser]. A: alliance, W and L: winner and loser of that match.
const BR = {
  2: [['F', 'A1', 'A2'], ['F', 'A1', 'A2'], ['F', 'A1', 'A2']],
  4: [['U', 'A1', 'A4'], ['U', 'A2', 'A3'], ['L', 'L1', 'L2', 4], ['U', 'W1', 'W2'], ['L', 'L4', 'W3', 3], ['F', 'W4', 'W5'], ['F', 'W4', 'W5']],
  6: [['U', 'A4', 'A5'], ['U', 'A3', 'A6'], ['U', 'A1', 'W1'], ['U', 'A2', 'W2'], ['L', 'L3', 'L2', 5], ['L', 'L4', 'L1', 5], ['U', 'W3', 'W4'], ['L', 'W6', 'W5', 4], ['L', 'L7', 'W8', 3], ['F', 'W7', 'W9'], ['F', 'W7', 'W9']],
  8: [['U', 'A1', 'A8'], ['U', 'A4', 'A5'], ['U', 'A2', 'A7'], ['U', 'A3', 'A6'], ['L', 'L1', 'L2', 7], ['L', 'L3', 'L4', 7], ['U', 'W1', 'W2'], ['U', 'W3', 'W4'], ['L', 'L7', 'W6', 5], ['L', 'L8', 'W5', 5], ['U', 'W7', 'W8'], ['L', 'W10', 'W9', 4], ['L', 'L11', 'W12', 3], ['F', 'W11', 'W13'], ['F', 'W11', 'W13']]
};
function bracket(T) { // every playoff match with what is known about it. Alliances count from 0; -1: not known yet
  const n = alliances(T.t.length), B = BR[n] || [], won = {}, lost = {}, side = c => { const k = +c.slice(1); return c[0] === 'A' ? k - 1 : c[0] === 'W' ? k in won ? won[k] : -1 : k in lost ? lost[k] : -1; };
  const out = [], losses = Array(n).fill(0), place = {}; let champ = -1, next = null;
  B.forEach(([part, r, b, at], j) => {
    const k = j + 1, red = side(r), blue = side(b), all = T.p.filter(p => p[0] === k), end = all.find(p => p[1] !== p[2]), o = { k, part, from: [r, b], red, blue, res: end || null, ties: all.length - (end ? 1 : 0), need: champ < 0, maybe: k === B.length };
    if (end) { const w = end[1] > end[2] ? red : blue, l = w === red ? blue : red; won[k] = w; lost[k] = l; if (l >= 0 && ++losses[l] === 2) { place[l] = at || 2; if (part === 'F') { champ = w; place[w] = 1; } } }
    else if (!next && champ < 0) next = o; out.push(o);
  });
  return { list: out, next, champ, place };
}
function next(T) { // the match to play now
  if (T.s === 'quals') { const q = T.q[T.r.length]; return q ? { m: q.m, x: q.x, name: `Qualification ${T.r.length + 1} of ${T.q.length}` } : null; }
  if (T.s !== 'play') return null; const o = bracket(T).next; if (!o) return null; const [a, b] = [T.a[o.red], T.a[o.blue]], f = bracket(T).list.filter(q => q.part === 'F'); return { m: [...a, ...b], x: 0, k: o.k, red: o.red, blue: o.blue, name: (o.part === 'F' ? `Final ${f.findIndex(q => q.k === o.k) + 1}` : `Playoff match ${o.k}`) + (o.ties ? ', replay' : '') };
}
function record(T, S, absent) { // host: a match ended
  if (T.s === 'quals') { T.r.push(result(S, absent)); if (T.r.length === T.q.length) { T.s = alliances(T.t.length) ? 'pick' : 'done'; settle(T); } }
  else if (T.s === 'play') { const o = next(T); if (!o) return; T.p.push([o.k, S.red.total, S.blue.total]); if (bracket(T).champ >= 0) T.s = 'done'; }
}
function places(T) { // final places: playoff alliances first, then everyone else by qualification rank
  const L = rank(T); if (!T.a.length) return L.map(o => ({ place: o.place, a: -1, m: [o.i] })); const B = bracket(T), out = T.a.map((a, i) => ({ place: B.place[i] || 99, a: i, m: a.filter(k => k >= 0) })).sort((x, y) => x.place - y.place || x.a - y.a); let n = T.a.length;
  for (const o of L) if (!T.a.some(a => a.includes(o.i))) out.push({ place: ++n, a: -1, m: [o.i] }); return out;
}
const api = { alliances, leads, lead, open, settle, act, skip, bracket, next, record, places, MAX, MOST, cleanNum, cleanTeam, tag, fresh, schedule, result, rank, pack, clean, enroll }; if (typeof module !== 'undefined') module.exports = api; else root.TOUR = api;
})(typeof self !== 'undefined' ? self : this);
