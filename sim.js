/* BIOBUZZ match simulation. Units: inches, seconds, radians. No rendering in here.
   Axes: +x toward the blue alliance, +y up, +z toward the audience. Field is centred on 0,0.
   Dimensions, staging and points follow the 2026-27 FTC Competition Manual (TU14). */
(function (root) {
'use strict';
const HALF = 72, G = 386, DRAG = 0.0012, C30 = Math.cos(Math.PI / 6), S30 = 0.5;
const PIVOT_Y = 43.95, HIVE_X = 12.75, WALL_H = 12.3;
const CELL = { in: 9.42, out: 21.46, lo: -1.36, eave: 6.25, top: 12.64, w: 10 };
const R = { pollen: 1.4, nectar: 1.8 };
const LOAD = { pollen: 24.95, nectar: 41.28 };   // grams, AndyMark ball masses
const TIP_LOAD = 197;   // about 200 g tips a hive: 8 pollen (199.6 g) or 3 pollen + 3 nectar (198.7 g)
// The hive as a real seesaw. Its own weight sits above the pivot, so it leans on one side (bi-stable, manual 9.6.2) until the balls outweigh it, and that same weight pulls it down faster once it is past level.
// lever: inches from the pivot to where the balls' weight pushes, the same for every ball. mass: grams of the turning part, and gyr how far from the pivot that weight is spread. These two and the drag are estimates: FIRST gives no numbers. least: grams the push never drops below, so a tip always finishes
const TIP = { lever: 12.6, mass: 2700, gyr: 14, drag: 0.7, least: 12 };
const ROBOT = { half: 8.75, h: 14.5, vf: 64, vs: 52, w: 5, acc: 170, alpha: 34, launchY: 16.5, max: 4 };
// goBILDA publishes the StarterBot's size but no launch angle or exit speed, so its 72 degrees and 40 in range are estimates.
const RING_MID = 4.0, RING_TOP = 21.5;
const T_AUTO = 30, T_TRANS = 8, T_TELE = 120, LATE = 10;   // LATE: the longest extra wait, in seconds, for things to stop after the match
const PTS = { tip: 20, leave: 3, park: 5, cell: 2, bottom: 5, flower: 2, garden: 1, minor: 5, major: 20 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const other = a => a === 'red' ? 'blue' : 'red';
const sideOf = a => a === 'red' ? -1 : 1;

// Base rails of the hive frame sit on the tiles, so robots go around or straight under the hives.
const RAILS = [-24.2, 24.2].map(x => ({ x, z: 0, hx: 1.1, hz: 19.5 }));
const LEGS = [];
for (const s of [-1, 1]) for (const t of [-1, 1]) LEGS.push([[s * 24.2, 0, t * 19.5], [s * 23.4, PIVOT_Y, 0], 0.8]);
LEGS.push([[-23.4, PIVOT_Y, 0], [23.4, PIVOT_Y, 0], 0.8]);
for (const s of [-1, 1]) LEGS.push([[s * 24.2, 0.9, -19.5], [s * 24.2, 0.9, 19.5], 1]);

const FLOWERS = [
  { x: -24, z: -69.6, nx: 0, nz: 1 }, { x: 69.6, z: -24, nx: -1, nz: 0 },
  { x: -69.6, z: 24, nx: 1, nz: 0 }, { x: 24, z: 69.6, nx: 0, nz: -1 }];
const LOADING = { red: { x0: -72, x1: -61, z0: -47.5, z1: -24.5 }, blue: { x0: 61, x1: 72, z0: 24.5, z1: 47.5 } };
const GARDEN = { red: { x0: -72, x1: -49, z0: 70, z1: 72 }, blue: { x0: 49, x1: 72, z0: -72, z1: -70 } };

// Thin panels of one cell in hive coordinates (x, p = up, a = along the arm): origin, u, v.
const PANELS = [];
for (const s of [-1, 1]) {
  const a0 = s * CELL.in, L = s * (CELL.out - CELL.in), A = [0, 0, L], w = CELL.w;
  PANELS.push(
    [[-w, CELL.lo, a0], [2 * w, 0, 0], A], [[-w, CELL.lo, a0], [0, CELL.eave - CELL.lo, 0], A], [[w, CELL.lo, a0], [0, CELL.eave - CELL.lo, 0], A],
    [[-w, CELL.eave, a0], [w, CELL.top - CELL.eave, 0], A], [[w, CELL.eave, a0], [-w, CELL.top - CELL.eave, 0], A],
    [[-w, CELL.lo, a0], [2 * w, 0, 0], [0, CELL.eave - CELL.lo, 0]], [[-6, CELL.eave, a0], [12, 0, 0], [0, 2.6, 0]]);
}
const PAN = PANELS.map(([o, u, v]) => ({ o, u, v, uu: u[0] ** 2 + u[1] ** 2 + u[2] ** 2, vv: v[0] ** 2 + v[1] ** 2 + v[2] ** 2 }));

function obb(ax, az, ah, ahx, ahz, bx, bz, bh, bhx, bhz) { // separating axis test; normal pushes A away from B
  const ac = Math.cos(ah), as = Math.sin(ah), bc = Math.cos(bh), bs = Math.sin(bh), dx = ax - bx, dz = az - bz;
  let best = 1e9, nx = 0, nz = 0;
  for (const [x, z] of [[ac, as], [-as, ac], [bc, bs], [-bs, bc]]) {
    const ra = ahx * Math.abs(ac * x + as * z) + ahz * Math.abs(-as * x + ac * z);
    const rb = bhx * Math.abs(bc * x + bs * z) + bhz * Math.abs(-bs * x + bc * z);
    const d = dx * x + dz * z, o = ra + rb - Math.abs(d);
    if (o <= 0) return null;
    if (o < best) { best = o; const k = d < 0 ? -1 : 1; nx = x * k; nz = z * k; }
  }
  return { d: best, nx, nz };
}

function flight(v, th, d) { // height reached at horizontal distance d, with air drag
  let x = 0, y = 0, vx = v * Math.cos(th), vy = v * Math.sin(th), t = 0; const dt = 0.008;
  while (x < d && t < 2.5) { const k = DRAG * Math.hypot(vx, vy); vx -= k * vx * dt; vy -= (G + k * vy) * dt; x += vx * dt; y += vy * dt; t += dt; }
  return { y: x < d ? -999 : y - vy * (x - d) / vx, t };
}

// Exit speed that drops a ball into the middle of the raised cell from a given distance, launch angle and height.
const fixedSpeed = (y, th, d) => {
  const up = PIVOT_Y + 18.6 * S30 + 4.1 * C30 - y; let lo = 120, hi = 460; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (flight(m, th, d).y < up) lo = m; else hi = m; }
  const a = flight(hi, th, d - 0.5).y, b = flight(hi, th, d + 0.5).y; return { v: hi, ok: hi < 450 && a - b > 0.3 };   // must be on the way down by then
};
// The same, looked up from a table worked out once per launch angle and height. Swap this out to try other launch physics.
const shotTables = new Map();
const autoAngle = (y, d) => clamp(Math.atan(2 * (PIVOT_Y + 18.6 * S30 + 4.1 * C30 - y) / Math.max(d, 1) + 0.52), 0.8, 1.43);   // steep up close, flatter from far away
const shotFor = (y, th, d) => { // th in radians, or 'auto' for a hood that picks its own angle
  const key = y + '|' + th; let t = shotTables.get(key); if (!t) { if (shotTables.size > 60) shotTables.clear(); t = []; shotTables.set(key, t); }
  const at = i => t[i] || (t[i] = ((q, g) => ({ v: q.v, ok: q.ok, th: g, t: flight(q.v, g, i / 2).t }))(fixedSpeed(y, th === 'auto' ? autoAngle(y, i / 2) : th, i / 2), th === 'auto' ? autoAngle(y, i / 2) : th)), i = Math.floor(d * 2), k = d * 2 - i, a = at(i), b = at(i + 1);
  return { v: a.v + (b.v - a.v) * k, t: a.t + (b.t - a.t) * k, th: a.th + (b.th - a.th) * k, ok: a.ok && b.ok };
};
// Every robot is one set of numbers. Lengths in inches, speed in ft/s, turn in degrees/s, rate in balls/s, angles in degrees.
// takes = floor intake; mech = drop-down flower arm, which only ever pulls pollen. range = shooting distance of a fixed shooter. pp and pn = pollen and nectar on board at the start.
const ZONE = { min: 20, max: 104 };   // shooting area of a fixed shooter: inches from the opening
const sideMax = d => d < 40 ? 1.15 : d < 50 ? 1.9 : 2.7;   // how far to the side a ball still drops in, found by test shots: wider from further out
const LIMITS = { speed: [2, 30], turn: [60, 720], rate: [0.5, 50], acc: [10, 100], accm: [10, 100], hop: [1, 10000], pp: [0, 10000], pn: [0, 10000], len: [10, 18], wid: [10, 18], iw: [5, 17], angle: [55, 82], range: [16, 80], ly: [6, 18], mspd: [0.25, 2] };   // mspd: flower mech speed, times the normal one
const CHOICES = { takes: ['pollen', 'nectar', 'both'], opp: ['no', 'yes'], mech: ['yes', 'no'], blocker: ['no', 'yes'], shooter: ['turret', 'dual', 'fixed'], face: ['back', 'front'], lift: ['yes', 'no'], align: ['yes', 'no'], hold: ['set', 'all'], intakes: ['one', 'two', 'four'], move: ['yes', 'no'], zone: ['real', 'any'], hood: ['set', 'auto'], extra: ['show', 'hide'] };   // extra: whether an uploaded robot is drawn with the parts the game adds. Looks only
const BASES = {
  star: { name: 'goBILDA StarterBot', back: 4, p: { takes: 'pollen', opp: 'no', mech: 'no', blocker: 'no', shooter: 'fixed', face: 'back', lift: 'no', align: 'yes', move: 'yes', zone: 'real', hood: 'set', hold: 'set', intakes: 'one', speed: 7.2, turn: 330, rate: 1.9, acc: 100, accm: 100, hop: 4, pp: 4, pn: 0, len: 17.8, wid: 17.8, iw: 14.4, angle: 72, range: 40, ly: 11 } },
  turret: { name: 'Turret bot', back: 4, p: { takes: 'both', opp: 'no', mech: 'yes', blocker: 'yes', shooter: 'turret', face: 'back', lift: 'yes', align: 'yes', move: 'yes', zone: 'real', hood: 'auto', hold: 'set', intakes: 'four', speed: 9.6, turn: 330, rate: 16, acc: 100, accm: 100, hop: 4, pp: 4, pn: 0, len: 17.5, wid: 17.5, iw: 15.6, angle: 72, range: 40, ly: 16.5 } },
  // Measured from the team CAD: size, exit angle (77 degrees, out of the back), exit height, room for 4 pollen on the ramp. Speeds, range and rate are not in a CAD.
  v1: { name: '11138 V1', back: 5.9, p: { takes: 'pollen', opp: 'no', mech: 'yes', blocker: 'no', shooter: 'fixed', face: 'back', lift: 'no', align: 'yes', move: 'yes', zone: 'real', hood: 'set', hold: 'set', intakes: 'one', speed: 7.2, turn: 330, rate: 3.7, acc: 100, accm: 100, hop: 4, pp: 4, pn: 0, len: 16.1, wid: 13.4, iw: 9.3, angle: 77, range: 38, ly: 9 } },
  // Measured from its CAD: size with the intakes folded, barrel 67.4 degrees and 15.7 in up over the middle, 2.96 in bore (pollen fits, nectar does not). Speeds, range and rate are guesses.
  monster: { name: 'Intake Monster', back: 0, p: { takes: 'pollen', opp: 'no', mech: 'no', blocker: 'no', shooter: 'fixed', face: 'front', lift: 'no', align: 'yes', move: 'yes', zone: 'real', hood: 'set', hold: 'set', intakes: 'four', speed: 7.2, turn: 330, rate: 3.7, acc: 100, accm: 100, hop: 4, pp: 4, pn: 0, len: 17.2, wid: 16.5, iw: 13.2, angle: 67.4, range: 40, ly: 15.7 } },
  cad: { name: 'Uploaded robot', back: 4, p: { takes: 'both', opp: 'no', mech: 'yes', blocker: 'no', shooter: 'turret', face: 'back', lift: 'no', align: 'yes', move: 'yes', zone: 'real', hood: 'auto', hold: 'set', intakes: 'one', speed: 7.2, turn: 330, rate: 3.7, acc: 100, accm: 100, hop: 4, pp: 4, pn: 0, len: 17.5, wid: 17.5, iw: 13, angle: 72, range: 40, ly: 14 } },
};
for (const k in BASES) { BASES[k].p.extra = 'show'; BASES[k].p.mspd = k === 'turret' ? 1 : 0.5; }   // flower mech speed: the Turret bot's is twice as fast as the others'
const cleanParams = (base, c = {}) => {
  const d = (BASES[base] || BASES.turret).p, o = {}; c = c && typeof c === 'object' ? c : {}; if (c.accm === undefined && c.acc) c = { ...c, accm: +c.acc - d.acc + d.accm };   // robots saved before there were two accuracies keep the same gap
  for (const k in CHOICES) o[k] = CHOICES[k].includes(c[k]) ? c[k] : d[k];
  for (const k in LIMITS) { const v = typeof c[k] === 'number' || typeof c[k] === 'string' && c[k] !== '' ? +c[k] : NaN; o[k] = clamp(Number.isFinite(v) ? v : d[k], ...LIMITS[k]); }
  for (const k of ['hop', 'pp', 'pn', 'acc', 'accm']) o[k] = Math.round(o[k]); o.iw = Math.min(o.iw, o.wid - 0.5); return o;
};
// Online matches: only what the manual allows. At most 4 balls on board (G407), no opponent nectar (G408), exactly 4 pollen at the start (G304.G). Every player also gets the same shooter accuracy, so it is fair.
const ONLINE = { hop: 4, speed: 12, rate: 20, mspd: 1 };   // the most an online match allows
const legal = (p, own) => ({ ...p, speed: Math.min(p.speed, ONLINE.speed), rate: Math.min(p.rate, ONLINE.rate), mspd: Math.min(p.mspd, ONLINE.mspd), opp: 'no', zone: 'real', hold: 'set', hop: Math.min(p.hop, ONLINE.hop), pp: 4, pn: 0, ...(own ? {} : { acc: 100, accm: 100 }) });   // own: playing alone, so the player's shooter accuracy stays
const TIPX = [0.1, 10];   // slowest and fastest hive tips with any settings; legal and online matches are always 1
const EARLY = 0.35;   // seconds before a tipping hive lands that a player's robot may already launch
const ROLL = 5;   // in/s: at least this fast is a shot on the move, with its own accuracy
const DUAL = [-3.35, 3.1];   // a dual turret robot: how far to the side its pollen turret and its nectar turret sit
const makeSpec = (base, c) => {
  const p = cleanParams(base, c), B = BASES[base] || BASES.turret, s = { p, base, takes: p.takes, opp: p.opp === 'yes', mech: p.mech === 'yes', mspd: p.mspd, block: p.blocker === 'yes', fixed: p.shooter === 'fixed', two: p.shooter === 'dual', off: p.shooter === 'dual' ? DUAL.map(q => q * p.wid / B.p.wid) : [0, 0], face: p.face === 'front' ? 1 : -1, lift: p.lift === 'yes', hop: p.hold === 'all' ? 999 : p.hop, rate: p.rate, acc: p.acc / 100, accm: p.accm / 100, ly: p.ly, h: Math.max(base === 'star' ? 12.1 : 14.5, p.ly - 2),
    vf: p.speed * 12, vs: p.speed * 12 * 0.81, w: p.turn * Math.PI / 180 / 0.72, hl: p.len / 2, hw: p.wid / 2, iw: p.iw / 2, back: B.back * p.len / B.p.len, th: p.angle * Math.PI / 180, range: p.range, align: p.align === 'yes', dual: p.intakes !== 'one', quad: p.intakes === 'four', move: p.move === 'yes', any: p.zone === 'any', ang: p.hood === 'auto' ? 'auto' : p.angle * Math.PI / 180 };
  s.near = s.far = 0;
  for (let d = ZONE.min; d <= ZONE.max; d += 1) if (shotFor(s.ly, s.ang, d).ok) { if (!s.near) s.near = d; s.far = d; } else if (s.near) break;   // every distance this shooter can score from
  s.can = s.far - s.near > 4; s.range = clamp(s.range, s.near + 1, Math.max(s.near + 1, s.far - 1)); const q = shotFor(s.ly, s.ang, s.range); s.v = q.v; s.th = q.th; return s;
};
// Ball blocker: a board just inside the front of the robot that slides up and forward. R105 allows 18 x 24 x 29 in tall once the match has started, so it
// stops at 28.9 in up and 4.35 in past the front (22.35 in on the longest robot). Folded it is inside the 18 in starting cube. t is half its thickness.
const WALL = { lo: 3.4, tall: 14, up: 11.5, out: 5, back: 0.9, t: 0.25 };
// Which floor intake a spot at (forward f, sideways l) belongs to: d = how far out from the robot's centre, w = how far along that intake, H = distance
// to that bumper, W = half the bumper, iw = half the intake. side is 1 for the left and right intakes of a quad intake, k the direction.
const intakeAt = (s, f, l) => s.quad && Math.abs(l) - s.hw > Math.abs(f) - s.hl ? { d: Math.abs(l), w: f, H: s.hw, W: s.hl, iw: Math.min(s.iw, s.hl - 0.25), k: l < 0 ? -1 : 1, side: 1 } : { d: s.dual ? Math.abs(f) : f, w: l, H: s.hl, W: s.hw, iw: s.iw, k: s.dual && f < 0 ? -1 : 1, side: 0 };
const CORNER = 10;   // inches from both walls that count as a field corner
const ARM = { reach: 4.85, see: 15.25, side: 7 };   // past the front bumper; side: the bar of the arm is 17 in wide
const PULL = 0.1;   // seconds for a 1x flower mech to pull one pollen out of a flower
const NIB = { reach: 3.4, side: 5, time: 1.2 };   // without the arm: bumper against the flower, and seconds for the floor intake to work one pollen out

// Starting spot: at = inches along the walls of your half, h = heading in degrees. Both are for red, blue is the same turned half way round.
// at runs 0 centre line, 72 corner, 216 corner, 288 centre line. h is 0 facing the other alliance and grows toward the audience.
const START_LEN = 4 * HALF, CORNER_PILE = [-66.2, 70.5, 5.75, 1.5];
const inLoading = (q, h, s) => { const z = LOADING.red; return !!obb(q.x, q.z, h, s.hl, s.hw, (z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2, 0, (z.x1 - z.x0) / 2, (z.z1 - z.z0) / 2); };
const wallSpot = (s, at, h) => { const ex = s.hl * Math.abs(Math.cos(h)) + s.hw * Math.abs(Math.sin(h)) + 0.05, ez = s.hl * Math.abs(Math.sin(h)) + s.hw * Math.abs(Math.cos(h)) + 0.05, side = at >= HALF && at <= 3 * HALF;
  return side ? { x: ex - HALF, z: clamp(at - 2 * HALF, ez - HALF, HALF - ez), h } : { x: clamp(at < HALF ? -at : at - START_LEN, ex - HALF, -ex), z: (at < HALF ? -1 : 1) * (HALF - ez), h }; };
const startPose = (s, a, start, strict) => {   // strict: not in the loading zone either (G304.E)
  let p; if (!start || !Number.isFinite(+start.at) || !Number.isFinite(+start.h)) p = { x: -20, z: HALF - s.hl - 0.05, h: s.fixed && s.face < 0 ? Math.PI / 2 : -Math.PI / 2 };
  else {
    const h = wrap(start.h * Math.PI / 180), at = clamp(+start.at, 0, START_LEN), free = q => !(strict && inLoading(q, h, s)) && !FLOWERS.some(f => obb(q.x, q.z, h, s.hl, s.hw, f.x, f.z, 0, 2.6, 2.6)) && !obb(q.x, q.z, h, s.hl, s.hw, CORNER_PILE[0], CORNER_PILE[1], 0, CORNER_PILE[2], CORNER_PILE[3]);
    p = wallSpot(s, at, h); for (let d = 0; d < 80 && !free(p); d += 0.5) for (const k of [-1, 1]) { const u = at + k * d; if (u < 0 || u > START_LEN) continue; const q = wallSpot(s, u, h); if (free(q)) { p = q; break; } }   // flowers and the corner pollen are in the way: nearest open spot
  }
  return a === 'red' ? p : { x: -p.x, z: -p.z, h: wrap(p.h + Math.PI) };
};
// Unlimited balls: how many of each colour are kept loose on the tiles, and the most balls outside robots (an online match has to fit the field in one message)
const STOCK = { yellow: 300, red: 70, blue: 70 }, MOST = 850, FULL = 950, NEAR = [];
// How the computer drives, by level: share of top speed, launch spread, launch rate (times the robot's own), seconds to line up. 3 is the perfect driver; MTI uses its game plan with small human errors.
const DRIVE = [[0.21, 0.062, 0.4, 1.6], [0.42, 0.042, 0.75, 1], [0.66, 0.022, 1.15, 0.4], [1, 0, 1, 0]], MTI = [0.72, 0.018, 1.6, 0.3], drive = r => r.mti ? MTI : DRIVE[r.skill];   // the Final Boss (level 4) is the perfect driver on a much stronger robot. 9 ft/s scored more than 12
const CPU = { speed: 5.3, acc: 100, accm: 100 };   // computer robots drive at a normal pace and miss by their level
const BOSS = { mspd: 1, speed: 9, turn: 720, rate: 20, acc: 100, accm: 100, mech: 'yes', lift: 'yes', intakes: 'four' };
const BOSS_PLAN = { side: 25, need: 1, flowerAt: 24 };   // tried against many matches: this one scored most
const cpuParams = (bot, boss) => boss ? BOSS : ({ ...CPU, rate: Math.min(BASES[bot].p.rate, 3.7) });   // their launch rate goes up with their level, from 3.7 at most
const CPUS = ['turret', 'star', 'v1', 'monster'], cpuBot = (o, n) => CPUS.includes(o.cpu) ? o.cpu : o.cpu === 'mix' ? CPUS[(n * 3 + (o.seed >>> 0)) % 4] : 'turret';   // mix: a different robot in every spot
const SEAT = { bot: 'turret', params: {}, autoAim: true, playerAuto: true, playerDrive: false, playerFire: false, enough: false, startAt: null, plan: null, rush: 0, flowerAt: 42 };
class Sim {
  constructor(o = {}) {
    this.o = Object.assign({ mode: 'match', alliance: 'red', level: 1, autoAim: true, playerAuto: true, playerDrive: false, playerFire: false, enough: false, seed: 1, allAI: false, bot: 'turret', solo: false, perfect: false, flowerAt: 42, rush: 0, startAt: null, seats: null, mine: 0, stock: false, tipx: 1 }, o);
    this.tipx = this.o.legal ? 1 : clamp(+this.o.tipx || 1, TIPX[0], TIPX[1]);   // how many times faster than real the hives tip
    this.seed = this.o.seed || 1; this.t = 0; this.events = []; this.balls = []; this.robots = []; this.log = []; this.pins = {};
    this.hives = ['red', 'blue'].map(a => ({ a, x: sideOf(a) * HIVE_X, th: (a === 'red' ? 1 : -1) * Math.PI / 6, w: 0, go: 0, dir: 0, stable: a === 'red' ? 1 : -1, load: [0, 0] }));
    this.flowers = FLOWERS.map(f => ({ ...f, stack: [] }));
    const mk = () => ({ autoTips: 0, teleTips: 0, leave: 0, autoPark: 0, park: 0, cell: 0, garden: 0, flower: 0, bottom: 0, fouls: 0, total: 0, rp: null });
    this.score = { red: mk(), blue: mk() };
    this.hp = { red: { stash: 5, allow: 0, cd: 0 }, blue: { stash: 5, allow: 0, cd: 0 } };
    this.out = []; this.flags = {};
    this.phase = 'pre'; this.clock = this.o.mode === 'match' ? T_AUTO : 0;
    this.stage();
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }
  ev(type, d) { this.events.push(Object.assign({ type, t: this.t }, d)); }
  ball(kind, col, x, y, z) {
    const old = this.spare && this.spare.pop(); if (old) return Object.assign(old, { kind, col, r: R[kind], x, y, z, vx: 0, vy: 0, vz: 0, st: 'free', ig: null, igT: 0, still: 0, calm: 0, nap: false, last: undefined, aimed: false, thru: false, fly: false, sure: false, blk: -1, ty: undefined });
    const b = { id: this.balls.length, kind, col, r: R[kind], x, y, z, vx: 0, vy: 0, vz: 0, st: 'free', ig: null, igT: 0, still: 0 };
    this.balls.push(b); return b;
  }
  stage() {
    for (const f of this.flowers) for (let i = 0; i < 4; i++) {
      const b = this.ball('pollen', 'yellow', f.x, 0, f.z); b.st = 'flower'; f.stack.push(b); b.vy = 0;
    }
    for (const f of this.flowers) { this.settle(f); for (const b of f.stack) b.y = b.ty; }
    for (let i = 0; i < 4; i++) { this.ball('pollen', 'yellow', -70.5 + i * 2.85, 1.4, 70.5); this.ball('pollen', 'yellow', 70.5 - i * 2.85, 1.4, -70.5); }
    for (const h of this.hives) for (let i = 0; i < 3; i++) {
      const s = h.stable, a = CELL.in + 2, p = CELL.lo + 1.9, k = sideOf(h.a);
      this.ball('nectar', h.a, h.x + k * (8 - i * 3.7), PIVOT_Y + a * S30 + p * C30, s * (a * C30 - p * S30));
    }
    const P = [['red', 0, -20, 63.2, -Math.PI / 2], ['red', 1, -63.2, 2, 0], ['blue', 0, 20, -63.2, Math.PI / 2], ['blue', 1, 63.2, -2, Math.PI]];
    const gone = [];
    for (const [a, i, x, z, h] of P) {
      if ((this.o.mode === 'practice' || this.o.solo) && (a !== this.o.alliance || i)) { gone.push(a); continue; }
      // seats: an online match has up to four drivers, in the order red 1, red 2, blue 1, blue 2. Each brings a robot and settings; null is a computer robot, false is left empty.
      const n = (a === 'red' ? 0 : 2) + i, seat = this.o.seats ? this.o.seats[n] : null; if (seat === false) { gone.push(a); continue; }
      const me = this.o.seats ? n === this.o.mine : a === this.o.alliance && i === 0, hum = this.o.seats ? !!seat : me, own = seat ? { ...SEAT, ...seat } : this.o, kind = hum ? own.bot : cpuBot(this.o, n), boss = !hum && this.o.level > 3 && (!!this.o.seats || a !== this.o.alliance), s = makeSpec(kind, hum ? own.params : cpuParams(kind, boss)), away = s.fixed && s.face < 0;
      const r = { id: this.robots.length, s, arm: 0, wall: 0, a, i, me, hum, seat: n, o: own, pulled: 0, ai: !hum || this.o.allAI || this.o.perfect, x: i ? sideOf(a) * (HALF - s.hl - 0.05) : x, z: i ? z : -sideOf(a) * (HALF - s.hl - 0.05), h: away ? wrap(h + Math.PI) : h, vx: 0, vz: 0, w: 0, held: [], intake: 1, lift: 0, tur: 0, spin: 0, cool: 0, grab: 0, put: 0,
        power: 205, status: '', sol: null, own: hum && !this.o.allAI, skill: hum && this.o.perfect ? 3 : Math.min(3, me || a === this.o.alliance ? Math.max(1, this.o.level) : this.o.level), boss, mti: !hum && !boss && this.o.level >= 3,   // against the Final Boss your partner is an MTI driver
        mem: { bl: {}, stuck: 0, esc: 0 }, cmd: {}, shots: 0, made: 0 };
      if (hum && own.startAt) Object.assign(r, startPose(s, a, own.startAt, !!this.o.seats || !!this.o.legal));
      if (this.o.seats) { // two partners cannot start in the same place: the second one moves to a usual spot that is free
        const mate = this.robots.find(o => o.a === a), hit = p => mate && obb(mate.x, mate.z, mate.h, mate.s.hl + 1, mate.s.hw + 1, p.x, p.z, p.h, s.hl, s.hw);
        if (hit(r)) { const k = sideOf(a), side = { x: k * (HALF - s.hl - 0.05), z: -k * 2, h: wrap((a === 'red' ? 0 : Math.PI) + (away ? Math.PI : 0)) }, p = [side, startPose(s, a, null)].find(p => !hit(p)); if (p) Object.assign(r, p); }
      }
      for (let k = 0; k < s.p.pp + s.p.pn; k++) { // pre-loads, normally four pollen; up to four that do not fit start on the tiles touching the robot
        const n = k - s.hop; if (n > 3) break; const b = k < s.p.pp ? this.ball('pollen', 'yellow', x, 5, z) : this.ball('nectar', a, x, 5, z); if (n < 0) { b.st = 'held'; r.held.push(b); continue; }
        const c = Math.cos(r.h), q = Math.sin(r.h), f = n * 3 - s.hl + 3, L = s.hw + 1.45, put = l => { b.x = r.x + c * f - q * l; b.z = r.z + q * f + c * l; b.y = 1.4; }; put(L); if (Math.max(Math.abs(b.x), Math.abs(b.z)) > HALF - 1.4) put(-L); b.x = clamp(b.x, 1.4 - HALF, HALF - 1.4); b.z = clamp(b.z, 1.4 - HALF, HALF - 1.4);
      }
      this.robots.push(r);
      if (this.o.startAt && !this.o.seats) { // the player picked a spot; a partner in the way takes the usual one
        const mate = this.robots.find(o => o.a === r.a && o !== r); if (!me && mate && mate.me && obb(mate.x, mate.z, mate.h, mate.s.hl + 1, mate.s.hw + 1, r.x, r.z, r.h, r.s.hl, r.s.hw)) { Object.assign(r, startPose(r.s, a, null)); }
      }
    }
    // Manual 10.3.1: a robot that is not there still has its four pre-load pollen, set in the middle of its loading zone against the wall. Eight fit side by side, so none hides behind another
    for (const a of ['red', 'blue']) {
      const q = LOADING[a], k = sideOf(a), mid = (q.z0 + q.z1) / 2, spots = []; for (let row = 0; row < 12; row++) for (const c of [-0.5, 0.5, -1.5, 1.5, -2.5, 2.5, -3.5, 3.5]) spots.push([k * (HALF - 1.45 - row * 2.85), mid + c * 2.85]);
      const open = spots.filter(([x, z]) => !this.robots.some(r => obb(r.x, r.z, r.h, r.s.hl, r.s.hw, x, z, 0, 1.45, 1.45)));
      for (let n = gone.filter(g => g === a).length * 4; n > 0 && open.length; n--) { const [x, z] = open.shift(); this.ball('pollen', 'yellow', x, 1.4, z); }
    }
    this.me = this.robots.find(r => r.me) || this.robots[0];
    if (this.o.stock) for (let i = 0; i < 1500; i++) this.restock(true);
  }
  // Unlimited balls: put one ball of the scarcest colour back on open tiles, away from robots, gardens and the hive frame, so nobody scores from it
  restock(still) {
    const n = { yellow: 0, red: 0, blue: 0 }; let all = 0; for (const b of this.balls) { if (b.st !== 'held' && b.st !== 'gone') all++; if (b.st === 'free' && b.y < 4) n[b.col]++; }
    if (all >= MOST) return; let col = null, low = 1; for (const k in STOCK) if (n[k] / STOCK[k] < low) { low = n[k] / STOCK[k]; col = k; } if (!col) return;
    for (let t = 0; t < 12; t++) {
      const x = (this.rnd() * 2 - 1) * 60, z = (this.rnd() * 2 - 1) * 60; if (Math.abs(x) < 30 && Math.abs(z) < 24) continue;
      if (['red', 'blue'].some(a => { const q = GARDEN[a]; return x > q.x0 - 8 && x < q.x1 + 8 && z > q.z0 - 8 && z < q.z1 + 8; })) continue;
      if (this.robots.some(r => Math.hypot(r.x - x, r.z - z) < 17) || this.balls.some(b => b.st === 'free' && Math.hypot(b.x - x, b.z - z) < 3.5)) continue;
      const kind = col === 'yellow' ? 'pollen' : 'nectar'; this.ball(kind, col, x, still ? R[kind] : 5, z); return;
    }
  }
  // a robot with thousands of balls would bury the field: past FULL, balls lying on open floor are taken away again. A legal match never gets near this
  tidy() {
    let n = 0; for (const b of this.balls) if (b.st !== 'held' && b.st !== 'gone') n++; this.loose = n; if (n <= FULL) return;
    for (const b of this.balls) { if (b.st !== 'free' || b.y > 4 || b.vx * b.vx + b.vz * b.vz > 400 || Object.values(GARDEN).some(q => b.x > q.x0 - 3 && b.x < q.x1 + 3 && b.z > q.z0 - 3 && b.z < q.z1 + 3)) continue; b.st = 'gone'; (this.spare = this.spare || []).push(b); if (--n <= FULL) return; }
  }
  stockStep(dt) {
    if ((this.stockT = (this.stockT || 0) - dt) <= 0) { this.stockT = 0.02; for (let i = 0; i < 3; i++) this.restock(); }
    for (const f of this.flowers) { // flowers refill from the top until someone claims them with nectar
      if (f.stack.length >= 4 || f.stack.some(b => b.kind === 'nectar') || (this.loose || 0) >= FULL) { f.wait = 0.4; continue; }
      if ((f.wait = (f.wait === undefined ? 1 : f.wait) - dt) > 0) continue; f.wait = 0.25;
      const b = this.ball('pollen', 'yellow', f.x, RING_TOP + 3, f.z); b.st = 'flower'; f.stack.push(b); this.settle(f);
    }
  }
  start() { this.phase = this.o.mode === 'match' ? 'auto' : 'practice'; this.ev('start'); }
  selfRun(r) { return this.phase === 'auto' && !(r.hum && r.o.playerDrive); }   // robots run their own program in auto, unless the player chose to drive
  live() { return this.phase === 'auto' || this.phase === 'teleop' || this.phase === 'practice'; }
  endgame() { return this.phase === 'practice' || (this.phase === 'teleop' && this.clock <= 60) || this.phase === 'settle'; }

  // ---- main step, dt = 1/120 ----
  step(input, inputs) { // inputs: the other drivers of an online match, by seat
    const dt = 1 / 120; if (this.phase === 'pre' || this.phase === 'done') return;
    this.t += dt; this.clockStep(dt);
    for (const r of this.robots) {
      let c = {};
      if (this.live()) {
        if (r.ai || this.selfRun(r)) { c = r.hum && !r.ai && !r.o.playerAuto ? {} : this.think(r, dt); if (this.selfRun(r) && this.clock < 0.9 && (r.ai || r.o.playerAuto)) c = this.offWall(r, c); }
        else { const given = (r.me ? input : inputs && inputs[r.seat]) || {}; c = r.o.playerFire && r.o.autoAim ? this.autoFire(r, given, dt) : given; }
      }
      if (r.ai && r.s.block && !r.hum && r.skill >= 1 && this.phase === 'teleop') c = { ...c, block: this.guard(r, dt) };
      if (r.flee && (r.ai || this.selfRun(r))) { const v = r.flee, d = Math.hypot(r.x - v.x, r.z - v.z) || 1, x = (r.x - v.x) / d, z = (r.z - v.z) / d, k = Math.cos(r.h), q = Math.sin(r.h); c = { ...c, world: 0, f: x * k + z * q, s: z * k - x * q, r: 0 }; }
      r.cmd = c; r.quick = r.hum && !r.ai && !this.selfRun(r); this.robotStep(r, c, dt);   // quick: a person's robot follows the sticks right away
    }
    this.robotCollide(); this.pinStep(dt);
    for (const h of this.hives) this.hiveStep(h, dt);
    for (let k = 0; k < 2; k++) this.ballStep(dt / 2);
    this.flowerStep(dt); this.humanStep(dt); if (this.o.stock && this.live()) this.stockStep(dt);
    if ((this.tick = (this.tick || 0) + 1) % 12 === 0) { this.tally(); if (this.balls.length > FULL) this.tidy(); }
  }
  clockStep(dt) {
    if (this.phase === 'practice') { this.clock += dt; return; }
    const was = this.clock; this.clock -= dt;
    if (this.phase === 'teleop' && was > 60 && this.clock <= 60) this.ev('endgame');
    if (this.phase === 'teleop' && was > 20 && this.clock <= 20) this.ev('twenty');
    if (this.phase === 'trans') for (const n of [6.3, 3, 2, 1]) if (was > n && this.clock <= n) this.ev('count', { n: Math.floor(n) });
    if (this.phase === 'teleop' && was > 10 && this.clock <= 10) this.ev('ten');
    if (this.clock > 0) return;
    if (this.phase === 'auto') {
      for (const r of this.robots) {
        const s = this.score[r.a];
        r.left = !this.touchWall(r); r.parked = this.inZone(r); if (r.left) s.leave += PTS.leave;
        if (this.inZone(r)) s.autoPark += PTS.park;
      }
      this.phase = 'trans'; this.clock = T_TRANS; this.ev('autoEnd');
    } else if (this.phase === 'trans') { this.phase = 'teleop'; this.clock = T_TELE; this.ev('teleop'); }
    else if (this.phase === 'teleop') { this.phase = 'settle'; this.clock = 4; this.ev('end'); }
    else if (this.phase === 'settle') {
      if (this.clock > -LATE / Math.min(1, this.tipx) && this.moving()) return;   // manual 10.5: tips keep counting until everything has come to rest
      for (const r of this.robots) { r.parked = this.inZone(r); if (r.parked) this.score[r.a].park += PTS.park; }
      this.phase = 'done'; this.clock = 0; this.tally(); this.rank(); this.ev('done');
    }
  }
  moving() { return this.hives.some(h => h.go || Math.abs(h.w) > 0.05) || this.balls.some(b => b.st === 'free' && Math.hypot(b.vx, b.vy, b.vz) > 5); }
  corners(r) {
    const c = Math.cos(r.h), s = Math.sin(r.h), L = r.s.hl, W = r.s.hw;
    return [[L, W], [L, -W], [-L, W], [-L, -W]].map(([f, l]) => [r.x + c * f - s * l, r.z + s * f + c * l]);
  }
  touchWall(r) { return this.corners(r).some(([x, z]) => Math.abs(x) > HALF - 0.1 || Math.abs(z) > HALF - 0.1); }   // robots start 0.05 in from the wall, which counts as touching it
  giveWay(r, c) { // do not shove a partner that is between this robot and a wall
    const m = this.robots.find(o => o !== r && o.a === r.a); if (!m) return c; const k = Math.cos(r.h), d = Math.sin(r.h), dx = m.x - r.x, dz = m.z - r.z, near = Math.max(r.s.hl, r.s.hw) + Math.max(m.s.hl, m.s.hw);
    let vx = (c.f || 0) * k - (c.s || 0) * d, vz = (c.f || 0) * d + (c.s || 0) * k; const e = this.corners(m), wall = (i, g) => Math.max(...e.map(t => t[i] * g)) > HALF - 0.6, push = (p, q, v, i) => wall(i, Math.sign(p)) && Math.abs(p) < near + 2 && Math.abs(q) < near + 1 && Math.abs(p) > Math.abs(q) && v * p > -0.15 * Math.abs(p);
    if (push(dx, dz, vx, 0)) vx = -0.15 * Math.sign(dx); else if (push(dz, dx, vz, 1)) vz = -0.15 * Math.sign(dz); else return c;
    return { ...c, f: vx * k + vz * d, s: -vx * d + vz * k };
  }
  offWall(r, c) { // the last moments of auto: a robot running its own program backs off a wall it is against, so its leave points count
    let x = 0, z = 0; for (const [a, b] of this.corners(r)) { if (Math.abs(a) > HALF - 0.8) x = -Math.sign(a); if (Math.abs(b) > HALF - 0.8) z = -Math.sign(b); } if (!x && !z) return this.giveWay(r, c);
    const q = 0.35 / Math.hypot(x, z), k = Math.cos(r.h), d = Math.sin(r.h); return { ...c, f: (x * k + z * d) * q, s: (-x * d + z * k) * q, r: 0 };
  }
  inZone(r) {
    const q = LOADING[r.a];
    return !!obb(r.x, r.z, r.h, r.s.hl, r.s.hw, (q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2, 0, (q.x1 - q.x0) / 2, (q.z1 - q.z0) / 2);
  }
  rank() {
    const sc = this.score;
    for (const a of ['red', 'blue']) {
      const s = sc[a], o = sc[other(a)], tips = s.autoTips + s.teleTips;
      s.rp = { result: s.total > o.total ? 3 : s.total === o.total ? 1 : 0, swarm: s.leave + s.autoPark + s.park >= 16 ? 1 : 0, p1: tips >= 4 ? 1 : 0, p2: tips >= 7 ? 1 : 0 };
      s.rp.total = s.rp.result + s.rp.swarm + s.rp.p1 + s.rp.p2;
    }
  }
  tally() {
    const S = this.score, end = this.phase === 'done';   // manual 10.5: cells and gardens are counted once everything has come to rest, so a hive that tips after the buzzer adds its full 20
    for (const a of ['red', 'blue']) { const s = S[a]; s.cell = s.garden = s.flower = s.bottom = 0; }
    for (const h of this.hives) h.load = [0, 0];
    for (const b of this.balls) {
      if (b.st !== 'free' || b.thru) continue;
      const c = this.cellOf(b); if (c) { c.h.load[c.s > 0 ? 0 : 1] += LOAD[b.kind]; if (end && c.s === c.h.stable) S[c.h.a].cell += PTS.cell; }
      if (end) for (const a of ['red', 'blue']) { const q = GARDEN[a]; if (b.y < 4 && b.x + b.r > q.x0 && b.x - b.r < q.x1 && b.z + b.r > q.z0 && b.z - b.r < q.z1) S[a].garden += PTS.garden; }
    }
    for (const f of this.flowers) {
      const v = f.stack.filter(b => b.ty + b.r > RING_MID && b.ty - b.r < RING_TOP), n = v.filter(b => b.kind === 'nectar');
      f.owner = n.length ? n[n.length - 1].col : null; f.count = v.length;
      if (f.owner) { S[f.owner].flower += PTS.flower * v.length; S[n[0].col].bottom += PTS.bottom; }
    }
    for (const a of ['red', 'blue']) {
      const s = S[a]; s.total = (s.autoTips + s.teleTips) * PTS.tip + s.leave + s.autoPark + s.park + s.cell + s.garden + s.flower + s.bottom + s.fouls;
    }
  }
  foul(a, rule, pts, r) { this.score[other(a)].fouls += pts; this.log.push({ a, rule, pts }); this.ev('foul', { a, rule, pts, id: r ? r.id : -1 }); }   // r: the robot that did it, when there is one
  // G421: no pinning for more than 3 seconds. A robot is pinned when it tries to drive, cannot, and is held between an opponent that pushes it and a wall, the hive frame, a flower or another robot
  want(r) { const c = r.cmd || {}, f = c.f || 0, s = c.s || 0, k = Math.cos(r.h), d = Math.sin(r.h); return c.world ? [f, s] : [f * k - s * d, f * d + s * k]; }
  holds(p, v) {
    if (!(this.t - (p.touch && p.touch[v.id] || -9) < 0.15)) return false;
    const d = Math.hypot(v.x - p.x, v.z - p.z) || 1, ux = (v.x - p.x) / d, uz = (v.z - p.z) / d, C = Math.abs(Math.cos(v.h)), D = Math.abs(Math.sin(v.h)), mx = HALF - v.s.hl * C - v.s.hw * D - 8, mz = HALF - v.s.hl * D - v.s.hw * C - 8, walls = [];
    if (Math.abs(v.x) > mx) walls.push({ x: -Math.sign(v.x), z: 0 }); if (Math.abs(v.z) > mz) walls.push({ x: 0, z: -Math.sign(v.z) });   // 8 inches or less to a wall is no way out
    const back = [...walls, ...(v.hits || []).filter(q => this.t - q.t < 0.15 && q.id !== p.id)].filter(q => q.x * ux + q.z * uz < -0.3); if (!back.length) return false;
    const w = this.want(v), g = this.want(p), c = v.cmd || {}; if (Math.hypot(v.vx, v.vz) > 10 || Math.hypot(w[0], w[1]) < 0.25 && Math.abs(c.r || 0) < 0.3) return false;
    return g[0] * ux + g[1] * uz > 0.15 || back.some((q, i) => back.some((o, j) => j > i && Math.abs(q.x * o.x + q.z * o.z) < 0.5));   // pushing, or just parked in front of a robot in a corner
  }
  pinStep(dt) {
    for (const r of this.robots) { r.flee = null; if (r.hits) r.hits = r.hits.filter(q => this.t - q.t < 0.15); }
    if (this.phase !== 'auto' && this.phase !== 'teleop') { for (const k in this.pins) this.unpin(k); return; }
    for (const p of this.robots) for (const v of this.robots) {
      if (p.a === v.a) continue; const k = p.id + '-' + v.id; let q = this.pins[k]; const on = this.holds(p, v) && !this.holds(v, p); if (!q && !on) continue;
      if (!q) q = this.pins[k] = { t: 0, idle: 0, px: p.x, pz: p.z, vx: v.x, vz: v.z, calls: 0, n: 0, p, v };
      if (on && Math.hypot(p.x - q.px, p.z - q.pz) < 24 && Math.hypot(v.x - q.vx, v.z - q.vz) < 24) { q.t += dt; q.idle = 0; } else { q.idle += dt; if (q.idle > 0.35 && q.n) { q.n = 0; this.ev('pinOff', { id: p.id, v: v.id }); } if (q.idle > 3) delete this.pins[k]; }   // the count waits, and starts over after 3 seconds apart or 2 ft away
      if (q.t > 1 && q.idle < 0.8) p.flee = v;   // computer drivers let go in time
      if (q.idle) continue;
      if (q.t >= 3 * (q.calls + 1)) { q.calls++; this.foul(p.a, q.calls > 1 ? 'G421: still pinning, 3 more seconds' : 'G421: pinned an opponent for 3 seconds', PTS.major, p); }
      const n = Math.ceil(3 * (q.calls + 1) - q.t); if (q.t > 0.5 && n !== q.n) { q.n = n; this.ev('pin', { id: p.id, v: v.id, n }); }
    }
  }
  unpin(k) { const q = this.pins[k]; if (q.n) this.ev('pinOff', { id: q.p.id, v: q.v.id }); delete this.pins[k]; }

  // ---- hive ----
  cellOf(b) {
    if (b.y < 28 || Math.abs(b.z) > 24) return null;
    for (const h of this.hives) {
      const dx = b.x - h.x; if (Math.abs(dx) > CELL.w) continue;
      const c = Math.cos(h.th), s = Math.sin(h.th), dy = b.y - PIVOT_Y, a = b.z * c + dy * s, p = -b.z * s + dy * c, k = a > 0 ? 1 : -1;
      if (a * k > CELL.in && a * k < CELL.out && p > CELL.lo && p < CELL.top) return { h, s: k, a, p };
    }
    return null;
  }
  hiveStep(h, dt) {
    let l = 0;
    for (const b of this.balls) if (b.st === 'free' && b.y > 28 && !b.thru) { const c = this.cellOf(b); if (c && c.h === h) l += c.s * LOAD[b.kind];
      if (b.sure && c && c.h === h && c.s === h.stable && !h.go && c.p < CELL.top - 1.5) { const k = Math.exp(-14 * dt); b.vx *= k; b.vz *= k; if (b.vy > 0) b.vy = 0; } }   // a 100% shot settles instead of bouncing back out
    const up = l * h.stable;   // grams in the raised cell, less anything in the lowered one
    if (!h.go && up >= TIP_LOAD) { h.go = up; h.dir = -h.stable; for (const b of this.balls) b.sure = b.fly = false; }
    if (h.go) { // tipping: only the total weight counts, not where the balls sit, so the same grams always take the same time
      h.go = Math.max(h.go, up); const push = Math.max(h.go + TIP_LOAD * 2 * Math.sin(h.th) * h.dir, TIP.least) * TIP.lever;
      h.w += (h.dir * push * G / ((TIP.mass + h.go) * TIP.gyr * TIP.gyr) * this.tipx * this.tipx - TIP.drag * this.tipx * h.w) * dt;
    } else h.w += (30 * Math.sign(h.th) - 1.3 * h.w) * dt;   // resting on its stop
    h.th += h.w * dt;
    const m = Math.PI / 6;
    if (Math.abs(h.th) >= m) {
      const s = Math.sign(h.th); h.th = s * m; if (h.w * s > 0) h.w = clamp(h.w * -0.12, -0.45, 0.45);
      if (Math.abs(h.w) < 0.3) h.w = 0;
      if (h.go && s === h.dir) h.go = 0;
      if (s !== h.stable) {
        h.stable = s; const S = this.score[h.a];
        if (this.phase === 'auto' || this.phase === 'trans') S.autoTips++; else S.teleTips++;
        this.hp[h.a].allow++; this.ev('tip', { a: h.a, x: h.x, z: -s * 16 }); this.tally();
      }
    }
  }
  tipping(h) { return h.go ? h.th * h.stable < 0.4 : Math.abs(h.th) < Math.PI / 6 - 0.03 || Math.abs(h.w) > 0.25; }   // the first few degrees still take shots

  // ---- balls ----
  ballStep(dt) {
    const B = this.balls, n = B.length;
    for (const b of B) {
      if (b.st !== 'free') continue;
      if (this.o.stock) { // with hundreds of balls, the ones lying still away from every robot rest until something touches them
        b.calm = b.y < b.r + 0.1 && b.vx * b.vx + b.vz * b.vz < 0.04 && b.vy < 4 && b.vy > -12 ? (b.calm || 0) + 1 : 0; b.nap = b.calm > 40;
        if (b.nap) for (const r of this.robots) { const x = r.x - b.x, z = r.z - b.z; if (x * x + z * z < 600) { b.nap = false; break; } }
        if (b.nap) { b.vx = b.vy = b.vz = 0; b.y = b.r; b.ig = null; continue; }
      }
      if (b.igT > 0) b.igT -= dt; else b.ig = null;
      const sp = Math.hypot(b.vx, b.vy, b.vz), k = DRAG * sp;
      b.vx -= k * b.vx * dt; b.vz -= k * b.vz * dt; b.vy -= (G + k * b.vy) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    }
    // only balls in the same 6 in square or one beside it can touch, so the rest are never compared
    const G6 = this.grid || (this.grid = Array.from({ length: 32 * 32 }, () => [])), used = this.gridUsed || (this.gridUsed = []); for (const g of used) G6[g].length = 0; used.length = 0;
    for (let i = 0; i < n; i++) { const b = B[i]; if (b.st !== 'free' || b.thru || b.fly) { b.g = -1; continue; } const g = b.g = clamp((b.x + 96) / 6 | 0, 1, 30) * 32 + clamp((b.z + 96) / 6 | 0, 1, 30); if (!G6[g].length) used.push(g); G6[g].push(i); }
    for (let i = 0; i < n; i++) {
      const a = B[i]; if (a.g < 0) continue;
      const near = NEAR; near.length = 0; for (let u = -32; u <= 32; u += 32) for (let w = -1; w <= 1; w++) { const c = G6[a.g + u + w]; for (let e = 0; e < c.length; e++) if (c[e] > i) { let q = near.length; const j = c[e]; near.push(j); while (q > 0 && near[q - 1] > j) { near[q] = near[q - 1]; q--; } near[q] = j; } }   // lowest number first
      for (let e = 0; e < near.length; e++) {
        const b = B[near[e]]; if (a.nap && b.nap) continue;
        const dx = b.x - a.x, m = a.r + b.r; if (dx > m || dx < -m) continue;
        const dz = b.z - a.z; if (dz > m || dz < -m) continue;
        const dy = b.y - a.y, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= m * m || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, o = (m - d) * 0.5; if (o > 0.01) { if (a.nap) a.calm = 0; if (b.nap) b.calm = 0; }
        a.x -= nx * o; a.y -= ny * o; a.z -= nz * o; b.x += nx * o; b.y += ny * o; b.z += nz * o;
        const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
        if (v < 0) {
          const ma = LOAD[a.kind], mb = LOAD[b.kind], J = -v * (v < -12 ? 1.5 : 1) / (1 / ma + 1 / mb);
          a.vx -= J * nx / ma; a.vy -= J * ny / ma; a.vz -= J * nz / ma; b.vx += J * nx / mb; b.vy += J * ny / mb; b.vz += J * nz / mb;
        }
      }
    }
    for (const b of B) if (b.st === 'free' && !(b.nap && b.calm)) this.ballWorld(b, dt);
  }
  hit(b, nx, ny, nz, o, e, mu, wx = 0, wy = 0, wz = 0) {
    b.aimed = false; b.x += nx * o; b.y += ny * o; b.z += nz * o;
    let vx = b.vx - wx, vy = b.vy - wy, vz = b.vz - wz; const v = vx * nx + vy * ny + vz * nz; if (v >= 0) return;
    const j = -v * (v < -14 ? 1 + e : 1);
    let tx = vx - v * nx, ty = vy - v * ny, tz = vz - v * nz; const ts = Math.hypot(tx, ty, tz), f = ts > 1e-6 ? Math.min(mu * -v, ts * 0.28) / ts : 0;
    b.vx += nx * j - tx * f; b.vy += ny * j - ty * f; b.vz += nz * j - tz * f;
    if (v < -60) this.ev('bump', { v: -v });
  }
  ballWorld(b, dt) {
    // hives and frame
    if (b.fly && b.vy < 0) { const c = b.y > 28 ? this.cellOf(b) : null; if (c ? c.p < CELL.top - 3 : b.y < PIVOT_Y + 8) b.fly = false; }   // a 100% shot does not bump into other balls until it is inside
    if (b.thru && b.vy < 0) { const c = b.y > 28 ? this.cellOf(b) : null; if (c && c.s === c.h.stable && c.p < CELL.top - 3 || b.y < PIVOT_Y + 8) b.thru = false; }   // a shoot-from-anywhere ball is solid again once it is in the cell, or has missed it
    if (!b.thru && b.y > 22 && Math.abs(b.z) < 26 && Math.abs(b.x) < 28) for (const h of this.hives) {
      const dx = b.x - h.x; if (Math.abs(dx) > CELL.w + b.r) continue;
      const c = Math.cos(h.th), s = Math.sin(h.th), hw = clamp(h.w, -4, 4); let dy = b.y - PIVOT_Y;   // hw: a 10x tip must not bat the balls out of the building
      let L = [dx, -b.z * s + dy * c, b.z * c + dy * s];
      if (Math.abs(L[2]) > CELL.out + b.r || Math.abs(L[2]) < CELL.in - b.r) continue;
      for (const q of PAN) {
        if (q.o[2] * L[2] < 0) continue;
        const d0 = L[0] - q.o[0], d1 = L[1] - q.o[1], d2 = L[2] - q.o[2];
        const u = clamp((d0 * q.u[0] + d1 * q.u[1] + d2 * q.u[2]) / q.uu, 0, 1), v = clamp((d0 * q.v[0] + d1 * q.v[1] + d2 * q.v[2]) / q.vv, 0, 1);
        const e0 = d0 - q.u[0] * u - q.v[0] * v, e1 = d1 - q.u[1] * u - q.v[1] * v, e2 = d2 - q.u[2] * u - q.v[2] * v, d = Math.hypot(e0, e1, e2);
        if (d >= b.r || d < 1e-5) continue;
        const nx = e0 / d, np = e1 / d, na = e2 / d, ny = np * c + na * s, nz = -np * s + na * c;
        this.hit(b, nx, ny, nz, b.r - d, 0.3, 0.25, 0, hw * b.z, -hw * (b.y - PIVOT_Y));
        dy = b.y - PIVOT_Y; L = [b.x - h.x, -b.z * s + dy * c, b.z * c + dy * s];
      }
    }
    if (!b.thru && Math.abs(b.x) < 30 && Math.abs(b.z) < 23) for (const [p, q, r] of LEGS) {
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], t = clamp(((b.x - p[0]) * ux + (b.y - p[1]) * uy + (b.z - p[2]) * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
      const dx = b.x - p[0] - ux * t, dy = b.y - p[1] - uy * t, dz = b.z - p[2] - uz * t, d = Math.hypot(dx, dy, dz), m = r + b.r;
      if (d < m && d > 1e-5) { this.hit(b, dx / d, dy / d, dz / d, m - d, 0.4, 0.2); }
    }
    // flowers
    for (const f of this.flowers) {
      const dx = b.x - f.x, dz = b.z - f.z; if (dx > 6 || dx < -6 || dz > 6 || dz < -6) continue; const d = Math.hypot(dx, dz); if (d > 2.6 + b.r || b.y > RING_TOP + b.r + 0.5) continue;
      if (b.vy < 0 && b.y > RING_TOP && d < 2.0 - b.r + 0.75 && this.enter(f, b, b.last)) return;
      if (b.y < RING_TOP) { if (d > 1e-4) this.hit(b, dx / d, 0, dz / d, 2.6 + b.r - d, 0.35, 0.2); continue; }
      const ux = d > 0.05 ? dx / d : f.nx, uz = d > 0.05 ? dz / d : f.nz;
      if (this.settle(f) >= RING_TOP - 0.1) { if (b.y - b.r < RING_TOP + 0.6) { const q = ux * f.nx + uz * f.nz < 0 ? [f.nx, f.nz] : [ux, uz]; this.hit(b, q[0] * 0.6, 0.8, q[1] * 0.6, Math.min(0.6, RING_TOP + 0.6 + b.r - b.y), 0.35, 0.05); } continue; }   // full: it rolls off toward the field
      if (ux * f.nx + uz * f.nz < -0.2 && d < 2.6 && d + b.r > 2.6 && b.y < RING_TOP + 1.25 + b.r) this.hit(b, -ux, 0, -uz, Math.min(0.5, d + b.r - 2.6), 0.2, 0.1);   // the backstop on the wall side guides it in
      const o = d - 2.5, h = b.y - RING_TOP + 0.25, q = Math.hypot(o, h); if (q < b.r + 0.5 && q > 1e-4) this.hit(b, ux * o / q, h / q, uz * o / q, b.r + 0.5 - q, 0.3, 0.1);   // the round rim: a ball tips in or falls off
    }
    // raised ball blockers
    if (b.y < 30) for (const r of this.robots) {
      if (!(r.wall > 0.05) || b.ig === r.id) continue; const c = Math.cos(r.h), s = Math.sin(r.h), dx = b.x - r.x, dz = b.z - r.z, f = dx * c + dz * s - r.s.hl + WALL.back - WALL.out * r.wall; if (Math.abs(f) > b.r + WALL.t) continue;
      const l = -dx * s + dz * c, y0 = WALL.lo + WALL.up * r.wall, el = l - clamp(l, -r.s.hw, r.s.hw), ey = b.y - clamp(b.y, y0, y0 + WALL.tall), ef = f - clamp(f, -WALL.t, WALL.t), d = Math.hypot(ef, el, ey); if (d >= b.r) continue;
      const nf = d < 1e-5 ? (f < 0 ? -1 : 1) : ef / d, nl = d < 1e-5 ? 0 : el / d, ny = d < 1e-5 ? 0 : ey / d; if (Math.hypot(b.vx, b.vz) > 60 && b.last && b.last !== r.a && b.y > 12) { r.saves = (r.saves || 0) + (b.blk === r.id ? 0 : 1); if (b.blk !== r.id) this.ev('block', { id: r.id }); b.blk = r.id; }
      this.hit(b, nf * c - nl * s, ny, nf * s + nl * c, b.r - d, 0.3, 0.2, r.vx - r.w * dz, 0, r.vz + r.w * dx);
    }
    // robots
    for (const r of this.robots) {
      if (b.ig === r.id || b.y - b.r > r.s.h) continue;
      const dx = b.x - r.x, dz = b.z - r.z; if (dx * dx + dz * dz > 220) continue;
      const c = Math.cos(r.h), s = Math.sin(r.h), f = dx * c + dz * s, l = -dx * s + dz * c, H = r.s.hl, W = r.s.hw, top = r.s.h;
      const cf = clamp(f, -H, H), cl = clamp(l, -W, W), cy = Math.min(b.y, top);
      let ef = f - cf, el = l - cl, ey = b.y - cy, d = Math.hypot(ef, el, ey), o;
      if (d >= b.r) continue;
      if (d < 1e-5) { // centre is inside: leave by the nearest face
        const k = [H - f, H + f, W - l, W + l, top - b.y], m = Math.min(...k), i = k.indexOf(m);
        ef = i === 0 ? 1 : i === 1 ? -1 : 0; el = i === 2 ? 1 : i === 3 ? -1 : 0; ey = i === 4 ? 1 : 0; o = Math.min(m + b.r, 1.2);
      } else { ef /= d; el /= d; ey /= d; o = b.r - d; }
      this.hit(b, ef * c - el * s, ey, ef * s + el * c, o, 0.25, 0.3, r.vx - r.w * dz, 0, r.vz + r.w * dx);
    }
    // tiles and perimeter
    if (b.st !== 'free') return;
    if (b.y < b.r) {
      const drop = -b.vy; this.hit(b, 0, 1, 0, b.r - b.y, drop > 45 ? 0.52 + this.rnd() * 0.16 : 0.42, 0.35);
      if (drop > 45) { b.vx += this.gauss() * drop * 0.24; b.vz += this.gauss() * drop * 0.24; }   // holes and seams: a falling ball never bounces off quite straight, and never the same way twice
      const v = Math.hypot(b.vx, b.vz); if (Math.abs(b.vy) < 15) { const k = v > 0 ? Math.max(0, v - 30 * dt) / v : 0; b.vx *= k; b.vz *= k; }
    }
    if (b.y < WALL_H + b.r * 0.5) {
      const m = HALF - b.r;
      if (Math.abs(b.x) < HALF + 1 && Math.abs(b.z) < HALF + 1) {
        if (b.x > m) this.hit(b, -1, 0, 0, b.x - m, 0.4, 0.15); else if (b.x < -m) this.hit(b, 1, 0, 0, -m - b.x, 0.4, 0.15);
        if (b.z > m) this.hit(b, 0, 0, -1, b.z - m, 0.4, 0.15); else if (b.z < -m) this.hit(b, 0, 0, 1, -m - b.z, 0.4, 0.15);
      }
    }
    if ((Math.abs(b.x) > HALF + 1 || Math.abs(b.z) > HALF + 1) && b.y < WALL_H || Math.abs(b.x) > 140 || Math.abs(b.z) > 140) {
      b.st = 'out';
      if (b.kind === 'nectar') { this.hp[b.col].stash++; this.hp[b.col].allow++; b.stash = true; }
      else this.out.push({ b, t: 4, x: clamp(b.x, -64, 64), z: clamp(b.z, -64, 64) });
      this.ev('out', { kind: b.kind });
    }
  }

  // ---- flowers ----
  settle(f) { let top = 0.43; for (const b of f.stack) { const bot = b.kind === 'nectar' ? Math.max(top, RING_MID + 0.4) : top; b.ty = bot + b.r; top = bot + 2 * b.r; } return top; }
  enter(f, b, by) {
    const top = this.settle(f); if (top >= RING_TOP - 0.1) return false;
    b.st = 'flower'; b.x = f.x; b.z = f.z; b.vx = b.vz = 0; f.stack.push(b); this.settle(f);
    if (b.kind === 'nectar' && !this.endgame() && b.aimed) this.foul(by || b.col, 'G410: nectar in a flower before the last minute', PTS.major);
    this.ev('flower', { col: b.col, a: by }); this.tally(); return true;
  }
  flowerStep(dt) {
    for (const f of this.flowers) for (const b of f.stack) {
      if (b.y > b.ty) { b.vy -= G * 0.7 * dt; b.y = Math.max(b.ty, b.y + b.vy * dt); if (b.y === b.ty) b.vy = 0; } else { b.y = b.ty; b.vy = 0; }
    }
  }
  flowerNear(r, max) {
    let best = null, bd = max;
    for (const f of this.flowers) { const d = Math.hypot(f.x - r.x, f.z - r.z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  flowerLocal(r, f) { const c = Math.cos(r.h), s = Math.sin(r.h), dx = f.x - r.x, dz = f.z - r.z; return { f: dx * c + dz * s, l: -dx * s + dz * c }; }
  flowerPose(f, r) { const k = r.s.hl + 2.65; return { x: f.x + f.nx * k, z: f.z + f.nz * k, h: Math.atan2(-f.nz, -f.nx) }; }

  // ---- human player and field staff ----
  humanStep(dt) {
    for (const a of ['red', 'blue']) {
      const h = this.hp[a]; h.cd -= dt;
      if (!(this.live()) || h.cd > 0 || h.stash <= 0) continue;
      if (h.allow > 0 || (this.phase === 'teleop' && this.clock <= 60)) {
        const s = sideOf(a), x = s * 65.5, z = s * (28 + this.rnd() * 14);
        if (this.robots.some(r => Math.hypot(r.x - x, r.z - z) < 13)) { h.cd = 0.3; continue; }
        let b = this.balls.find(b => b.stash && b.col === a); if (!b) b = this.ball('nectar', a, 0, 0, 0);
        b.stash = false; b.st = 'free'; b.x = x; b.y = 9; b.z = z; b.vx = -s * (4 + this.rnd() * 8); b.vy = 0; b.vz = (this.rnd() - 0.5) * 8;
        h.stash--; h.allow = Math.max(0, h.allow - 1); h.cd = 1.1; this.ev('nectar', { a });
      }
    }
    for (let i = this.out.length - 1; i >= 0; i--) {
      const o = this.out[i]; if ((o.t -= dt) > 0) continue;
      if (this.robots.some(r => Math.hypot(r.x - o.x, r.z - o.z) < 14)) { o.t = 0.5; continue; }
      Object.assign(o.b, { st: 'free', x: o.x, z: o.z, y: 6, vx: 0, vy: 0, vz: 0 }); this.out.splice(i, 1);
    }
  }

  // ---- robot ----
  guard(r, dt) { // computer robots put the blocker up when an opponent with balls is right in front of them
    const c = Math.cos(r.h), s = Math.sin(r.h); r.guardT = Math.max(0, (r.guardT || 0) - dt);
    if (this.robots.some(o => { if (o.a === r.a || !o.held.length) return false; const x = o.x - r.x, z = o.z - r.z, f = x * c + z * s; return f > 0 && f < 27 && Math.abs(-x * s + z * c) < 9; })) r.guardT = 0.5;
    return r.guardT > 0;
  }
  wallStep(r, c, dt) { // folds by itself to launch, to reach a flower, and by the hives, where a board could touch a cell or deflect balls that spill out (G409, G417)
    if (!r.s.block || !this.live()) return; const k = r.s.hl - WALL.back + WALL.out, x = r.x + Math.cos(r.h) * k, z = r.z + Math.sin(r.h) * k, near = Math.abs(x) < 30 && Math.abs(z) < 32, fl = FLOWERS.some(f => Math.hypot(f.x - x, f.z - z) < 13), busy = c.shoot && r.held.length || r.s.lift && (c.placeP || c.placeN), up = c.block && !near && !fl && !busy;
    r.wall = clamp(r.wall + (up ? 3.5 : -5) * dt, 0, 1); if (c.block && !r.status) r.status = up ? 'Ball blocker up' : near ? 'Blocker stays folded near the hives' : fl ? 'Blocker stays folded near flowers' : '';
  }
  takes(r, b) { return b.kind === 'pollen' ? r.s.takes !== 'nectar' : b.col === r.a ? r.s.takes !== 'pollen' : r.s.opp; }
  // Players' robots and the Final Boss do not wait for a tipping hive to come to rest: a ball is in the air for longer than the last part of the tip, so they aim at where the cell is about to be
  quick(r) { return r.hum || r.boss; }
  soon(r, f) { // runs f as if this robot's hive had already finished the tip it is about to finish
    const h = this.hives.find(h => h.a === r.a), w = h.w * h.dir; if (!this.quick(r) || !h.go || h.stable === h.dir || !(w > 0.3) || (Math.PI / 6 - h.th * h.dir) / w > EARLY) return f();
    const { th, w: w0, go, stable } = h; Object.assign(h, { th: h.dir * Math.PI / 6, w: 0, go: 0, stable: h.dir }); try { return f(); } finally { Object.assign(h, { th, w: w0, go, stable }); }
  }
  aim(r, k = 0) { return this.soon(r, () => { const q = this.aimReal(r, k); return q.ok || !r.s.any || this.tipping(this.hives.find(h => h.a === r.a)) ? q : this.aimAny(r, k); }); }
  // ---- shoot from anywhere, just for fun ---- where no real shot works, a high lob that passes through the hive on its way and drops in from above
  lob(r, t = 0) {
    const h = this.hives.find(h => h.a === r.a), s = h.stable, P = this.from(r, t), X = h.x - P[0], Z = s * (18.6 * C30 - 4.1 * S30) - P[2], ty = PIVOT_Y + 18.6 * S30 + 4.1 * C30, up = Math.sqrt(2 * G * (ty + 26 + 0.3 * Math.hypot(X, Z) - P[1])) * 1.03, dt = 1 / 240; let hx = X, hz = Z;
    for (let n = 0; n < 5; n++) {
      let x = 0, y = P[1], z = 0, vx = hx + r.vx, vy = up, vz = hz + r.vz, i = 0;
      for (; i < 960 && (vy > 0 || y > ty); i++) { const d = DRAG * Math.hypot(vx, vy, vz); vx -= d * vx * dt; vz -= d * vz * dt; vy -= (G + d * vy) * dt; x += vx * dt; y += vy * dt; z += vz * dt; }
      hx += (X - x) / (i * dt); hz += (Z - z) / (i * dt);
    }
    const c = Math.hypot(hx, hz); return { dir: Math.atan2(hz, hx), th: Math.atan2(up, c), v: Math.hypot(up, c), d: Math.hypot(X, Z), s };
  }
  aimAny(r, k) {
    const q = { ok: true, any: true, ...this.lob(r, k) }, S = r.s; if (S.fixed) { const h = this.hives.find(h => h.a === r.a); q.h = Math.hypot(h.x - r.x, q.s * 14 - r.z) < S.back + 10 ? r.h : wrap(q.dir - (S.face < 0 ? Math.PI : 0)); }   // right under the cell any heading will do
    return q;
  }
  aimReal(r, k = 0) { // launch solution for the upward-facing cell of this robot's hive. k: 1 is the nectar turret of a dual turret robot
    const h = this.hives.find(h => h.a === r.a), s = h.stable;
    if (this.tipping(h)) return { why: 'Hive is moving, holding fire' };
    if (r.s.fixed) return this.aimFixed(r, h, s);
    const a = 18.6, p = 4.1, tx = h.x, tz = s * (a * C30 - p * S30), ty = PIVOT_Y + a * S30 + p * C30;
    const dx = tx - r.x + Math.sin(r.h) * r.s.off[k], dz = tz - r.z - Math.cos(r.h) * r.s.off[k], out = -dz * s, d = Math.hypot(dx, dz);
    if (out < 12) return { why: 'Drive to the open side of the hive', s };
    if (Math.abs(dx) > out * sideMax(d)) return { why: 'Angle too steep, line up with the opening', s };
    if (d > 105) return { why: 'Too far away', s };
    const S = r.s, least = Math.max(S.near, ZONE.min * d / out); if (!S.can) return { why: 'This shooter setup cannot reach the hive', s }; if (d > S.far) return { why: 'Move ' + Math.ceil(d - S.far) + ' in closer', s }; if (d < least) return { why: 'Move ' + Math.ceil(least - d) + ' in away', s };
    let q = shotFor(S.ly, S.ang, d), lx = dx, lz = dz; for (let k = 0; k < 2; k++) { lx = dx - r.vx * q.t; lz = dz - r.vz * q.t; q = shotFor(S.ly, S.ang, Math.max(6, Math.hypot(lx, lz))); if (!q.ok) return { why: 'Slow down to launch', s }; }
    return { ok: true, th: q.th, v: q.v, dir: Math.atan2(lz, lx), d, s };
  }
  aimFixed(r, h, s) { // fixed launcher: the robot's heading does the aiming, flywheel speed follows the distance
    const S = r.s, tz = s * (18.6 * C30 - 4.1 * S30), dx = h.x - r.x, dz = tz - r.z, d = Math.hypot(dx, dz) - S.back, out = -dz * s, q = { s, d };
    if (!S.can) q.why = 'This shooter setup cannot reach the hive'; else if (out < 12) q.why = 'Drive to the open side of the hive'; else if (Math.abs(dx) > out * Math.max(1.4, sideMax(d + S.back))) q.why = 'Angle too steep, line up with the opening';
    else if (d > S.far) q.why = 'Move ' + Math.ceil(d - S.far) + ' in closer'; else { const least = Math.max(S.near, ZONE.min * Math.hypot(dx, dz) / out); if (d < least) q.why = 'Move ' + Math.ceil(least - d) + ' in away'; }   // closer than this the ball clips the lip of the cell
    if (q.why) return q;
    let { v, t: T, th } = shotFor(S.ly, S.ang, d), lx = dx, lz = dz;
    if (Math.hypot(r.vx, r.vz) > 0.5) for (let k = 0; k < 2; k++) { // the ball keeps the robot's own motion, so aim at where that leaves the target
      lx = dx - r.vx * T; lz = dz - r.vz * T; const w = shotFor(S.ly, S.ang, Math.max(6, Math.hypot(lx, lz) - S.back)); if (!w.ok) { q.why = 'Slow down to launch'; return q; } v = w.v; T = w.t; th = w.th;
    }
    q.v = v; q.th = th; q.dir = Math.atan2(lz, lx); q.h = wrap(q.dir - (S.face < 0 ? Math.PI : 0)); q.ok = true; return q;
  }
  fixedPose(r, side) { // nearest place a fixed shooter can score from
    const h = this.hives.find(h => h.a === r.a), s = side || h.stable, S = r.s, tz = s * (18.6 * C30 - 4.1 * S30), lim = HALF - Math.hypot(S.hl, S.hw) * 0.92; let x = r.x - h.x, z = Math.max((r.z - tz) * s, 6);
    const straight = lim - tz * s, a0 = clamp(Math.atan2(x, z), -0.9, 0.9), near = Math.max(S.near, ZONE.min / Math.cos(a0)) + S.back + 3, turnOut = near > straight ? Math.acos(clamp(straight / near, 0, 1)) + 0.03 : 0;
    const D = clamp(Math.hypot(x, z), near, Math.max(near, Math.min(S.far, S.range + 8) + S.back - 2)), a = Math.abs(a0) < turnOut ? turnOut * -sideOf(r.a) : a0; x = clamp(h.x + Math.sin(a) * D, -lim, lim); z = clamp(tz + s * Math.cos(a) * D, -lim, lim);
    return { x, z, h: wrap(Math.atan2(tz - z, h.x - x) - (S.face < 0 ? Math.PI : 0)), moving: this.tipping(h) };
  }
  // ---- 100% accuracy: fly the ball in advance, and correct the launch until it lands in the cell
  sureShot(r) { return r.boss || r.hum && (Math.hypot(r.vx, r.vz) >= ROLL ? r.s.accm : r.s.acc) >= 1 && (this.selfRun(r) || !!r.o.autoAim); }
  from(r, t = 0) { const k = r.s.fixed ? r.s.face * r.s.back : 0, l = r.s.off[t]; return [r.x + Math.cos(r.h) * k - Math.sin(r.h) * l, r.s.ly, r.z + Math.sin(r.h) * k + Math.cos(r.h) * l]; }
  lands(r, ball, dir, th, v, t, deep = 4) { // does this launch go cleanly into the raised cell?
    const p = this.from(r, t), b = { x: p[0], y: p[1], z: p[2], r: ball.r, kind: ball.kind, st: 'free' }, c = Math.cos(th) * v, dt = 1 / 240; let vx = Math.cos(dir) * c + r.vx, vy = Math.sin(th) * v, vz = Math.sin(dir) * c + r.vz;
    for (let i = 0; i < 960; i++) {
      const d = DRAG * Math.hypot(vx, vy, vz); vx -= d * vx * dt; vz -= d * vz * dt; vy -= (G + d * vy) * dt; b.x += vx * dt; b.y += vy * dt; b.z += vz * dt;
      const q = b.y > 28 ? this.cellOf(b) : null; if (q && (q.h.a !== r.a || q.s !== q.h.stable)) return false; if (b.y <= b.r || this.touchesHive(b)) return false; if (q && vy < 0 && q.p < CELL.top - deep) return Math.abs(b.x - q.h.x) < CELL.w - b.r - 1.5;   // clipping the rim on the way in could throw it back out
    }
    return false;
  }
  perfect(r, ball, dir, th, v, t = 0) { // the given launch if it lands, or the nearest one that does. null: nothing lands from here
    if (this.lands(r, ball, dir, th, v, t)) return { dir, th, v };
    const h = this.hives.find(h => h.a === r.a), s = h.stable, P = this.from(r, t), a = 18.6, p = 4.1, tz = s * (a * C30 - p * S30), ty = PIVOT_Y + a * S30 + p * C30, dt = 1 / 240;
    for (const off of [0, 3, -3]) for (const up of [0, 0.06, 0.12, -0.06, 0.18, 0.24, 0.3, -0.12]) {
      const T = th + up; if (T > 1.48 || T < 0.8) continue; const X = h.x + off - P[0], Z = tz - P[2]; let D = dir, V = v;
      for (let n = 0; n < 6; n++) {
        const c = Math.cos(T) * V; let x = 0, y = P[1], z = 0, vx = Math.cos(D) * c + r.vx, vy = Math.sin(T) * V, vz = Math.sin(D) * c + r.vz, i = 0;
        for (; i < 960 && (vy > 0 || y > ty); i++) { const d = DRAG * Math.hypot(vx, vy, vz); vx -= d * vx * dt; vz -= d * vz * dt; vy -= (G + d * vy) * dt; x += vx * dt; y += vy * dt; z += vz * dt; }
        if (y < ty - 4) { V *= 1.12; continue; } const hx = Math.cos(D) * c + (X - x) / (i * dt), hz = Math.sin(D) * c + (Z - z) / (i * dt); D = Math.atan2(hz, hx); V = Math.hypot(hx, hz) / Math.cos(T);
      }
      if (V < 600 && this.lands(r, ball, D, T, V, t)) return { dir: D, th: T, v: V };
    }
    return null;
  }
  fullSoon(a) { // the balls in the hive and the ones on their way are enough to tip it, so one more would meet a moving hive
    const h = this.hives.find(h => h.a === a); let l = 0;
    for (const b of this.balls) if (b.st === 'free') { const c = b.y > 28 ? this.cellOf(b) : null; if (c ? c.h === h : b.aimed && b.last === a) l += (c ? c.s * h.stable : 1) * LOAD[b.kind]; }
    return l >= TIP_LOAD;
  }
  nextBall(r, t = 0) { let i = r.s.two && !t ? r.held.findIndex(b => b.kind === 'pollen') : r.held.findIndex(b => b.kind === 'nectar' && b.col !== r.a); if (i < 0) i = Math.max(0, r.held.findIndex(b => b.kind === 'nectar')); return i; }   // nectar first (the other side's, then our own), pollen last
  shoot(r, dir, th, v, t = 0) { // t: which turret of a dual turret robot fires
    const i = this.nextBall(r, t), sol = t ? r.sol2 : r.sol, thru = !!(sol && sol.ok && sol.any);
    if (thru) ({ dir, th, v } = this.soon(r, () => this.lob(r, t))); else if (this.sureShot(r)) { // 100%: only launch what will land
      const q = this.soon(r, () => this.perfect(r, r.held[i], this.quick(r) && sol && sol.ok ? sol.dir : dir, th, v, t)); if (!q) { r.status = 'Holding for a sure shot'; if (t) r.cool2 = 0.05; else r.cool = 0.05; return; } ({ dir, th, v } = q);
    }
    const b = r.held.splice(i, 1)[0]; b.sure = this.sureShot(r); const acc = Math.hypot(r.vx, r.vz) >= ROLL ? r.s.accm : r.s.acc, q = r.ai ? drive(r)[1] : r.hum && acc >= 1 ? 0 : 0.007;   // 100% means no wobble at all
    if (r.hum && this.rnd() >= acc) { // the shooter's own accuracy: this one flies wide, long or short. Computer robots miss by their level instead
      const u = this.rnd(), w = this.rnd(), z = this.hives.find(h => h.a === r.a).x - r.x, d = Math.max(20, Math.hypot(z, r.z));
      if (u < 0.45) { const o = sideOf(r.a) * Math.sign(-Math.sin(dir) || 1); dir += o * (15 + w * 7) / d; } else { const R = Math.max(26, d - 13); v *= u < 0.65 && th < 1.3 ? Math.sqrt(1 + (24 + w * 8) / R) : Math.sqrt(1 - (17 + w * 5) / R); }   // about 2 ft too far, or 1.5 ft short. A steep shot that is too long still drops in off the back wall, so those only fall short
    }
    dir += this.gauss() * q; v *= 1 + this.gauss() * q; th += this.gauss() * q * 0.5;
    const c = Math.cos(th) * v, k = r.s.fixed ? r.s.face * r.s.back : 0, l = r.s.off[t];
    Object.assign(b, { st: 'free', x: r.x + Math.cos(r.h) * k - Math.sin(r.h) * l, y: r.s.ly, z: r.z + Math.sin(r.h) * k + Math.cos(r.h) * l, vx: Math.cos(dir) * c + r.vx, vz: Math.sin(dir) * c + r.vz, vy: Math.sin(th) * v, ig: r.id, igT: 0.3, last: r.a, blk: -1, aimed: true, thru, fly: b.sure });   // aimed: still flying straight from a robot. Nectar that bounces or tips into a flower is nobody's foul
    const wait = 1 / (r.s.rate * (r.ai ? drive(r)[2] : 1)), late = c => c > -0.009 ? c : 0, gap = Math.min(0.13, wait / 2); if (t) r.cool2 = wait + late(r.cool2); else r.cool = wait + late(r.cool); if (r.s.two) { if (t) r.cool = Math.max(r.cool, gap); else r.cool2 = Math.max(r.cool2 || 0, gap); }   // two turrets take turns, so their balls do not meet in the air
    r.shots++; r.kick = 1; this.ev('shot', { id: r.id });
  }
  shotLine(r, t = 0) { // t: which turret. where a perfect shot would go right now: points along the way, and whether it ends in this robot's raised cell. Changes nothing in the match
    const S = r.s, next = S.two ? r.held.find(b => b.kind === (t ? 'nectar' : 'pollen')) : r.held.find(b => b.kind === 'nectar') || r.held[0]; if (!next) return null; const auto = r.ai || this.selfRun(r) || r.o.autoAim, q = S.fixed || auto ? this.aim(r, t) : null; if (!S.fixed && auto && !q.ok) return null;
    const any = !!(q && q.any), dir = any ? q.dir : r.h + (S.fixed ? S.face < 0 ? Math.PI : 0 : t ? r.tur2 || 0 : r.tur), th = q && q.ok ? q.th : S.fixed ? S.th : 1.13, v = q && q.ok ? q.v : S.fixed ? S.v : r.power, k = S.fixed ? S.face * S.back : 0, l = S.off[t], h = Math.cos(th) * v, dt = 1 / 240;
    const b = { x: r.x + Math.cos(r.h) * k - Math.sin(r.h) * l, y: S.ly, z: r.z + Math.sin(r.h) * k + Math.cos(r.h) * l, r: next.r, kind: next.kind, st: 'free' }, pts = [[b.x, b.y, b.z]]; let vx = Math.cos(dir) * h + r.vx, vy = Math.sin(th) * v, vz = Math.sin(dir) * h + r.vz, gone = 0, hit = false;
    for (let i = 0; i < 720; i++) {
      const d = DRAG * Math.hypot(vx, vy, vz); vx -= d * vx * dt; vz -= d * vz * dt; vy -= (G + d * vy) * dt; b.x += vx * dt; b.y += vy * dt; b.z += vz * dt; gone += Math.hypot(vx, vy, vz) * dt;
      const c = b.y > 28 && (!any || vy < 0) ? this.cellOf(b) : null; if (c) { hit = c.h.a === r.a && c.s === c.h.stable; break; }
      if (b.y <= b.r || !any && this.touchesHive(b)) break; if (gone >= 3.5) { gone = 0; pts.push([b.x, b.y, b.z]); }
    }
    pts.push([b.x, Math.max(b.y, b.r), b.z]); return { pts, hit };
  }
  touchesHive(b) {
    if (b.y < 22 || Math.abs(b.z) > 26 || Math.abs(b.x) > 28) return false;
    for (const h of this.hives) {
      const c = Math.cos(h.th), s = Math.sin(h.th), dy = b.y - PIVOT_Y, L = [b.x - h.x, -b.z * s + dy * c, b.z * c + dy * s]; if (Math.abs(L[0]) > CELL.w + b.r) continue;
      for (const q of PAN) { if (q.o[2] * L[2] < 0) continue; const d0 = L[0] - q.o[0], d1 = L[1] - q.o[1], d2 = L[2] - q.o[2], u = clamp((d0 * q.u[0] + d1 * q.u[1] + d2 * q.u[2]) / q.uu, 0, 1), v = clamp((d0 * q.v[0] + d1 * q.v[1] + d2 * q.v[2]) / q.vv, 0, 1); if (Math.hypot(d0 - q.u[0] * u - q.v[0] * v, d1 - q.u[1] * u - q.v[1] * v, d2 - q.u[2] * u - q.v[2] * v) < b.r) return true; }
    }
    return false;
  }
  autoFire(r, c, dt) { // autoscorer: holds the launch button for the driver whenever a shot will go in
    const S = r.s, moving = Math.abs(c.f || 0) + Math.abs(c.s || 0) + Math.abs(c.r || 0) > 0.05; r.rest = moving ? 0 : (r.rest || 0) + dt;
    if (!r.held.length) r.burst = false;
    if (c.shoot || c.placeP || c.placeN || c.intake < 0 || !r.held.length) return c;
    if (S.lift && this.phase === 'teleop' && this.endgame() && r.held.every(b => b.kind === 'nectar' && b.col === r.a)) return c;   // keep nectar for the flowers
    if (!S.move && Math.hypot(r.vx, r.vz) >= 5) return c;
    if (r.o.enough && this.fullSoon(r.a)) { r.burst = false; return { ...c, full: 1 }; }
    const q = this.aim(r); if (!q.ok) { if (S.fixed) r.burst = false; return c; }
    if (!S.fixed) return { ...c, shoot: 1 };
    const e = Math.abs(wrap(q.h - r.h));
    if ((r.arm > 0 || r.nib > 0) && e > 0.3 && r.held.length < Math.min(S.hop, ROBOT.max)) return c;   // turning to shoot would swing the arm off the flower: fill up first
    if (Math.abs(c.r || 0) > 0.05 || !S.align) { r.burst = false; return e < 0.06 ? { ...c, shoot: 1 } : c; }   // the driver is steering: only fire if it already points at the hive
    if (e < 0.35 || r.held.length >= Math.min(S.hop, ROBOT.max) || r.rest > 0.4) r.burst = true;   // do not swing the robot around while it is still collecting
    return r.burst ? { ...c, shoot: 1 } : c;
  }
  drive(r, c, dt) { // also used on a guest's screen, to move their own robot before the host answers
    const spec = r.s;
    // mecanum drive: the wheel budget is shared between forward, strafe and turn
    let a = clamp(c.f || 0, -1, 1), s = clamp(c.s || 0, -1, 1), w = clamp(c.r || 0, -1, 1); const sum = Math.abs(a) + Math.abs(s) + Math.abs(w); if (sum > 1) { a /= sum; s /= sum; w /= sum; }
    r.h0 = r.h; const ch = Math.cos(r.h), sh = Math.sin(r.h), F = a * spec.vf, S = s * spec.vs, tx = F * ch - S * sh, tz = F * sh + S * ch;
    let dx = tx - r.vx, dz = tz - r.vz; const dv = Math.hypot(dx, dz), mx = (r.quick ? Math.max(ROBOT.acc, spec.vf * 6) : ROBOT.acc) * dt, al = r.quick ? Math.max(ROBOT.alpha, spec.w * 11) : ROBOT.alpha; if (dv > mx) { dx *= mx / dv; dz *= mx / dv; }
    r.vx += dx; r.vz += dz; r.w += clamp(w * spec.w - r.w, -al * dt, al * dt);
    r.x += r.vx * dt; r.z += r.vz * dt; r.h = wrap(r.h + r.w * dt);
  }
  robotStep(r, c, dt) {
    // placing assist: line the robot up with a nearby flower while a place button is held
    const spec = r.s, fixed = spec.fixed, early = c.placeN && !this.endgame(), place = spec.lift && (c.placeP || c.placeN) && !early && this.live(), f = place && this.flowerNear(r, 34);
    r.status = !spec.lift && (c.placeP || c.placeN) ? 'This robot is set to not put balls in flowers' : early && this.live() ? 'Nectar goes in flowers in the last minute' : c.full && this.live() ? 'Hive has enough, holding' : '';   // the robot will not put nectar in early, that is a foul
    if (fixed && c.shoot && r.held.length && this.live() && (r.ai || this.selfRun(r) || r.o.autoAim && spec.align)) { // Limelight: holding launch turns the robot onto the hive, the driver keeps the sticks for driving
      const q = this.aim(r); if (q.ok) {
        const e = wrap(q.h - r.h), step = Math.abs(this.t - r.qt) < dt * 1.5 ? clamp(wrap(q.h - r.qh) / dt, -2, 2) : 0; r.qr = step ? (r.qr || 0) + (step - (r.qr || 0)) * 0.15 : 0; r.qh = q.h; r.qt = this.t;   // follow the hive's bearing as the robot drives past
        const t = clamp((r.qr + Math.sign(e) * Math.min(Math.sqrt((this.quick(r) ? 90 : 22) * Math.abs(e)), Math.abs(e) * (this.quick(r) ? 16 : 11))) / spec.w, -1, 1), k = Math.min(1, (1 - Math.abs(t)) / (Math.abs(c.f || 0) + Math.abs(c.s || 0) || 1)); c = { ...c, r: t, f: (c.f || 0) * k, s: (c.s || 0) * k }; }
    }
    if (f && !r.ai) { const p = this.flowerPose(f, r); const k = Math.abs(wrap(p.h - r.h)) < 1 ? 0 : 6; c = { ...c, ...this.goTo(r, p.x + f.nx * k, p.z + f.nz * k, p.h, 0.6, true) }; }   // facing away: step back and turn round first
    this.drive(r, c, dt); const ch = Math.cos(r.h0), sh = Math.sin(r.h0);
    // launcher
    r.cool -= dt; const auto = r.ai || this.selfRun(r) || r.o.autoAim;
    const fast = this.quick(r), turn = (fast ? 25 : 9) * dt, near = fast ? 0.09 : 0.025; let dir = r.h, th = 1.13, v = r.power, ready = false; const want0 = c.shoot && this.live() && r.held.length;
    if (fixed) {
      const q = r.sol = this.aim(r); r.tur = spec.face < 0 ? Math.PI : 0; dir = r.h + r.tur; th = r.hood = q.ok ? q.th : spec.th; v = q.ok ? q.v : spec.v; const e = q.ok ? Math.abs(wrap(q.h - r.h)) : 9;
      ready = !r.o.autoAim && !r.ai && !this.selfRun(r) || q.ok && (this.sureShot(r) ? e < 0.09 && Math.abs(r.w) < 4 : e < Math.min(0.035, 0.7 / q.d) && Math.abs(r.w) < 1);
      if (want0 && q.ok && e > 0.09 && !r.status) r.status = spec.align || r.ai ? 'Turning to the hive' : `Turn the ${spec.face < 0 ? 'back' : 'front'} of the robot to the hive`;
    } else if (auto) {
      const q = r.sol = fast || (this.tick || 0) % 6 === 0 || !r.sol ? this.aim(r) : r.sol;
      if (q.ok) {
        const e = wrap(q.dir - r.h - r.tur); r.tur = wrap(r.tur + clamp(e, -turn, turn)); r.hood = q.th;
        dir = r.h + r.tur; th = q.th; v = q.v; ready = Math.abs(e) < near;
      } else if (fast) { const h = this.hives.find(h => h.a === r.a), e = wrap(Math.atan2((h.go ? h.dir : h.stable) * 14 - r.z, h.x - r.x) - r.h - r.tur); r.tur = wrap(r.tur + clamp(e, -turn, turn)); }   // no shot yet: already face the hive
    } else { r.sol = null; r.tur -= clamp(r.tur, -9 * dt, 9 * dt); r.hood = th; ready = Math.abs(r.tur) < 0.02; }
    let two = null; if (spec.two) { // the nectar turret turns and aims by itself
      r.cool2 = (r.cool2 || 0) - dt; if (r.tur2 === undefined) r.tur2 = 0;
      if (auto) { const q = r.sol2 = fast || (this.tick || 0) % 6 === 0 || !r.sol2 ? this.aim(r, 1) : r.sol2; if (q.ok) { const e = wrap(q.dir - r.h - r.tur2); r.tur2 = wrap(r.tur2 + clamp(e, -turn, turn)); r.hood2 = q.th; two = { dir: r.h + r.tur2, th: q.th, v: q.v, ready: Math.abs(e) < near }; } }
      else { r.sol2 = null; r.tur2 -= clamp(r.tur2, -9 * dt, 9 * dt); r.hood2 = th; two = { dir: r.h + r.tur2, th, v, ready: Math.abs(r.tur2) < 0.02 }; }
    }
    const want = c.shoot && this.live(); r.spin = clamp(r.spin + (want ? 3.2 : -1.2) * dt, r.held.length ? fast ? 1 : 0.45 : 0, 1);   // a player's flywheel stays at full speed while there is a ball on board
    const still = spec.move || Math.hypot(r.vx, r.vz) < 5;   // without shoot-on-the-move the robot has to stop first
    if (want) {
      if (!r.held.length) r.status = 'Hopper is empty';
      else if ((auto || fixed && this.selfRun(r)) && !(r.sol && r.sol.ok) && !(two && two.ready)) r.status = r.sol ? r.sol.why : '';
      else if (!still) r.status = 'Stop to launch';
      else if (spec.two) {
        if (r.spin >= 1 && two && two.ready && r.cool2 <= 0 && r.held.some(b => b.kind === 'nectar')) this.shoot(r, two.dir, two.th, two.v, 1);
        if (r.spin >= 1 && ready && r.cool <= 0 && r.held.some(b => b.kind === 'pollen')) this.shoot(r, dir, th, v);
      } else if (r.spin >= 1 && ready && r.cool <= 0) this.shoot(r, dir, th, v);
    }
    // intake across the front bumper, colour sensor rejects opponent nectar (G408) unless the robot is set to take it, stops at four (G407)
    const it = r.intake = this.live() ? (c.intake === undefined ? 1 : c.intake) : 0; r.grab -= dt;
    if (it > 0 && !place && r.held.length < spec.hop) for (const b of this.balls) { // corner help: the walls stop the bumper short of a ball in a field corner, so the spinning rollers draw it out to the intake
      if (b.st !== 'free' || b.y > 4.5 || Math.abs(b.x) < HALF - CORNER || Math.abs(b.z) < HALF - CORNER || !this.takes(r, b) || b.ig === r.id) continue;
      const X = b.x - r.x, Z = b.z - r.z, I = intakeAt(spec, X * ch + Z * sh, -X * sh + Z * ch);
      if (I.d < I.H - 3.8 || I.d > I.H + I.W + 3 || Math.abs(I.w) > I.W + 2.5) continue;
      const out = (I.H + b.r - I.d) * I.k, along = clamp(I.w, 1 - I.iw, I.iw - 1) - I.w, df = I.side ? along : out, dl = I.side ? out : along, d = Math.hypot(df, dl); if (d < 0.3) continue;
      const v = Math.min(34, d * 14), a = df / d * v, q = dl / d * v; b.vx = r.vx + a * ch - q * sh; b.vz = r.vz + a * sh + q * ch;
    }
    // a flower this robot just filled, or one its alliance owns, is left alone: pulling pollen out would undo the points
    if (r.keep && Math.hypot(r.keep.x - r.x, r.keep.z - r.z) > 32) r.keep = null;
    const mine = f => f === r.keep || f.owner === r.a;
    // drop-down flower arm: lowers by itself in front of a flower that has pollen at the bottom, and keeps working while the robot shoots
    const armF = spec.mech && it > 0 && !place && (r.held.length < spec.hop || want && r.arm > 0) ? this.flowers.find(f => { if (mine(f)) return false; if (f.stack[0] ? f.stack[0].kind !== 'pollen' : !(this.o.stock && r.arm > 0)) return false; const L = this.flowerLocal(r, f); return L.f > spec.hl - 2.7 && L.f < spec.hl + ARM.see && Math.abs(L.l) < 9; }) : null;
    // no flower arm: the floor intake can still work the bottom pollen out, slowly, while the robot is pressed against the flower
    const nibF = !spec.mech && spec.takes !== 'nectar' && it > 0 && !place && r.held.length < spec.hop ? this.flowers.find(f => { const b = f.stack[0], L = this.flowerLocal(r, f), q = intakeAt(spec, L.f, L.l); return b && !mine(f) && b.kind === 'pollen' && b.y - b.ty < 1.5 && q.d > q.H && q.d < q.H + NIB.reach && Math.abs(q.w) < Math.min(NIB.side, q.iw); }) : null;
    r.nib = nibF ? (r.nib || 0) + dt : Math.max(0, (r.nib || 0) - dt * 2);
    if (nibF) { if (!r.status) r.status = 'Intake pulling pollen, slow without a flower mech'; if (r.nib >= NIB.time) { const b = nibF.stack.shift(); b.st = 'held'; r.held.push(b); this.settle(nibF); r.nib = 0; r.grab = 0.14; r.pulled = (r.pulled || 0) + 1; this.ev('grab', { id: r.id }); } }
    r.arm = clamp(r.arm + (armF ? 9.5 : -9.5) * spec.mspd * dt, 0, 1); r.pull = Math.max(0, (r.pull || 0) - 1.25 / PULL * spec.mspd * dt);
    if (armF && !r.status) { const L = this.flowerLocal(r, armF); r.status = L.f < spec.hl + ARM.reach && Math.abs(L.l) < ARM.side ? 'Flower arm pulling pollen' : 'Flower arm down, drive into the flower'; }
    if (it > 0 && !place && r.held.length < spec.hop && r.grab <= 0) {
      for (const b of this.balls) {
        if (b.st !== 'free' || b.y > 4.5 || !this.takes(r, b) || b.ig === r.id) continue;
        const X = b.x - r.x, Z = b.z - r.z, I = intakeAt(spec, X * ch + Z * sh, -X * sh + Z * ch);
        if (I.d > I.H - 3.8 && I.d < I.H + b.r + 1.6 && Math.abs(I.w) < I.iw) { b.st = 'held'; r.held.push(b); r.grab = 0.14; this.ev('grab', { id: r.id }); break; }
      }
      if (r.grab <= 0 && armF && r.arm >= 1) { // the arm is hooked behind the bottom pollen: drag it into the intake
        const L = this.flowerLocal(r, armF), b = armF.stack[0];
        if (b && r.held.length < spec.hop && b.y - b.ty < 1.5 && L.f > spec.hl - 0.75 && L.f < spec.hl + ARM.reach && Math.abs(L.l) < ARM.side) { armF.stack.shift(); b.st = 'held'; r.held.push(b); this.settle(armF); r.grab = PULL / spec.mspd + (r.grab > -0.009 ? r.grab : 0); r.pull = 1; r.pulled = (r.pulled || 0) + 1; this.ev('grab', { id: r.id }); }
      }
    } else if (it < 0 && r.held.length && r.grab <= 0) {
      const b = r.held.pop(), k = spec.hl + b.r + 0.6; r.grab = 0.22;
      Object.assign(b, { st: 'free', x: clamp(r.x + ch * k, -70, 70), y: 2.6, z: clamp(r.z + sh * k, -70, 70), vx: r.vx + ch * 45, vz: r.vz + sh * 45, vy: 0, ig: r.id, igT: 0.8, last: r.a });
    }
    // lift: expands to 29 in or less, drops one element at a time into the top ring
    r.lift = clamp(r.lift + (place ? 2.6 : -2.2) * dt, 0, 1); r.put -= dt;
    if (place) {
      const kind = c.placeN ? 'nectar' : 'pollen', i = r.held.findIndex(b => b.kind === kind && (kind === 'pollen' || b.col === r.a));   // the other side's nectar would hand them the flower
      if (i < 0) r.status = r.held.some(b => b.kind === kind) ? 'That nectar would give them the flower' : 'No ' + kind + ' on board';
      else if (!f) r.status = 'Drive closer to a flower';
      else {
        const L = this.flowerLocal(r, f), ok = L.f > spec.hl + 0.25 && L.f < spec.hl + 4.85 && Math.abs(L.l) < 1.1;
        if (!ok) r.status = 'Lining up with the flower';
        else if (this.settle(f) >= RING_TOP - 0.1) r.status = 'This flower is full';
        else if (r.lift >= 1 && r.put <= 0) { const b = r.held.splice(i, 1)[0]; b.y = RING_TOP + 3.4; b.vy = 0; b.last = r.a; this.enter(f, b, r.a); r.put = 0.45; r.keep = f; }
      }
    }
    this.wallStep(r, c, dt);
    if (r.kick) r.kick = Math.max(0, r.kick - dt * 6);
  }
  push(r, n, d) { (r.hits = r.hits || []).push({ x: n[0], z: n[1], t: this.t, id: -1 }); r.x += n[0] * d; r.z += n[1] * d; const v = r.vx * n[0] + r.vz * n[1]; if (v < 0) { if (v < -35) this.ev('crash', { v: -v }); r.vx -= v * n[0] * 1.1; r.vz -= v * n[1] * 1.1; } }
  robotCollide() {
    const Rb = this.robots;
    for (let i = 0; i < Rb.length; i++) for (let j = i + 1; j < Rb.length; j++) {
      const a = Rb[i], b = Rb[j]; if (Math.hypot(a.x - b.x, a.z - b.z) > 25) continue;
      const q = obb(a.x, a.z, a.h, a.s.hl, a.s.hw, b.x, b.z, b.h, b.s.hl, b.s.hw); if (!q) continue;
      (a.touch = a.touch || {})[b.id] = (b.touch = b.touch || {})[a.id] = this.t; (a.hits = a.hits || []).push({ x: q.nx, z: q.nz, t: this.t, id: b.id }); (b.hits = b.hits || []).push({ x: -q.nx, z: -q.nz, t: this.t, id: a.id });
      a.x += q.nx * q.d / 2; a.z += q.nz * q.d / 2; b.x -= q.nx * q.d / 2; b.z -= q.nz * q.d / 2;
      const v = (a.vx - b.vx) * q.nx + (a.vz - b.vz) * q.nz;
      if (v < 0) { const J = -v * 0.55; a.vx += q.nx * J; a.vz += q.nz * J; b.vx -= q.nx * J; b.vz -= q.nz * J; if (v < -30) this.ev('crash', { v: -v }); }
      if (this.phase === 'auto' && a.a !== b.a) for (const r of [a, b]) if (r.x * sideOf(r.a) < -4 && !this.flags['g402' + r.a]) { this.flags['g402' + r.a] = 1; this.foul(r.a, 'G402: hit an opponent on their side in auto', PTS.major, r); }
    }
    for (const r of Rb) this.fieldCollide(r);
  }
  bump(g, me) { // a guest's own robot against the others, as last heard from the host
    for (const o of this.robots) { if (o === me || Math.hypot(g.x - o.x, g.z - o.z) > 25) continue; const q = obb(g.x, g.z, g.h, g.s.hl, g.s.hw, o.x, o.z, o.h, o.s.hl, o.s.hw); if (!q) continue; g.x += q.nx * q.d / 2; g.z += q.nz * q.d / 2; const v = (g.vx - o.vx) * q.nx + (g.vz - o.vz) * q.nz; if (v < 0) { g.vx -= q.nx * v * 0.55; g.vz -= q.nz * v * 0.55; } }
  }
  fieldCollide(r) {
      const L = r.s.hl, W = r.s.hw, C = Math.abs(Math.cos(r.h)), Sn = Math.abs(Math.sin(r.h));
      for (const o of RAILS) { if (Math.abs(r.x - o.x) > 16 || Math.abs(r.z) > 34) continue; const q = obb(r.x, r.z, r.h, L, W, o.x, o.z, 0, o.hx, o.hz); if (q) this.push(r, [q.nx, q.nz], q.d); }
      for (const f of FLOWERS) { if (Math.hypot(r.x - f.x, r.z - f.z) > 17) continue; const q = obb(r.x, r.z, r.h, L, W, f.x, f.z, 0, 2.4, 2.4); if (q) this.push(r, [q.nx, q.nz], q.d); }
      const mx = HALF - L * C - W * Sn, mz = HALF - L * Sn - W * C;
      if (r.x > mx) this.push(r, [-1, 0], r.x - mx); if (r.x < -mx) this.push(r, [1, 0], -mx - r.x);
      if (r.z > mz) this.push(r, [0, -1], r.z - mz); if (r.z < -mz) this.push(r, [0, 1], -mz - r.z);
  }

  // ---- autonomous driving, used for auto and for the other three robots ----
  goTo(r, x, z, h, sp = 1, direct = false) {
    let gx = x, gz = z; if (!direct) [gx, gz] = this.route(r.x, r.z, x, z);
    let dx = gx - r.x, dz = gz - r.z; const d = Math.hypot(dx, dz), last = gx === x && gz === z;
    let v = Math.min(r.s.vf, last ? (r.skill === 3 && !direct ? Math.min(Math.sqrt(290 * d), d * 10) : Math.max(d * 4.5, d > 0.3 ? 4 : 0)) : 999) * sp; if (d < 1e-3) v = 0; else { dx /= d; dz /= d; }
    if (!direct) for (const o of this.robots) if (o !== r) { // steer around other robots
      const ox = o.x - r.x, oz = o.z - r.z, q = Math.hypot(ox, oz), al = ox * dx + oz * dz;
      if (q < 34 && al > 0 && q < d + 8) { const side = (ox * dz - oz * dx) > 0 ? 1 : -1, k = (34 - q) / 20; dx += -dz * -side * k * -1; dz += dx * -side * k; const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n; }
    }
    const c = Math.cos(r.h), s = Math.sin(r.h), vx = dx * v, vz = dz * v, e = wrap(h - r.h);
    return { f: (vx * c + vz * s) / r.s.vf, s: (-vx * s + vz * c) / r.s.vs, r: clamp((e * 1.1 - r.w * 0.06) * ROBOT.w / r.s.w, -0.55, 0.55), d: Math.hypot(x - r.x, z - r.z), e: Math.abs(e) };
  }
  route(x0, z0, x1, z1) {
    const blocked = (ax, az, bx, bz) => RAILS.some(o => { // segment against the rail grown by the robot size
      const X = 10.4, Z = 29; let t0 = 0, t1 = 1;
      for (const [p, d, lo, hi] of [[ax, bx - ax, o.x - X, o.x + X], [az, bz - az, -Z, Z]]) {
        if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; }
        let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 >= t1) return false;
      } return true;
    });
    if (!blocked(x0, z0, x1, z1)) return [x1, z1];
    const P = []; for (const x of [-37, 0, 37]) for (const z of [-32, 32]) P.push([x, z]);
    let best = null, bd = 1e9;
    for (const p of P) {
      if (blocked(x0, z0, ...p) || Math.hypot(p[0] - x0, p[1] - z0) < 3) continue; const a = Math.hypot(p[0] - x0, p[1] - z0);
      if (!blocked(...p, x1, z1)) { const d = a + Math.hypot(p[0] - x1, p[1] - z1); if (d < bd) { bd = d; best = p; } }
      else for (const q of P) if (q !== p && !blocked(...p, ...q) && !blocked(...q, x1, z1)) { const d = a + Math.hypot(p[0] - q[0], p[1] - q[1]) + Math.hypot(q[0] - x1, q[1] - z1); if (d < bd) { bd = d; best = p; } }
    }
    return best || [x1, z1];
  }
  think(r, dt) {
    if (r.own) r.skill = 3;   // only ever thinks during auto: full speed, no hesitation
    const m = r.mem, sp = drive(r)[0], auto = this.phase === 'auto', side = sideOf(r.a), rem = this.clock;
    m.time = (m.time || 0) + dt; for (const k in m.bl) if (m.bl[k] < m.time) delete m.bl[k];
    if (m.esc > 0) { m.esc -= dt; return { f: m.ef, s: m.es, intake: 1 }; }
    const out = c => { // notice being stuck, then back off
      const cmd = Math.hypot(c.f || 0, c.s || 0), v = Math.hypot(r.vx, r.vz); m.stuck = cmd > 0.25 && v < 6 ? m.stuck + dt : 0;
      if (m.stuck > 0.7) { m.stuck = 0; m.esc = 0.45; m.ef = -0.7 * Math.sign(c.f || 1); m.es = this.rnd() > 0.5 ? 0.6 : -0.6; if (m.tgt) m.bl[m.tgt.id] = m.time + 5; m.tgt = null; }
      return c;
    };
    const travel = 0.6 + Math.hypot(r.x - side * 60, r.z - side * 36) / (r.s.vf * sp * (r.skill === 3 ? 0.75 : 0.62));
    if (this.phase !== 'practice' && rem < travel + (r.skill === 3 ? 0.5 : 1.2) && (auto ? !(r.o.plan && r.o.plan.noPark && r.hum) : rem < 12)) { // park
      return out({ ...this.goTo(r, side * (r.i ? 54 : 56), side * (r.i ? 45 : 25.5), side > 0 ? 0 : Math.PI, Math.min(1, sp + 0.15)), shoot: r.skill === 3 && r.s.move && r.held.length ? 1 : 0 });
    }
    const nect = r.held.some(b => b.kind === 'nectar' && b.col === r.a), hive = this.hives.find(h => h.a === r.a);
    if (!auto && this.endgame() && rem < (r.boss ? BOSS_PLAN.flowerAt : r.skill === 3 && r.hum ? r.o.flowerAt : 42) && nect && r.s.lift) { // claim a flower: pollen first, nectar on top
      if (!m.fl || m.fl.owner === r.a || this.settle(m.fl) >= RING_TOP - 1) {
        m.fl = null; let bd = 1e9; const mate = this.robots.find(o => o.a === r.a && o !== r);
        for (const f of this.flowers) { if (f.owner === r.a || this.settle(f) >= RING_TOP - 1 || (mate && mate.ai && mate.mem.fl === f)) continue; const d = Math.hypot(f.x - r.x, f.z - r.z); if (d < bd) { bd = d; m.fl = f; } }
      }
      if (m.fl) {
        const p = this.flowerPose(m.fl, r), c = this.goTo(r, p.x, p.z, p.h, sp);
        if (c.d < 6) { const pol = r.held.some(b => b.kind === 'pollen') && this.settle(m.fl) < 14; c.placeP = pol; c.placeN = !pol; }
        return out(c);
      }
    } else m.fl = null;
    const ace = r.skill === 3, K = Object.assign({ side: 25, need: 1 }, r.boss ? BOSS_PLAN : r.hum && r.o.plan), next = ace && hive.go ? -hive.stable : hive.stable;   // the cell that is up, or about to be
    if (ace && m.firing && r.held.length < r.s.hop && (hive.go || m.fireSide !== hive.stable)) m.firing = false;   // do not haul leftovers to a hive that is already going over
    let flying = 0; if (ace) for (const b of this.balls) if (b.st === 'free' && b.last === r.a && b.vy && b.y > 12 && !this.cellOf(b)) flying += LOAD[b.kind];
    const load = ace && hive.go ? 0 : hive.load[hive.stable > 0 ? 0 : 1] + flying, heldLoad = r.held.reduce((s, b) => s + LOAD[b.kind], 0);
    if (r.held.length >= r.s.hop || (r.held.length && (m.firing || load + heldLoad >= TIP_LOAD * K.need && !(ace && hive.go) || m.idle > 1.2))) {
      if (!m.firing) m.aimT = drive(r)[3]; m.firing = true; m.fireSide = next; const s = next, far = 50 + r.i * 5;
      if (r.s.fixed) { const p = this.fixedPose(r, s), c = this.goTo(r, p.x, p.z, p.h, sp); if (r.o.rush && r.hum && r.s.move && r.sol && r.sol.ok) return { shoot: 1, intake: 0, f: c.f * r.o.rush, s: c.s * r.o.rush, r: 0 }; return r.sol && r.sol.ok && c.d < 12 ? { shoot: 1, intake: 0, f: 0, s: 0, r: 0 } : out({ ...c, shoot: 0, intake: 0 }); }
      if (r.s.ang !== 'auto') { const p = this.fixedPose(r, s), c = this.goTo(r, p.x, p.z, p.h, sp); return r.sol && r.sol.ok && c.d < 14 ? { shoot: (m.aimT -= dt) < 0, intake: 0, f: 0, s: 0, r: 0 } : out({ ...c, shoot: 0, intake: 0 }); }   // locked angle: go where it can score from
      if (ace && r.sol && r.sol.ok) { const c = this.goTo(r, hive.x + side * (r.i ? 20 : -4), s * far, r.h, sp); return { shoot: 1, intake: 0, f: c.f * 0.5, s: c.s * 0.5, r: 0 }; }   // fire on the way in
      const okPos = r.z * s > 40 && Math.abs(r.x - hive.x) < 30 && r.sol && r.sol.ok;
      if (okPos) return { shoot: (m.aimT -= dt) < 0 && Math.hypot(r.vx, r.vz) < 14, intake: 0, f: 0, s: 0, r: 0 };
      return out({ ...this.goTo(r, hive.x + side * (r.i ? 20 : -4), s * far, -s * Math.PI / 2, sp), intake: r.held.length < r.s.hop ? 1 : 0 });
    }
    m.firing = false;
    // collect the best loose element
    let T = m.tgt; m.hold = (m.hold || 0) + dt;
    if (T && ((T.st !== 'free' && !T.isF) || (T.isF && !(T.f.stack[0] && T.f.stack[0].kind === 'pollen')))) T = null;
    if (T && m.hold > 6) { m.bl[T.id] = m.time + 6; T = null; }
    if (!T || (m.scan = (m.scan || 0) - dt) < 0) {
      m.scan = 0.5; const mates = this.robots.filter(o => o !== r && o.a === r.a && o.mem.tgt).map(o => o.mem.tgt); let bd = 1e9, bt = null;
      const eval1 = (o, x, z, pen) => { if (m.bl[o.id] || mates.includes(o)) return; if (auto && x * side < 6) return; const d = Math.hypot(x - r.x, z - r.z) + pen + (ace && z * next < 0 ? K.side : 0) - (o === m.tgt ? 12 : 0); if (d < bd) { bd = d; bt = o; } };
      for (const b of this.balls) if (b.st === 'free' && b.y < 4 && this.takes(r, b)) eval1(b, b.x, b.z, b.kind === 'nectar' ? (rem < 60 && !auto && b.col === r.a ? -40 : -12) : 0);
      if (r.s.mech && (auto || rem > 60)) for (const f of this.flowers) if (f.stack[0] && f.stack[0].kind === 'pollen') eval1(f.tok || (f.tok = { id: 'f' + f.x + f.z, isF: true, f }), f.x, f.z, 22);
      if (bt !== m.tgt) m.hold = 0; T = bt;
    }
    const snap = ace && !r.s.fixed && r.s.move && !hive.go && r.sol && r.sol.ok && r.held.length ? 1 : 0;   // a turret can launch while it collects
    m.tgt = T; m.idle = T ? 0 : (m.idle || 0) + dt;
    if (!T) return out(this.goTo(r, side * 40, hive.stable * 48, Math.atan2(-hive.stable, 0), sp));
    if (T.isF) { const p = this.flowerPose(T.f, r); return out({ ...this.goTo(r, p.x, p.z, p.h, sp), intake: 1 }); }
    let nx = T.x - r.x, nz = T.z - r.z, L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
    const edge = 71 - Math.max(Math.abs(T.x), Math.abs(T.z)); // approach balls on a wall square to it
    if (edge < 9) { if (Math.abs(T.x) > Math.abs(T.z)) { nx = Math.sign(T.x); nz = 0; } else { nz = Math.sign(T.z); nx = 0; } }
    else if (Math.abs(T.z) < 28 && Math.abs(Math.abs(T.x) - 24.2) < 10) { nx = 0; nz = Math.abs(T.z) < 20 ? 0 : -Math.sign(T.z); if (!nz) { nx = Math.sign(24.2 - Math.abs(T.x)) * Math.sign(T.x); nz = 0; } }
    let hd = Math.atan2(nz, nx), edgeAt = r.s.hl; if (r.s.quad) { const n = Math.round(wrap(r.h - hd) / (Math.PI / 2)); hd = wrap(hd + n * Math.PI / 2); if (n % 2) edgeAt = r.s.hw; } else if (r.s.dual && Math.abs(wrap(hd - r.h)) > Math.PI / 2) hd = wrap(hd + Math.PI);   // back intake is closer
    const e = Math.abs(wrap(hd - r.h)), back = e > 0.5 ? edgeAt + 8.3 : edgeAt - (r.skill === 3 ? 4 : 0.15), lim = HALF - edgeAt - 0.2;
    const gx = clamp(T.x - nx * back, -lim, lim), gz = clamp(T.z - nz * back, -lim, lim);
    return out({ ...this.goTo(r, gx, gz, hd, sp), intake: 1, shoot: snap });
  }
}
// Perfect driver: exact aim, no reaction time, full speed. Tries several game plans alone on the field and keeps the best.
const planRuns = params => { // different game plans; a lift adds when to go for flowers, a fixed shooter adds firing on the move
  const o = [], p = params || {}, add = (flowerAt, rush, side, noPark = false) => o.push({ flowerAt, rush, seed: 101, plan: { side, noPark } }), roll = p.shooter === 'fixed' && p.move !== 'no';
  if (p.lift === 'yes') for (const f of [16, 24, 34, 46]) for (const side of [0, 25]) add(f, roll ? 0.6 : 0, side);
  else if (roll) for (const rush of [0, 0.3, 0.6, 0.9]) for (const side of [0, 25]) add(0, rush, side);
  else for (const side of [0, 15, 25, 60]) for (const n of [false, true]) add(0, 0, side, n);
  return o;
};
const bestRun = (bot, params, alliance, plan) => {
  const o = { mode: 'match', bot, params, alliance, solo: true, perfect: true, allAI: true, ...plan }, s = new Sim(o); s.start(); let n = 0; while (s.phase !== 'done' && n++ < 25000) { s.step({}); s.events.length = 0; }
  return { opts: o, score: { ...s.score[alliance] }, shots: s.me.shots, pulled: s.me.pulled };
};
// The same for a whole alliance: team is [robot 1, robot 2], false for an empty spot. Both get a perfect driver and nobody plays against them.
const teamRuns = team => { const L = team.map(q => q ? planRuns(cleanParams(q.bot, q.params)) : null), n = Math.max(...L.map(l => l ? l.length : 0)); return Array.from({ length: n }, (_, k) => L.map((l, i) => l && l[(k + i * 3) % l.length])); };
const teamRun = (team, alliance, plans, stock, tipx) => {
  const two = team.map((q, i) => q ? { bot: q.bot, params: q.params, startAt: q.startAt || null, ...(plans[i] || {}) } : false), none = [false, false], s = new Sim({ mode: 'match', seats: alliance === 'red' ? [...two, ...none] : [...none, ...two], mine: (alliance === 'red' ? 0 : 2) + (two[0] ? 0 : 1), alliance, perfect: true, allAI: true, level: 2, stock, tipx, seed: 101 });
  s.start(); let n = 0; while (s.phase !== 'done' && n++ < 25000) { s.step({}); s.events.length = 0; } const c = s.score[alliance]; return c.total - c.fouls;
};
// Grade: points without fouls as a share of the alliance's perfect score.
const grade = (pts, perfect) => { const p = perfect > 0 ? pts / perfect * 100 : pts > 0 ? 101 : 0; return { pct: Math.floor(p + 1e-9), g: p > 100 ? 'S' : p >= 90 ? 'A' : p >= 80 ? 'B' : p >= 70 ? 'C' : p >= 60 ? 'D' : 'F' }; };
// Before a match the player's robot rehearses its autonomous period with a few different plans; the match is repeatable, so the best one plays out the same.
const autoPlans = params => { const o = []; for (const side of [0, 25]) for (const noPark of [false, true]) for (const rush of params && params.move === 'no' ? [0] : [0, 0.6]) o.push({ rush, plan: { side, noPark } }); return o; };
const tryAuto = o => { const s = new Sim(o), a = o.alliance; s.start(); let n = 0; while ((s.phase === 'auto' || s.phase === 'trans') && n++ < 6000) { s.step({}); s.events.length = 0; } const q = s.score[a], f = s.score[other(a)].fouls; return { value: q.total - f + s.me.shots * 0.01, tips: q.autoTips, total: q.total }; };
const api = { PULL, TIPX, ONLINE, MTI, CPU, BOSS, BOSS_PLAN, cpuParams, CPUS, teamRuns, teamRun, grade, legal, inLoading, WALL, startPose, START_LEN, autoPlans, tryAuto, Sim, fixedSpeed, shotFor, ZONE, TIP, BASES, LIMITS, CHOICES, cleanParams, makeSpec, bestRun, planRuns, PAN, ROBOT, FLOWERS, LOADING, GARDEN, CELL, PIVOT_Y, HIVE_X, HALF, WALL_H, LEGS, R, LOAD, PTS, RING_TOP, RING_MID, TIP_LOAD, clamp, wrap, sideOf, other, flight };
if (typeof module !== 'undefined') module.exports = api; else root.BB = api;
if (typeof importScripts === 'function') root.onmessage = e => { if (e.data.team) { root.postMessage({ total: teamRun(e.data.team, e.data.alliance, e.data.plans, e.data.stock, e.data.tipx) }); return; } if (e.data.auto) { root.postMessage(tryAuto(e.data.auto)); return; } const { bot, params, alliance, plan } = e.data; root.postMessage(bestRun(bot, params, alliance, plan)); };
})(typeof self !== 'undefined' ? self : this);
