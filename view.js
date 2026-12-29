{ 'use strict';
const $ = i => document.getElementById(i), { Sim, ROBOT, PAN, CELL, PIVOT_Y, HIVE_X, clamp, sideOf, wrap } = BB, T = THREE;
const RED = 0xd3202e, BLUE = 0x1c4fc4, COL = { red: RED, blue: BLUE, yellow: 0xffd21f };
let gl; try { gl = new T.WebGLRenderer({ canvas: $('view'), antialias: true }); } catch (e) { $('menu').insertAdjacentHTML('afterbegin', '<p><b>This browser has 3D graphics (WebGL) turned off, so the simulator cannot draw.</b></p>'); throw e; }
gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
gl.outputEncoding = T.sRGBEncoding;
const scene = new T.Scene(); scene.background = new T.Color(0x0a0d17); scene.fog = new T.Fog(new T.Color(0x0a0d17).convertSRGBToLinear(), 260, 900);
const touch = matchMedia('(pointer:coarse)').matches;   // a phone or tablet: name the buttons on screen, not keys
const cam = new T.PerspectiveCamera(50, 1, 1, 1500);
// a dark arena: one big spotlight on the field, a little fill, and a red and a blue light from the alliance ends
const hemi = new T.HemisphereLight(0xaebcff, 0x3a2f3c, 0.42), sides = []; scene.add(hemi);
const sun = new T.SpotLight(0xfff1dc, 1.5, 0, 0.56, 0.55, 0); sun.position.set(-60, 215, 80); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { near: 60, far: 420 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5; scene.add(sun, sun.target);
for (const [c, x] of [[0xff4a4a, -1], [0x4a7dff, 1]]) { const l = new T.DirectionalLight(c, 0.38); l.position.set(x * 200, 70, -60 * x); scene.add(l); sides.push(l); }
const beams = [];
// The parts of the hall are sorted into groups, so a different background can show or hide each one. See ENVS
const places = {}, fans = []; let sorted = 0; const sortInto = n => { const L = scene.children.slice(sorted); if (n) { const g = places[n] = places[n] || new T.Group(); for (const o of L) g.add(o); } sorted = scene.children.length; };

const lin = c => new T.Color(c).convertSRGBToLinear(), mat = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: lin(c), roughness: 0.65, metalness: 0.05 }, o));
const M = { alu: mat(0xb9bdc2, { metalness: 0.75, roughness: 0.38 }), black: mat(0x1b1b1d), dark: mat(0x34353a), green: mat(0x4c8f3a), gold: mat(0xe39a22), glass: mat(0xdfe8ea, { transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false }), gb: mat(0xf5c211), wheel: mat(0x55575c), roll: mat(0xff7a1a) };
for (const k of ['roll', 'gb', 'wheel']) M[k].userData.key = 1; const teamMat = a => { const m = mat(a === 'red' ? RED : BLUE); m.userData.key = 1; return m; };
const mesh = (g, m, x = 0, y = 0, z = 0, p = scene, sh = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; p.add(o); return o; };
const box = (w, h, d, m, x, y, z, p, sh) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, p, sh);
const rod = (a, b, r, m, p = scene) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = mesh(new T.CylinderGeometry(r, r, A.distanceTo(B), 10), m, 0, 0, 0, p); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return o; };
const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };

// ---- arena ----
{
  sortInto();
  const hall = tex(512, 512, (g, w) => { g.fillStyle = '#2b2d36'; g.fillRect(0, 0, w, w); for (let i = 0; i < 9000; i++) { const v = 30 + Math.random() * 34 | 0; g.fillStyle = `rgba(${v},${v},${v + 8},.5)`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); } });   // dark event carpet
  hall.wrapS = hall.wrapT = T.RepeatWrapping; hall.repeat.set(14, 14);
  const fl = mesh(new T.PlaneGeometry(1500, 1500), mat(0xffffff, { map: hall, roughness: 0.8 }), 0, -0.7, 0, scene, false); fl.rotation.x = -Math.PI / 2; sortInto('floor');
  const tiles = tex(1536, 1536, (g, w) => {
    const s = w / 6; g.fillStyle = '#77797c'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 26000; i++) { const v = 95 + Math.random() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.35)`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
    g.strokeStyle = '#55575a'; g.lineWidth = 3;
    for (let i = 1; i < 6; i++) for (const v of [0, 1]) { g.beginPath(); for (let k = 0; k <= 72; k++) { const a = k / 72 * w, b = i * s + (k % 2 ? 5 : -5); v ? g.lineTo(a, b) : g.lineTo(b, a); } g.stroke(); }
    const u = w / 144, q = (c, x, z, dx, dz) => { g.fillStyle = c; g.fillRect((x + 72) * u, (z + 72) * u, dx * u, dz * u); }, R = '#d3202e', B = '#1c4fc4';
    q(R, -72, -47.5, 11, 1); q(R, -72, -25.5, 11, 1); q(R, -62, -47.5, 1, 23); q(B, 61, 24.5, 11, 1); q(B, 61, 46.5, 11, 1); q(B, 61, 24.5, 1, 23);
    q(R, -72, 70, 23, 2); q(B, 49, -72, 23, 2);
  });
  const f = mesh(new T.PlaneGeometry(144, 144), mat(0xffffff, { map: tiles, roughness: 0.95 }), 0, 0, 0, scene, false); f.rotation.x = -Math.PI / 2;
  for (const [x, z, w, d] of [[0, 72.6, 147, 1], [0, -72.6, 147, 1], [72.6, 0, 1, 147], [-72.6, 0, 1, 147]]) {
    box(w, 1.4, d, M.black, x, 0, z); box(w, 1, d, M.alu, x, 12, z); box(w > 2 ? w : 0.3, 10.6, d > 2 ? d : 0.3, M.glass, x, 6.2, z, scene, false);
    for (let i = -3; i <= 3; i++) box(1.1, 12.4, 1.1, M.alu, w > 2 ? i * 24 : x, 5.9, w > 2 ? z : i * 24);
  }
  for (const s of [-1, 1]) { const m = mat(s < 0 ? RED : BLUE); for (const [x, z, w, d] of [[-101, -48, 54, 2], [-101, 48, 54, 2], [-128, 0, 2, 97]]) box(w, 0.1, d, m, -s * x, -0.6, z, scene, false); }
  // hive frame
  for (const [a, b, r] of BB.LEGS) rod(a, b, r, M.alu);
  const panel = tex(1024, 160, (g, w, h) => { g.fillStyle = '#ffc425'; g.fillRect(0, 0, w, h); g.fillStyle = '#17150f'; g.font = '900 118px "Sofia Sans Condensed","Arial Narrow",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BIOBUZZ', w / 2, h / 2 + 6); for (const x of [130, 230, w - 130, w - 230]) { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + 44 * Math.cos(i * Math.PI / 3), h / 2 + 44 * Math.sin(i * Math.PI / 3)); g.fill(); } });
  for (const s of [-1, 1]) { const p = mesh(new T.PlaneGeometry(38, 5), mat(0xffffff, { map: panel, side: T.DoubleSide }), 0, 39, s * 2.6); if (s < 0) p.rotation.y = Math.PI; }
  // flowers
  for (const f of BB.FLOWERS) {
    const g = new T.Group(); g.position.set(f.x, 0, f.z); g.rotation.y = -Math.atan2(f.nz, f.nx); scene.add(g);
    const ring = (y, h, r, R, m) => { const s = new T.Shape(); s.absarc(0, 0, R, 0, Math.PI * 2); const o = new T.Path(); o.absarc(0, 0, r, 0, Math.PI * 2); s.holes.push(o); const e = mesh(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 24 }), m, 0, y, 0, g); e.rotation.x = -Math.PI / 2; };
    ring(0, 0.43, 1.4, 2.7, M.black); ring(3.9, 0.5, 1.55, 3, M.gold); ring(21, 0.5, 2, 3, M.gold);
    for (const a of [0.8, 2.35, 3.93, 5.5]) rod([2.55 * Math.cos(a), 4.2, 2.55 * Math.sin(a)], [2.55 * Math.cos(a), 21.2, 2.55 * Math.sin(a)], 0.42, M.green, g);
    box(0.8, 4, 1.4, M.alu, -2.1, 2, 0, g); const b = mesh(new T.CylinderGeometry(2.6, 2.6, 1.25, 20, 1, true, Math.PI, Math.PI), mat(0xe39a22, { side: T.DoubleSide }), 0, 22, 0, g);
  }
  // blocky people: 1 unit = one arm width, feet at 0, facing +z. The crowd is instanced, the drivers and referees are small groups
  const face = tex(256, 256, (g, w) => {
    const ln = (width, ...p) => { g.lineWidth = width; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke(); };
    g.clearRect(0, 0, w, w); g.strokeStyle = g.fillStyle = '#17120f'; g.lineCap = g.lineJoin = 'round';
    for (const k of [0, 1]) {
      g.save(); if (k) { g.translate(w, 0); g.scale(-1, 1); }
      g.beginPath(); g.moveTo(34, 74); g.quadraticCurveTo(66, 44, 114, 78); g.lineTo(110, 94); g.quadraticCurveTo(70, 68, 38, 88); g.fill(); // heavy eyebrow
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(80, 112, 23, 15, 0, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); g.fillStyle = '#17120f'; ln(8, 55, 106, 80, 88, 106, 108);
      g.beginPath(); g.arc(85, 112, 11, 0, 7); g.fill(); ln(4, 62, 136, 80, 144, 98, 136); ln(5, 46, 150, 58, 172, 50, 194); g.restore();
    }
    g.fillStyle = '#fff'; for (const x of [89, 175]) { g.beginPath(); g.arc(x, 108, 4, 0, 7); g.fill(); }
    ln(5, 118, 126, 106, 158, 126, 158, 134, 160, 142, 155); // nose
    ln(9, 74, 184, 128, 216, 184, 176); ln(6, 178, 168, 190, 172, 190, 184); ln(5, 108, 218, 128, 226, 148, 217); ln(5, 128, 236, 131, 242, 128, 250); // smirk and chin
  });
  const face2 = tex(256, 256, (g, w) => { // the women's face: thin arched brows, big eyes with lashes, a smile
    g.clearRect(0, 0, w, w); g.lineCap = g.lineJoin = 'round'; const ln = (c, width, ...p) => { g.strokeStyle = c; g.lineWidth = width; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke(); }, K = '#17120f';
    for (const k of [0, 1]) {
      g.save(); if (k) { g.translate(w, 0); g.scale(-1, 1); }
      ln(K, 6, 46, 76, 74, 54, 108, 72); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(80, 114, 23, 19, 0, 0, 7); g.fill();
      g.fillStyle = '#5a3a1e'; g.beginPath(); g.arc(83, 115, 14, 0, 7); g.fill(); g.fillStyle = K; g.beginPath(); g.arc(83, 115, 8, 0, 7); g.fill(); ln(K, 8, 53, 112, 76, 86, 105, 108); ln(K, 3, 60, 126, 80, 140, 100, 127);
      for (const [x, y, a, b] of [[54, 110, 42, 101], [60, 102, 50, 90], [69, 96, 62, 84]]) ln(K, 5, x, y, (x + a) / 2 - 1, (y + b) / 2 + 2, a, b); g.restore();
    }
    g.fillStyle = '#fff'; for (const x of [87, 177]) { g.beginPath(); g.arc(x, 109, 4.5, 0, 7); g.fill(); }
    ln(K, 4, 120, 158, 128, 165, 136, 158); g.fillStyle = '#a8323e'; g.beginPath(); g.moveTo(92, 190); g.quadraticCurveTo(114, 186, 128, 191); g.quadraticCurveTo(142, 186, 164, 190); g.quadraticCurveTo(128, 232, 92, 190); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(104, 194); g.quadraticCurveTo(128, 199, 152, 194); g.quadraticCurveTo(128, 212, 104, 194); g.fill();
  });
  const join = L => { const o = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const v = []; for (const g of L) v.push(...g.toNonIndexed().attributes[k].array); o.setAttribute(k, new T.Float32BufferAttribute(v, k === 'uv' ? 2 : 3)); } return o; };
  const bx = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), turn = (y, ...p) => new T.LatheGeometry(p.map(q => new T.Vector2(...q)), 16).translate(0, y, 0);
  const dome = () => turn(0, [0.66, 0], [0.7, 0.12], [0.67, 0.3], [0.5, 0.42], [0, 0.45]).rotateX(-0.12).translate(0, 4.95, -0.04), ball = (r, x, y, z) => new T.SphereGeometry(r, 12, 9).translate(x, y, z);
  const drop = (lo, R) => join([new T.LatheGeometry([[0.6, 5.05], [0.62, lo], [R, lo], [R + 0.02, lo + 0.15], [0.71, 4.7], [0.7, 5.05]].map(q => new T.Vector2(...q)), 14, 1.05, Math.PI * 2 - 2.1), ...[-1, 1].map(s => new T.CylinderGeometry(0.08, 0.1, 5.05 - lo, 8).translate(s * 0.6, (5.05 + lo) / 2, 0.33))]);   // hair hanging around the back and sides of the head
  const tail = () => [ball(0.2, 0, 4.95, -0.74), new T.CylinderGeometry(0.21, 0.08, 1.15, 10).rotateX(0.16).translate(0, 4.4, -0.92), drop(4.5, 0.72)];
  const P = {
    long: join([dome(), drop(3.55, 0.8)]), bob: join([dome(), drop(4.15, 0.78)]), tail: join([dome(), ...tail()]), bun: join([dome(), ball(0.34, 0, 5.42, -0.42), drop(4.5, 0.72)]), under: join(tail()),   // under: the ponytail below a cap
    torso2: (() => { const q = new T.CylinderGeometry(1.4, 1.14, 2, 4, 1).toNonIndexed().rotateY(Math.PI / 4).scale(1, 1, 0.5).translate(0, 3, 0); q.computeVertexNormals(); return q; })(), face2: new T.CylinderGeometry(0.64, 0.64, 1.1, 14, 1, true, -0.86, 1.72).translate(0, 4.6, 0),
    legs: join([bx(0.97, 2, 0.98, -0.5, 1, 0), bx(0.97, 2, 0.98, 0.5, 1, 0)]), torso: bx(2, 2, 1, 0, 3, 0), arm: bx(0.97, 2, 0.98, 0, -0.5, 0), // the arm turns at the shoulder
    head: turn(4, [0, 0], [0.45, 0], [0.58, 0.05], [0.63, 0.18], [0.63, 1.02], [0.58, 1.15], [0.45, 1.2], [0, 1.2]), face: new T.CylinderGeometry(0.64, 0.64, 1.1, 14, 1, true, -0.86, 1.72).translate(0, 4.6, 0),
    hair: join([turn(0, [0.66, 0], [0.7, 0.12], [0.67, 0.3], [0.5, 0.42], [0, 0.45]).rotateX(-0.12).translate(0, 4.95, -0.04), bx(1.12, 0.75, 0.3, 0, 4.72, -0.52)]),
    cap: join([turn(4.98, [0.67, 0], [0.67, 0.16], [0.5, 0.36], [0, 0.42]), bx(0.95, 0.07, 0.6, 0, 5.02, 0.82)]),
  };
  const faceM = mat(0xffffff, { map: face, transparent: true, depthWrite: false, roughness: 0.6 }), faceW = mat(0xffffff, { map: face2, transparent: true, depthWrite: false, roughness: 0.6 }), sk = [0xf5cd30, 0xe0b18e, 0xa9714b, 0x6b452d, 0xf0c9a6], hr = [0x1d1814, 0x4a2c17, 0x8a5a2b, 0xd0a24a];
  const cl = [0x0d69ac, 0xc4281c, 0x26282e, 0x4b974b, 0xf2f3f3, 0xda8541, 0x6b327c, 0x3b5a7a], pt = [0xa4bd47, 0x26282e, 0x1f3a5f, 0x635f62, 0x5a4632];
  sortInto();
  // crowd, referees, far wall
  {
    const N = 200, white = mat(0x9a9aa8, { roughness: 0.9 }), dimFace = mat(0x9a9aa8, { map: face, transparent: true, depthWrite: false }), dimW = mat(0x9a9aa8, { map: face2, transparent: true, depthWrite: false }), I = (fans.push(white, dimFace, dimW), {}), m4 = new T.Matrix4(), m = new T.Matrix4(), c = new T.Color(), none = new T.Matrix4().makeScale(0, 0, 0), o = new T.Object3D(), rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, pick = (a, v) => a[v * a.length | 0];
    for (const k in P) { I[k] = new T.InstancedMesh(P[k], k === 'face' ? dimFace : k === 'face2' ? dimW : white, k === 'arm' ? N * 2 : N); I[k].frustumCulled = false; scene.add(I[k]); }
    const put = (k, i, mx, col) => { I[k].setMatrixAt(i, mx); if (col !== undefined) I[k].setColorAt(i, c.setHex(col).convertSRGBToLinear()); };
    for (let i = 0; i < N; i++) {
      const s = i % 2 ? -1 : 1, row = (i >> 1) % 5, k = (i / 10 | 0) - 9.5, skin = pick(sk, rnd(i, 1)), shirt = pick(cl, rnd(i, 2)), hat = rnd(i, 3), her = rnd(i, 12) < 0.5, style = ['long', 'bob', 'tail', 'bun'][rnd(i, 13) * 4 | 0], up = rnd(i, 4);
      o.position.set(k * 25.5 + (row % 2 ? 5 : -5) + rnd(i, 5) * 3, row * 13 - 1.5, s * (190 + row * 24)); o.rotation.set(0, Math.atan2(-o.position.x * 0.5, -o.position.z), 0); o.scale.setScalar(5.7 + rnd(i, 6) * 0.5); o.updateMatrix(); m4.copy(o.matrix);
      put('legs', i, m4, pick(pt, rnd(i, 7))); put('torso', i, her ? none : m4, shirt); put('torso2', i, her ? m4 : none, shirt); put('head', i, m4, skin); put('face', i, her ? none : m4); put('face2', i, her ? m4 : none);
      put('hair', i, !her && hat < 0.55 ? m4 : none, pick(hr, rnd(i, 8))); for (const k of ['long', 'bob', 'tail', 'bun', 'under']) put(k, i, her && k === (hat > 0.7 ? 'under' : style) ? m4 : none, pick(hr, rnd(i, 8))); put('cap', i, hat > 0.7 ? m4 : none, pick(cl, rnd(i, 9)));
      for (const h of [0, 1]) { const lift = up > 0.8 || (up > 0.6 && h) ? Math.PI - 0.25 : (rnd(i, 10 + h) - 0.5) * 0.5; m.makeRotationX(-lift).setPosition(h ? 1.5 : -1.5, 3.5, 0).premultiply(m4); put('arm', i * 2 + h, m, skin); }
    }
  }
  sortInto('people');
  const seat = mat(0x23252e), drape = mat(0x14161f, { roughness: 1 }), lamp = (c, o = {}) => new T.MeshBasicMaterial(Object.assign({ color: lin(c), fog: false }, o));
  const hexes = (g, w, h, c) => { g.strokeStyle = c; g.lineWidth = 3; for (let i = 0; i < w / 60 + 1; i++) for (let j = 0; j < h / 70 + 1; j++) { g.globalAlpha = 0.12 + 0.4 * Math.abs(Math.sin(i * 7.3 + j * 3.1)); g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(i * 60 + 34 * Math.cos(k * Math.PI / 3), j * 70 + (i % 2) * 35 + 34 * Math.sin(k * Math.PI / 3)); g.closePath(); g.stroke(); } g.globalAlpha = 1; };
  const screen = (t, c0, c1, line) => lamp(0xffffff, { map: tex(1024, 320, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.fillRect(0, 0, w, h); hexes(g, w, h, line); g.fillStyle = '#fff'; g.font = '900 170px "Sofia Sans Condensed","Arial Narrow",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 8, w * 0.86); }) });
  const led = (w, h, m, x, y, z, ry) => { const o = mesh(new T.PlaneGeometry(w, h), m, x, y, z, scene, false); o.rotation.y = ry; o.receiveShadow = false; const f = box(w + 6, h + 6, 3, M.black, x - 2.2 * Math.sin(ry), y, z - 2.2 * Math.cos(ry), scene, false); f.rotation.y = ry; };
  const gold = screen('BIOBUZZ', '#6b3d00', '#1c0f00', '#ffc425');
  for (const s of [-1, 1]) {
    for (let r = 0; r < 5; r++) box(520, 13, 24, seat, 0, r * 13 - 8, s * (190 + r * 24), scene, false);
    sortInto('stands');
    box(900, 260, 4, drape, 0, 120, s * 330, scene, false); box(4, 260, 700, drape, s * 420, 120, 0, scene, false);
    sortInto('hall');
    box(520, 1.1, 0.5, lamp(0xffb52e), 0, 4.2, s * 177.6, scene, false);   // light strip under the first row
    led(200, 54, gold, 0, 109, s * 326, s > 0 ? Math.PI : 0);
    sortInto('stands');
    led(190, 56, s < 0 ? screen('RED ALLIANCE', '#a3121f', '#2a0408', '#ff7a80') : screen('BLUE ALLIANCE', '#1746b8', '#040b28', '#7fa6ff'), s * 270, 29, 0, -s * Math.PI / 2);
    sortInto('signs');
    // truss with lamps and light beams
    const z = s * 165, y = 128;
    for (const [dy, dz] of [[0, -4], [0, 4], [7, 0]]) rod([-172, y + dy, z + dz], [172, y + dy, z + dz], 0.7, M.dark);
    for (let i = 0; i < 28; i++) { const x = -172 + i * 12.3, q = i % 2 ? [y + 7, y] : [y, y + 7]; rod([x, q[0], z + (i % 2 ? 0 : 4)], [x + 12.3, q[1], z + (i % 2 ? 4 : 0)], 0.35, M.dark); }
    for (const x of [-172, 172]) box(7, y + 8, 7, M.dark, x, y / 2 + 3, z, scene, false);
    const fade = tex(4, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#777'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    for (let i = 0; i < 6; i++) {
      const x = -140 + i * 56, c = i < 2 ? 0xff5a5a : i > 3 ? 0x5a8cff : 0xffe2b0, g = new T.Group(); g.position.set(x, y - 3, z); scene.add(g);
      box(6, 6, 6, M.black, 0, 0, 0, g, false); mesh(new T.CircleGeometry(2.4, 16), lamp(c), 0, -3.1, 0, g, false).rotation.x = Math.PI / 2;
      const b = mesh(new T.CylinderGeometry(2.4, 17, 128, 24, 1, true).translate(0, -67, 0), lamp(c, { map: fade, transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), 0, 0, 0, g, false); b.receiveShadow = false;
      beams.push({ g, s, i });
    }
    sortInto('hall');
  }
  { // phone lights in the crowd
    const v = []; for (let i = 0; i < 70; i++) { const R = i * 7 % 5, q = Math.sin(i * 91.7) * 4375.85; v.push(((q - Math.floor(q)) - 0.5) * 500, R * 13 + 27, (i % 2 ? -1 : 1) * (184 + R * 24)); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); scene.add(new T.Points(g, new T.PointsMaterial({ color: 0xdfe8ff, size: 2.2, map: tex(32, 32, (g, w) => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, '#fff'); q.addColorStop(0.3, '#fffc'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })));
  }
  sortInto('hall');
  const person = (x, z, shirt, i, pad, her) => { // her: which hair a woman has
    const g = new T.Group(), skin = mat(sk[i % 5]), add = (k, m) => mesh(P[k], m, 0, 0, 0, g); g.position.set(x, 0, z); g.rotation.y = pad ? (x < 0 ? 1 : -1) * Math.PI / 2 : 0; g.scale.setScalar(10.5); scene.add(g);
    add('legs', M.dark); add(her ? 'torso2' : 'torso', mat(shirt)); add('head', skin); add(her ? 'face2' : 'face', her ? faceW : faceM).castShadow = false; if (her) add(her, mat(hr[(i + 1) % 4])); if (!her || her === 'under') add(i % 2 ? 'hair' : 'cap', mat(i % 2 ? hr[i % 4] : pad ? shirt : 0x1b1b1d));
    for (const s of [-1, 1]) { const a = mesh(P.arm, skin, s * 1.5, 3.5, 0, g); if (pad) a.rotation.set(-1.25, -s * 0.5, 0, 'YXZ'); }
    if (pad) { box(1.4, 0.3, 0.7, M.black, 0, 3.2, 1.7, g); for (const s of [-1, 1]) mesh(new T.CylinderGeometry(0.13, 0.13, 0.2, 10), M.wheel, s * 0.35, 3.43, 1.7, g); } // drivers hold a gamepad
    return g;
  };
  window.crew = { red: [person(-98, -34, RED, 0, 1), person(-100, 36, RED, 1, 1, 'long')], blue: [person(98, -36, BLUE, 2, 1, 'under'), person(100, 34, BLUE, 3, 1)] };
  window.refs = [person(-40, -96, 0xf2f2f2, 4), person(52, -98, 0xf2f2f2, 5, 0, 'tail')];
}

for (const k in places) scene.add(places[k]);

// ---- moving parts ----
let sim, hiveG = [], botG = [], ballG = [], dyn = new T.Group(); scene.add(dyn);
const holes = tex(256, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#7d7466'; for (let j = 0; j < 4; j++) { const n = [5, 8, 8, 5][j]; for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse((i + (j % 2) / 2 + 0.25) * w / n, (j + 0.5) * h / 4, 9 * (8 / n), 9, 0, 0, 7); g.fill(); } } });
const bMat = {}; for (const k in COL) bMat[k] = mat(COL[k], { map: holes, roughness: 0.5 });
const bGeo = { pollen: new T.SphereGeometry(1.4, 20, 14), nectar: new T.SphereGeometry(1.8, 22, 16) };
// every ball of one colour is drawn in one go, so hundreds of them stay smooth. Phones get slightly simpler balls
const BALLS = 1100, ballSet = {}; for (const [k, r] of [['yellow', 1.4], ['red', 1.8], ['blue', 1.8]]) { const g = ballSet[k] = new T.InstancedMesh(touch ? new T.SphereGeometry(r, 14, 10) : bGeo[r > 1.5 ? 'nectar' : 'pollen'], bMat[k], BALLS); g.count = 0; g.castShadow = g.receiveShadow = true; g.frustumCulled = false; g.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(g); }
const WA = window.WATEAMS || [[11138, 'Robo Eclipse']];   // real Washington teams, see teams.js
let botNo = {}; const teamOf = r => r.boss ? 'BOSS' : sim && sim.o.seats && r.hum ? r.o.team || '' : r.me && !(sim && sim.o.seats) ? rec ? cfg.rteam : cfg.team : botNo[r.id] || '';
function pickTeams() { // computer robots play as random Washington teams. The match's own seed picks them, so everyone online sees the same ones
  botNo = {}; const used = new Set(sim.robots.map(teamOf).filter(Boolean)); let s = (sim.o.seed || 1) * 7919 % 2147483647; const T = mp.on && mp.tour; if (T) for (const t of T.t) used.add(String(t.num));
  for (const r of sim.robots) { if (teamOf(r) || sim.o.seats && r.hum) continue; let n; do { s = s * 48271 % 2147483647; n = String(WA[s % WA.length][0]); } while (used.has(n)); used.add(n); botNo[r.id] = n; }
}
const called = n => { const t = WA.find(t => String(t[0]) === String(n)); return t ? `${n} ${t[1]}` : String(n); };
const wheelG = new T.CylinderGeometry(2.05, 2.05, 1.7, 18), rollG = new T.CylinderGeometry(0.42, 0.42, 1.9, 6);
// ---- robot building blocks ----
Object.assign(M, { steel: mat(0xd3d7db, { metalness: 0.85, roughness: 0.28 }), wireR: mat(0xc02a2a, { roughness: 0.5 }), wireB: mat(0x2c62c9, { roughness: 0.5 }), hub: mat(0x24262b, { roughness: 0.45 }), label: mat(0xf07a1c, { roughness: 0.5 }), led: new T.MeshBasicMaterial({ color: lin(0x5dff7a) }), lens: mat(0x101418, { roughness: 0.08, metalness: 0.4 }), rubber: mat(0x17171a, { roughness: 0.85 }) });
{ // soft studio reflections, so metal and plastic catch the light
  const s = new T.Scene(), lampBox = (c, k, w, h, d, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  s.add(new T.Mesh(new T.BoxGeometry(40, 40, 40), new T.MeshBasicMaterial({ color: lin(0x3a3f4d), side: T.BackSide }))); lampBox(0xfff3e0, 7, 14, 0.5, 14, 0, 18, 0); lampBox(0xffffff, 4, 0.5, 8, 14, -18, 9, 4); lampBox(0xdce6ff, 4, 0.5, 8, 14, 18, 9, -4); lampBox(0xffe6c8, 3, 18, 3, 0.5, 0, 12, 18); lampBox(0xffe6c8, 3, 18, 3, 0.5, 0, 12, -18); lampBox(0x15161b, 1, 40, 0.5, 40, 0, -19, 0);
  const pm = new T.PMREMGenerator(gl); var ENV = pm.fromScene(s, 0.03).texture; pm.dispose();
}
const shiny = (m, k = 0.5) => { m.envMap = ENV; m.envMapIntensity = k; return m; };
for (const k of ['alu', 'steel']) shiny(M[k], 0.8); for (const k of ['black', 'dark', 'green', 'gold', 'gb', 'wheel', 'roll', 'hub', 'label', 'wireR', 'wireB', 'lens', 'glass']) shiny(M[k], 0.45);
const cyl = (r, h, m, x, y, z, p, way = 'y', n = 14) => { const o = mesh(new T.CylinderGeometry(r, r, h, n), m, x, y, z, p); if (way === 'z') o.rotation.x = Math.PI / 2; if (way === 'x') o.rotation.z = Math.PI / 2; return o; };
const rr = (o, x, y, w, h, r) => { const a = x - w / 2, b = y - h / 2, c = a + w, d = b + h; r = Math.min(r, w / 2, h / 2); o.moveTo(a + r, b); o.lineTo(c - r, b); o.quadraticCurveTo(c, b, c, b + r); o.lineTo(c, d - r); o.quadraticCurveTo(c, d, c - r, d); o.lineTo(a + r, d); o.quadraticCurveTo(a, d, a, d - r); o.lineTo(a, b + r); o.quadraticCurveTo(a, b, a + r, b); return o; };
const cutOut = (s, t, holes = [], bevel = 0.05) => { for (const h of holes) { const q = new T.Path(); if (h.length === 3) q.absarc(h[0], h[1], h[2], 0, Math.PI * 2); else rr(q, ...h); s.holes.push(q); } return new T.ExtrudeGeometry(s, { depth: t - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, bevel - t / 2); };
const plate = (w, h, t, m, x, y, z, p, holes, r = 0.5) => mesh(cutOut(rr(new T.Shape(), 0, 0, w, h, r), t, holes), m, x, y, z, p);   // rounded plate with cut-outs, standing up along the robot
const tube = (pts, r, m, p) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q))), 12, r, 5), m, 0, 0, 0, p);
const bolts = (L, p, way = 'z') => { for (const q of L) cyl(0.17, 0.14, M.steel, ...q, p, way, 6); };
const barrel = new T.LatheGeometry([[0.2, -1.02], [0.36, -0.6], [0.45, 0], [0.36, 0.6], [0.2, 1.02]].map(q => new T.Vector2(...q)), 8), UP = new T.Vector3(0, 1, 0);
function mecanum(x, y, z, p, hub, hand) { // a real mecanum wheel: barrel rollers at 45 degrees between two side plates
  const w = new T.Group(); w.position.set(x, y, z); p.add(w); const holes = []; for (let i = 0; i < 5; i++) holes.push([Math.cos(i * 1.2566) * 0.95, Math.sin(i * 1.2566) * 0.95, 0.27]);
  for (const s of [-1, 1]) { const d = new T.Shape(); d.absarc(0, 0, 1.52, 0, Math.PI * 2); mesh(cutOut(d, 0.16, holes, 0), hub, 0, 0, s * 0.74, w); } cyl(0.5, 1.75, M.black, 0, 0, 0, w, 'z'); cyl(0.22, 2.1, M.steel, 0, 0, 0, w, 'z', 6);
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = mesh(barrel, M.rubber, Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0, w); q.quaternion.setFromUnitVectors(UP, new T.Vector3(-Math.sin(a) * hand, Math.cos(a) * hand, 1).normalize()); }
  return w;
}
const motor = (x, y, z, s, p) => { cyl(0.72, 1.3, M.steel, x, y, z - s * 0.65, p, 'z', 16); cyl(0.75, 0.22, M.gb, x, y, z - s * 1.4, p, 'z', 16); cyl(0.7, 1.9, M.black, x, y, z - s * 2.45, p, 'z', 16); cyl(0.3, 0.3, M.steel, x, y, z - s * 3.5, p, 'z', 8); };   // s: the side its shaft points to
const hubBox = (x, y, z, p, ry = 0) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g); plate(5.4, 3.6, 1.1, M.hub, 0, 0, 0, g, [], 0.4); plate(3, 1.5, 0.1, M.label, 0, 0.2, 0.58, g, [], 0.2); for (let i = 0; i < 6; i++) { box(0.5, 0.35, 0.2, M.steel, -2 + i * 0.8, -1.45, 0.52, g); box(0.5, 0.35, 0.2, M.steel, -2 + i * 0.8, 1.45, 0.52, g); } box(0.22, 0.22, 0.1, M.led, 2.1, 0.5, 0.58, g, false); return g; };
const numTex = r => tex(256, 128, (x, w, h) => { const q = x.createLinearGradient(0, 0, 0, h), red = r.a === 'red'; q.addColorStop(0, red ? '#df2b39' : '#2459d8'); q.addColorStop(1, red ? '#b51824' : '#143c9c'); x.fillStyle = q; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffffffcc'; x.lineWidth = 5; x.strokeRect(7, 7, w - 14, h - 14); x.fillStyle = '#fff'; x.font = '900 88px Arial Narrow,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(teamOf(r), w / 2, h / 2 + 5, w - 30); });
const glow = a => new T.MeshBasicMaterial({ color: lin(a === 'red' ? 0xff4a4a : 0x5a90ff) });
// Draw a robot's fixed pieces together: same look, far less work for the graphics card. Each moving part keeps its own group.
function bake(g) {
  const u = g.userData, own = u.own = u.own || [], movers = new Set(), add = v => { if (!v) return; if (v.isObject3D) movers.add(v); else if (Array.isArray(v)) v.forEach(add); else if (v.h && v.h.isObject3D) movers.add(v.h); }; for (const k in u) if (k !== 'own' && k !== 'has') add(u[k]);
  const nodes = [g, ...movers], inv = new T.Vector3(), nm = new T.Matrix3();
  const fold = root => {
    const sets = new Map(), gone = [], walk = (o, m) => {
      if (o !== root) { if (movers.has(o)) return; if (!o.visible) { gone.push(o); return; } if (o.matrixAutoUpdate) o.updateMatrix(); m = m.clone().multiply(o.matrix); }
      if (o !== root && o.isMesh && o.material !== cadMat && !o.material.vertexColors) { const id = o.material.uuid + o.castShadow + o.receiveShadow; if (!sets.has(id)) sets.set(id, []); sets.get(id).push([o, m]); gone.push(o); }
      for (const c of o.children) walk(c, m);
    }; walk(root, new T.Matrix4());
    const made = []; for (const L of sets.values()) {
      let n = 0, k = 0; for (const [o] of L) { const q = o.geometry; n += q.attributes.position.count; k += q.index ? q.index.count : q.attributes.position.count; }
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(k); let v = 0, i = 0;
      for (const [o, m] of L) { const q = o.geometry, a = q.attributes, c = a.position.count; nm.getNormalMatrix(m); for (let j = 0; j < c; j++) { inv.fromBufferAttribute(a.position, j).applyMatrix4(m).toArray(P, (v + j) * 3); inv.fromBufferAttribute(a.normal, j).applyMatrix3(nm).normalize().toArray(N, (v + j) * 3); if (a.uv) { U[(v + j) * 2] = a.uv.getX(j); U[(v + j) * 2 + 1] = a.uv.getY(j); } } if (q.index) for (let j = 0; j < q.index.count; j++) I[i++] = v + q.index.getX(j); else for (let j = 0; j < c; j++) I[i++] = v + j; v += c; }
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(P, 3)); q.setAttribute('normal', new T.BufferAttribute(N, 3)); q.setAttribute('uv', new T.BufferAttribute(U, 2)); q.setIndex(new T.BufferAttribute(I, 1)); own.push(q); const o = new T.Mesh(q, L[0][0].material); o.castShadow = L[0][0].castShadow; o.receiveShadow = L[0][0].receiveShadow; made.push(o);
    }
    for (const o of gone) { const keep = o.children.filter(c => movers.has(c)); if (!keep.length && o.parent) o.parent.remove(o); }
    for (const o of made) root.add(o);
  };
  nodes.forEach(fold);
}
M.pollen = shiny(mat(0xffc21a, { roughness: 0.45 }), 0.4); M.pollen.userData.key = 1;
function addTurrets(r, g, u, y) { // one turret, or a dual: a smaller yellow one for pollen and one in the alliance colour for nectar
  if (!r.s.two) { addTurret(g, u, shiny(teamMat(r.a), 0.45), y); return; }
  const n = {}, W = BB.BASES[r.s.base].p.wid / r.s.p.wid; [[u, M.pollen, 0.68, 0], [n, shiny(teamMat(r.a), 0.45), 0.76, 1]].forEach(([q, m, k, i]) => { addTurret(g, q, m, y); q.tur.scale.setScalar(k); q.tur.position.z = r.s.off[i] * W; }); Object.assign(u, { tur2: n.tur, fly2: n.fly, hood2: n.hood, disc2: n.disc });
}
M.gun = shiny(mat(0x7b8088, { metalness: 0.7, roughness: 0.4 }), 0.8); M.tread = shiny(mat(0x3a3c42, { roughness: 0.75 }), 0.3); M.hood = mat(0x9fb4c4, { transparent: true, opacity: 0.38, roughness: 0.12, side: T.DoubleSide, depthWrite: false });
const ARC = { x: 2.75, y: 3, wheel: 1.5, out: 4.45 };   // the flywheel's middle, its size, and how far out the hood curves around it. Balls come up behind the wheel, roll over it under the hood and leave past the hood's tip
function arcBand(R0, R1, a, b, z, m, p, sh) { const q = new T.Shape(); q.absarc(0, 0, R1, a, b, false); q.absarc(0, 0, R0, b, a, true); const g = new T.ExtrudeGeometry(q, { depth: z, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -z / 2); return mesh(g, m, 0, 0, 0, p, sh); }
function addTurret(g, u, c, y) {
  const glow = new T.MeshBasicMaterial({ color: c.color.clone().lerp(new T.Color(1, 1, 1), 0.3) }), { x: X, y: Y, wheel: RW, out: RO } = ARC, D = Math.PI / 180, flat = (s, t, m, h, holes) => { const q = mesh(cutOut(s, t, holes, 0), m, 0, h, 0, u.disc); q.rotation.x = -Math.PI / 2; return q; };
  u.tur = new T.Group(); u.tur.position.set(-2.2, y, 0); g.add(u.tur); u.disc = new T.Group(); u.tur.add(u.disc);
  // the bearing, a toothed ring that a small motor turns, and a top plate with the hole balls come up through
  const round = R => { const s = new T.Shape(); for (let i = 0; i < 56; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos(i / 28 * Math.PI) * R, Math.sin(i / 28 * Math.PI) * R); return s; }, gear = new T.Shape(), N = 60; for (let i = 0; i < N; i++) [[0, 4.2], [0.28, 4.45], [0.55, 4.45], [0.83, 4.2]].forEach(([f, R], k) => { const a = (i + f) / N * Math.PI * 2; gear[i || k ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); });
  flat(round(3.9), 0.3, M.black, 0.15, [[0, 0, 1.9]]); flat(gear, 0.34, M.gun, 0.47, [[0, 0, 1.9]]); flat(round(4), 0.2, M.black, 0.75, [[0, 0, 1.75]]);
  { const h = mesh(new T.TorusGeometry(3.72, 0.09, 6, 56), glow, 0, 0.87, 0, u.disc, false); h.rotation.x = Math.PI / 2; }   // light ring
  // two side plates that follow the wheel at the front and the hood at the back
  const edge = [[-1.9, 0.85]], on = (R, a) => edge.push([X + Math.cos(a * D) * R, Y + Math.sin(a * D) * R]); for (let a = 195; a >= 160; a -= 7) on(RO + 0.3, a); on(3.1, 128); for (let a = 95; a >= -35; a -= 13) on(1.85, a); edge.push([3.9, 0.85]);
  for (const s of [-1, 1]) {
    const q = new T.Shape(); edge.forEach((v, i) => q[i ? 'lineTo' : 'moveTo'](...v)); mesh(cutOut(q, 0.24, [[0.1, 3.15, 0.72], [-0.95, 1.75, 0.34], [0.55, 1.6, 0.4], [X, 1.75, 0.3]]), c, 0, 0, s * 1.95, u.tur);
    box(5.4, 0.45, 0.4, M.black, 1, 1.05, s * 2.2, u.tur); bolts([[-1.2, 1.08, s * 2.45], [1, 1.08, s * 2.45], [3.2, 1.08, s * 2.45], [-1.15, 3.9, s * 2.1]], u.tur); cyl(0.5, 0.16, M.gun, X, Y, s * 2.14, u.tur, 'z', 18); cyl(0.2, 0.3, M.steel, X, Y, s * 2.24, u.tur, 'z', 6);   // feet, bolts and bearings
  }
  for (const [x, h] of [[-1.15, 3.9], [3.3, 1.35]]) cyl(0.16, 3.8, M.steel, x, h, 0, u.tur, 'z', 8);
  // flywheel: two soft wheels on one shaft
  u.fly = cyl(0.62, 2.9, M.gun, X, Y, 0, u.tur, 'z', 18); for (const s of [-1, 1]) { cyl(RW, 0.95, M.roll, 0, s * 0.75, 0, u.fly, 'y', 32); cyl(RW * 0.72, 1.02, M.tread, 0, s * 0.75, 0, u.fly, 'y', 24); for (let i = 0; i < 5; i++) cyl(0.17, 1.08, M.steel, Math.cos(i * 1.257) * 0.82, s * 0.75, Math.sin(i * 1.257) * 0.82, u.fly, 'y', 8); }
  // the motor and its belt on one side, the hood's servo on the other
  cyl(0.72, 1.4, M.black, 0.1, 1.95, -3.2, u.tur, 'z', 20); cyl(0.74, 0.16, M.gb, 0.1, 1.95, -2.62, u.tur, 'z', 20); cyl(0.38, 0.3, M.gun, 0.1, 1.95, -2.36, u.tur, 'z', 14); cyl(0.55, 0.3, M.gun, X, Y, -2.42, u.tur, 'z', 18);
  { const L = Math.hypot(X - 0.1, Y - 1.95), nx = -(Y - 1.95) / L, ny = (X - 0.1) / L; for (const s of [-1, 1]) rod([0.1 + nx * 0.42 * s, 1.95 + ny * 0.42 * s, -2.4], [X + nx * 0.6 * s, Y + ny * 0.6 * s, -2.4], 0.08, M.rubber, u.tur); }
  box(1.3, 0.75, 0.7, M.black, -0.75, 2.75, 2.45, u.tur); cyl(0.32, 0.22, M.gb, -1.05, 3.05, 2.88, u.tur, 'z', 14); tube([[0.1, 1.95, -3.9], [-0.9, 2, -3.7], [-1.9, 1.5, -2.8], [-2.3, 0.9, -1.9]], 0.1, M.black, u.tur);
  // a fixed guide behind the wheel, and the hood that slides out of it to aim higher or lower
  const back = new T.Group(); back.position.set(X, Y, 0); u.tur.add(back); arcBand(RO + 0.08, RO + 0.2, 162 * D, 203 * D, 3.6, M.black, back);
  u.hood = new T.Group(); u.hood.position.set(X, Y, 0); u.tur.add(u.hood); arcBand(RO - 0.1, RO, 91 * D, 146 * D, 3, M.hood, u.hood, false);
  for (const s of [-1, 1]) { const q = arcBand(RO - 0.28, RO + 0.06, 90 * D, 146 * D, 0.22, c, u.hood); q.position.z = s * 1.6; }
  for (const a of [92, 118, 144]) { const q = box(0.34, 0.16, 3.4, a === 92 ? c : M.gun, Math.cos(a * D) * (RO + 0.06), Math.sin(a * D) * (RO + 0.06), 0, u.hood); q.rotation.z = a * D - Math.PI / 2; }
  box(0.08, 0.1, 2.9, glow, 0.06, RO + 0.05, 0, u.hood, false);   // light strip on the tip
  // aiming camera, low at the front so the shot goes over it
  plate(0.7, 1.05, 2.6, M.black, 4.05, 1.5, 0, u.tur, [], 0.2); cyl(0.36, 0.14, M.lens, 4.42, 1.5, 0, u.tur, 'x', 18); for (const s of [-1, 1]) for (const k of [0.65, 0.98]) cyl(0.12, 0.1, M.led, 4.41, 1.5, s * k, u.tur, 'x', 8).castShadow = false;
}
function addLift(g, u) { // two-stage slide with a tilting tray that sets balls into the top of a flower
  const L = u.lift = new T.Group(), mid = u.mid = new T.Group(); g.add(L); L.add(mid);
  for (const s of [-1, 1]) {
    chan(0.9, 11, 0.8, 5.4, 7.6, s * 3.2, L); for (const y of [2.6, 12.6]) plate(1.7, 1.2, 0.2, M.steel, 5.4, y, s * 3.72, L, [], 0.3); bolts([[5, 2.6, s * 3.88], [5.8, 2.6, s * 3.88], [5, 12.6, s * 3.88], [5.8, 12.6, s * 3.88]], L);
    box(0.55, 10.8, 0.3, M.steel, 5.4, 7.7, s * 2.62, mid); box(0.2, 10.4, 0.08, M.black, 5.4, 7.7, s * 2.44, mid, false); cyl(0.42, 0.26, M.gb, 5.4, 12.9, s * 2.3, mid, 'z', 16); cyl(0.14, 0.4, M.steel, 5.4, 12.9, s * 2.3, mid, 'z', 6);
    rod([5.95, 3, s * 3.2], [5.95, 12.9, s * 3.2], 0.05, M.rubber, L); cyl(0.4, 0.3, M.black, 5.8, 3, s * 3.2, L, 'z', 14);   // lifting cord
  }
  cyl(0.2, 6.4, M.steel, 5.4, 2.4, 0, L, 'z', 6); box(0.5, 0.6, 5, M.alu, 5.4, 12.8, 0, mid);
  const A = u.arm = new T.Group(); A.position.set(5.6, 11, 0); L.add(A); plate(1.2, 2, 0.24, M.alu, 0, 0, 2.1, A, [[0, 0.5, 0.25], [0, -0.5, 0.25]], 0.35); plate(1.2, 2, 0.24, M.alu, 0, 0, -2.1, A, [[0, 0.5, 0.25], [0, -0.5, 0.25]], 0.35); box(0.5, 0.7, 4.4, M.alu, -0.2, -0.5, 0, A);
  box(1.3, 0.75, 0.8, M.black, 0.1, -0.5, 2.75, A); cyl(0.42, 0.18, M.gb, 0.1, -0.1, 3.22, A, 'z', 14);   // tilt servo
  const Q = u.chute = new T.Group(); A.add(Q);
  const base = plate(6.2, 3.7, 0.22, M.roll, 1.7, 0, 0, Q, [[-1.8, 0, 1, 2.2, 0.4], [-0.2, 0, 1, 2.2, 0.4], [1.4, 0, 1, 2.2, 0.4]], 0.5); base.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { const q = new T.Shape(); [[-1.4, 0], [4.8, 0], [4.7, 0.6], [3.4, 1], [0.2, 2], [-1, 2], [-1.4, 1.6]].forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); mesh(cutOut(q, 0.2, [[-0.5, 1, 0.42], [0.8, 0.85, 0.36], [2, 0.65, 0.26]]), M.roll, 0, 0, s * 1.85, Q); }
  box(0.2, 1.8, 3.7, M.roll, -1.3, 0.9, 0, Q); box(0.3, 0.2, 3.9, M.rubber, 4.75, 0.05, 0, Q);
}
function addRollers(g, e) { // e = 1 front, -1 back
  const k0 = new T.Group(); k0.position.set(7.9 * e, 3.4, 0); g.add(k0); cyl(0.3, 15.8, M.steel, 0, 0, 0, k0, 'z', 6);
  for (let i = 0; i < 7; i++) { const z = (i - 3) * 2.2; cyl(1.05, 0.95, M.roll, 0, 0, z, k0, 'z', 18); cyl(0.55, 1.15, M.black, 0, 0, z, k0, 'z', 10); for (let k = 0; k < 6; k++) { const p = new T.Group(); p.rotation.z = k * 1.0472 + i * 0.4; k0.add(p); const f = box(0.24, 1.1, 0.8, M.roll, 0, 1.5, z, p); f.rotation.z = 0.22; } }
  for (const s of [-1, 1]) {
    plate(5.6, 1.7, 0.28, M.alu, 6 * e, 4.5, s * 7.95, g, [[-1.5 * e, 0, 0.42], [0, 0, 0.42]], 0.6); cyl(0.6, 0.3, M.black, 7.9 * e, 3.6, s * 8.2, g, 'z'); cyl(0.42, 0.3, M.black, 4.2 * e, 4.9, s * 8.2, g, 'z'); bolts([[7.9 * e, 3.6, s * 8.38], [4.2 * e, 4.9, s * 8.38]], g);
    for (const d of [-0.5, 0.42]) rod([4.2 * e, 4.9 + d * 0.85, s * 8.2], [7.9 * e, 3.6 + d * 1.15, s * 8.2], 0.09, M.rubber, g);   // belt
  }
  return k0;
}
// The turret bot's transfer: rollers along the floor bring balls to the middle, then belts carry them up into the turret. A dual turret robot has one lane for each kind.
const LANE = -2.2, PITCH = 1.5;   // how far forward the elevator is; spacing of the ribs on its belts
function addTransfer(r, g, u) {
  u.feed = []; u.ribs = []; const lanes = r.s.two ? r.s.off.map(q => q * 17.5 / r.s.p.wid) : [0], roller = (x, y, z, len, R, m, k) => { const q = new T.Group(); q.position.set(x, y, z); g.add(q); cyl(0.16, len + 0.5, M.steel, 0, 0, 0, q, 'z', 6); const n = Math.max(2, Math.round(len / 1.15)), s = len / n; for (let i = 0; i < n; i++) { cyl(R * 0.86, s * 0.72, m, 0, 0, (i - (n - 1) / 2) * s, q, 'z', 16); for (let j = 0; j < 6; j++) { const f = new T.Group(); f.rotation.z = j * 1.047 + i * 0.3; q.add(f); box(0.2, R * 0.24, s * 0.66, m, 0, R * 0.9, (i - (n - 1) / 2) * s, f); } } u.feed.push({ h: q, k }); };
  for (const x of [4, 1.9]) roller(x, 2.95, 0, 8.6, 0.72, M.roll, -1); roller(-5.6, 5.2, 0, 7.4, 0.5, M.roll, 1);
  for (const s of [-1, 1]) for (const d of [-0.5, 0.5]) rod([1.9, 2.95 + d, s * 4.75], [4, 2.95 + d, s * 4.75], 0.09, M.rubber, g);
  lanes.forEach((z, i) => {
    const w = 2.2, m = r.s.two ? i ? shiny(teamMat(r.a), 0.45) : M.pollen : M.roll;
    for (const [x, lo, hi, side] of [[-4.45, 3.6, 11.3, 1], [0.05, 7.7, 11.3, -1]]) { // back belt, and a shorter front belt that leaves room for balls to come in underneath
      roller(x, lo, z, w, 0.5, m, side); roller(x, hi, z, w, 0.5, m, side); for (const f of [-0.52, 0.52]) box(0.1, hi - lo, w * 0.8, M.rubber, x + f, (lo + hi) / 2, z, g);
      const b = new T.Group(); g.add(b); for (let y = lo; y < hi - PITCH * 0.5; y += PITCH) box(0.16, 0.2, w * 0.8, m, x + side * 0.62, y, z, b); u.ribs.push(b);
    }
    for (const s of [-1, 1]) { const q = plate(4.2, 8.4, 0.12, clear, LANE, 7.7, z + s * 1.98, g, [], 0.4); q.castShadow = false; for (const [x, y] of [[-4.45, 3.6], [-4.45, 11.3], [0.05, 7.7], [0.05, 11.3]]) plate(1.2, 1.2, 0.16, M.alu, x, y, z + s * 1.5, g, [], 0.4); }
  });
}
// Where each held ball belongs, from the next one to launch back to the newest, and the trip there
function laneSpots(r) {
  const out = [], put = (L, z) => L.forEach((b, k) => { const S = [[LANE, 10.1], [LANE, 6.7], [1.2, 0], [4.5, 0]]; let a, d, y; if (k < 4) { [a, y] = S[k]; d = k === 3 ? z * 0.52 : z; } else { const n = k - 4, s = n % 2 ? 1 : -1, t = n >> 1; a = [1.2, 4, 1.2, 4, -6.3, -6.3][t % 6]; d = s * 3.55; y = t < 2 ? 0 : t < 4 ? 6.9 : t === 4 ? 7.6 : 10.8; } out.push([b, a, d, y || 3.75 + b.r, k > 15]); });
  const theirs = [], ours = [], pollen = []; for (const b of r.held) { const L = b.kind === 'pollen' ? pollen : b.col === r.a ? ours : theirs; if (L.length < 20) L.push(b); else b.deep = true; } const nectar = [...theirs, ...ours];   // only the first ones show, however many are on board
  if (r.s.two) { const W = 17.5 / r.s.p.wid; put(pollen, r.s.off[0] * W); put(nectar, r.s.off[1] * W); } else put([...nectar, ...pollen], 0); return out;
}
function ride(g, r, X, Z, H, dt) { // balls roll in along the floor first, then ride the belts up
  const c = Math.cos(H), s = Math.sin(H), kx = g.scale.x, kz = g.scale.z;
  for (const [b, a, d, y, deep] of laneSpots(r)) {
    let p = b.ride; if (!p || p.r !== r.id) { const x = b.x - X, z = b.z - Z; p = b.ride = { r: r.id, a: (x * c + z * s) / kx, d: (-x * s + z * c) / kz, y: Math.max(b.y, b.r) }; if (Math.hypot(p.a, p.d) > 17 || !dt) Object.assign(p, { a, d, y }); }
    const low = 3.75 + b.r, flat = Math.hypot(a - p.a, d - p.d), go = (k, to, v) => { const e = to - p[k], m = Math.max(v, Math.abs(e) * 7) * dt; p[k] += clamp(e, -m, m); }, up = y > low + 1;
    if (flat > 0.9) { const v = Math.max(34, flat * 7) * dt / flat, m = Math.min(1, v); p.a += (a - p.a) * m; p.d += (d - p.d) * m; if (p.y < low + 1.5 || !up) go('y', low, 30); } else { p.a += (a - p.a) * Math.min(1, 12 * dt); p.d += (d - p.d) * Math.min(1, 12 * dt); go('y', y, 30); }
    const A = p.a * kx, D = p.d * kz; b.x = X + A * c - D * s; b.z = Z + A * s + D * c; b.y = p.y; b.deep = deep;
  }
}
function makeBot(r) {
  const g = new T.Group(), c = shiny(teamMat(r.a), 0.45), u = {}, lit = glow(r.a); dyn.add(g);
  const floor = plate(17, 11, 0.3, M.dark, 0, 2.5, 0, g, [[-6.2, 0, 2.2, 5.5, 0.6], [-2.6, 0, 2.2, 7, 0.6], [1, 0, 2.2, 7, 0.6]], 0.8); floor.rotation.x = Math.PI / 2;
  const cut = [[-3.4, 0, 2.6, 1.4, 0.4], [0, 0, 2.6, 1.4, 0.4], [3.4, 0, 2.6, 1.4, 0.4], [-6.4, -0.95, 0.4], [6.4, -0.95, 0.4]];
  for (const s of [-1, 1]) {
    plate(17.2, 3, 0.26, M.alu, 0, 3, s * 5.9, g, cut, 0.9); if (r.s.quad) plate(17.2, 0.9, 0.26, M.alu, 0, 5.9, s * 8.55, g, [], 0.4); else plate(17.2, 3, 0.26, M.alu, 0, 3, s * 8.55, g, cut, 0.9);
    bolts([-7.8, -4.9, -1.7, 1.7, 4.9, 7.8].map(x => [x, r.s.quad ? 5.9 : 4.15, s * 8.72]), g); for (const x of [-4.9, 4.9]) cyl(0.22, 2.7, M.steel, x, r.s.quad ? 5.9 : 4.1, s * 7.2, g, 'z', 6);
    for (const x of [-6.4, 6.4]) motor(x, 2.05 + 0.4, s * 5.7, s, g);
    plate(9.2, 4.4, 0.3, c, -2.5, 9.2, s * 8.68, g, [], 0.7); bolts([[-6.6, 10.9, s * 8.86], [1.6, 10.9, s * 8.86], [-6.6, 7.5, s * 8.86], [1.6, 7.5, s * 8.86]], g); for (const x of [-6, 1]) for (const y of [7.8, 10.7]) cyl(0.2, 2.9, M.steel, x, y, s * 7.1, g, 'z', 6);
    box(9.2, 0.22, 0.16, lit, -2.5, 6.8, s * 8.72, g, false);
    box(10.6, 6, 0.14, M.glass, -2.2, 7, s * 5.1, g, false); box(11.2, 0.3, 0.4, M.alu, -2.2, 10.1, s * 5.15, g); box(11.2, 0.2, 0.16, lit, -2.2, 11.75, s * 6.08, g, false);
  }
  const num = shiny(mat(0xffffff, { map: numTex(r), roughness: 0.4 }), 0.35); for (const s of [-1, 1]) { const p = mesh(new T.PlaneGeometry(7.6, 3.4), num, -2.5, 9.2, s * 8.9, g, false); if (s < 0) p.rotation.y = Math.PI; }
  u.wheels = []; for (const x of [-6.4, 6.4]) for (const z of [-7.2, 7.2]) u.wheels.push(mecanum(x, 2.05, z, g, M.wheel, x * z > 0 ? 1 : -1));
  for (const x of [-7.5, 3]) for (const z of [-5.6, 5.6]) { box(0.9, 9, 0.9, M.alu, x, 7.5, z, g); for (const [a, b, w, d] of [[0.46, 0, 0.04, 0.26], [-0.46, 0, 0.04, 0.26], [0, 0.46, 0.26, 0.04], [0, -0.46, 0.26, 0.04]]) box(w, 8.9, d, M.black, x + a, 7.5, z + b, g, false); plate(1.9, 1.9, 0.2, M.steel, x, 4, z + Math.sign(z) * 0.55, g, [], 0.4); bolts([[x - 0.5, 4.4, z + Math.sign(z) * 0.7], [x + 0.5, 3.6, z + Math.sign(z) * 0.7]], g); }
  const top = plate(11.6, 12.2, 0.4, M.alu, -2.2, 12.1, 0, g, [[0, 0, 9.8, 10.4, 0.8]], 1), lid = plate(10.2, 10.8, 0.14, clear, -2.2, 12.05, 0, g, [], 0.8); lid.rotation.x = Math.PI / 2; lid.castShadow = false; for (const s of [-1, 1]) box(1, 0.4, 11, M.alu, -2.2 + s * 2.6, 12.1, 0, g);   // clear lid, so you can see the balls move
  top.rotation.x = Math.PI / 2; bolts([-7.4, 3].flatMap(x => [-5.5, 5.5].map(z => [x, 12.36, z])), g, 'y');
  const h = hubBox(-7.7, 6.3, 0, g, -Math.PI / 2); h.scale.set(0.95, 0.85, 0.8); box(1.7, 1.7, 5, M.black, -6.3, 3.5, 0, g); box(1.74, 0.7, 3.4, M.label, -6.3, 3.7, 0, g);   // control hub and battery
  tube([[-7.9, 4.7, 1.5], [-7.6, 3.8, 3.2], [-6.9, 3.2, 3.6], [-6.4, 2.6, 3]], 0.12, M.wireR, g); tube([[-7.9, 4.7, -1.5], [-7.6, 3.8, -3.2], [-6.9, 3.2, -3.6], [-6.4, 2.6, -3]], 0.12, M.wireB, g); tube([[-7.8, 8, 1], [-7.9, 10, 2.2], [-7.2, 11.4, 3], [-5, 11.7, 3.2]], 0.12, M.black, g);
  addTransfer(r, g, u);
  for (const s of [-1, 1]) { const q = plate(4.6, 2.2, 0.16, clear, 5, 6.4, s * 4.4, g, [], 0.4); q.castShadow = false; q.rotation.y = s * 0.24; }   // guides that funnel balls into the hopper
  u.intake = addRollers(g, 1);
  addTurrets(r, g, u, r.s.ly - 4.1);
  if (r.s.lift) addLift(g, u); if (r.s.dual) u.intake2 = addRollers(g, -1);
  if (r.me) marks(g);
  if (r.s.fixed) { u.disc.visible = false; box(6, 1, 6, M.alu, 0, 0.3, 0, u.tur); } addArm(g, u); g.userData = u; return g;
}
// goBILDA StarterBot, proportioned from goBILDA's published schematic (452 x 452 mm, 12.1 in tall)
// drop-down flower arm, on robots set to have one: folds up over the intake, swings down and hooks pollen out of the bottom of a flower
const PINK = shiny(mat(0xf08fb0, { roughness: 0.45 }), 0.4); PINK.userData.key = 1;
function addArm(g, u) {
  u.drop = new T.Group(); u.drop.position.set(7.2, 5.4, 0); g.add(u.drop);
  for (const s of [-1, 1]) { plate(7.2, 1.3, 0.32, PINK, 2.8, 0, s * 8.3, u.drop, [[-1.4, 0, 0.34], [0, 0, 0.34], [1.4, 0, 0.34]], 0.6); cyl(0.95, 0.5, M.gold, 0, 0, s * 8.35, u.drop, 'z', 18); cyl(0.25, 0.7, M.steel, 0, 0, s * 8.35, u.drop, 'z', 6); }
  const bar = plate(16.9, 2.1, 0.32, PINK, 6.2, 0.3, 0, u.drop, [-6, -3.6, -1.2, 1.2, 3.6, 6].map(x => [x, 0.15, 1.5, 0.8, 0.3]), 0.4); bar.rotation.y = Math.PI / 2; const lip = box(1.5, 0.24, 17, PINK, 5.6, -0.7, 0, u.drop); lip.rotation.z = 0.5;
  cyl(0.28, 16.6, M.alu, 0, 0, 0, u.drop, 'z', 8);
}
const perf = tex(128, 128, (g, w) => { g.fillStyle = '#d9dcdf'; g.fillRect(0, 0, w, w); g.fillStyle = '#5a5e63'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(16 + i * 32, 16 + j * 32, (i + j) % 2 ? 6 : 10, 0, 7); g.fill(); } }); perf.wrapS = perf.wrapT = T.RepeatWrapping;
M.perf = shiny(new T.MeshStandardMaterial({ map: perf, metalness: 0.6, roughness: 0.36 }), 0.7); M.perf.userData.metal = 1;
const chan = (w, h, d, x, y, z, p) => { const q = new T.BoxGeometry(w, h, d), v = q.attributes.uv, a = Math.max(1, Math.round(Math.max(w, d) / 2)), b = Math.max(1, Math.round(h / 1.9)); for (let i = 0; i < v.count; i++) v.setXY(i, v.getX(i) * a, v.getY(i) * b); return mesh(q, M.perf, x, y, z, p); };
function makeStar(r) {
  const g = new T.Group(), u = { star: true, wheels: [], side: [] }, num = shiny(new T.MeshStandardMaterial({ map: numTex(r), roughness: 0.4 }), 0.35), lit = glow(r.a); dyn.add(g);
  for (const s of [-1, 1]) {
    chan(16, 1.9, 1.7, -0.7, 2.6, s * 5.9, g); bolts([-7.5, -4.5, -1.5, 1.5, 6].map(x => [x, 3.2, s * 6.82]), g);
    for (const x of [-6, 4.4]) { u.wheels.push(mecanum(x, 2.05, s * 7.9, g, M.gb, x * s > 0 ? 1 : -1)); motor(x, 2.6, s * 5, s, g); }
    cyl(0.75, 2.4, M.gb, -7, 4.9, s * 5.6, g, 'y', 18); cyl(0.78, 0.3, M.steel, -7, 6.2, s * 5.6, g, 'y', 18); cyl(0.72, 2, M.black, -7, 7.4, s * 5.6, g, 'y', 18); tube([[-7, 8.4, s * 5.6], [-6.6, 9.2, s * 4.8], [-5.4, 8.4, s * 4.2], [-3.4, 5, s * 4.4]], 0.12, s > 0 ? M.wireR : M.wireB, g);
    if (r.s.fixed) { chan(1.7, 9.6, 0.5, -4, 7.3, s * 3.4, g); chan(1.7, 9.6, 0.5, -4, 7.3, s * 2, g); } else for (const x of [-6.6, 3]) chan(1.2, 5.8, 1.2, x, 6.4, s * 4.1, g);   // posts under the turret deck chan(9.5, 1.7, 0.4, -0.6, 8, s * 3.7, g); bolts([...(r.s.fixed ? [[-4.4, 11.4, s * 3.72], [-3.6, 10.6, s * 3.72]] : []), [-4.4, 5, s * 3.72], [3.6, 8.4, s * 3.96], [2.8, 7.6, s * 3.96]], g);
    chan(3.4, 2.6, 0.5, 6.2, 4.6, s * 5.2, g); box(1.7, 1.5, 0.9, M.black, 7.2, 3.6, s * 6.6, g); box(1.74, 0.5, 0.94, M.gb, 7.2, 3.9, s * 6.6, g);
    const k = new T.Group(); k.position.set(7.5, 1.7, s * 6.9); g.add(k); cyl(1.15, 1.1, M.rubber, 0, 0, 0, k, 'y', 18); cyl(0.55, 1.3, M.gb, 0, 0, 0, k, 'y', 12); for (let i = 0; i < 10; i++) { const f = box(0.42, 1.05, 0.22, M.rubber, Math.cos(i * 0.628) * 1.25, 0, Math.sin(i * 0.628) * 1.25, k); f.rotation.y = -i * 0.628 + 0.5; } u.side.push(k);
    plate(6, 3.2, 0.2, M.black, 0, 6.2, s * 6.15, g, [], 0.35); const p = mesh(new T.PlaneGeometry(5.6, 2.8), num, 0, 6.2, s * 6.29, g, false); if (s < 0) p.rotation.y = Math.PI; box(6, 0.18, 0.2, lit, 0, 4.45, s * 6.2, g, false); for (const x of [-2.4, 2.4]) cyl(0.18, 2.4, M.steel, x, 7.2, s * 4.95, g, 'z', 6);
  }
  chan(1.7, 1.9, 13, -7.8, 2.6, 0, g); const f = plate(13, 9.6, 0.22, M.alu, -0.5, 1.9, 0, g, [[-3.6, 0, 2.2, 6, 0.5], [0, 0, 2.2, 6, 0.5], [3.6, 0, 2.2, 6, 0.5]], 0.5); f.rotation.x = Math.PI / 2; chan(1.6, 1.8, 11, 6.2, 6.1, 0, g);
  const h = hubBox(-8.1, 5.6, 0, g, -Math.PI / 2); h.scale.set(0.9, 0.9, 0.7); box(3.6, 1.6, 2, M.black, -0.6, 4.3, -4.7, g); box(2.4, 1.64, 2.04, M.label, -0.6, 4.3, -4.7, g);
  u.intake = new T.Group(); u.intake.position.set(7, 4, 0); g.add(u.intake); cyl(0.25, 10.6, M.steel, 0, 0, 0, u.intake, 'z', 6);
  for (let i = 0; i < 8; i++) { const z = (i - 3.5) * 1.25; cyl(1.08, 0.7, M.rubber, 0, 0, z, u.intake, 'z', 18); cyl(0.5, 0.8, M.gb, 0, 0, z, u.intake, 'z', 10); for (let k = 0; k < 6; k++) { const p = new T.Group(); p.rotation.z = k * 1.0472 + i * 0.26; u.intake.add(p); box(0.24, 0.35, 0.66, M.rubber, 0, 1.2, z, p); } }
  if (r.s.fixed) {
  u.fly = cyl(1.9, 1.1, M.rubber, -2.1, 8.1, 0, g, 'z', 28); cyl(1.1, 1.16, M.gb, 0, 0, 0, u.fly, 'y', 18); cyl(0.22, 6.6, M.steel, 0, 0, 0, u.fly, 'y', 6); for (let i = 0; i < 4; i++) cyl(0.2, 1.22, M.steel, Math.cos(i * 1.571) * 0.75, 0, Math.sin(i * 1.571) * 0.75, u.fly, 'y', 6);
  const sheet = tex(256, 256, (x, w) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, w); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { x.beginPath(); x.arc(8 + i * 16, 8 + j * 16, 4.5, 0, 7); x.fill(); } });
  const roof = mesh(new T.PlaneGeometry(9.2, 7.6), shiny(new T.MeshStandardMaterial({ map: sheet, transparent: true, opacity: 0.8, side: T.DoubleSide, metalness: 0.3, roughness: 0.35 })), 0.6, 9.6, 0, g, false); roof.rotation.set(-Math.PI / 2, 0, 0); roof.rotation.order = 'ZXY'; roof.rotation.z = -0.55;
  const back = box(0.3, 4.2, 4, M.glass, -5.5, 9.6, 0, g, false); back.rotation.z = 0.3;
  }
  if (r.me) marks(g); fitRollers(r, g, u); if (!r.s.fixed) addDeck(r, g, u, { b: [-7.9, 4.3, -5.4, 5.4] }); extras(r, g, u, !r.s.fixed);
  addArm(g, u); g.userData = u; return g;
}
const marks = g => { const q = new T.MeshBasicMaterial({ color: 0xffc425 }); mesh(new T.RingGeometry(13.4, 14.4, 48), q, 0, 0.12, 0, g, false).rotation.x = -Math.PI / 2; mesh(new T.CircleGeometry(2.4, 3), q, 17, 0.12, 0, g, false).rotation.x = -Math.PI / 2; };
const extras = (r, g, u, done) => { if (r.s.dual && !u.noSides) u.intake2 = addRollers(g, -1); if (!r.s.fixed && !done) addTurrets(r, g, u, Math.max(8, r.s.ly - 4.1)); if (r.s.lift) addLift(g, u); };
// ---- robots drawn from CAD ----
const cadGeo = new WeakMap();
const creased = (pos, tri) => { // round parts look round, edges sharper than about 35 degrees stay sharp
  const n = tri.length, f = n / 3, F = new Float32Array(n), N = new Float32Array(n * 3), top = tri.reduce((a, b) => Math.max(a, b), 0) + 1, at = new Uint32Array(top + 1), who = new Uint32Array(n);
  for (let i = 0; i < f; i++) { const p = i * 9, ax = pos[p + 3] - pos[p], ay = pos[p + 4] - pos[p + 1], az = pos[p + 5] - pos[p + 2], bx = pos[p + 6] - pos[p], by = pos[p + 7] - pos[p + 1], bz = pos[p + 8] - pos[p + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; F[i * 3] = x / l; F[i * 3 + 1] = y / l; F[i * 3 + 2] = z / l; }
  for (let i = 0; i < n; i++) at[tri[i] + 1]++; for (let i = 0; i < top; i++) at[i + 1] += at[i]; const fill = at.slice(); for (let i = 0; i < n; i++) who[fill[tri[i]]++] = i / 3 | 0;
  for (let i = 0; i < n; i++) { const me = (i / 3 | 0) * 3, a = at[tri[i]], b = at[tri[i] + 1]; let x = F[me], y = F[me + 1], z = F[me + 2]; const u = x, v = y, w = z; if (b - a < 80) for (let k = a; k < b; k++) { const q = who[k] * 3; if (q !== me && F[q] * u + F[q + 1] * v + F[q + 2] * w > 0.82) { x += F[q]; y += F[q + 1]; z += F[q + 2]; } } const l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; }
  return N;
};
const cadParts = parts => { // packed parts -> geometries, built once per model
  let G = cadGeo.get(parts); if (G) return G;
  G = parts.map(p => { const m = CAD.unpack(p), n = m.tri.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new T.Color(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    const pal = m.pal.map(v => { if (v < 0) c.setHex(0x9da1a6); else c.setRGB((v >> 10 & 31) / 31, (v >> 5 & 31) / 31, (v & 31) / 31); c.convertSRGBToLinear(); return [c.r, c.g, c.b]; });
    for (let i = 0; i < n; i++) { const v = m.tri[i] * 3, q = pal[m.col[i / 3 | 0]] || [0.3, 0.3, 0.3]; for (let k = 0; k < 3; k++) { const x = m.pos[v + k]; pos[i * 3 + k] = x; col[i * 3 + k] = q[k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('normal', new T.BufferAttribute(creased(pos, m.tri), 3)); return { name: m.name, g, lo, hi, m }; });
  cadGeo.set(parts, G); return G;
};
const cadMat = shiny(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.18, side: T.DoubleSide }), 0.3);
// Joints of the 11138 robot, read off the CAD: forward, up, sideways
const V1J = { arm: [5.6, 4.59, 0], fly: [-3.21, 9.66, 0], r0: [1.8, 6.44, 0], r1: [4.27, 5, 0], r2: [6.81, 3.77, 0] };
const cleanWheel = (g, lo, hi, m) => { const [x, y, z] = lo.map((a, k) => (a + hi[k]) / 2), k = (hi[1] - lo[1]) / 4.1, w = mecanum(x, y, z, g, m, x * z > 0 ? 1 : -1); w.scale.set(k, k, Math.min(1.2, (hi[2] - lo[2]) / 2)); return w; };   // the packed CAD wheels are rough, so draw a clean one the same size
M.soft = shiny(mat(0xdfe2e6, { roughness: 0.5 }), 0.35); M.soft.userData.key = 1;
const cleanRoll = (p, lo, hi, m, long, hub = M.black) => { // the same for intake rollers: soft wheels on a shaft, as long and as round as the CAD part
  const R = Math.max(hi[1] - lo[1], 0.5) / 2, a = long === 'x' ? 0 : 2, len = hi[a] - lo[a], mid = (hi[a] + lo[a]) / 2, n = Math.max(3, Math.round(len / 1.3)), step = len / n, q = new T.Group(); if (long === 'x') q.rotation.y = Math.PI / 2; q.position[long] = mid; p.add(q); cyl(0.2, len, M.steel, 0, 0, 0, q, 'z', 6);
  for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * step; cyl(R * 0.8, step * 0.62, m, 0, 0, z, q, 'z', 20); cyl(R * 0.42, step * 0.8, hub, 0, 0, z, q, 'z', 10); for (let k = 0; k < 8; k++) { const f = new T.Group(); f.rotation.z = k * 0.785 + i * 0.35; q.add(f); box(R * 0.2, R * 0.3, step * 0.58, m, 0, R * 0.84, z, f); } }
};
// Extra intakes sized for one robot: in its own style, and between its wheels. L: [forward, sideways, facing in quarter turns, length]
const FIT = { star: { y: 2.75, R: 1.15, reach: 1.6, back: [-9.2, 0, 2, 10.6], side: [-0.8, 8.1, 1, 5] }, v1: { y: 2.9, R: 1.1, reach: 2, back: [-8.9, 0, 2, 7.6], side: [-0.35, 6.3, 1, 2.7] } };
const fitRollers = (r, g, u) => {
  const F = FIT[r.s.base], star = r.s.base === 'star', arm = star ? M.perf : M.dark; if (!r.s.dual) return; u.sides = []; u.noSides = true;
  for (const [x, z, q, len] of [F.back, ...(r.s.quad ? [F.side, [F.side[0], -F.side[1], 3, F.side[3]]] : [])]) {
    const h = new T.Group(), k = new T.Group(); h.position.set(x, F.y, z); h.rotation.y = -q * Math.PI / 2; g.add(h); h.add(k); cleanRoll(k, [-F.R, -F.R, -len / 2], [F.R, F.R, len / 2], star ? M.rubber : M.soft, 'z', star ? M.gb : M.black); u.sides.push(k);
    for (const s of [-1, 1]) { plate(F.reach + 1.1, 1.1, 0.26, arm, -F.reach / 2, 0.1, s * (len / 2 + 0.2), h, [], 0.5); cyl(0.32, 0.2, star ? M.gb : M.steel, 0, 0, s * (len / 2 + 0.4), h, 'z', 14); bolts([[-F.reach, 0.1, s * (len / 2 + 0.36)]], h); }
  }
};
// These were drawn with a fixed shooter. With a turret, their top is cut off level and a deck goes over it, so the turret stands on the robot and not inside it
const DECK = { star: { y: 9.3, x: -1.8 }, v1: { y: 8.6, x: -2.2 }, monster: { y: 12.5, x: 0.6 } }, cuts = new WeakMap();
const cutTop = (geo, Y) => { // the part of a CAD piece below a height, and how far it reaches there
  let C = cuts.get(geo); if (C && C.Y === Y) return C; const A = ['position', 'normal', 'color'].map(k => geo.attributes[k].array), out = [[], [], []], b = [1e9, -1e9, 1e9, -1e9];
  for (let t = 0; t < A[0].length; t += 9) {
    const v = [0, 3, 6].map(i => A.map(a => [a[t + i], a[t + i + 1], a[t + i + 2]])), p = [];
    for (let i = 0; i < 3; i++) { const q = v[i], w = v[(i + 1) % 3], a = q[0][1] - Y, c = w[0][1] - Y; if (a <= 0) p.push(q); if (a * c < 0) { const f = a / (a - c), m = q.map((e, k) => e.map((n, j) => n + (w[k][j] - n) * f)); p.push(m); b[0] = Math.min(b[0], m[0][0]); b[1] = Math.max(b[1], m[0][0]); b[2] = Math.min(b[2], m[0][2]); b[3] = Math.max(b[3], m[0][2]); } }
    for (let i = 1; i + 1 < p.length; i++) for (const q of [p[0], p[i], p[i + 1]]) q.forEach((e, k) => out[k].push(...e));
  }
  const g = new T.BufferGeometry(); ['position', 'normal', 'color'].forEach((k, i) => g.setAttribute(k, new T.Float32BufferAttribute(out[i], 3))); cuts.set(geo, C = { Y, g, b }); return C;
};
const addDeck = (r, g, u, c) => { const { x, y } = DECK[r.s.base], [x0, x1, z0, z1] = c.b, w = x1 - x0 + 0.5, d = z1 - z0 + 0.5, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, q = plate(w, d, 0.4, M.dark, mx, y + 0.15, mz, g, [], 0.9); q.rotation.x = Math.PI / 2;
  bolts([-1, 1].flatMap(i => [-1, 1].map(j => [mx + i * (w / 2 - 0.7), y + 0.4, mz + j * (d / 2 - 0.7)])), g, 'y'); addTurrets(r, g, u, y + 0.35); u.tur.position.x = x; if (u.tur2) u.tur2.position.x = x; };
function makeV1(r) {
  let top = null;
  const g = new T.Group(), u = { wheels: [], spin: [], cad: true }; dyn.add(g);
  for (const { name, g: geo, lo, hi } of cadParts(BOT11138)) {
    if (name[0] === 'w') { u.wheels.push(cleanWheel(g, lo, hi, M.gb)); continue; }
    if (!r.s.fixed) { if (/^(shooter|fly|r0)$/.test(name)) continue; if (name === 'body') { top = cutTop(geo, DECK.v1.y); mesh(top.g, cadMat, 0, 0, 0, g); continue; } }
    const j = V1J[name]; if (!j) { const o = mesh(geo, cadMat, 0, 0, 0, g); if (name === 'shooter') u.shooter = o; continue; }
    const q = new T.Group(); q.position.set(...j); g.add(q); if (/^r\d/.test(name)) cleanRoll(q, lo, hi, M.soft, 'z'); else mesh(geo, cadMat, -j[0], -j[1], -j[2], q);
    if (name === 'arm') { u.drop = q; u.ownArm = true; } else if (name === 'fly') u.fly = q; else u.spin.push(q);
  }
  if (!r.me) { // other people's and computers' V1s wear number plates, so everyone can tell the alliance
    const sign = numTex(r);
    for (const k of [-1, 1]) { const p = mesh(new T.PlaneGeometry(6.6, 3.3), new T.MeshStandardMaterial({ map: sign }), -0.6, 6.6, k * 6.85, g, false); if (k < 0) p.rotation.y = Math.PI; }
  }
  if (r.me) marks(g); fitRollers(r, g, u); if (top) addDeck(r, g, u, top); extras(r, g, u, !!top); g.userData = u; return g;
}
// Intake Monster: the front and back intakes hang on hinges and swing down, the side ones stay down. The CAD is not in every copy of the game.
const MJ = { hinge: [-7.2, 6.01], roll: [-9.45, 3.92], side: 6.48 };
function makeMonster(r) {
  const g = new T.Group(), u = { wheels: [], spin: [], ends: [], rolls: [], own4: true, cad: true }, P = {}; dyn.add(g); for (const p of cadParts(window.BOT3954)) { P[p.name] = p; if (/^w\d/.test(p.name)) u.wheels.push(cleanWheel(g, p.lo, p.hi, M.wheel)); }
  const top = r.s.fixed ? null : cutTop(P.body.g, DECK.monster.y); mesh(top ? top.g : P.body.g, cadMat, 0, 0, 0, g);
  if (r.s.quad) for (const s of [1, -1]) { const q = new T.Group(); q.position.set(0, MJ.roll[1], s * MJ.side); g.add(q); { const k = P[s > 0 ? 'sroll0' : 'sroll1']; cleanRoll(q, k.lo, k.hi, M.roll, 'x'); } u.rolls.push([q, 'x', s]); }
  for (const s of r.s.dual ? [1, -1] : [1]) { // 1 front, -1 back; the CAD part is the back one
    const t = new T.Group(), h = new T.Group(), q = new T.Group(), [x, y] = MJ.hinge, dx = MJ.roll[0] - x, dy = MJ.roll[1] - y; if (s > 0) t.rotation.y = Math.PI; g.add(t); h.position.set(x, y, 0); t.add(h); mesh(P.earm.g, cadMat, -x, -y, 0, h);
    q.position.set(dx, dy, 0); h.add(q); cleanRoll(q, P.eroll.lo, P.eroll.hi, M.roll, 'z'); u.ends.push({ h, s, d: 1 }); u.rolls.push([q, 'z', 1]);
  }
  const sign = numTex(r);
  for (const k of [-1, 1]) { const p = mesh(new T.PlaneGeometry(7.7, 3.8), new T.MeshStandardMaterial({ map: sign }), 0.43, 10.49, k * 6.95, g, false); if (k < 0) p.rotation.y = Math.PI; }   // over the number plates
  addArm(g, u); if (r.me) marks(g); if (top) addDeck(r, g, u, top); if (r.s.lift) addLift(g, u); g.userData = u; return g;
}
const turned = (m, [f, u, r]) => { for (let i = 0; i < m.tip; i++) [f, u] = [-u, f]; for (let i = 0; i < m.yaw; i++) [f, r] = [-r, f]; return [f, u, r]; };
// What a player can say each part of an uploaded robot is. The order is saved in robot files, so only add to the end.
const LABELS = [['frame', 'Frame', 'Stays still', 'b9bdc2'], ['turret', 'Turret', 'Turns to aim', 'f26a0d'], ['hood', 'Hood', 'Tilts to aim', 'ffd000'], ['fly', 'Flywheel', 'Spins to launch', 'e01e5a'], ['intake', 'Intake', 'Rollers spin', '2f9e44'], ['wheels', 'Wheels', 'Roll', '1c7ed6'], ['arm', 'Flower mech', 'Swings down', 'f48fc0'], ['lift', 'Flower lift', 'Slides up', '7a4de8'], ['wall', 'Ball blocker', 'Rises up', '12b5b0'], ['hide', 'Hide it', 'Not drawn', '3a3a3a']];
const okJoin = j => { const n = (v, a) => Number.isFinite(+v) ? clamp(+v, -a, a) : 0; j = j && typeof j === 'object' ? j : {}; return { x: n(j.x, 8), z: n(j.z, 8), face: n(j.face, 1e3) & 3, arm: j.arm === 'down' ? 'down' : 'up' }; };   // where the turret turns, which way it faces in the CAD, and how the flower mech is drawn
const cut = new WeakMap();
const flat = m => { // every triangle of an uploaded robot, in robot inches: forward, up, right
  let F = cut.get(m); if (F) return F; const G = cadParts(m.parts), n = G.reduce((s, p) => s + p.m.tri.length / 3, 0), ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => turned(m, v));
  F = { n, pos: new Float32Array(n * 9), nor: new Float32Array(n * 9), col: new Float32Array(n * 9), lab: new Uint8Array(n), pc: new Int32Array(n), pcs: 0 }; let t = 0;
  for (const p of G) {
    const k = p.m.tri.length / 3, P = p.g.attributes.position.array, N = p.g.attributes.normal.array, pc = CAD.pieces(p.m), no = new Map();
    for (let i = 0; i < k * 3; i++) for (let a = 0; a < 3; a++) { F.pos[(t * 3 + i) * 3 + a] = P[i * 3] * ax[0][a] + P[i * 3 + 1] * ax[1][a] + P[i * 3 + 2] * ax[2][a]; F.nor[(t * 3 + i) * 3 + a] = N[i * 3] * ax[0][a] + N[i * 3 + 1] * ax[1][a] + N[i * 3 + 2] * ax[2][a]; }
    F.col.set(p.g.attributes.color.array, t * 9); if (p.m.lab) F.lab.set(p.m.lab, t); for (let i = 0; i < k; i++) { let q = no.get(pc[i]); if (q === undefined) no.set(pc[i], q = F.pcs++); F.pc[t + i] = q; } t += k;
  }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], all = F.lab.every(l => l === 9); for (let i = 0; i < n * 9; i++) { if (!all && F.lab[i / 9 | 0] === 9) continue; const v = F.pos[i], a = i % 3; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const o = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; for (let i = 0; i < n * 9; i++) F.pos[i] -= o[i % 3]; F.size = hi.map((v, a) => v - lo[a]); cut.set(m, F); return F;
};
const cadBox = m => ({ size: flat(m).size });
const extent = (P, L) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of L) for (let i = 0; i < 9; i++) { const v = P[t * 9 + i], a = i % 3; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; } return { lo, hi, mid: lo.map((v, a) => (v + hi[a]) / 2) }; };
const round = (P, L, only) => { // is this a wheel or a roller? -> its axis, middle and radius, or null
  const { lo, hi, mid } = extent(P, L); let best = null;
  for (const a of only === undefined ? [2, 0, 1] : [only]) { const b = (a + 1) % 3, c = (a + 2) % 3, h = Math.min(hi[b] - lo[b], hi[c] - lo[c]) / 2; if (h < 0.1) continue; let R = 0; for (const t of L) for (let i = 0; i < 9; i += 3) R = Math.max(R, Math.hypot(P[t * 9 + i + b] - mid[b], P[t * 9 + i + c] - mid[c])); const e = R / h; if (e < 1.2 && (!best || e < best.e - 0.04)) best = { e, a, mid, R, lo: lo[a], hi: hi[a] }; }
  return best;
};
const by = (L, f) => { const m = new Map(); for (const t of L) { const k = f(t); if (m.has(k)) m.get(k).push(t); else m.set(k, [t]); } return [...m.values()]; };
function spinners(P, pc, L, only) { // sorts triangles into things that spin and things that do not
  const cell = new Map(), up = [], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, S = 0.45, key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, at = [];
  for (const t of L) { let f = -1; for (let i = 0; i < 9; i += 3) { const x = Math.floor(P[t * 9 + i] / S), y = Math.floor(P[t * 9 + i + 1] / S), z = Math.floor(P[t * 9 + i + 2] / S), k = key(x, y, z); let c = cell.get(k); if (c === undefined) { cell.set(k, c = up.length); up.push(c); at.push([x, y, z]); } if (f < 0) f = c; else up[root(c)] = root(f); } }
  at.forEach(([x, y, z], i) => { for (let a = 0; a < 27; a++) { const c = cell.get(key(x + a % 3 - 1, y + (a / 3 | 0) % 3 - 1, z + (a / 9 | 0) - 1)); if (c !== undefined) up[root(c)] = root(i); } });
  const spin = [], rest = [], add = (q, l) => { const s = spin.find(s => s.a === q.a && Math.hypot(...[1, 2].map(k => s.mid[(q.a + k) % 3] - q.mid[(q.a + k) % 3])) < 0.3); if (s && only === undefined) { s.L.push(...l); s.R = Math.max(s.R, q.R); s.lo = Math.min(s.lo, q.lo); s.hi = Math.max(s.hi, q.hi); } else spin.push({ ...q, L: l.slice() }); };
  for (const blob of by(L, t => root(cell.get(key(...[0, 1, 2].map(i => Math.floor(P[t * 9 + i] / S))))))) {
    const q = round(P, blob, only); if (q) { add(q, blob); continue; } const odd = [];   // several things touching each other: look at them one at a time
    for (const p of by(blob, t => pc[t])) { const q = round(P, p, only); if (q && q.R > 0.3) add(q, p); else odd.push(p); }
    for (const p of odd) { const s = spin.find(s => { const b = (s.a + 1) % 3, c = (s.a + 2) % 3; for (const t of p) for (let i = 0; i < 9; i += 3) if (P[t * 9 + i + s.a] < s.lo - 0.8 || P[t * 9 + i + s.a] > s.hi + 0.8 || Math.hypot(P[t * 9 + i + b] - s.mid[b], P[t * 9 + i + c] - s.mid[c]) > s.R * 1.08 + 0.05) return false; return true; }); if (s) s.L.push(...p); else rest.push(...p); }
  }
  return { spin, rest };
}
const joints = new WeakMap();
const dissect = m => { // an uploaded robot cut into its moving parts, worked out once
  let D = joints.get(m); if (D) return D; const F = flat(m), J = okJoin(m.j), P = F.pos.slice(), N = F.nor.slice(), L = LABELS.map(() => []); for (let t = 0; t < F.n; t++) L[F.lab[t]].push(t); D = { J, has: L.map(l => l.length > 0) };
  const geo = (l, o) => { const p = new Float32Array(l.length * 9), n = new Float32Array(l.length * 9), c = new Float32Array(l.length * 9); l.forEach((t, k) => { for (let i = 0; i < 9; i++) { p[k * 9 + i] = P[t * 9 + i] - o[i % 3]; n[k * 9 + i] = N[t * 9 + i]; c[k * 9 + i] = F.col[t * 9 + i]; } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
  const O = [0, 0, 0], piece = (l, o = O) => l.length ? { g: geo(l, o), at: o } : null, turn = (l, only) => { const { spin, rest } = spinners(P, F.pc, l, only); return { spin: spin.map(s => ({ ...piece(s.L, s.mid), ax: 'xyz'[s.a] })), rest: piece(rest) }; };
  D.frame = piece(L[0]); D.wheels = turn(L[5], 2); D.intake = turn(L[4]);
  if (L[1].length) { // the turret turns about the middle of its lowest part, which is its bearing; it is turned here so it faces the front
    const e = extent(P, L[1]), low = e.lo[1] + (e.hi[1] - e.lo[1]) * 0.2, lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const t of L[1]) for (let i = 0; i < 9; i += 3) if (P[t * 9 + i + 1] <= low) [0, 2].forEach((a, k) => { const v = P[t * 9 + i + a]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
    const o = D.pivot = [(lo[0] + hi[0]) / 2 + J.x, e.lo[1], (lo[1] + hi[1]) / 2 + J.z], c = [1, 0, -1, 0][J.face], s = [0, 1, 0, -1][J.face];
    for (const l of [L[1], L[2], L[3]]) for (const t of l) for (let i = 0; i < 9; i += 3) for (const [A, x, z] of [[P, o[0], o[2]], [N, 0, 0]]) { const k = t * 9 + i, u = A[k] - x, v = A[k + 2] - z; A[k] = u * c + v * s; A[k + 2] = v * c - u * s; if (A === P) A[k + 1] -= o[1]; }
    D.turret = piece(L[1]);
  }
  D.fly = turn(L[3]);
  if (L[2].length) { const e = extent(P, L[2]), f = D.fly.spin[0]; D.hood = piece(L[2], f ? f.at : [e.lo[0], e.lo[1], e.mid[2]]); }
  if (L[6].length) { const e = extent(P, L[6]), s = e.mid[0] < 0 ? -1 : 1; D.arm = piece(L[6], J.arm === 'up' ? [e.mid[0], e.lo[1], e.mid[2]] : [s > 0 ? e.lo[0] : e.hi[0], e.mid[1], e.mid[2]]); D.side = s; }
  D.lift = piece(L[7]); D.wall = piece(L[8]); joints.set(m, D); return D;
};
function makeCad(r, model) {
  const g = new T.Group(), u = { wheels: [], spin: [], cad: true }, D = dissect(model), only = r.s.p.extra === 'hide', size = cadBox(model).size; dyn.add(g); u.size = size;
  const put = (q, p) => { if (!q) return null; const h = new T.Group(); h.position.set(...q.at); p.add(h); mesh(q.g, cadMat, 0, 0, 0, h); return h; };
  put(D.frame, g); for (const w of D.wheels.spin) u.wheels.push(put(w, g)); put(D.wheels.rest, g);
  if (D.has[4]) { u.rolls = D.intake.spin.map(q => [put(q, g), q.ax, q.ax === 'z' ? -1 : 1]); put(D.intake.rest, g); }
  let top = g; if (D.turret) { top = u.tur = new T.Group(); top.position.set(...D.pivot); g.add(top); put(D.turret, top); u.own1 = true; top.rotation.y = -D.J.face * Math.PI / 2; }
  if (D.fly.spin.length) u.flys = D.fly.spin.map(q => [put(q, top), q.ax]); u.shooter = put(D.fly.rest, top); if (D.hood) u.tilt = put(D.hood, top);
  if (D.arm) { u.drop = put(D.arm, g); u.swing = [D.side, D.J.arm === 'up' ? 0 : 1]; } if (D.lift) { u.lift = put(D.lift, g); u.slide = true; } if (D.wall) { u.wall = put(D.wall, g); u.board = true; }
  if (r.me) marks(g); if (only) u.bare = true;   // only the CAD: the robot still plays the same
  if (!u.drop) if (only) { u.drop = new T.Group(); g.add(u.drop); } else { const f = new T.Group(); f.scale.set(size[0] / 17.5, 1, size[2] / 17.5); g.add(f); addArm(f, u); }
  if (!only) { if (r.s.dual && !D.has[4]) u.intake2 = addRollers(g, -1); if (!r.s.fixed && !D.turret) addTurrets(r, g, u, Math.max(8, r.s.ly - 4.1)); if (r.s.lift && !D.lift) addLift(g, u); }
  u.noSides = D.has[4]; g.userData = u; return g;
}
const clear = mat(0xe8f4ff, { transparent: true, opacity: 0.38, roughness: 0.15, depthWrite: false });
// ---- robot colours ---- every mesh belongs to one part; a part with no colour picked keeps its original look
const PART = { frame: 'Frame', panels: 'Panels and accents', base: 'Dark parts', wheels: 'Wheels', intake: 'Intake', shooter: 'Shooter', arm: 'Flower mech', lift: 'Flower lift', wall: 'Ball blocker' };
const lum = (a, i) => a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
const BOSS_COL = '1a0b2e,3b0764,0d0616,ffc425,7c3aed,3b0764,ffc425,7c3aed,3b0764';   // the Final Boss: dark purple and gold
const STOCK = { turret: '141414' };   // robots that come in one colour: every part a player has not painted
const stock = (base, col) => { const L = (col || '').split(','); return STOCK[base] ? NET.PARTS.map((_, i) => L[i] || STOCK[base]).join(',') : col; };
function paint(g, col, rest) { // returns the parts this robot has, with the colour each one shows now
  const u = g.userData, root = new Map(), list = {}, has = {}, pick = {}, mats = new Map(); NET.PARTS.forEach((k, i) => { const v = (col || '').split(',')[i]; if (v) pick[k] = v; }); u.own = [];
  const put = (k, ...L) => { for (const o of L) if (o) root.set(o, k); }; put('wheels', ...u.wheels || []); put('intake', ...(u.feed || []).map(q => q.h), ...u.ribs || [], u.intake, u.intake2, ...u.sides || [], ...u.spin || [], ...u.side || [], ...(u.rolls || []).map(q => q[0]), ...(u.ends || []).map(e => e.h)); put('shooter', u.tur, u.fly, u.tur2, u.fly2, u.shooter, u.tilt, ...(u.flys || []).map(q => q[0])); put('arm', u.drop); put('lift', u.lift); put('wall', u.wall);
  const walk = (o, k) => { k = root.get(o) || k; if (o.isMesh) (list[k] = list[k] || []).push(o); for (const c of o.children) walk(c, k); }; walk(g, 'body');
  const tint = (o, k) => { const c0 = o.material; if (!has[k]) has[k] = c0.map ? 'b9bdc2' : c0.color.clone().convertLinearToSRGB().getHexString(); if (!pick[k]) return; const id = c0.uuid + k; let m = mats.get(id); if (!m) { m = c0.clone(); m.color.copy(lin(parseInt(pick[k], 16))); m.metalness = Math.min(m.metalness, 0.35); mats.set(id, m); u.own.push(m); } o.material = m; };
  const cad = (o, of) => { // CAD: recolour point by point and keep the light and dark parts of the original
    const a = o.geometry.attributes.color.array, n = a.length / 3, kind = new Array(n), top = {}, sum = {}; for (let i = 0; i < n; i++) { const l = lum(a, i * 3), k = kind[i] = of(a, i * 3, l), q = top[k] = top[k] || new Array(20).fill(0); q[Math.min(19, l * 20 | 0)]++; const t = sum[k] = sum[k] || [0, 0, 0, 0]; for (let j = 0; j < 3; j++) t[j] += a[i * 3 + j]; t[3]++; }
    const ref = {}; for (const k in top) { let s = 0, b = 19; while (b > 0 && (s += top[k][b]) < sum[k][3] * 0.06) b--; ref[k] = Math.max(0.02, (b + 0.5) / 20); if (sum[k][3] < 60) continue; if (!has[k]) has[k] = new T.Color(sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]).convertLinearToSRGB().getHexString(); }
    if (!Object.keys(top).some(k => pick[k])) return; const b = new Float32Array(a), C = {}; for (const k in pick) C[k] = lin(parseInt(pick[k], 16)); for (let i = 0; i < n; i++) { const c = C[kind[i]]; if (!c) continue; const s = clamp(lum(a, i * 3) / ref[kind[i]], 0.3, 1.1); b[i * 3] = c.r * s; b[i * 3 + 1] = c.g * s; b[i * 3 + 2] = c.b * s; }
    const e = new T.BufferGeometry(); for (const k in o.geometry.attributes) if (k !== 'color') e.setAttribute(k, o.geometry.attributes[k]); e.setAttribute('color', new T.BufferAttribute(b, 3)); o.geometry = e; u.own.push(e);
  };
  const body = (a, i, l) => Math.max(a[i], a[i + 1], a[i + 2]) - Math.min(a[i], a[i + 1], a[i + 2]) > 0.12 ? 'panels' : l < 0.12 ? 'base' : 'frame';
  for (const k in list) { const L = list[k], key = L.some(o => o.material.userData.key);
    for (const o of L) { const m = o.material, d = m.userData; if (m === cadMat) cad(o, k === 'body' ? body : () => k); else if (k !== 'body') { if (key ? d.key : m === M.black) tint(o, k); } else if (d.key) tint(o, 'panels'); else if (m === M.alu || d.metal) tint(o, 'frame'); else if (m === M.black || m === M.dark) tint(o, 'base'); } }
  if (rest) { // rods, gears, wires and other small parts that have no colour setting of their own
    const small = new Set([M.alu, M.steel, M.perf, M.gold, M.gb, M.roll, M.pollen, M.soft, M.label, M.wireR, M.wireB, M.wheel, M.black, M.dark, M.rubber]); for (const k in list) for (const o of list[k]) { const c0 = o.material; if (!small.has(c0)) continue; let m = mats.get(c0.uuid); if (!m) { m = c0.clone(); m.color.copy(lin(parseInt(rest, 16))); m.metalness = Math.min(m.metalness, 0.35); mats.set(c0.uuid, m); u.own.push(m); } o.material = m; }
  }
  if (u.drop && !u.drop.visible) delete has.arm; return has;
}
const unpaint = g => { for (const q of (g.userData && g.userData.own) || []) q.dispose(); };
const makeRobot = (r, model, col) => {
  const b = r.s.base, g = b === 'star' ? makeStar(r) : b === 'v1' ? makeV1(r) : b === 'monster' && window.BOT3954 ? makeMonster(r) : b === 'cad' && model ? makeCad(r, model) : makeBot(r), d = BB.BASES[b].p, z = g.userData.size || [d.len, 0, d.wid];
  g.scale.set(r.s.p.len / z[0], 1, r.s.p.wid / z[2]);
  if (r.s.quad && !g.userData.own4 && !g.userData.bare && !g.userData.noSides) g.userData.sides = [-1, 1].map(s => { const q = new T.Group(); q.rotation.y = -s * Math.PI / 2; q.scale.set(z[2] / 17.5, 1, z[0] / 17.5); g.add(q); return addRollers(q, 1); });   // left and right intakes
  if (r.s.block && !g.userData.board) { // ball blocker: clear board in a coloured frame, on two rails
    const W = BB.WALL, w = new T.Group(), k = g.userData.wall = new T.Group(), hw = r.s.hw, c = teamMat(r.a); w.scale.set(1 / g.scale.x, 1, 1 / g.scale.z); w.position.x = (r.s.hl - W.back) / g.scale.x; g.add(w); w.add(k);
    for (const s of [-1, 1]) { box(0.4, W.tall, 0.7, M.alu, -0.45, W.lo + W.tall / 2, s * (hw - 0.4), w); box(0.5, W.tall, 0.7, c, 0, W.tall / 2, s * (hw - 0.35), k); box(W.out + 0.4, 0.6, 0.5, M.alu, -W.out / 2 - 0.2, 1.5, s * (hw - 0.4), k); }
    for (const y of [0.35, W.tall - 0.35]) box(0.5, 0.7, hw * 2 - 1.4, c, 0, y, 0, k); box(0.2, W.tall - 1.4, hw * 2 - 1.4, clear, 0, W.tall / 2, 0, k, false); k.position.y = W.lo;
  }
  if (!r.s.mech && g.userData.drop && !g.userData.swing) g.userData.drop.visible = false; g.userData.has = paint(g, col, col && STOCK[r.s.base]); bake(g); return g;
};
function pose(g, r, dt) { // moving parts of one robot
  const u = g.userData, c = Math.cos(r.h), s = Math.sin(r.h), f = r.vx * c + r.vz * s, l = -r.vx * s + r.vz * c;
  u.wheels.forEach(w => { const x = Math.sign(w.position.x), z = Math.sign(w.position.z); w.rotation.z -= (f + l * x * z * -1 - r.w * z * 12) / 2.05 * dt; });
  if (u.intake) u.intake.rotation.z += r.intake * dt * -16; if (u.intake2) u.intake2.rotation.z += r.intake * dt * 16; if (u.sides) for (const q of u.sides) q.rotation.z += r.intake * dt * -16; if (u.spin) for (const q of u.spin) q.rotation.z += r.intake * dt * -14;
  if (u.feed) { const v = r.intake < 0 ? -1 : r.intake > 0 || r.spin > 0.5 ? 1 : 0; for (const q of u.feed) q.h.rotation.z += q.k * v * 15 * dt; u.run = (((u.run || 0) + v * 24 * dt) % PITCH + PITCH) % PITCH; for (const b of u.ribs) b.position.y = u.run; }   // the transfer runs while collecting or launching, and backwards to spit
  if (u.rolls) for (const [q, ax, k] of u.rolls) q.rotation[ax] += (r.intake || 0) * k * 14 * dt;
  if (u.ends) for (const e of u.ends) { // folded up when the intake is off, and pushed up by a wall
    const reach = e.s * 11.2, over = Math.max(Math.abs(r.x + c * reach), Math.abs(r.z + s * reach)) - BB.HALF, t = r.intake ? 1 - clamp(over / 2.2, 0, 1) * 0.5 : 0; e.d += (t - e.d) * (1 - Math.exp(-9 * dt)); e.h.rotation.z = (1 - e.d) * -2.35; }
  if (u.fly) { if (u.cad && r.s.fixed) u.fly.rotation.z -= r.spin * 45 * dt; else if (u.fly.rotation.x) u.fly.rotation.y += r.spin * 45 * dt; }
  const a = r.arm * r.arm * (3 - 2 * r.arm), w = Math.sin(r.pull * Math.PI) * -0.18; u.drop.visible = r.s.mech || !!u.swing; u.drop.rotation.z = u.swing ? u.swing[0] * (u.swing[1] - a) * 1.55 + w : u.ownArm ? a * -1.85 + w : 1.75 - a * 2.4 + w;
  if (u.side) u.side.forEach((k, i) => { k.rotation.y += r.intake * dt * (i ? 14 : -14); });
  if (u.flys) for (const [q, ax] of u.flys) q.rotation[ax] -= r.spin * 45 * dt;
  if (u.tilt) u.tilt.rotation.z = clamp((r.hood || 1.1) - 1.1, -0.45, 0.45); if (u.slide) u.lift.position.y = (r.lift || 0) * 13.4;
  if (u.board) u.wall.position.set(BB.WALL.out * (r.wall || 0), BB.WALL.up * (r.wall || 0), 0); else if (u.wall) u.wall.position.set(BB.WALL.out * (r.wall || 0), BB.WALL.lo + BB.WALL.up * (r.wall || 0), 0);
  if (u.own1) { if (!r.s.fixed) u.tur.rotation.y = -r.tur; } else if (u.tur) { u.tur.rotation.y = -r.tur; u.hood.rotation.z = r.hood || 1; } if (u.tur2) { u.tur2.rotation.y = -(r.tur2 || 0); u.hood2.rotation.z = r.hood2 || r.hood || 1; u.fly2.rotation.y += r.spin * 45 * dt; } if (u.arm) { u.arm.position.y = 11 + r.lift * 13.4; u.mid.position.y = r.lift * 6.7; u.chute.rotation.z = -0.35 * r.lift; }
}
// where the balls sit inside each robot: forward, sideways, up
const SLOTS = { star: [[-2.4, 0, 3.6], [0.4, -1.6, 3.6], [0.4, 1.6, 3.6], [3.2, 0, 3.6]], turret: [[-4.4, -1.8, 8], [-4.4, 1.8, 8], [-0.6, -1.8, 8], [-0.6, 1.8, 8]], v1: [[-2, 0, 6.04], [0.5, 0, 4.75], [2.85, 0, 3.36], [5.3, 0, 2.26]], monster: [[0, 0, 10.4], [-1.2, 0, 7.6], [0, 0, 4.6], [3, 0, 2.8]], cad: [[-4, -1.8, 6], [-4, 1.8, 6], [0, -1.8, 6], [0, 1.8, 6]] };
{ // the arena never changes, so join its pieces too
  const still = new T.Group(), moving = new Set([dyn, places.people]); for (const o of scene.children.slice()) if (o.isMesh && !o.isInstancedMesh) still.add(o); else if (o.type === 'Group' && !moving.has(o)) { o.userData = o === places.hall ? { beams: beams.map(b => b.g) } : {}; bake(o); } scene.add(still); bake(still);
}
// ---- backgrounds ---- where the field stands. Only the look changes: the field, the robots and the scoring are the same everywhere. Each one is built the first time it is picked
const seeded = (i, k = 0) => { const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return q - Math.floor(q); };
const land = {
  flat: (w, m, y, g, round) => { const o = mesh(round ? new T.CircleGeometry(w, 64) : new T.PlaneGeometry(w, w), m, 0, y, 0, g, false); o.rotation.x = -Math.PI / 2; return o; },
  speckle: (base, n, f, rep) => { const t = tex(512, 512, (g, w) => { g.fillStyle = base; g.fillRect(0, 0, w, w); for (let i = 0; i < n; i++) { g.fillStyle = f(i); g.fillRect(seeded(i, 1) * w, seeded(i, 2) * w, 2 + seeded(i, 3) * 3, 2 + seeded(i, 4) * 3); } }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); return t; },
  sky: (g, stops, more) => { const m = new T.MeshBasicMaterial({ map: tex(2048, 1024, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); for (const [a, k] of stops) q.addColorStop(a, k); c.fillStyle = q; c.fillRect(0, 0, w, h); if (more) more(c, w, h); }), side: T.BackSide, fog: false, depthWrite: false }), o = new T.Mesh(new T.SphereGeometry(1150, 40, 24), m); o.renderOrder = -1; g.add(o); },
  stars: (c, w, h, n) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(255,255,255,${0.35 + seeded(i, 5) * 0.65})`; const s = seeded(i, 6) < 0.08 ? 3 : 1.6; c.fillRect(seeded(i, 7) * w, seeded(i, 8) * h * 0.52, s, s); } },
  plain: (c, o = {}) => new T.MeshBasicMaterial(Object.assign({ color: lin(c) }, o)),
  ring: (n, lo, hi, f) => { for (let i = 0; i < n; i++) { const a = (i + seeded(i, 9) * 0.7) / n * Math.PI * 2, R = Math.max(lo, Math.min(hi, lo + seeded(i, 10) * (hi - lo))), x = Math.cos(a) * R, z = Math.sin(a) * R; if (Math.abs(z) < 120 && Math.abs(x) < 330) continue; f(x, z, i, a); } }   // things standing in a circle around the field, but not in front of the alliance signs
};
const ENVS = {
  arena: { name: 'Championship arena', show: ['floor', 'people', 'stands', 'signs', 'hall'], back: 0x0a0d17, fog: [260, 900], sky: [0xaebcff, 0x3a2f3c, 0.42], sun: [0xfff1dc, 1.5, 0.56, 0.55, -60, 215, 80], side: 0.38, fans: 0x9a9aa8 },
  gym: { name: 'School gym', show: ['people', 'stands', 'signs'], back: 0xd9cfbd, fog: [600, 1600], sky: [0xffffff, 0xc99f68, 0.62], sun: [0xfff6e6, 0.72, 1.3, 0.3, -60, 215, 80], side: 0.08, fans: 0xf0f0f0, make(g) {
    const wood = tex(1024, 1024, (c, w) => { for (let y = 0; y < 32; y++) for (let x = 0; x < 5; x++) { const k = seeded(y * 5 + x) * 26 | 0; c.fillStyle = `rgb(${196 + k},${144 + k},${86 + k * 0.8 | 0})`; c.fillRect(x * w / 4 - (y % 3) * 80, y * 32, w / 4, 31); } }); wood.wrapS = wood.wrapT = T.RepeatWrapping; wood.repeat.set(8, 8);
    land.flat(1000, mat(0xffffff, { map: wood, roughness: 0.5 }), -0.7, g); const line = land.plain(0xf7f3e8), blue = land.plain(0x1f4fa8), wall = mat(0xe9e0cd, { roughness: 0.95 }), pad = mat(0x1f4fa8, { roughness: 0.8 });
    for (const [x, z, w, d] of [[0, 172, 760, 2.5], [0, -172, 760, 2.5], [380, 0, 2.5, 344], [-380, 0, 2.5, 344]]) box(w, 0.1, d, line, x, -0.62, z, g, false);
    for (const s of [-1, 1]) {
      box(940, 270, 4, wall, 0, 134, s * 332, g, false); box(4, 270, 668, wall, s * 440, 134, 0, g, false); box(3, 60, 660, pad, s * 437, 29, 0, g, false); box(936, 5, 1, blue, 0, 190, s * 329, g, false); box(1, 5, 660, blue, s * 437, 190, 0, g, false);
      for (const z of [-175, 175]) { // basketball hoops
        const x = s * 400; box(36, 3, 3, M.dark, s * 420, 128, z, g, false); box(1.5, 42, 66, mat(0xf6f6f6), x, 134, z, g, false); for (const [y, w, h] of [[127, 24, 1.4], [143, 24, 1.4]]) box(0.4, h, w, land.plain(0xd9412c), x - s, y, z, g, false); for (const q of [-12, 12]) box(0.4, 17, 1.4, land.plain(0xd9412c), x - s, 135, z + q, g, false);
        const rim = mesh(new T.TorusGeometry(9, 0.8, 8, 24), land.plain(0xe8591c), x - s * 11, 120, z, g, false); rim.rotation.x = Math.PI / 2; mesh(new T.CylinderGeometry(9, 6, 15, 12, 3, true), new T.MeshBasicMaterial({ color: 0xffffff, wireframe: true }), x - s * 11, 112, z, g, false);
      }
      ['#b3202a', '#1f4fa8', '#e0a021', '#2f7d3c'].forEach((c, i) => { const q = mesh(new T.PlaneGeometry(42, 62), new T.MeshBasicMaterial({ map: tex(128, 192, (k, w, h) => { k.fillStyle = c; k.beginPath(); k.moveTo(0, 0); k.lineTo(w, 0); k.lineTo(w, h * 0.8); k.lineTo(w / 2, h); k.lineTo(0, h * 0.8); k.fill(); k.fillStyle = '#fff'; k.textAlign = 'center'; k.font = '900 54px "Arial Narrow",Arial'; k.fillText('FTC', w / 2, 80); k.font = '900 36px "Arial Narrow",Arial'; k.fillText(String(2023 + i), w / 2, 124); }), transparent: true }), (i < 2 ? -1 : 1) * (i % 2 ? 170 : 235), 215, s * 328, g, false); if (s > 0) q.rotation.y = Math.PI; });
    }
    const top = mesh(new T.PlaneGeometry(900, 680), mat(0xcfc8ba, { roughness: 1 }), 0, 268, 0, g, false); top.rotation.x = Math.PI / 2; for (let i = -3; i <= 3; i++) for (const z of [-200, -70, 70, 200]) { const q = mesh(new T.PlaneGeometry(56, 16), land.plain(0xffffff), i * 118, 266, z, g, false); q.rotation.x = Math.PI / 2; }
  } },
  meadow: { name: 'Flower meadow', show: ['signs'], back: 0xbfe6f7, fog: [420, 1500], sky: [0xd8efff, 0x7fa552, 0.72], sun: [0xfff2d2, 1.05, 1.4, 0.1, -90, 205, 80], side: 0.04, make(g) {
    land.sky(g, [[0, '#3f9be0'], [0.35, '#86c9f2'], [0.5, '#d9f1fb'], [1, '#d9f1fb']], (c, w, h) => { for (let i = 0; i < 26; i++) { const x = seeded(i, 1) * w, y = h * (0.2 + seeded(i, 2) * 0.24), s = 14 + seeded(i, 3) * 26; c.fillStyle = 'rgba(255,255,255,.82)'; for (let k = 0; k < 6; k++) { c.beginPath(); c.ellipse(x + (k - 2.5) * s, y - Math.sin(k / 5 * Math.PI) * s * 0.5, s, s * 0.55, 0, 0, 7); c.fill(); } } });
    land.flat(1200, mat(0xffffff, { map: land.speckle('#6fae45', 9000, i => ['#83c254', '#5c9a38', '#79b84c', '#94cf62'][i % 4], 16), roughness: 1 }), -0.75, g, true); const hill = mat(0x5f9f3f, { roughness: 1 }), hill2 = mat(0x79b553, { roughness: 1 });
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, R = 760 + seeded(i, 1) * 140, o = mesh(new T.SphereGeometry(1, 24, 12), i % 2 ? hill : hill2, Math.cos(a) * R, -20, Math.sin(a) * R, g, false); o.scale.set(230, 80 + seeded(i, 2) * 90, 230); }
    const stem = mat(0x3f8f33), mid = mat(0xf2b01e, { roughness: 0.9 }), pet = [0xffffff, 0xff8fb8, 0xffd23f, 0xb58cff, 0xff6b57].map(c => mat(c, { roughness: 0.8, side: T.DoubleSide })), leaf = new T.SphereGeometry(1, 10, 6), petal = new T.SphereGeometry(1, 12, 8);
    land.ring(38, 265, 480, (x, z, i, a) => { const h = 34 + seeded(i, 3) * 85, s = 9 + seeded(i, 4) * 10, f = new T.Group(); rod([x, -1, z], [x, h, z], s * 0.13, stem, g); for (const k of [-1, 1]) { const l = mesh(leaf, stem, x + k * s * 0.75, h * 0.35 + k * 3, z, g, false); l.scale.set(s * 0.85, s * 0.12, s * 0.35); l.rotation.z = k * 0.5; } f.position.set(x, h, z); f.rotation.set(0, Math.atan2(-x, -z), 0); g.add(f); const t = new T.Group(); t.rotation.x = -0.45; f.add(t); for (let k = 0; k < 9; k++) { const q = k / 9 * Math.PI * 2, p = mesh(petal, pet[i % 5], Math.cos(q) * s, Math.sin(q) * s, 0, t, false); p.scale.set(s * 0.72, s * 0.34, s * 0.12); p.rotation.z = q; } mesh(petal, mid, 0, 0, s * 0.1, t, false).scale.set(s * 0.55, s * 0.55, s * 0.28); });
    const straw = mat(0xe0a83a, { roughness: 0.95 }); for (const [x, z] of [[-350, -330], [350, 330], [330, -350]]) { for (let k = 0; k < 8; k++) { const R = 62 * Math.sqrt(1 - (k / 8.6) ** 2), o = mesh(new T.TorusGeometry(R * 0.8, 13, 10, 28), straw, x, 10 + k * 17, z, g, false); o.rotation.x = Math.PI / 2; } mesh(new T.SphereGeometry(26, 16, 10), straw, x, 132, z, g, false); const d = mesh(new T.SphereGeometry(13, 16, 12), land.plain(0x2a1a08), x - Math.sign(x) * 41, 16, z - Math.sign(z) * 41, g, false); d.scale.y = 1.2; }   // straw beehives
  } },
  beach: { name: 'Sunset beach', show: ['signs'], back: 0xf7a57a, fog: [500, 1500], sky: [0xffd2b0, 0x8a6070, 0.62], sun: [0xffbf85, 1.15, 1.4, 0.1, -150, 150, -110], side: 0.06, make(g) {
    land.sky(g, [[0, '#3a3f86'], [0.25, '#a3568f'], [0.4, '#f2856a'], [0.495, '#ffd08a'], [0.5, '#ffd9a0'], [1, '#ffd9a0']], (c, w, h) => { for (const x of [w * 0.61]) { const q = c.createRadialGradient(x, h * 0.455, 8, x, h * 0.455, 190); q.addColorStop(0, '#fff7d8'); q.addColorStop(0.16, '#fff0b8'); q.addColorStop(0.2, 'rgba(255,214,130,.6)'); q.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h * 0.5); } c.fillStyle = 'rgba(255,190,160,.45)'; for (let i = 0; i < 24; i++) { c.beginPath(); c.ellipse(seeded(i, 1) * w, h * (0.24 + seeded(i, 2) * 0.2), 70 + seeded(i, 3) * 130, 4 + seeded(i, 4) * 6, 0, 0, 7); c.fill(); } });
    land.flat(1200, land.plain(0x2f7f97), -3, g, true); land.flat(462, land.plain(0xf4ede0), -1.6, g, true); land.flat(450, mat(0xffffff, { map: land.speckle('#e8c88e', 8000, i => ['#f0d6a3', '#d9b678', '#e2c084'][i % 3], 10), roughness: 1 }), -0.75, g, true);
    const bark = mat(0x8a5f3a, { roughness: 1 }), palm = mat(0x3f8a3e, { roughness: 0.9, side: T.DoubleSide }), nut = mat(0x5a3a1e);
    land.ring(20, 280, 410, (x, z, i, a) => { const h = 85 + seeded(i, 3) * 55, lx = Math.cos(a + 1.3) * 16, lz = Math.sin(a + 1.3) * 16; let p = [x, -1, z]; for (let k = 1; k <= 5; k++) { const t = k / 5, q = [x + lx * t * t, h * t, z + lz * t * t]; rod(p, q, 3.8 - k * 0.35, bark, g); p = q; } for (let k = 0; k < 8; k++) { const f = new T.Group(); f.position.set(...p); f.rotation.y = k / 8 * Math.PI * 2 + i; g.add(f); let at = [0, 0]; for (let n = 0; n < 4; n++) { const u = 0.35 - n * 0.42, L = 14, o = mesh(new T.PlaneGeometry(L + 1.5, 11 - n * 2.4), palm, at[0] + Math.cos(u) * L / 2, at[1] + Math.sin(u) * L / 2, 0, f, false); o.rotation.set(-Math.PI / 2, 0, 0); o.rotation.order = 'ZXY'; o.rotation.z = u; at = [at[0] + Math.cos(u) * L, at[1] + Math.sin(u) * L]; } } for (const k of [0, 2, 4]) mesh(new T.SphereGeometry(3, 8, 6), nut, p[0] + Math.cos(k) * 4, p[1] - 4, p[2] + Math.sin(k) * 4, g, false); });
    [[-230, 250, 0xe2463c], [215, 262, 0x2f7fd1], [-190, -262, 0xf2b01e], [240, -245, 0x3aa66a]].forEach(([x, z, c], i) => { rod([x, -1, z], [x, 52, z], 0.9, M.alu, g); for (let k = 0; k < 8; k++) mesh(new T.ConeGeometry(36, 14, 2, 1, true, k * Math.PI / 4, Math.PI / 4), mat(k % 2 ? 0xffffff : c, { side: T.DoubleSide, roughness: 0.9 }), x, 50, z, g, false); box(26, 1, 60, mat(c), x + 32, -0.2, z, g, false); });
  } },
  city: { name: 'City rooftop at night', show: ['signs'], back: 0x151a38, fog: [500, 1500], sky: [0x9fb0ff, 0x3a3048, 0.55], sun: [0xf2efff, 1.05, 0.75, 0.6, -60, 215, 80], side: 0.42, make(g) {
    land.sky(g, [[0, '#04061a'], [0.3, '#0d1236'], [0.46, '#2c2a5e'], [0.5, '#5a3f74'], [1, '#1a1530']], (c, w, h) => { land.stars(c, w, h, 700); c.fillStyle = '#f4f0dc'; c.beginPath(); c.arc(w * 0.2, h * 0.27, 30, 0, 7); c.fill(); c.fillStyle = 'rgba(190,184,160,.55)'; for (const [x, y, q] of [[-9, -6, 7], [8, 5, 9], [2, -15, 4]]) { c.beginPath(); c.arc(w * 0.2 + x, h * 0.27 + y, q, 0, 7); c.fill(); } });
    land.flat(640, mat(0xffffff, { map: land.speckle('#4a4c58', 9000, i => ['#565866', '#40424d', '#4f515e'][i % 3], 7), roughness: 1 }), -0.75, g); const edge = mat(0x6d6a78, { roughness: 0.9 }), bulb = land.plain(0xffd88a);
    for (const s of [-1, 1]) { box(648, 16, 8, edge, 0, 6, s * 320, g, false); box(8, 16, 640, edge, s * 320, 6, 0, g, false); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), q = Math.sin(a), at = (u, w) => [u * c - w * q, u * q + w * c]; for (let j = -3; j <= 3; j += 2) { const p = at(j * 104, 314); rod([p[0], 8, p[1]], [p[0], 62, p[1]], 1, M.dark, g); if (j < 3) for (let n = 0; n <= 12; n++) { const t = n / 12, b = at((j + t * 2) * 104, 314); mesh(new T.SphereGeometry(1.9, 8, 6), bulb, b[0], 61 - Math.sin(t * Math.PI) * 15, b[1], g, false); } } }
    const looks = [0, 1, 2, 3].map(n => land.plain(0xffffff, { map: tex(256, 512, (c, w, h) => { c.fillStyle = ['#1b1f3d', '#23213f', '#161b33', '#2a2440'][n]; c.fillRect(0, 0, w, h); for (let y = 0; y < 26; y++) for (let x = 0; x < 10; x++) { const u = seeded(y * 10 + x, n + 1); c.fillStyle = u < 0.42 ? ['#ffd98a', '#ffe9b8', '#a9cdff', '#ffc46b'][u * 97 % 4 | 0] : '#10142a'; c.fillRect(x * 25 + 7, y * 19.6 + 5, 14, 11); } }) })), roof = land.plain(0x1a1c33);
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2 + seeded(i, 1) * 0.08, R = i % 2 ? 480 + seeded(i, 2) * 110 : 680 + seeded(i, 2) * 200, w = 55 + seeded(i, 3) * 55, top = (i % 2 ? 10 : 60) + seeded(i, 4) * 190, h = top + 260, x = Math.cos(a) * R, z = Math.sin(a) * R, o = mesh(new T.BoxGeometry(w, h, w), looks[i % 4], x, top - h / 2, z, g, false); o.rotation.y = -a; const q = box(w * 1.01, 2, w * 1.01, roof, x, top + 0.8, z, g, false); q.rotation.y = -a; if (i % 5 === 0) { rod([x, top, z], [x, top + 45, z], 1, M.dark, g); mesh(new T.SphereGeometry(2.6, 8, 6), land.plain(0xff4a4a), x, top + 46, z, g, false); } }
    const tank = mat(0x7a5236, { roughness: 1 }); for (const [x, z] of [[-268, -268], [268, 268]]) { for (const p of [-1, 1]) for (const q of [-1, 1]) rod([x + p * 17, 0, z + q * 17], [x + p * 14, 44, z + q * 14], 1.6, M.dark, g); mesh(new T.CylinderGeometry(24, 25, 46, 20), tank, x, 67, z, g, false); mesh(new T.ConeGeometry(27, 17, 20), M.dark, x, 98, z, g, false); }   // water towers
    for (const [x, z] of [[250, -262], [205, -270], [-250, 262]]) { box(34, 24, 26, mat(0x8b8f9c), x, 11, z, g, false); mesh(new T.CylinderGeometry(9, 9, 2, 16), M.black, x, 24, z, g, false); }
  } },
  moon: { name: 'The Moon', show: ['signs'], suits: true, back: 0x000004, fog: [900, 2200], sky: [0xaab4d8, 0x55555c, 0.36], sun: [0xffffff, 1.45, 1.4, 0.05, -130, 180, 80], side: 0.1, make(g) {
    land.sky(g, [[0, '#000004'], [1, '#03030a']], (c, w, h) => land.stars(c, w, h, 1500)); land.flat(1200, mat(0xffffff, { map: land.speckle('#8d8d92', 9000, i => ['#99999e', '#7f7f85', '#a3a3a8', '#86868c'][i % 4], 12), roughness: 1 }), -0.75, g, true);
    const dust = mat(0x97979c, { roughness: 1 }), dark = mat(0x6c6c72, { roughness: 1 }); land.ring(24, 290, 760, (x, z, i) => { const R = 16 + seeded(i, 3) * 48, o = mesh(new T.TorusGeometry(R, R * 0.2, 8, 30), dust, x, -1, z, g, false); o.rotation.x = Math.PI / 2; o.scale.z = 0.55; const d = mesh(new T.CircleGeometry(R * 0.92, 28), dark, x, -0.5, z, g, false); d.rotation.x = -Math.PI / 2; });
    land.ring(44, 262, 560, (x, z, i) => { const s = 3 + seeded(i, 5) * 11, o = mesh(new T.DodecahedronGeometry(s), i % 3 ? dust : dark, x + 14, s * 0.3, z - 11, g, false); o.rotation.set(i, i * 2, i * 3); o.scale.y = 0.7; }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.2, o = mesh(new T.SphereGeometry(1, 20, 10), dust, Math.cos(a) * 960, -30, Math.sin(a) * 960, g, false); o.scale.set(240, 70 + seeded(i, 6) * 90, 190); }
    const earth = tex(1024, 512, (c, w, h) => { c.fillStyle = '#1f5fb8'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) for (let k = 0; k < 9; k++) { c.fillStyle = i % 3 ? '#3f8f4a' : '#b79a5a'; c.beginPath(); c.ellipse(seeded(i, 1) * w + (seeded(k, i) - 0.5) * 130, h * (0.2 + seeded(i, 2) * 0.6) + (seeded(k, i + 40) - 0.5) * 90, 18 + seeded(k, 3) * 30, 12 + seeded(k, 4) * 22, k, 0, 7); c.fill(); } c.fillStyle = 'rgba(255,255,255,.72)'; for (let i = 0; i < 46; i++) { c.beginPath(); c.ellipse(seeded(i, 7) * w, seeded(i, 8) * h, 34 + seeded(i, 9) * 60, 5 + seeded(i, 10) * 8, 0.15, 0, 7); c.fill(); } c.fillRect(0, 0, w, 26); c.fillRect(0, h - 26, w, 26); });
    for (const [x, y, z, R] of [[190, 205, -830, 85]]) { mesh(new T.SphereGeometry(R, 40, 26), new T.MeshBasicMaterial({ map: earth, fog: false }), x, y, z, g, false).rotation.set(0.3, 2, 0.2); }
    const foil = shiny(mat(0xd9a63a, { metalness: 0.7, roughness: 0.35 }), 0.9); { const L = new T.Group(); L.position.set(-330, 0, -310); g.add(L); mesh(new T.CylinderGeometry(34, 34, 26, 8), foil, 0, 40, 0, L, false); mesh(new T.CylinderGeometry(17, 26, 30, 8), M.alu, 0, 68, 0, L, false); mesh(new T.ConeGeometry(13, 18, 16, 1, true), M.dark, 0, 22, 0, L, false); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, c = Math.cos(a), q = Math.sin(a); rod([c * 30, 44, q * 30], [c * 58, 2, q * 58], 1.6, M.alu, L); rod([c * 30, 30, q * 30], [c * 58, 2, q * 58], 1.1, M.alu, L); mesh(new T.CylinderGeometry(8, 8, 2, 14), foil, c * 58, 1, q * 58, L, false); } }   // a lander
  } },
  plain: { name: 'Plain and simple', show: ['signs'], back: 0xe4dfd3, fog: [500, 1300], sky: [0xffffff, 0xb8b2a6, 0.72], sun: [0xffffff, 0.75, 1.4, 0.2, -60, 215, 80], side: 0.05, make(g) { land.flat(1500, land.plain(0xcfc9bb), -0.75, g, true); } }
};
const setEnv = k => {
  const E = ENVS[k] || ENVS.arena; if (setEnv.now === E) return; setEnv.now = E; if (E.make && !E.g) { E.g = new T.Group(); E.make(E.g); const sky = E.g.children.filter(o => o.renderOrder < 0); for (const o of sky) E.g.remove(o); E.g.userData = {}; bake(E.g); E.g.add(...sky); scene.add(E.g); }
  for (const n in places) places[n].visible = E.show.includes(n); for (const n in ENVS) if (ENVS[n].g) ENVS[n].g.visible = ENVS[n] === E;
  const [a, b, c] = E.sky, [d, e, ang, soft, x, y, z] = E.sun; hemi.color.setHex(a); hemi.groundColor.setHex(b); hemi.intensity = c; sun.color.setHex(d); sun.intensity = e; sun.angle = ang; sun.penumbra = soft; sun.position.set(x, y, z); sun.shadow.focus = Math.min(1, 0.56 / ang); for (const l of sides) l.intensity = E.side;
  scene.background = new T.Color(E.back); scene.fog.color.setHex(E.back).convertSRGBToLinear(); [scene.fog.near, scene.fog.far] = E.fog; for (const m of fans) m.color.copy(lin(E.fans || 0xffffff));
  if (E.suits && !setEnv.suits) setEnv.suits = [...crew.red, ...crew.blue, ...refs].map(p => { const o = new T.Mesh(new T.SphereGeometry(1.02, 20, 14), new T.MeshStandardMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.1, envMap: ENV, depthWrite: false })); o.position.y = 4.65; p.add(o); return o; }); if (setEnv.suits) for (const o of setEnv.suits) o.visible = !!E.suits;   // no air up there
};
function makeHive(h) {
  const g = new T.Group(), c = mat(COL[h.a], { roughness: 0.45 }), net = mat(0xffffff, { transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false }); g.position.set(h.x, PIVOT_Y, 0); dyn.add(g);
  const pos = []; for (const { o, u, v } of PAN) { const P = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => o.map((q, i) => q + u[i] * a + v[i] * b)); for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...P[i]); }
  const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.computeVertexNormals(); mesh(bg, net, 0, 0, 0, g, false);
  const K = [[-10, CELL.lo], [10, CELL.lo], [10, CELL.eave], [0, CELL.top], [-10, CELL.eave]];
  const tag = tex(512, 128, (x, w, H) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, H); for (let i = 0; i < 4; i++) { x.fillStyle = '#111'; x.fillRect(i * 126 + 14, 14, 100, 100); x.fillStyle = '#fff'; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) if ((a * 7 + b * 13 + i * 5 + a * b) % 3 === 0) x.fillRect(i * 126 + 26.5 + a * 12.5, 26.5 + b * 12.5, 12.5, 12.5); } });
  for (const s of [-1, 1]) {
    for (const a of [CELL.in, CELL.out]) K.forEach((p, i) => { const q = K[(i + 1) % 5]; rod([p[0], p[1], s * a], [q[0], q[1], s * a], a === CELL.out ? 0.62 : 0.4, c, g); });
    for (const p of K) rod([p[0], p[1], s * CELL.in], [p[0], p[1], s * CELL.out], 0.36, c, g);
    rod([0, 0, 0], [0, CELL.lo - 0.4, s * CELL.out], 0.55, M.alu, g);
    const t = mesh(new T.PlaneGeometry(15, 3.75), mat(0xffffff, { map: tag, side: T.DoubleSide }), 0, CELL.lo - 0.25, s * 16, g, false); t.rotation.x = Math.PI / 2;
  }
  const pv = mesh(new T.CylinderGeometry(1.5, 1.5, 3, 16), M.black, 0, 0, 0, g); pv.rotation.z = Math.PI / 2; bake(g); return g;
}
function load(o) {
  sim = new Sim(o); if (o.cast) for (const r of sim.robots) r.boss = r.o.boss; document.body.classList.toggle('backshot', !!sim.me.s.fixed && sim.me.s.face < 0); pickTeams(); while (dyn.children.length) { unpaint(dyn.children[0]); dyn.remove(dyn.children[0]); } ballG = [];
  calls = []; $('call').hidden = $('pin').hidden = true;
  hiveG = sim.hives.map(makeHive); botG = sim.robots.map(r => makeRobot(r, r.me ? o.model : null, r.boss ? BOSS_COL : o.cast && !r.o.hum ? '' : r.me || r.hum ? stock(r.s.base, sim.o.seats ? r.o.col : r.me && o.col) : '')); view.first = true;
}
const view = { mode: 'driver', first: true, look: new T.Vector3(), t: 0 };
const qd = new T.Quaternion(), ax = new T.Vector3();
// The overhead camera: how high it has to be, and how far the picture has to slide, so the whole field shows in the part of the screen nothing covers
let fitAt = 0, fitNow = null;
const topFit = () => {
  const t = performance.now(), w = innerWidth, h = innerHeight; if (fitNow && fitNow.w === w && fitNow.h === h && t - fitAt < 500) return fitNow; fitAt = t;   // looks at the page twice a second at most
  const box = e => { const q = e && e.getBoundingClientRect(); return q && q.width && q.height ? q : null; }, tall = w < h, bar = box($('bar')), tools = box($('tools')), deck = box($('deck')), act = touch ? box(document.querySelector('.act')) : null; let up = 0, down = 0;
  const cover = q => { if (q) { if (q.top + q.bottom < h) up = Math.max(up, q.bottom); else down = Math.max(down, h - q.top); } };
  const extra = [box($('cams')), box($('rbar'))]; cover(bar); if (tall) { cover(tools); cover(deck); cover(act); extra.forEach(cover); }   // on a tall screen everything is above or below the field
  const left = !tall && !touch && deck ? deck.right : 0, fit = () => { const room = Math.max(h * 0.3, h - up - down - 16), tight = left > 0 && w - 2 * Math.max(left, 330) < room, side = Math.min(room, w - (tight ? left : 0) - 12); return { tight, side, right: (w + (tight ? left : 0) + side) / 2 }; };
  let q = fit(); if (!tall && tools && tools.left < q.right) { cover(tools); q = fit(); }   // the buttons would sit on a corner of the field
  if (!tall && extra.some(e => e && e.left < q.right)) { extra.forEach(cover); q = fit(); }
  return fitNow = { w, h, tight: q.tight || tall, ox: q.tight ? -Math.round(left / 2) : 0, oy: Math.round((down - up) / 2), y: 12 + 77 / (Math.tan(26 * Math.PI / 180) * q.side / h) };   // tight: no room for the controls list
};
function draw(dt) {
  drawPreview(dt); const ahead = !dt ? 0 : mp.on ? mp.host ? mp.acc : 0 : acc;   // the part of a physics step this frame is already past
  sim.hives.forEach((h, i) => { hiveG[i].rotation.x = -h.th; });
  sim.robots.forEach((r, i) => {
    const g = botG[i], X = r.x + r.vx * ahead, Z = r.z + r.vz * ahead, H = r.h + (r.w || 0) * ahead; g.position.set(X, 0, Z); g.rotation.y = -H; pose(g, r, dt);
    const c = Math.cos(H), s = Math.sin(H), slot = SLOTS[r.s.base]; if (g.userData.feed) ride(g, r, X, Z, H, dt); else r.held.forEach((b, k) => { if ((b.deep = k >= 24)) return; let [a, d, y] = slot[k % slot.length]; y += 2.9 * Math.floor(k / slot.length); a *= g.scale.x; d *= g.scale.z; b.x = X + a * c - d * s; b.z = Z + a * s + d * c; b.y = y; });
  });
  for (const k in ballSet) ballSet[k].count = 0;
  for (const b of sim.balls) {
    if (b.st === 'gone' || b.st === 'held' && b.deep) continue; let m = ballG[b.id]; if (!m) { m = ballG[b.id] = new T.Object3D(); m.rotation.set(b.id, b.id * 2, 0); }
    m.position.set(b.x, b.y, b.z);
    if (b.st !== 'held') b.ride = null; if (b.st === 'free') { m.position.x += b.vx * ahead; m.position.z += b.vz * ahead; const v = Math.hypot(b.vx, b.vz); if (v > 0.5) { ax.set(b.vz / v, 0, -b.vx / v); m.quaternion.premultiply(qd.setFromAxisAngle(ax, v / b.r * dt)); } }
    if (b.st !== 'out' && !(b.st === 'held' && b.deep)) { const g = ballSet[b.col]; if (g.count < BALLS) { m.updateMatrix(); m.matrix.toArray(g.instanceMatrix.array, g.count++ * 16); } }
  }
  for (const k in ballSet) { const g = ballSet[k]; g.instanceMatrix.updateRange.count = g.count * 16; g.instanceMatrix.needsUpdate = true; }
  const P = view.p || (view.p = new T.Vector3()), L = view.l || (view.l = new T.Vector3()), seen = view.sat && /^r\d$/.test(view.mode) && sim.robots.find(r => seatOf(r) === +view.mode[1]), side = view.sat ? view.mode === 'blue' || seen && seen.a === 'blue' ? 'blue' : 'red' : sim.o.alliance, r = seen || sim.me, sd = sideOf(side), narrow = cam.aspect < 1;
  let fov = 50, k = 6;
  if (!playing) { view.t += dt * (reduce ? 0 : 0.09); const R = 205; P.set(Math.cos(view.t + 0.9) * R, 92, Math.sin(view.t + 0.9) * R); L.set(0, 22, 0); k = 99; fov = 46; }
  else if (view.mode === 'driver' || view.mode === 'red' || view.mode === 'blue') { P.set(sd * (narrow ? 215 : 132), narrow ? 150 : 80, 0); L.set(sd * 6, 14, 0); fov = cfg.dfov + (narrow ? 8 : 0); }   // a phone held upright needs a little more
  else if (view.mode === 'crowd') { P.set(0, 52, 238); L.set(0, 23, 0); fov = clamp(Math.atan(0.4 / cam.aspect) * 360 / Math.PI, 34, 76); }   // a seat in the third row, over the heads in front
  else if (view.mode === 'top') { P.set(sd * 6, topFit().y, 0); L.set(0, 0, 0); fov = 52; }
  else if (view.mode === 'free') { free.step(); P.copy(free.p); L.copy(free.dir()).multiplyScalar(60).add(P); fov = narrow ? 68 : 55; view.first = true; }
  else { const q = rear(r), hx = Math.cos(r.h) * q, hz = Math.sin(r.h) * q; P.set(r.x - hx * 46, 40, r.z - hz * 46); const far = 34 - Math.max(0, 62 - cfg.fov) * 1.5; /* zoomed in: look lower, so the robot stays above the scorebug */ L.set(r.x + hx * far, 17 - (34 - far) * 0.3, r.z + hz * far); fov = cfg.fov; k = 14; }
  const e = view.first ? 1 : 1 - Math.exp(-k * dt); cam.position.lerp(P, e); view.look.lerp(L, e); view.first = false; cam.lookAt(view.look);
  { const w = innerWidth, h = innerHeight, o = playing && !$('hud').hidden ? (innerWidth > 820 && innerHeight > 520 ? Math.round($('bar').offsetHeight * 0.42) : touch && narrow ? Math.round(clamp(246 - h * 0.31, 0, h * 0.1)) : 0) : 0;   // slide the field out from behind the scorebug, or up above the buttons on a phone
    const top = playing && view.mode === 'top' && topFit(), ox = top ? top.ox : 0, oy = top ? top.oy : o; document.body.classList.toggle('tightTop', !!top && top.tight);
    if (view.off !== ox + ':' + oy + ':' + w + ':' + h) { view.off = ox + ':' + oy + ':' + w + ':' + h; if (ox || oy) cam.setViewOffset(w, h, ox, oy, w, h); else cam.clearViewOffset(); } }
  if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  const close = p => playing && Math.hypot(p.position.x - cam.position.x, p.position.z - cam.position.z) < 48;   // the bot camera can back into someone standing by the wall
  const away = view.mode === 'free' && Math.hypot(cam.position.x - sd * 132, cam.position.y - 80, cam.position.z) > 25;   // the free camera starts right behind your own drivers
  for (const a of ['red', 'blue']) for (const p of crew[a]) p.visible = !(playing && a === side && view.mode !== 'top' && view.mode !== 'crowd' && !away) && !close(p);
  for (const p of refs) p.visible = !close(p);
  drawLine();
  view.sway = (view.sway || 0) + (reduce ? 0 : dt); for (const { g, s, i } of beams) { g.rotation.x = s * (0.32 + 0.14 * Math.sin(view.sway * 0.35 + i * 1.3)); g.rotation.z = 0.2 * Math.sin(view.sway * 0.27 + i * 2.1); }   // slow moving stage lights
  gl.shadowMap.needsUpdate = ++speed.tick % 2 === 0 || dt === 0; gl.render(scene, cam);   // shadows are drawn on every other picture: nobody can tell, and it is much less work
}
// ---- shot line ---- dots along the path of your next ball: green when it would go in, white when it would miss
const lines = [0, 1].map(() => { const dots = new T.InstancedMesh(new T.SphereGeometry(0.42, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false }), 90), end = new T.Mesh(new T.TorusGeometry(2.4, 0.32, 8, 28), dots.material); dots.frustumCulled = false; dots.visible = end.visible = false; scene.add(dots, end); return { dots, end }; });   // a dual turret robot has two
const dotAt = new T.Matrix4(), GOOD = lin(0x3dff7a), MISS = lin(0xffffff);
function drawLine() {
  const r = sim.me, on = playing && !ended && cfg.line !== 'off' && !watching && !(mp.on && mp.watch) && !r.ai && sim.live() && !sim.selfRun(r) && r.held.length;
  lines.forEach(({ dots, end }, t) => {
    const q = on && (!t || r.s.two) ? sim.shotLine(r, t) : null; dots.visible = end.visible = !!q; if (!q) return;
    const n = Math.min(90, q.pts.length - 1); for (let i = 0; i < n; i++) dots.setMatrixAt(i, dotAt.makeTranslation(...q.pts[i])); dots.count = n; dots.instanceMatrix.needsUpdate = true; dots.material.color.copy(q.hit ? GOOD : MISS);
    const e = q.pts[q.pts.length - 1]; end.position.set(...e); if (e[1] < 3) { end.position.y = 0.4; end.rotation.set(Math.PI / 2, 0, 0); } else end.lookAt(cam.position);
  });
}
const fit = () => { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', fit); fit();
const mp = { on: false, host: false, code: '', off: [], room: null, busy: false, delay: 110, later: [] };   // online play, filled in at the end of this file
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- sound ----
let ac, mute = false;
const tone = (f, d, v = 0.15, type = 'square', to) => { if (!ac || mute || !playing) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); };
let lastB = 0;
// Match sounds from Table 9-1 of the competition manual, each built here from its description. Every one is (context, output, start time) so it can be rendered and checked.
const part = (c, out, t, d, { f, type = 'sine', v = 0.2, a = 0.01, r = 0.05, to, cut, vib }) => { // one voice: attack a, hold, release r; r = d gives a struck, ringing sound
  const o = c.createOscillator(), g = c.createGain(), e = t + d; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.linearRampToValueAtTime(to, e);
  if (vib) { const l = c.createOscillator(), k = c.createGain(); l.frequency.value = vib; k.gain.value = f * 0.008; l.connect(k).connect(o.frequency); l.start(t); l.stop(e); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (r < d) g.gain.setValueAtTime(v, e - r); g.gain.exponentialRampToValueAtTime(0.0001, e);
  if (cut) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q).connect(g); } else o.connect(g); g.connect(out); o.start(t); o.stop(e + 0.02);
};
const hiss = (c, out, t, d, v, freq) => { const n = Math.ceil(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = freq; q.Q.value = 0.8; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.08); g.gain.setValueAtTime(v, t + d - 0.12); g.gain.linearRampToValueAtTime(0.0001, t + d); s.connect(q).connect(g).connect(out); s.start(t); };
const buzz = (c, out, t, d) => { for (const [f, type, v] of [[147, 'sawtooth', 0.13], [149, 'square', 0.09], [294, 'sawtooth', 0.06]]) part(c, out, t, d, { f, type, v, cut: 2200 }); };
const fanfare = (c, out, t, tune, chord) => { for (const [at, d, f] of tune) for (const [k, v] of [[1, 0.12], [1.004, 0.09], [0.5, 0.06]]) part(c, out, t + at, d, { f: f * k, type: 'sawtooth', v, a: 0.02, r: d > 1 ? 0.5 : 0.05, cut: 2800, vib: d > 1 ? 5.5 : 0 }); for (const f of chord) part(c, out, t + 1.03, 1.3, { f, type: 'triangle', v: 0.07, a: 0.03, r: 0.5 }); };
const CUES = {
  charge: (c, out, t) => { for (const [at, d, f] of [[0, 0.13, 392], [0.15, 0.13, 523.25], [0.3, 0.13, 659.25], [0.45, 0.3, 784], [0.79, 0.15, 659.25], [0.96, 0.85, 784]]) for (const [k, v] of [[1, 0.13], [1.004, 0.1], [2, 0.03]]) part(c, out, t + at, d, { f: f * k, type: 'sawtooth', v, a: 0.02, cut: 2600, vib: d > 0.5 ? 5.5 : 0 }); },
  buzzer3: (c, out, t) => { for (let i = 0; i < 3; i++) buzz(c, out, t + i * 0.5, 0.34); },
  bells3: (c, out, t) => { for (let i = 0; i < 3; i++) for (const [k, v, d] of [[1, 0.16, 1.5], [2.01, 0.1, 1.1], [2.76, 0.08, 0.8], [5.4, 0.04, 0.35]]) part(c, out, t + i * 0.42, d, { f: 830 * k, v, a: 0.003, r: d }); },
  chime: (c, out, t) => { // wind chimes: a hand brushed along hanging metal tubes, then a few late strikes. Tubes ring at uneven overtones
    const tubes = [1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637], hits = [[0, 7], [0.07, 6], [0.15, 5], [0.22, 4], [0.31, 3], [0.38, 2], [0.47, 1], [0.58, 0], [0.86, 4], [1.02, 6], [1.3, 2], [1.42, 5], [1.85, 7], [2.1, 3]];
    hits.forEach(([at, n], i) => { const loud = i < 8 ? 1 : 0.62; for (const [k, v, d] of [[1, 0.075, 2.4], [2.76, 0.03, 1.3], [5.4, 0.012, 0.6]]) part(c, out, t + at, d, { f: tubes[n] * k, v: v * loud, a: 0.003, r: d }); });
  },
  winred: (c, out, t) => fanfare(c, out, t, [[0, 0.14, 392], [0.17, 0.14, 392], [0.34, 0.14, 523.25], [0.51, 0.3, 659.25], [0.85, 0.15, 523.25], [1.03, 1.3, 784]], [261.6, 329.6, 392]),   // climbs, brassy
  winblue: (c, out, t) => fanfare(c, out, t, [[0, 0.3, 587.33], [0.34, 0.14, 440], [0.51, 0.14, 493.88], [0.68, 0.14, 587.33], [0.85, 0.15, 659.25], [1.03, 1.3, 739.99]], [293.7, 370, 440]),   // starts high, dips and comes back
  train: (c, out, t) => { for (const [at, d] of [[0, 0.55], [0.72, 1.35]]) { for (const f of [311, 370, 466, 554, 622]) { part(c, out, t + at, d, { f: f * 0.97, to: f, type: 'triangle', v: 0.09, a: 0.07, r: 0.14, vib: 5 }); part(c, out, t + at, d, { f: f * 0.97, to: f, type: 'sawtooth', v: 0.022, a: 0.07, r: 0.14, cut: 1800 }); } hiss(c, out, t + at, d, 0.07, 1500); } },
  buzzerEnd: (c, out, t) => buzz(c, out, t, 3),
  foghorn: (c, out, t) => { for (const [f, v] of [[87, 0.26], [87.7, 0.2], [174, 0.1]]) part(c, out, t, 2, { f, type: 'sawtooth', v, a: 0.12, r: 0.35, cut: 520 }); }
};
let bus = null; const talk = window.speechSynthesis;
const hush = () => { if (bus) { bus.gain.value = 0; bus.disconnect(); bus = null; } try { if (talk) talk.cancel(); } catch (e) {} };   // cut off whatever is still sounding
const cue = n => { if (!ac || mute) return; if (!bus) { bus = ac.createGain(); bus.connect(ac.destination); } CUES[n](ac, bus, ac.currentTime + 0.02); };
const speak = (t, beep) => { if (mute) return; if (talk && window.SpeechSynthesisUtterance && talk.getVoices().length) try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = 1.1; talk.speak(u); return; } catch (e) {} if (beep) tone(660, 0.18, 0.12); };   // no voice on this device: the countdown beeps instead
if (talk) try { talk.getVoices(); } catch (e) {}
const sfx = { start: () => { if (sim.o.mode === 'match') cue('charge'); else { tone(440, 0.25, 0.12); setTimeout(() => tone(660, 0.6, 0.12), 230); } }, shot: () => tone(210, 0.13, 0.11, 'triangle', 70), block: () => tone(180, 0.12, 0.12, 'square', 120), grab: () => tone(520, 0.06, 0.05, 'triangle', 760), flower: () => tone(700, 0.2, 0.1, 'sine', 1050),
  tip: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 0.09, 'triangle'), i * 80)), bump: e => { const n = performance.now(); if (n - lastB > 45) { lastB = n; tone(150 + Math.random() * 90, 0.05, Math.min(0.05, e.v / 4000), 'triangle'); } }, crash: () => tone(75, 0.14, 0.12, 'sawtooth', 45),
  autoEnd: () => cue('buzzer3'), count: e => speak(e.n > 3 ? 'Drivers, pick up your controllers' : String(e.n), e.n <= 3), teleop: () => cue('bells3'), endgame: () => cue('chime'), twenty: () => cue('train'), end: () => cue('buzzerEnd'), foul: () => { for (let i = 0; i < 7; i++) setTimeout(() => tone(i % 2 ? 2350 : 2050, 0.06, 0.07, 'square'), i * 50); setTimeout(() => tone(240, 0.5, 0.1, 'square', 160), 380); } };   // a referee's whistle

// ---- input ----
const keys = new Set(), sticks = { sl: [0, 0], sr: [0, 0] }; let intakeOn = true, wallUp = false;
const flipWall = () => { if (watching || mp.on && mp.watch) return; if (!sim.me.s.block) { toast('This robot has no ball blocker. Add one under Adjust this robot'); return; } wallUp = !wallUp; toast('Ball blocker ' + (wallUp ? 'up' : 'down')); };
const GAME = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
addEventListener('keydown', e => {
  if (chatOver()) { if (e.code === 'Escape') closeChat(); return; }
  if (e.code === 'Escape' && !$('board').hidden) { mp.board(false); return; }
  if (e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !planning && !mp.code && (playing || !$('end').hidden)) { restart(); return; }
  if (!playing) return; if (GAME.includes(e.code) && !(rep.on && e.target.type === 'range')) e.preventDefault(); if (rep.on && !pauseOpen && !ended && rep.key(e)) return; if (e.repeat) return; keys.add(e.code);
  if (view.sat && /^Digit[1-9]$/.test(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey) { const c = seatCams()[+e.code[5] - 1]; if (c) setCam(c[0]); } if (e.code === 'KeyC') nextCam(); if (e.code === 'KeyZ' && !e.metaKey && !e.ctrlKey) free.swap(); if (e.code === 'KeyL' && !e.metaKey && !e.ctrlKey) flipLine(); if (e.code === 'KeyV' && !e.metaKey && !e.ctrlKey && !view.sat) turnCam(); if (e.code === 'KeyT' && !rep.on) flipIntake(); if (e.code === 'KeyB' && !e.metaKey && !e.ctrlKey) flipWall(); if (e.code === 'KeyM') setMute(); if (e.code === 'KeyP' || e.code === 'Escape') setPause(!pauseOpen);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('keydown', e => { if (e.code === 'Enter' && playing && !pauseOpen && !e.repeat && !e.defaultPrevented && (e.target === document.body || e.target.id === 'view') && CHAT.type()) e.preventDefault(); });   // Enter: write in the chat addEventListener('blur', () => { keys.clear(); if (playing && sim.live() && !mp.on) setPause(true); });
for (const id of ['sl', 'sr']) { const el = $(id), k = el.firstElementChild; const mv = e => { const b = el.getBoundingClientRect(); let x = (e.clientX - b.left) / 62 - 1, y = (e.clientY - b.top) / 62 - 1; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } sticks[id] = [x, y]; k.style.transform = `translate(${x * 37}px,${y * 37}px)`; }, up = () => { sticks[id] = [0, 0]; k.style.transform = ''; }; el.onpointerdown = e => { el.setPointerCapture(e.pointerId); mv(e); }; el.onpointermove = e => { if (el.hasPointerCapture(e.pointerId)) mv(e); }; el.onpointerup = el.onpointercancel = up; }
for (const b of document.querySelectorAll('.act button')) { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.k); if (b.dataset.k === 'KeyB') flipWall(); }; b.onpointerup = b.onpointercancel = () => keys.delete(b.dataset.k); }
// ---- game controller ---- Xbox, PlayStation and other standard pads. The sticks and held buttons are read in input(); presses and menus are handled here, once a frame
const stick = v => { v = v || 0; const a = Math.abs(v); return a < 0.12 ? 0 : Math.sign(v) * Math.min(1, (a - 0.12) / 0.83); };   // ignore a stick that rests a little off centre
const flipIntake = () => { intakeOn = !intakeOn; toast('Intake ' + (intakeOn ? 'on' : 'off')); }, flipLine = () => { if (mp.on && mp.watch) return; cfg.line = cfg.line === 'off' ? 'on' : 'off'; save(); $('line-' + cfg.line).checked = true; toast('Shot line ' + cfg.line); };
const KEYLIST = $('keys').innerHTML;
const pad = {
  now: null, was: [], next: 0, kind: '', rest: [0, 0, 0, 0], of: '',
  // Where each stick sits when nobody touches it counts as the middle. Zero until someone resets, for sticks that drift
  ax: (g, k) => { const v = g.axes[k] || 0, r = pad.rest[k], d = v - r; return d ? clamp(d / (1 - Math.sign(d) * r), -1, 1) : 0; },
  reset() { let g = pad.now; if (!g) try { g = [...navigator.getGamepads()].find(q => q && q.connected !== false); } catch (e) {} if (!g) return; pad.of = g.id + g.index; pad.rest = [0, 1, 2, 3].map(k => Math.abs(g.axes[k] || 0) < 0.4 ? g.axes[k] || 0 : 0); pad.was = g.buttons.map(() => true); pad.next = 0; pad.dir = ''; keys.clear(); for (const k in sticks) sticks[k] = [0, 0]; toast('Controller reset'); },
  held: (g, k) => { const b = g.buttons[k]; return !!b && (b.pressed || b.value > 0.35); },
  list(kind) { // the controls list on screen shows whatever you are using
    if (pad.kind === kind) return; pad.kind = kind; document.body.classList.toggle('pad', !!kind); if (!kind) { $('keys').innerHTML = KEYLIST; return; }
    const n = kind === 'ps' ? ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options'] : ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'];
    $('keys').innerHTML = [['Left stick', 'drive'], ['Right stick', 'turn'], [n[7], 'launch at hive'], [n[0], 'pollen into flower'], [n[1], 'nectar into flower'], [n[2], 'spit out'], [n[6], 'intake on or off'], [n[5], 'ball blocker up or down'], [n[4], 'slow drive'], [n[3], 'camera'], ...(free.on() ? [['Press right stick', 'camera or robot'], ['D-pad up, down', 'camera height']] : []), ['D-pad left', 'shot line'], ['D-pad right', 'reset controller'], ...(document.body.classList.contains('backshot') ? [['D-pad down', 'turn bot camera around']] : []), [n[9], 'pause'], [n[8], 'restart']].map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('');
  },
  poll(now) {
    let L = []; try { L = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected !== false); } catch (e) {}   // some embedded pages do not allow controllers
    const busy = g => g.buttons.some((b, k) => pad.held(g, k)) || [0, 1, 2, 3].some(k => Math.abs(pad.of === g.id + g.index ? pad.ax(g, k) : g.axes[k] || 0) > 0.35), g = L.find(busy) || L.find(g => pad.now && g.index === pad.now.index) || L[0] || null;
    $('padfix').hidden = $('padfix0').hidden = !L.length; if (!g) { pad.now = null; pad.was = []; pad.list(''); return; } if (pad.of !== g.id + g.index) { pad.of = g.id + g.index; pad.rest = [0, 0, 0, 0]; } if (!pad.now || pad.now.index !== g.index) pad.was = g.buttons.map((b, k) => pad.held(g, k)); pad.now = g; if (busy(g)) pad.list(/playstation|dualsense|dualshock|054c|^wireless controller/i.test(g.id) ? 'ps' : 'xbox');
    const down = g.buttons.map((b, k) => pad.held(g, k)), hit = k => down[k] && !pad.was[k]; if (!document.hasFocus()) { pad.was = down; pad.now = null; return; }
    const menu = !playing || pauseOpen || ended || !$('board').hidden, drive = playing && !menu && !(mp.on && mp.watch) && !watching;
    if (menu) pad.menu(g, down, hit, now); else {
      if (hit(3)) nextCam(); if (hit(9)) setPause(true); if (hit(8) && !mp.code) { pad.was = down; restart(); return; }
      if (drive) { if (hit(5)) flipWall(); if (hit(6)) flipIntake(); if (hit(14)) flipLine(); if (hit(15)) pad.reset(); if (hit(11)) free.swap(); if (hit(13) && opt('aim') !== 'manual' && !free.flying()) turnCam(); }
    }
    pad.was = down;
  },
  menu(g, down, hit, now) { // d-pad or left stick moves, A presses, B goes back
    if (planning) return; const box = ['board', 'people', 'pause', 'end', 'reps', 'mp', 'rec', 'menu', 'home'].map($).find(e => !e.hidden); if (!box) return;
    if (hit(9) && pauseOpen) { setPause(false); return; } if (hit(8) && !$('end').hidden && !mp.code) { restart(); return; }
    if (hit(1)) { const b = box.id === 'board' ? $('bclose') : box.id === 'pause' ? $('resume') : box.id === 'menu' ? $('mhome') : box.id === 'rec' ? $('rhome') : box.id === 'reps' ? $('rphome') : box.id === 'people' ? $('a-chat').hidden ? $('a-home') : $('a-back') : box.id === 'mp' && !mp.code ? $('mphome') : null; if (b) b.click(); return; }
    const all = [...box.querySelectorAll('button,input,select,summary')].filter(e => { const q = e.type === 'radio' ? e.closest('label') || e : e; const shut = e.closest('details:not([open])'); return !e.disabled && q.getClientRects().length && (!shut || e.tagName === 'SUMMARY' && e.parentElement === shut && !shut.parentElement.closest('details:not([open])')) && !(e.closest('fieldset') && e.closest('fieldset').disabled) && (e.type !== 'radio' || e.checked); });
    const x = pad.ax(g, 0), y = pad.ax(g, 1), dir = down[12] || y < -0.6 ? 'up' : down[13] || y > 0.6 ? 'down' : down[14] || x < -0.6 ? 'left' : down[15] || x > 0.6 ? 'right' : ''; let cur = document.activeElement; if (!all.includes(cur)) cur = null;
    if (hit(0)) { if (!cur) { const b = box.querySelector('.go:not([hidden])') || all[0]; if (b) b.focus(); } else if (cur.tagName === 'SELECT') pad.nudge(cur, 1); else if (cur.type !== 'radio' && cur.type !== 'range') cur.click(); return; }
    if (!dir) { pad.next = 0; pad.dir = ''; return; } if (dir === pad.dir && now < pad.next) return; const gap = dir === pad.dir ? 110 : 380; pad.dir = dir; pad.next = now + gap;
    if ((dir === 'left' || dir === 'right') && cur && pad.nudge(cur, dir === 'right' ? 1 : -1)) { pad.next = performance.now() + gap; return; }   // counted from the end, as loading a robot can take a moment
    const k = dir === 'down' || dir === 'right' ? 1 : -1, to = cur ? all[(all.indexOf(cur) + k + all.length) % all.length] : box.querySelector('.go') && all.includes(box.querySelector('.go')) ? box.querySelector('.go') : all[0]; if (to) { to.focus(); (to.closest('label') || to).scrollIntoView({ block: 'nearest' }); }
  },
  nudge(e, k) { // change a choice, a slider or a list
    const tell = () => { for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); };
    if (e.type === 'range') { k > 0 ? e.stepUp() : e.stepDown(); tell(); return true; } if (e.tagName === 'SELECT') { e.selectedIndex = (e.selectedIndex + k + e.options.length) % e.options.length; tell(); return true; }
    if (e.type === 'radio') { const L = [...document.getElementsByName(e.name)].filter(q => !q.disabled && (q.closest('label') || q).getClientRects().length), t = L[(L.indexOf(e) + k + L.length) % L.length]; t.click(); t.focus(); return true; } return false;
  }
};
addEventListener('gamepadconnected', () => { if (playing) toast('Controller connected'); }); addEventListener('gamepaddisconnected', () => { if (playing) { toast('Controller disconnected'); if (!mp.on && sim.live() && !pauseOpen) setPause(true); } });
for (const t of ['keydown', 'pointerdown']) addEventListener(t, () => pad.list(''), true);
// ---- free camera ---- fly anywhere: WASD, E and Q, drag to look, wheel to move in and out. When you are driving, Z swaps the keys between the camera and the robot
const free = {
  p: null, yaw: 0, tilt: 0, v: [0, 0, 0], at: 0, fly: true, look: new T.Vector3(),
  on: () => playing && view.mode === 'free', flying: () => free.on() && (free.fly || !!view.sat || watching),
  from() { const d = cam.getWorldDirection(new T.Vector3()); free.p = cam.position.clone(); free.tilt = clamp(Math.asin(clamp(d.y, -1, 1)), -1.5, 1.5); free.yaw = Math.hypot(d.x, d.z) > 0.02 ? Math.atan2(d.z, d.x) : Math.atan2(-cam.position.z, -cam.position.x || 1e-6); free.v = [0, 0, 0]; free.fly = true; },   // starts where the last camera was
  dir() { const c = Math.cos(free.tilt); return free.look.set(Math.cos(free.yaw) * c, Math.sin(free.tilt), Math.sin(free.yaw) * c); },
  turn(x, y) { free.yaw = BB.wrap(free.yaw + x); free.tilt = clamp(free.tilt + y, -1.5, 1.5); },
  move(f, s, u) { const d = free.dir(), p = free.p; p.x = clamp(p.x + d.x * f - Math.sin(free.yaw) * s, -235, 235); p.y = clamp(p.y + d.y * f + u, 3, 190); p.z = clamp(p.z + d.z * f + Math.cos(free.yaw) * s, -235, 235); },
  step() { // on its own clock, so it also moves while a replay is paused
    const now = performance.now(), dt = Math.min(0.1, (now - free.at) / 1000); free.at = now; if (!free.p) free.from(); let f = 0, s = 0, u = 0, a = 0, b = 0, fast = 1;
    if (free.flying() && !pauseOpen && !ended && $('board').hidden && !chatOver()) {
      const K = (...c) => c.some(k => keys.has(k)) ? 1 : 0, g = pad.now; f = K('KeyW') - K('KeyS') - sticks.sl[1]; s = K('KeyD') - K('KeyA') + sticks.sl[0]; u = K('KeyE') - K('KeyQ'); a = K('ArrowRight') - K('ArrowLeft') + sticks.sr[0]; b = K('ArrowUp') - K('ArrowDown') - sticks.sr[1]; fast = K('ShiftLeft', 'ShiftRight') ? 2.5 : 1;
      if (g) { const B = k => pad.held(g, k) ? 1 : 0; f -= stick(pad.ax(g, 1)); s += stick(pad.ax(g, 0)); a += stick(pad.ax(g, 2)); b -= stick(pad.ax(g, 3)); u += B(12) - B(13); if (B(4)) fast = 2.5; }
    }
    const n = Math.max(1, Math.hypot(f, s, u)), e = 1 - Math.exp(-9 * dt); [f, s, u].forEach((q, i) => { free.v[i] += (q / n * 105 * fast - free.v[i]) * e; }); free.turn(clamp(a, -1, 1) * 1.7 * dt, clamp(b, -1, 1) * 1.2 * dt); free.move(free.v[0] * dt, free.v[1] * dt, free.v[2] * dt);
  },
  swap() { if (!free.on() || view.sat || watching) return; free.fly = !free.fly; keys.clear(); free.show(); toast(free.fly ? 'You move the camera' : 'You drive the robot'); },
  show() { const on = free.on(), own = on && !view.sat && !watching; document.body.classList.toggle('free', own); $('bfly').hidden = !own; $('bfly').textContent = free.fly ? 'Drive' : 'Fly'; $('bfly').title = free.fly ? 'Drive the robot, key Z' : 'Move the camera, key Z'; },
  hint() { toast(touch ? 'Free camera: drag to look, two fingers to move' : 'Free camera: WASD to fly, E and Q for up and down, drag to look'); }
};
{ const el = $('view'), T0 = new Map(); let two = null; const mid = () => { const [a, b] = [...T0.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; }, up = e => { T0.delete(e.pointerId); two = T0.size === 2 ? mid() : null; };
  el.addEventListener('pointerdown', e => { if (!free.on()) return; if (e.pointerType === 'mouse') e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); el.setPointerCapture(e.pointerId); T0.set(e.pointerId, { x: e.clientX, y: e.clientY, slide: e.button > 0 }); two = T0.size === 2 ? mid() : null; });
  el.addEventListener('pointermove', e => { const q = T0.get(e.pointerId); if (!q || !free.on() || !free.p) return; const x = e.clientX - q.x, y = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (T0.size === 2 && two) { const m = mid(); free.move((m.d - two.d) * 0.45, -(m.x - two.x) * 0.3, (m.y - two.y) * 0.3); two = m; } else if (T0.size === 1) { if (q.slide) free.move(0, -x * 0.25, y * 0.25); else { const k = 0.0042; free.turn(-x * k, y * k); } } });   // the field follows your finger or the mouse
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up); el.addEventListener('contextmenu', e => { if (free.on()) e.preventDefault(); });
  el.addEventListener('wheel', e => { if (!free.on() || !free.p) return; e.preventDefault(); free.move(clamp(-e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.15, 0, 0); }, { passive: false }); }
function input() {
  const K = (...c) => c.some(k => keys.has(k)) ? 1 : 0; let up = K('KeyW') - K('KeyS') - sticks.sl[1], rt = K('KeyD') - K('KeyA') + sticks.sl[0], turn = K('KeyE', 'ArrowRight') - K('KeyQ', 'ArrowLeft') + sticks.sr[0];
  let shoot = K('Space'), pp = K('KeyF'), pn = K('KeyG'), spit = K('KeyX'), slow = K('ShiftLeft', 'ShiftRight');
  const g = pad.now, fly = free.flying(), hand = opt('aim') === 'manual' && !fly;   // fly: the keys move the camera, so the robot stays put. It can still launch
  if (g) { const B = k => pad.held(g, k); up -= stick(pad.ax(g, 1)); rt += stick(pad.ax(g, 0)); turn += stick(pad.ax(g, 2)); shoot = shoot || B(7); pp = pp || B(0); pn = pn || B(1); spit = spit || B(2); slow = slow || B(4); if (hand) sim.me.power = clamp(sim.me.power + ((B(12) ? 1 : 0) - (B(13) ? 1 : 0)) * 0.5, 150, 330); }
  if (hand) sim.me.power = clamp(sim.me.power + (K('ArrowUp') - K('ArrowDown')) * 0.5, 150, 330);
  if (fly) { up = rt = turn = 0; }
  const n = Math.hypot(up, rt); if (n > 1) { up /= n; rt /= n; } const q = slow ? 0.4 : 1; let f = up, s = rt, world = 0;
  if (opt('steer') === 'field' && view.mode !== 'chase') { const sd = -sideOf(sim.o.alliance), own = free.on() && free.p, fx = own ? Math.cos(free.yaw) : sd, fz = own ? Math.sin(free.yaw) : 0, vx = up * fx - rt * fz, vz = up * fz + rt * fx, c = Math.cos(sim.me.h), d = Math.sin(sim.me.h); f = vx * c + vz * d; s = -vx * d + vz * c; if (mp.on && !mp.host) { world = 1; f = vx; s = vz; } }
  else if (view.mode === 'chase' && rear(sim.me) < 0) { f = -f; s = -s; }   // forward is away from the camera
  return { world, f: f * q, s: s * q, r: clamp(turn, -1, 1) * 0.72 * q, shoot, placeP: pp && !pn, placeN: pn, intake: spit ? -1 : intakeOn ? 1 : 0, block: wallUp };
}

// ---- interface ----
const KEY = 'biobuzz-sim-1', SHELF = 'biobuzz-robots-1'; let cfg = { bot: 'v1', team: '11138', mods: {}, mode: 'match', alliance: 'red', level: '0', aim: 'auto', line: 'on', autop: 'run', fire: 'off', start: null, steer: 'field', best: 0, name: '', mlevel: '0', mfill: 'on', cpu: 'turret', mpcpu: 'turret', tcpu: 'turret', mpub: 'off', stock: 'off', tipx: 1, tname: '', tper: '5', bestu: 0, rfire: touch ? 'on' : 'off', rautop: 'run', rsteer: 'field', rturn: 330, rspeed: 12, rnick: '', rteam: '', bestr: 0, bestrt: 0, rkind: 'same', env: 'arena', chat: '', gfx: 'auto', cside: 'front', srule: 'any', fov: 62, dfov: 58, bestq: 0, bestqt: 0 }; try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
if (!cfg.starFix) { const p = cfg.mods && cfg.mods.star && cfg.mods.star.p; if (p) { p.mech = 'no'; if (p.acc === 60) { p.acc = 75; p.accm = 60; } } cfg.starFix = 1; }   // once: StarterBots saved with its old defaults get today's (no flower mech, 75%)
const today = p => { let n = 0; if (p && p.mspd === 1) { p.mspd = 0.5; n = 1; } if (p && p.speed === 5.3) { p.speed = 7.2; n = 1; } return n; };   // robots saved with the old default speeds get today's
if (cfg.v64 !== 4) { cfg.cside = 'front'; for (const k in cfg.mods || {}) if (k !== 'turret' && cfg.mods[k]) today(cfg.mods[k].p); }   // once: that, and the bot camera looks past the intake again
if (!cfg.mods || typeof cfg.mods !== 'object') cfg.mods = {};
if (cfg.bot === 'custom') { cfg.mods.turret = { name: 'Custom', p: BB.cleanParams('turret', { takes: cfg.takes, shooter: cfg.shooter, face: cfg.face, lift: cfg.lift, speed: cfg.speed, turn: cfg.turn, rate: cfg.rate }) }; cfg.bot = 'turret'; } // older saved settings
for (const k of ['takes', 'shooter', 'face', 'lift', 'speed', 'turn', 'rate']) delete cfg[k];
cfg.team = String(cfg.team).replace(/\D/g, '').slice(0, 5) || '11138';
// World record mode: the same robot and field for everyone, so most settings come from here and not from the player's own
let rec = false, recSet = false; const anyRec = () => rec && cfg.rkind === 'any';   // recSet: the robot menu was opened from the record page
const opt = k => anyRec() ? k === 'mode' ? 'timed' : cfg[k] : rec ? { mode: 'timed', aim: 'auto', alliance: 'red', stock: 'off', start: null, steer: cfg.rsteer, autop: cfg.rautop, fire: cfg.rfire }[k] : cfg[k];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };
// ---- robots: four built in, plus uploads. Every one can be adjusted. ----
const ABOUT = { star: 'goBILDA’s 2026–27 build guide robot.', v1: 'Team 11138’s first robot, drawn from the team CAD.', turret: 'A competition-style robot with an aiming turret.', monster: 'Designed by Team 3954, with four fold-down intakes. Drawn from the team’s CAD.', cad: 'Drawn from an uploaded CAD file.' };
const cleanName = (n, d) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) : '') || d;
const okModel = m => { // uploaded files are checked before anything is drawn
  if (!m || typeof m !== 'object' || !Array.isArray(m.parts) || !m.parts.length || m.parts.length > 40) return null; let n = 0; const parts = [];
  for (const p of m.parts) { if (!p || !Array.isArray(p.pal) || typeof p.p !== 'string' || typeof p.i !== 'string' || typeof p.c !== 'string') return null; const q = { name: cleanName(p.name, 'part'), pal: p.pal.slice(0, 256).map(v => v | 0), wide: !!p.wide, p: p.p, i: p.i, c: p.c, ...(typeof p.s === 'string' ? { s: p.s } : {}), ...(typeof p.l === 'string' ? { l: p.l } : {}) }; let u; try { u = CAD.unpack(q); } catch (e) { return null; } const nv = u.pos.length / 3; n += u.tri.length / 3; if (n > 400000 || u.tri.length % 3 || u.pos.length % 3 || u.col.length !== u.tri.length / 3) return null; for (const t of u.tri) if (t >= nv) return null; if (u.pc && u.pc.length !== u.col.length) delete q.s; if (u.lab && (u.lab.length !== u.col.length || u.lab.some(l => l >= LABELS.length))) delete q.l; if (u.tri.length) parts.push(q); }
  return parts.length ? { parts, tip: (m.tip | 0) & 3, yaw: (m.yaw | 0) & 3, ...(m.j ? { j: okJoin(m.j) } : {}) } : null;
};
const fitBox = m => { const z = cadBox(m).size; return { len: clamp(z[0], ...BB.LIMITS.len), wid: clamp(z[2], ...BB.LIMITS.wid) }; };
let mine = []; try { mine = JSON.parse(localStorage.getItem(SHELF) || '[]').map(r => fromFile(r)).filter(Boolean); } catch (e) {}
function fromFile(d) { // -> a robot, or null if the file is not one
  if (!d || typeof d !== 'object' || !Object.prototype.hasOwnProperty.call(BB.BASES, d.base)) return null; const model = d.base === 'cad' ? okModel(d.model) : null; if (d.base === 'cad' && !model) return null;
  return { id: typeof d.id === 'string' && /^u[a-z0-9]{1,20}$/.test(d.id) && d.id !== 'undefined' ? d.id : 'u0' + Date.now().toString(36) + (Math.random() * 1296 | 0).toString(36), base: d.base, name: cleanName(d.name, BB.BASES[d.base].name), p: BB.cleanParams(d.base, d.params), c: NET.cleanCol(d.colors), model };
}
const toFile = r => ({ format: 'biobuzz-robot', version: 1, name: nameOf(r), base: r.base, params: params(r), ...(colOf(r) ? { colors: colOf(r) } : {}), ...(r.model ? { model: r.model } : {}) });
const BUILT = ['v1', 'star', 'turret', 'monster'].map(id => ({ id, base: id, built: true }));
const shelf = () => [...BUILT, ...mine], robot = () => shelf().find(r => r.id === cfg.bot) || BUILT[0];
const nameOf = r => r.built ? (cfg.mods[r.id] && cleanName(cfg.mods[r.id].name, '')) || BB.BASES[r.base].name : r.name;
const colOf = r => NET.cleanCol(r.built ? cfg.mods[r.id] && cfg.mods[r.id].c : r.c);
// legal settings: always online, and in singleplayer when the player picks them. The player's own choices are kept and only held back
const legalNow = () => { const c = $('menu').classList; return c.contains('forMp') || !c.contains('forRec') && !rec && cfg.srule === 'legal'; }, allowed = r => legalNow() ? BB.legal(params(r), !$('menu').classList.contains('forMp')) : params(r), stockNow = () => cfg.stock === 'on' && !legalNow(), tipNow = () => legalNow() || rec && !anyRec() ? 1 : cfg.tipx;
const params = r => BB.cleanParams(r.base, r.built ? cfg.mods[r.id] && cfg.mods[r.id].p : r.p);
const saveShelf = () => { try { localStorage.setItem(SHELF, JSON.stringify(mine.map(r => ({ ...toFile(r), id: r.id })))); return true; } catch (e) { return false; } };
if (cfg.v64 !== 4) { let n = 0; const T = cfg.mods.turret && cfg.mods.turret.p, fast = p => p && p.speed === 7 ? (p.speed = 9.6, 1) : 0; fast(T); for (const r of mine) n += r.base === 'turret' ? fast(r.p) : today(r.p); if (!n || saveShelf()) { cfg.v64 = 4; save(); } }   // the same for uploaded robots
const setParam = (k, v) => { const r = robot(), p = { ...params(r), [k]: v }, o = k === 'pp' ? 'pn' : k === 'pn' ? 'pp' : ''; if (o && p.hold !== 'all') p[o] = Math.min(p[o], Math.max(0, p.hop - v));   // starting pollen and nectar share the hopper
  if (r.built) { cfg.mods[r.id] = { ...cfg.mods[r.id], p }; save(); } else { r.p = p; later(saveShelf); } stale(); syncKnobs(); later(buildPreview, 60); };
const setCol = (k, v) => { const r = robot(), L = (colOf(r) || ',,,,,,,,').split(','); L[NET.PARTS.indexOf(k)] = v; const c = NET.cleanCol(k ? L.join(',') : ''); if (r.built) { cfg.mods[r.id] = { ...cfg.mods[r.id], c }; save(); } else { r.c = c; later(saveShelf); } later(buildPreview, 60); };
const syncCols = has => { const own = colOf(robot()), L = (stock(robot().base, own) || ',,,,,,,,').split(','); NET.PARTS.forEach((k, i) => { const e = $('c-' + k); e.parentNode.hidden = !has[k]; if (has[k] && document.activeElement !== e || !L[i]) e.value = '#' + (L[i] || has[k] || '888888'); }); $('creset').disabled = !own; };
const timers = new Map(), later = (f, t = 400) => { clearTimeout(timers.get(f)); timers.set(f, setTimeout(f, t)); };
const say = t => { $('io').textContent = t; };
const SIMJS = document.querySelector('script[src^="sim.js"]').getAttribute('src');   // with its version number, so an old saved copy is never mixed in
const pullTime = v => +(BB.PULL / v).toFixed(2) + ' seconds per pollen';
const KNOBS = [['extra', 'Parts the game adds: turret, flower mech, intakes', { show: 'Show', hide: 'Hide, only my CAD' }], ['h', 'Balls and flowers'], ['takes', 'Floor intake picks up', { pollen: 'Pollen only', nectar: 'Nectar only', both: 'Both' }], ['opp', 'Can pick up opponent’s nectar', { no: 'No', yes: 'Yes, not legal' }], ['mech', 'Flower mech, pulls pollen out of flowers', { yes: 'With', no: 'Without, slower' }], ['mspd', 'Flower mech speed', 0.05, v => +v.toFixed(2) + 'x, ' + pullTime(v)], ['blocker', 'Ball blocker', { yes: 'With', no: 'Without' }], ['lift', 'Can put balls in flowers', { yes: 'Yes', no: 'No' }], ['intakes', 'Floor intakes', { one: 'Front only', two: 'Front and back', four: 'Quad, all 4 sides' }], ['hold', 'How many balls it can hold', { set: 'Pick a number', all: 'Unlimited, not legal' }], ['hop', 'Balls it can hold', 'num', v => v > 4 ? 'Over the legal 4' : ''], ['pp', 'Pollen it starts with', 'num', v => ''], ['pn', 'Nectar it starts with', 'num', v => ''], ['iw', 'Intake width', 0.1, v => v.toFixed(1) + ' in'],
  ['h', 'Shooter'], ['shooter', 'Type', { turret: 'Turret', dual: 'Dual turret', fixed: 'Fixed' }], ['face', 'Fixed shooter faces', { back: 'Back', front: 'Front' }], ['align', 'Limelight turns the robot to the hive', { yes: 'Yes', no: 'No' }], ['range', 'Favorite distance in auto', 1, v => v + ' in from the hive'], ['hood', 'Auto adjust launch angle', { auto: 'Yes', set: 'No, fixed angle' }], ['angle', 'Launch angle', 1, v => v + '°'], ['ly', 'Launch height', 0.5, v => v.toFixed(1) + ' in'], ['zone', 'Shoot from', { real: 'Where it really can', any: 'Anywhere on the field' }], ['move', 'Shoot on the move', { yes: 'Yes', no: 'No, stop first' }], ['rate', 'Launch rate', 0.1, v => v.toFixed(1) + ' balls per second'], ['acc', 'Shooter accuracy, standing still', 1, v => v + '% of shots go in'], ['accm', 'Shooter accuracy, on the move', 1, v => v + '% of shots go in'],
  ['h', 'Drive'], ['speed', 'Drive speed', 0.1, v => v.toFixed(1) + ' ft/s'], ['turn', 'Turning speed', 5, v => v + '° per second'], ['len', 'Length', 0.1, v => v.toFixed(1) + ' in'], ['wid', 'Width', 0.1, v => v.toFixed(1) + ' in']];
{
  let h = '<label class="rng" for="rname"><span>Name</span><input type="text" id="rname" maxlength="40" autocomplete="off"></label>';
  for (const [k, t, a] of KNOBS) h += k === 'h' ? `<h2>${t}</h2>` : typeof a === 'object' ? `<fieldset id="f-${k}"><legend>${t}</legend><div class="seg">${Object.entries(a).map(([v, n]) => `<label><input type="radio" id="k-${k}-${v}" name="k-${k}" value="${v}"><span>${n}</span></label>`).join('')}</div></fieldset>` : `<label class="rng" for="k-${k}" id="f-${k}"><span>${t}</span><b id="v-${k}"></b><input ${a === 'num' ? 'type="number" inputmode="numeric"' : 'type="range"'} id="k-${k}" min="${BB.LIMITS[k][0]}" max="${BB.LIMITS[k][1]}" step="${a === 'num' ? 1 : a}"></label>`;
  $('knobs').innerHTML = h.replace(/(id="k-pn"[^>]*><\/label>)/, '$1<p class="note" id="loadnote" role="status" hidden></p>') + '<p class="warn" id="cant" hidden>This shooter cannot drop a ball into the hive. Change the launch angle or height.</p>';
  for (const [k, , a] of KNOBS) if (k !== 'h') { if (typeof a === 'object') $('f-' + k).onchange = e => setParam(k, e.target.value); else { const e = $('k-' + k); e.oninput = () => { if (e.value !== '') setParam(k, a === 'num' ? clamp(Math.round(+e.value), +e.min, +e.max) : +e.value); }; if (a === 'num') { e.onblur = () => syncKnobs(); e.onkeydown = q => { if (q.key === 'Enter') { q.preventDefault(); e.blur(); } }; } } }
  $('cols').innerHTML = NET.PARTS.map(k => `<label class="col" for="c-${k}"><input type="color" id="c-${k}"><span>${PART[k]}</span></label>`).join(''); for (const k of NET.PARTS) $('c-' + k).oninput = e => setCol(k, e.target.value.slice(1)); $('creset').onclick = () => setCol('', '');
  $('rname').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
  $('rname').onchange = e => { const r = robot(), n = cleanName(e.target.value, BB.BASES[r.base].name); if (r.built) { cfg.mods[r.id] = { ...cfg.mods[r.id], name: n }; save(); } else { r.name = n; saveShelf(); } showRobots(); };
}
function syncKnobs() {
  const r = robot(), mpOn = $('menu').classList.contains('forMp'), on = legalNow(), p = allowed(r), s = BB.makeSpec(r.base, p); for (const k in BB.ONLINE) $('k-' + k).max = on ? BB.ONLINE[k] : BB.LIMITS[k][1];   // online: legal settings only, single-player choices are kept
  for (const [k, , a, f] of KNOBS) if (k !== 'h') { if (typeof a === 'object') $(`k-${k}-${p[k]}`).checked = true; else { if (document.activeElement !== $('k-' + k)) $('k-' + k).value = p[k]; $('v-' + k).textContent = f(p[k]); } }
  for (const k of ['face', 'range', 'angle', 'align', 'hood']) $('f-' + k).hidden = k === 'hood' ? false : k === 'angle' ? p.hood === 'auto' : !s.fixed; $('f-hop').hidden = p.hold === 'all'; $('f-mspd').hidden = p.mech === 'no'; $('f-acc').hidden = mpOn; $('legalacc').hidden = !mpOn; $('f-accm').hidden = mpOn || p.move === 'no'; $('f-extra').hidden = r.base !== 'cad'; for (const k of ['opp', 'zone', 'hold', 'pp', 'pn']) $('f-' + k).hidden = on; $('legalnote').hidden = !on; $('legalwho').textContent = mpOn ? 'Online matches only allow legal robots' : 'Legal settings, the same limits as online'; $('legalwhy').textContent = mpOn ? 'Your single-player settings are kept.' : 'The field has the normal number of balls, and hives tip at 1x. Your other choices are kept for when you switch back.'; $('stockbox').hidden = $('tipbox').hidden = on; $('autop-' + cfg.autop).checked = true;
  const load = p.pp + p.pn; $('v-pn').textContent = p.pn ? 'Your color' : '';
  $('loadnote').textContent = load > s.hop ? `Only ${s.hop} fit${s.hop === 1 ? 's' : ''}. Raise “Balls it can hold” to start with more.` : load > 4 ? 'Over the legal limit of 4 balls, just for fun.' : ''; $('loadnote').hidden = on || !$('loadnote').textContent;  $('cant').hidden = s.can || s.any && !on;
  $('about').textContent = ABOUT[r.base] + ' ' + (s.takes === 'both' ? 'Picks up pollen and nectar.' : s.takes === 'pollen' ? 'Its floor intake takes pollen only.' : 'Its floor intake takes nectar only.') + (s.two ? ' Dual turret: the left one launches pollen, the right one launches nectar.' + (s.takes === 'both' ? '' : ' Set the floor intake to Both to use the two of them.') : '') + (s.quad ? ' Quad intake: collects from all four sides.' : '') + (s.opp ? ' Also grabs the other alliance’s nectar.' : '') + (s.mech ? ` Its flower mech pulls one pollen out of a flower every ${+(BB.PULL / s.mspd).toFixed(2)} seconds.` : s.takes === 'nectar' ? ' No flower mech.' : ' No flower mech, so it pulls pollen out of flowers slowly: push its intake against one.') + (s.block ? ' Has a ball blocker (B) that rises to 28.9 in, inside the 18 × 24 × 29 in FTC limit.' : '') + (s.lift ? ' Can put balls in flowers: F for pollen, G for nectar.' + (s.takes === 'pollen' ? ' Owning a flower takes nectar, so set the intake to Both to score there.' : '') : ' Cannot put balls in flowers.') + (s.fixed && s.can ? ` Its fixed shooter launches out of the ${s.face < 0 ? 'back' : 'front'} and scores from ${s.near} to ${s.far} in away${p.hood === 'auto' ? ', changing its launch angle to suit' : ''}.` : '') + (s.can ? '' : ' Its shooter cannot reach the hive as set up now.');
}
function showRobots() {
  const box = $('bots'), cur = robot(); cfg.bot = cur.id; box.textContent = '';
  for (const r of shelf()) { const l = document.createElement('label'), i = document.createElement('input'), t = document.createElement('span'); i.type = 'radio'; i.name = 'bot'; i.id = 'bot-' + r.id; i.checked = r === cur; i.onchange = () => { cfg.bot = r.id; save(); stale(); showRobots(); $('bot-' + r.id).focus(); }; t.textContent = nameOf(r); l.append(i, t); box.append(l); }
  $('rname').value = nameOf(cur); $('bdel').hidden = !!cur.built; $('turnrow').hidden = $('blabel').hidden = !cur.model; $('breset').hidden = !cur.built && !cur.model; syncKnobs(); buildPreview();
}
const addRobot = r => { if (mine.some(q => q.id === r.id)) r.id += (Math.random() * 1296 | 0).toString(36); mine.push(r); cfg.bot = r.id; save(); const kept = saveShelf(); stale(); showRobots(); return kept ? '' : ' It is too big for this browser to remember, so export it to keep it.'; };
$('breset').onclick = () => { const r = robot(); if (r.built) { delete cfg.mods[r.id]; save(); } else { r.p = BB.cleanParams(r.base, fitBox(r.model)); r.c = ''; saveShelf(); } stale(); showRobots(); };
$('bdel').onclick = () => { const r = robot(), b = $('bdel'); if (b.dataset.sure !== r.id) { b.dataset.sure = r.id; b.textContent = 'Tap again to remove'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Remove robot'; }, 3000); return; } mine = mine.filter(q => q !== r); b.dataset.sure = ''; b.textContent = 'Remove robot'; cfg.bot = 'v1'; save(); saveShelf(); stale(); showRobots(); };
const spinModel = k => { const r = robot(); if (!r.model) return; r.model = { ...r.model, [k]: (r.model[k] + 1) & 3 }; if (k === 'yaw' && r.model.j) { const j = r.model.j; r.model.j = { ...j, x: -j.z, z: j.x, face: (j.face + 1) & 3 }; } Object.assign(r.p, fitBox(r.model)); r.p = BB.cleanParams(r.base, r.p); saveShelf(); stale(); syncKnobs(); buildPreview(); };
$('team').value = cfg.team; $('team').oninput = e => { const v = e.target.value.replace(/\D/g, '').slice(0, 5); if (v !== e.target.value) e.target.value = v; cfg.team = v || '11138'; save(); later(buildPreview, 60); }; $('team').onchange = e => { e.target.value = cfg.team; }; $('team').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
$('byaw').onclick = () => spinModel('yaw'); $('btip').onclick = () => spinModel('tip');
// ---- export and upload ----
let dl = null; const inClaude = !!(window.claude && window.claude.use); if (inClaude) window.claude.use('downloads').then(d => { dl = d; }, () => {});
$('bex').onclick = async () => {
  const r = robot(), name = nameOf(r).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'robot', filename = name + '.biobuzz.json', data = JSON.stringify(toFile(r));
  try {
    if (dl) await dl.save({ filename, data }); else if (inClaude) { say('This view cannot save files. Open the page in a browser on a computer to export.'); return; }
    else { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
    say(`Exported ${filename}. Upload that file any time to get this robot back.`);
  } catch (e) { say(e && e.code === 'declined' ? 'Export cancelled.' : e && e.code === 'rate_limited' ? 'Too many saves in a row. Wait a moment, then export again.' : 'The file could not be saved here. Try again, or open the page in a browser on a computer.'); }
};
$('bup').onclick = () => $('file').click();
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await take(f); };
async function take(f) {
  $('bup').disabled = true;
  try {
    if (/\.json$/i.test(f.name)) {
      if (f.size > 4e7) throw new Error('That file is too big to be a robot file.'); let d; try { d = JSON.parse(await f.text()); } catch (e) { throw new Error('That file is damaged or is not a robot file.'); }
      const r = d && d.format === 'biobuzz-robot' ? fromFile({ ...d, id: '' }) : null; if (!r) throw new Error('That is not a robot file exported from this simulator.'); say(`Added ${r.name}.` + addRobot(r));
    } else if (/\.stl$/i.test(f.name)) {
      const res = await CAD.shrink((o, l) => f.slice(o, o + l).arrayBuffer(), f.size, { grid: 180, target: 50000, pieces: true }, p => { say(`Reading the CAD, ${Math.round(p * 100)}%`); });
      const big = Math.max(...res.mx.map((v, i) => v - res.mn[i])); let k = big >= 60 ? 1 / 25.4 : big > 30 ? 1 / 2.54 : big < 1 ? 39.37 : 1; if (big * k > 36) k = 18 / big; // mm, cm, m or inches, judged by size
      const c = res.mn.map((v, i) => (v + res.mx[i]) / 2), model = okModel({ parts: CAD.pack(res, (x, y, z) => [-(y - c[1]) * k, (z - c[2]) * k, -(x - c[0]) * k]), tip: 0, yaw: 0 }); if (!model) throw new Error('That model could not be read.');
      const z = cadBox(model).size, r = fromFile({ base: 'cad', name: f.name.replace(/\.stl$/i, ''), params: fitBox(model), model }), over = Math.max(z[0], z[2]) > 18.05;
      say(`Added ${r.name}, ${z[0].toFixed(1)} × ${z[2].toFixed(1)} in and ${z[1].toFixed(1)} in tall.${over ? ' That is over the 18 in limit, so it is drawn smaller.' : ''} The yellow arrow is the front: turn the model if it points the wrong way, then tap Label the parts to say what is the turret, the intake and so on.` + addRobot(r)); $('tune').open = true;
    } else throw new Error('Upload a robot file (.json) or an STL.');
  } catch (e) { say(e && e.message ? e.message : 'That file could not be read.'); }
  $('bup').disabled = false;
}
// ---- preview of the selected robot ----
const stage = new T.Scene(), stageCam = new T.PerspectiveCamera(32, 21 / 11, 1, 300); stage.background = new T.Color(0xe9e2d2); stage.add(new T.HemisphereLight(0xffffff, 0x8a8272, 0.95)); { const l = new T.DirectionalLight(0xffffff, 1); l.position.set(30, 60, 40); stage.add(l); }
let prevG = null, prevR = null, prevT = 0;
function buildPreview() {
  const r = robot(), s = BB.makeSpec(r.base, allowed(r)); prevR = { a: cfg.alliance, me: true, id: 0, s, h: 0, vx: 0, vz: 0, w: 0, intake: 1, spin: 0.4, arm: 0, pull: 0, tur: 0, hood: 1.1, lift: 0 };
  if (prevG) { stage.remove(prevG); unpaint(prevG); } prevG = makeRobot(prevR, r.model, stock(r.base, colOf(r))); syncCols(prevG.userData.has); prevG.traverse(o => { o.castShadow = o.receiveShadow = false; }); stage.add(prevG); drawStart();
}
function drawPreview(dt) {
  if (pick.on) { pick.draw(dt); return; }
  const c = $('prev'); if (playing || !prevG || !c.offsetWidth) return; prevT += dt; const a = reduce ? 0.7 : prevT * 0.45 + 0.7, R = 56, h = prevR.s.p.ly;
  prevR.arm = clamp(Math.sin(prevT * 0.8) * 2 - 0.5, 0, 1); if (prevG.userData.own1 && !prevR.s.fixed) prevR.tur = Math.sin(prevT * 0.7) * 1.2; pose(prevG, prevR, dt); stageCam.position.set(Math.cos(a) * R, 27, Math.sin(a) * R); stageCam.lookAt(0, 6.5, 0);
  const pr = gl.getPixelRatio(), W = Math.min(innerWidth, 420), H = Math.round(W * 11 / 21); gl.shadowMap.enabled = false; gl.setViewport(0, 0, W, H); gl.setScissor(0, 0, W, H); gl.setScissorTest(true); gl.render(stage, stageCam); gl.setScissorTest(false); gl.setViewport(0, 0, innerWidth, innerHeight); gl.shadowMap.enabled = true;
  c.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - H * pr, W * pr, H * pr, 0, 0, c.width, c.height);
}
// ---- part labels ---- a full-screen page where the player says what each piece of an uploaded robot is
const pick = {
  on: false, tool: 'tap', now: 1, az: 0.7, el: 0.5, zoom: 1, px: 0, py: 0, t: 0,
  open() {
    const r = robot(), $p = $('pick'); if (!r.model) return; const F = this.F = flat(r.model); Object.assign(this, { on: true, r, was: F.lab, lab: F.lab.slice(), j: okJoin(r.model.j), past: [], hot: -1, now: 1, zoom: 1, px: 0, py: 0, az: 0.7, el: 0.5, bot: null, dirty: false, R: Math.hypot(...F.size) / 2, box: null });
    const B = this.B = Array.from({ length: F.pcs }, () => ({ L: [] })); for (let t = 0; t < F.n; t++) B[F.pc[t]].L.push(t); for (const b of B) Object.assign(b, extent(F.pos, b.L)), b.d = Math.hypot(...b.hi.map((v, a) => v - b.lo[a])), b.glued = b.d > this.R * 1.5 && b.L.length > F.n * 0.3;   // many parts stuck together as one
    this.scene = new T.Scene(); this.scene.background = new T.Color(0xe9e2d2).convertSRGBToLinear(); this.scene.add(new T.HemisphereLight(0xffffff, 0x8a8272, 0.95)); const l = new T.DirectionalLight(0xffffff, 0.9); l.position.set(30, 60, 40); this.scene.add(l); this.cam = this.cam || new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    const g = this.geo = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(F.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(F.nor, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(F.n * 9), 3)); this.mesh = new T.Mesh(g, cadMat); this.mesh.frustumCulled = false; this.all = new T.Group(); this.all.add(this.mesh); marks(this.all); this.scene.add(this.all);
    $('p-only').checked = false; $('p-whole').checked = true; $p.hidden = false; $('menu').inert = true; this.setTool('tap'); this.setLabel(1); $('p-tap').focus();
    this.tell(B.length < 4 ? 'This STL is all one lump. Use Paint to color each part.' : B.some(b => b.glued) ? 'Some parts of this CAD are stuck together. Tap the loose pieces, and use Paint for the rest.' : 'Pick a label, then tap the pieces it belongs to. Drag to turn the robot.');
  },
  close() { this.on = false; this.drop(); this.geo.dispose(); this.scene = this.mesh = this.all = this.F = this.B = this.past = null; $('pick').hidden = true; $('menu').inert = false; $('blabel').focus(); },
  drop() { if (this.bot) { this.scene.remove(this.bot); unpaint(this.bot); this.bot = null; } },
  tell(t) { $('p-say').textContent = t; },
  model() { let t = 0; const parts = this.r.model.parts.map(p => { const n = CAD.unpack(p).col.length, l = this.lab.slice(t, t += n), { l: old, ...q } = p; return l.some(Boolean) ? { ...q, l: CAD.b64(l) } : q; }); return { ...this.r.model, parts, j: { ...this.j } }; },
  setLabel(i) { this.now = i; $('p-l' + i).checked = true; },
  setTool(t) {
    this.tool = t; $('p-' + t).checked = true; this.box = null; this.hot = -1; $('p-rect').hidden = true; this.drop(); const mv = t === 'move'; $('p-labels').hidden = mv; $('p-boxrule').hidden = t !== 'box'; $('p-brush').hidden = t !== 'paint'; $('p-joints').hidden = !mv; $('p-back').hidden = mv; this.all.visible = !mv; $('p-cv').style.cursor = t === 'box' || t === 'paint' ? 'crosshair' : 'grab';
    if (mv) { const has = LABELS.map((_, i) => this.lab.includes(i)); $('p-jt').hidden = !has[1]; $('p-ja').hidden = !has[6]; $('p-jx').value = this.j.x; $('p-jz').value = this.j.z; $('p-f' + this.j.face).checked = true; $('p-a' + this.j.arm).checked = true; this.build(); this.tell(has.some((v, i) => v && i && i < 9) ? this.moves(has) : 'Nothing is labeled yet, so nothing of yours moves. Go back and label some parts.'); }
    else { this.show(); if (t === 'paint') this.tell('Pick a label, then drag over the part to paint it. Drag on the empty space to turn the robot. To erase, paint with Frame.'); if (t === 'box') this.tell('Drag a box around a part. It goes all the way through the robot, so pick a side first.'); }
  },
  moves(has) { // says what will move, and what was labeled but has nothing round in it
    const D = dissect(this.made), on = [], off = [], n = (i, k, t) => { if (has[i]) k ? on.push(k === 1 ? t : t + 's') : off.push(LABELS[i][1]); }; n(5, D.wheels.spin.length, 'wheel'); n(4, D.intake.spin.length, 'intake roller'); n(3, D.fly.spin.length, 'flywheel'); for (const i of [1, 2, 6, 7, 8]) if (has[i]) on.push(LABELS[i][1].toLowerCase());
    return (on.length ? `Moving: ${on.join(', ')}.` : '') + (off.length ? ` Nothing round was found in ${off.join(' or ')}, so it stays still. Label the round pieces, not the frame around them.` : ''); },
  build() { this.drop(); const m = this.model(), p = { ...allowed(this.r), extra: 'hide' }, has = i => this.lab.includes(i); if (has(1) && p.shooter === 'fixed') p.shooter = 'turret'; if (has(6)) p.mech = 'yes'; if (has(7)) p.lift = 'yes'; if (has(8)) p.blocker = 'yes'; const z = fitBox(m); p.len = z.len; p.wid = z.wid; const s = BB.makeSpec('cad', p); this.sim = { a: cfg.alliance, me: true, id: 0, s, h: 0, vx: 0, vz: 0, w: 0, intake: 1, spin: 0.15, arm: 0, pull: 0, tur: 0, hood: 1.1, lift: 0, wall: 0 };
    this.bot = makeRobot(this.sim, m, colOf(this.r)); this.made = m; this.bot.traverse(o => { o.castShadow = o.receiveShadow = false; }); this.scene.add(this.bot); },
  show() { // colours, the hidden parts and the counts
    const F = this.F, a = this.geo.attributes.color, C = this.C = this.C || LABELS.map(l => lin(parseInt(l[3], 16))), only = $('p-only').checked, I = [];
    for (let t = 0; t < F.n; t++) { const l = this.lab[t], c = C[l], k = l ? 0.78 : 0, hot = F.pc[t] === this.hot ? 0.45 : 0; for (let i = 0; i < 9; i++) { let v = F.col[t * 9 + i] * (1 - k) + [c.r, c.g, c.b][i % 3] * k; a.array[t * 9 + i] = v + (1 - v) * hot; } if (!only || !l) I.push(t * 3, t * 3 + 1, t * 3 + 2); }
    a.needsUpdate = true; this.geo.setIndex(I); const n = LABELS.map(() => new Set()); for (let t = 0; t < F.n; t++) n[this.lab[t]].add(F.pc[t]); LABELS.forEach((_, i) => { $('p-n' + i).textContent = n[i].size || ''; }); $('p-undo').disabled = !this.past.length; $('p-clear').disabled = !this.lab.some(Boolean);
  },
  mark(L, what) { if (!L.some(t => this.lab[t] !== this.now)) { this.tell(L.length ? `That is already ${LABELS[this.now][1]}.` : 'There was nothing there.'); return; } this.past.push(this.lab.slice()); if (this.past.length > 40) this.past.shift(); for (const t of L) this.lab[t] = this.now; this.dirty = true; this.show(); this.tell(`${what} set to ${LABELS[this.now][1]}.`); },
  brush() { return [0.4, 0.9, 1.8][[0, 1, 2].find(i => $('p-b' + i).checked)]; },
  ring(q) { const e = $('p-rect'), k = q ? this.brush() * $('p-cv').clientHeight / (this.cam.top - this.cam.bottom) : 0; e.classList.toggle('ring', !!q); e.hidden = !q; if (q) Object.assign(e.style, { left: q[0] - k + 'px', top: q[1] - k + 'px', width: k * 2 + 'px', height: k * 2 + 'px' }); },
  paint(a, b) { // one stretch of a brush stroke, from a to b on the screen
    const R = this.brush(), P = this.F.pos, gap = Math.max(4, R * 0.6 * $('p-cv').clientHeight / (this.cam.top - this.cam.bottom)), n = Math.min(30, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap)) || 1; let any = false;
    for (let i = 1; i <= n; i++) { if (this.hit(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) < 0) continue; const { x, y, z } = this.at; for (let t = 0; t < this.F.n; t++) { if (this.lab[t] === this.now) continue; const k = t * 9; if (t === this.tr || ((P[k] + P[k + 3] + P[k + 6]) / 3 - x) ** 2 + ((P[k + 1] + P[k + 4] + P[k + 7]) / 3 - y) ** 2 + ((P[k + 2] + P[k + 5] + P[k + 8]) / 3 - z) ** 2 < R * R) { this.lab[t] = this.now; any = true; } } }
    if (any) { this.dirty = true; this.show(); }
  },
  stroke(q) { if (this.hit(...q) < 0) return false; this.past.push(this.lab.slice()); if (this.past.length > 40) this.past.shift(); this.paint(q, q); this.tell(`Painting ${LABELS[this.now][1]}.`); return true; },
  tap(x, y) { const p = this.hit(x, y); if (p < 0) { this.tell('Tap right on the robot.'); return; } const b = this.B[p]; if (b.glued && this.now) { this.setTool('paint'); this.tell('That is many parts stuck together, so a tap would take almost the whole robot. Drag over the part to paint it.'); return; } const was = this.lab[b.L[0]], L = b.L.slice(); let n = 0;
    if (b.d > 1.5) { const F = this.F.pos, tri = new T.Triangle(), at = new T.Vector3(), c = new T.Vector3(); // screws and spacers that touch it come along
      for (const q of this.B) if (q !== b && q.d < 1.2 && this.lab[q.L[0]] === was && q.mid.every((v, a) => v > b.lo[a] - 0.4 && v < b.hi[a] + 0.4)) { at.set(...q.mid); if (b.L.some(t => { tri.a.fromArray(F, t * 9); tri.b.fromArray(F, t * 9 + 3); tri.c.fromArray(F, t * 9 + 6); return tri.closestPointToPoint(at, c).distanceTo(at) < q.d / 2 + 0.05; })) { L.push(...q.L); n++; } } }
    this.mark(L, n ? `That piece and ${n} small one${n > 1 ? 's' : ''} on it` : 'That piece'); },
  hit(x, y) { const c = $('p-cv'), r = this.ray = this.ray || new T.Raycaster(); r.setFromCamera({ x: x / c.clientWidth * 2 - 1, y: 1 - y / c.clientHeight * 2 }, this.cam); const h = r.intersectObject(this.mesh)[0]; if (h) { this.at = h.point; this.tr = h.face.a / 3 | 0; } return h ? this.F.pc[this.tr] : -1; },
  take({ x0, y0, x1, y1 }) { // whole pieces count when most of what you see of them is inside the box
    const c = $('p-cv'), W = c.clientWidth, H = c.clientHeight, F = this.F, P = F.pos, v = new T.Vector3(), only = $('p-only').checked, whole = $('p-whole').checked, inn = [], rows = [], S = new Map(), glued = t => this.B[F.pc[t]].glued, see = i => { v.set(P[i], P[i + 1], P[i + 2]).project(this.cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; };
    for (let t = 0; t < F.n; t++) { if (only && this.lab[t]) continue; let X = 0, Y = 0, s = S.get(F.pc[t]); if (!s) S.set(F.pc[t], s = [1e9, 1e9, -1e9, -1e9]); for (let i = 0; i < 9; i += 3) { const [x, y] = see(t * 9 + i); X += x / 3; Y += y / 3; s[0] = Math.min(s[0], x); s[1] = Math.min(s[1], y); s[2] = Math.max(s[2], x); s[3] = Math.max(s[3], y); } rows.push(t); if (X > x0 && X < x1 && Y > y0 && Y < y1) inn.push(t); }
    const part = (a, b, lo, hi) => Math.max(0, Math.min(b, hi) - Math.max(a, lo)) / (b - a), ok = new Set(); for (const [p, s] of S) if (part(s[0] - 0.5, s[2] + 0.5, x0, x1) * part(s[1] - 0.5, s[3] + 0.5, y0, y1) > 0.6) ok.add(p); let cutL = whole ? inn.filter(t => glued(t) && !ok.has(F.pc[t])) : []; if (cutL.length < inn.length / 2) cutL = [];   // of a stuck-together lump, only what is in the box, and only when it is most of what is there
    const L = whole ? rows.filter(t => ok.has(F.pc[t])).concat(cutL) : inn; this.mark(L, whole && !cutL.length ? `${ok.size} piece${ok.size === 1 ? '' : 's'}` : 'Everything in the box'); },
  draw(dt) {
    const c = $('p-cv'), W = Math.min(innerWidth, Math.round(c.clientWidth)), H = Math.min(innerHeight, Math.round(c.clientHeight)); if (!W || !H) return; const pr = gl.getPixelRatio(), w = Math.round(W * pr), h = Math.round(H * pr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.t += dt; if (this.bot) { const r = this.sim, t = this.t; r.tur = Math.sin(t * 0.8) * 1.4; r.hood = 1.1 + Math.sin(t * 1.7) * 0.4; r.arm = clamp(Math.sin(t * 0.9) * 2 + 0.5, 0, 1); r.lift = clamp(Math.sin(t * 0.7) * 1.5, 0, 1); r.wall = clamp(Math.sin(t * 0.6 + 2) * 1.5, 0, 1); r.vx = 12; pose(this.bot, r, dt); }
    const s = this.R * 1.12 * Math.max(1, H / W) / this.zoom, y = this.F.size[1] / 2, k = this.cam; k.left = -s * W / H + this.px; k.right = s * W / H + this.px; k.top = s + this.py; k.bottom = -s + this.py; k.updateProjectionMatrix(); const e = clamp(this.el, -1.5707, 1.5707); k.up.set(...(Math.abs(e) > 1.57 ? [-Math.cos(this.az) * Math.sign(e), 0, -Math.sin(this.az) * Math.sign(e)] : [0, 1, 0])); k.position.set(Math.cos(e) * Math.cos(this.az) * 150, y + Math.sin(e) * 150, Math.cos(e) * Math.sin(this.az) * 150); k.lookAt(0, y, 0); k.updateMatrixWorld();
    if (this.look) { const [x, z] = this.look; this.look = null; const p = this.hit(x, z); if (p !== this.hot) { this.hot = p; this.show(); } }
    gl.shadowMap.enabled = false; gl.setViewport(0, 0, W, H); gl.setScissor(0, 0, W, H); gl.setScissorTest(true); gl.render(this.scene, k); gl.setScissorTest(false); gl.setViewport(0, 0, innerWidth, innerHeight); gl.shadowMap.enabled = true; c.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, w, h);
  },
  done() {
    const r = this.r, lab = this.lab, was = this.was, m = this.model(), old = cadBox(r.model).size, p = { ...params(r) }, on = [], neu = i => lab.includes(i) && !was.includes(i); if (!lab.some(Boolean)) delete m.j;
    for (const [i, k, v, t] of [[1, 'shooter', 'turret', 'turret'], [6, 'mech', 'yes', 'flower mech'], [7, 'lift', 'yes', 'flower lift'], [8, 'blocker', 'yes', 'ball blocker']]) if (neu(i) && p[k] !== v && !(i === 1 && p[k] === 'dual')) { p[k] = v; on.push(t); }
    const now = cadBox(m).size; if (now.some((v, a) => Math.abs(v - old[a]) > 0.05)) Object.assign(p, fitBox(m)); r.model = m; r.p = BB.cleanParams(r.base, p); const kept = saveShelf(); stale(); this.close(); showRobots(); $('tune').open = true;
    say(lab.some(Boolean) ? `Saved your labels.${on.length ? ` The ${on.join(' and ')} setting is now on.` : ''}${kept ? '' : ' It is too big for this browser to remember, so export it to keep it.'}` : 'Saved. No parts are labeled.');
  }
};
{
  $('p-labels').querySelector('div').innerHTML = LABELS.map((l, i) => `<label><input type="radio" name="p-label" id="p-l${i}"><span><i style="background:#${l[3]}"></i><b>${l[1]}</b><small>${l[2]}</small><em id="p-n${i}"></em></span></label>`).join(''); LABELS.forEach((_, i) => { $('p-l' + i).onchange = () => pick.setLabel(i); });
  $('blabel').onclick = () => pick.open(); for (const t of ['tap', 'paint', 'box', 'move']) $('p-' + t).onchange = () => pick.setTool(t); $('p-only').onchange = () => pick.show();
  for (const [k, a, e] of [['front', 0, 0], ['side', Math.PI / 2, 0], ['back', Math.PI, 0], ['top', Math.PI, 1.5707]]) $('p-v' + k).onclick = () => Object.assign(pick, { az: a, el: e, px: 0, py: 0, zoom: 1 });
  $('p-undo').onclick = () => { const l = pick.past.pop(); if (l) { pick.lab = l; pick.show(); pick.tell('Undone.'); } }; $('p-clear').onclick = () => { pick.past.push(pick.lab.slice()); pick.lab.fill(0); pick.dirty = true; pick.show(); pick.tell('All labels removed. Undo brings them back.'); };
  $('p-done').onclick = () => pick.done(); $('p-no').onclick = () => { const b = $('p-no'); if (pick.dirty && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to lose changes'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Cancel'; }, 3000); return; } b.dataset.sure = ''; b.textContent = 'Cancel'; pick.close(); };
  const join = (k, v) => { pick.j = okJoin({ ...pick.j, [k]: v }); pick.dirty = true; later(rebuild, 60); }, rebuild = () => { if (pick.on && pick.tool === 'move') pick.build(); }; for (const k of ['x', 'z']) $('p-j' + k).oninput = e => join(k, +e.target.value); for (let i = 0; i < 4; i++) $('p-f' + i).onchange = () => join('face', i); for (const k of ['up', 'down']) $('p-a' + k).onchange = () => join('arm', k);
  const c = $('p-cv'), rect = $('p-rect'), P = new Map(), at = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }; let from = null, moved = false, slid = false, wet = false;
  const unit = () => (pick.cam.top - pick.cam.bottom) / c.clientHeight, boxOf = (a, b) => ({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) });
  const zoom = (k, x, y) => { const z = clamp(pick.zoom * k, 0.6, 12), q = unit(), f = 1 - pick.zoom / z; pick.px += (x - c.clientWidth / 2) * q * f; pick.py -= (y - c.clientHeight / 2) * q * f; pick.zoom = z; };
  c.onpointerdown = e => { e.preventDefault(); c.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); if (P.size === 1) { from = at(e); moved = false; slid = e.button === 2 || e.shiftKey; wet = pick.tool === 'paint' && !slid && pick.stroke(from); } else { if (wet) { wet = false; $('p-undo').onclick(); } moved = true; from = null; rect.hidden = true; } };
  c.onpointermove = e => { const q = at(e), o = P.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') { if (pick.tool === 'tap') pick.look = q; else if (pick.tool === 'paint') pick.ring(q); } return; }
    if (P.size === 2) { const n = [...P.keys()].find(k => k !== e.pointerId), b = P.get(n), d0 = Math.hypot(o[0] - b[0], o[1] - b[1]) || 1, d1 = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1, u = unit(); pick.px -= (q[0] - o[0]) / 2 * u; pick.py += (q[1] - o[1]) / 2 * u; zoom(d1 / d0, (q[0] + b[0]) / 2, (q[1] + b[1]) / 2); P.set(e.pointerId, q); return; }
    P.set(e.pointerId, q); if (!from) return; if (wet) { pick.paint(o, q); pick.ring(q); return; } if (!moved && Math.hypot(q[0] - from[0], q[1] - from[1]) < 5) return; moved = true;
    if (slid) { const u = unit(); pick.px -= (q[0] - o[0]) * u; pick.py += (q[1] - o[1]) * u; } else if (pick.tool === 'box') { const b = boxOf(from, q); rect.classList.remove('ring'); rect.hidden = false; Object.assign(rect.style, { left: b.x0 + 'px', top: b.y0 + 'px', width: b.x1 - b.x0 + 'px', height: b.y1 - b.y0 + 'px' }); } else { pick.az += (q[0] - o[0]) * 0.01; pick.el = clamp(pick.el + (q[1] - o[1]) * 0.01, -1.5, 1.5); } };
  const up = e => { if (!P.delete(e.pointerId)) return; const a = from, w = wet; if (!P.size) from = null; wet = false; if (w) { rect.hidden = true; pick.tell(`Painted ${LABELS[pick.now][1]}. Turn the robot to check the other side.`); return; } rect.hidden = true; if (!a || P.size || slid || e.type === 'pointercancel' || !pick.on) return; const q = at(e); if (pick.tool === 'box') { if (moved) pick.take(boxOf(a, q)); else pick.tell('Drag to draw a box around the part.'); } else if (pick.tool === 'tap' && !moved) pick.tap(...q); };
  c.onpointerup = c.onpointercancel = up; c.onpointerleave = () => { if (pick.tool === 'paint') pick.ring(); if (pick.on && pick.hot >= 0) { pick.hot = -1; pick.show(); } }; c.oncontextmenu = e => e.preventDefault(); c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), ...at(e)); }, { passive: false });
}
// ---- starting spot ---- the map is your half seen from your drivers: up is toward the other alliance, right is toward the audience
if (!cfg.slow) { cfg.slow = 1; const m = cfg.mods.star; if (m && m.p && m.p.rate === 3.7) m.p.rate = 1.9; save(); }   // the StarterBot's normal launch rate used to be 3.7; do this once
if (!cfg.fast) { cfg.fast = 1; const m = cfg.mods.turret; if (m && m.p && m.p.rate === 3.7) m.p.rate = 16; save(); }   // the same for the Turret bot, now 16
if (!cfg.sure) { cfg.sure = 1; for (const k in cfg.mods) { const p = cfg.mods[k] && cfg.mods[k].p; if (p) p.acc = p.accm = 100; } for (const r of mine) if (r.p) r.p.acc = r.p.accm = 100; if (mine.length) saveShelf(); save(); }   // once: every shooter now makes 100% of its shots, saved robots too
if (touch && !cfg.touchFire) { cfg.touchFire = 1; if (cfg.fire === 'off') cfg.fire = 'on'; save(); }   // phones and tablets start with the autoscorer on; turning it off after that sticks
if (!cfg.fast) { cfg.fast = 1; const m = cfg.mods.turret; if (m && m.p && m.p.speed === 5.3) m.p.speed = 9.6; save(); }   // the turret bot's normal speed used to be 5.3; do this once
if (!cfg.quad) { cfg.quad = 1; const m = cfg.mods.turret; if (m && m.p && m.p.intakes === 'two') m.p.intakes = 'four'; save(); }   // the turret bot's intake used to be front and back; do this once
if (cfg.start && !(Number.isFinite(cfg.start.at) && Number.isFinite(cfg.start.h))) cfg.start = null;
const startNow = () => { const r = robot(), s = BB.makeSpec(r.base, allowed(r)), p = BB.startPose(s, 'red', cfg.start, legalNow()), deg = Math.round(p.h * 180 / Math.PI); return { s, p, at: cfg.start ? cfg.start.at : 4 * 72 + p.x, h: cfg.start ? cfg.start.h : deg }; };
const facing = d => ['away from your drivers', 'away and right', 'right', 'back and right', 'back at your drivers', 'back and left', 'left', 'away and left'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
function drawStart() {
  const { s, p, at, h } = startNow(), blue = cfg.alliance === 'blue', col = blue ? '#1c4fc4' : '#d3202e', L = s.hl, W = s.hw, dot = (x, z, r, c) => `<circle cx="${z}" cy="${-x}" r="${r}" fill="${c}"/>`;
  let g = ''; for (let i = -2; i <= 2; i++) g += `<path d="M${i * 24} 0V72"/>`; for (const y of [24, 48]) g += `<path d="M-72 ${y}H72"/>`;
  const Q = BB.LOADING.red, F = BB.FLOWERS.filter(f => f.x < 0).map(f => dot(f.x, f.z, 3, '#3c8b3a') + dot(f.x, f.z, 1.4, '#ffd21f')).join(''), pile = [0, 1, 2, 3].map(i => dot(-70.5 + i * 2.85, 70.5, 1.4, '#ffd21f')).join('');
  $('startmap').innerHTML = `<rect x="-72" y="0" width="144" height="72" fill="#8b8d90"/><g stroke="#76787b" stroke-width=".5">${g}</g><rect x="${Q.z0}" y="${-Q.x1}" width="${Q.z1 - Q.z0}" height="${Q.x1 - Q.x0}" fill="none" stroke="${col}" stroke-width="1.2"/><path d="M-19.5 24.2H19.5M0 0V24.2" stroke="#4b4d50" stroke-width="1.6"/><rect x="-22" y="6" width="44" height="13" fill="${col}" fill-opacity=".45"/><text x="0" y="15.4" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">Hive</text>${F}${pile}<path d="M-72 0V72H72V0" fill="none" stroke="#17150f" stroke-width="1.6"/>`
    + `<g transform="translate(${p.z} ${-p.x}) rotate(${p.h * 180 / Math.PI})"><rect x="${-W}" y="${-L}" width="${2 * W}" height="${2 * L}" rx="1.5" fill="${col}" stroke="#fff" stroke-width="1"/><path d="M0 ${-L + 2}L4.6 ${-L + 9}H-4.6Z" fill="#fff"/><circle id="nose" cx="0" cy="${-L - 5}" r="4.5" fill="#fff" stroke="#17150f" stroke-width="2"/></g>`;
  $('sat').value = at; $('shead').value = h; $('v-shead').textContent = h + '°, ' + facing(h); $('v-sat').textContent = p.x < -72 + L + W + 1 && at >= 72 && at <= 216 ? 'Driver wall' : at < 144 ? 'Left wall' : 'Right wall'; $('sreset').disabled = !cfg.start;
}
const setStart = v => { const c = startNow(); cfg.start = v && { at: c.at, h: c.h, ...v }; save(); stale(); drawStart(); };
$('sat').max = BB.START_LEN; $('sat').oninput = e => setStart({ at: +e.target.value }); $('shead').oninput = e => setStart({ h: +e.target.value }); $('sreset').onclick = () => setStart(null);
{ // drag the robot along the walls, or the white dot to turn it
  const m = $('startmap'); let turn = false;
  const at = e => { const q = m.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(q); return { x: -p.y, z: p.x }; };
  const go = e => { const q = at(e), p = startNow().p; if (turn) { if (Math.hypot(q.x - p.x, q.z - p.z) > 3) { const d = Math.round(Math.atan2(q.z - p.z, q.x - p.x) * 36 / Math.PI) * 5; setStart({ h: d === -180 ? 180 : d }); } return; }
    const x = clamp(q.x, -72, 0), z = clamp(q.z, -72, 72), side = x + 72, left = z + 72, right = 72 - z; setStart({ at: Math.round(side <= left && side <= right ? 144 + z : left < right ? -x : 288 + x) }); };
  m.onpointerdown = e => { const q = at(e), { s, p } = startNow(), k = s.hl + 5; turn = Math.hypot(q.x - p.x - Math.cos(p.h) * k, q.z - p.z - Math.sin(p.h) * k) < 7; m.setPointerCapture(e.pointerId); e.preventDefault(); if (turn || Math.hypot(q.x - p.x, q.z - p.z) > Math.min(s.hl, s.hw)) go(e); };
  m.onpointermove = e => { if (m.hasPointerCapture(e.pointerId)) go(e); };
}
// ---- best possible score ----
let result = null, simJob = 0;
function stale() { result = null; simJob++; $('simout').hidden = $('watch').hidden = true; $('bsim').disabled = false; $('bsim').textContent = 'Simulate best possible score'; $('simnote').textContent = 'Plays full matches with a driver who never misses, never hesitates and has the field alone.'; }
$('bsim').onclick = async () => {
  stale(); const r = robot(), p = allowed(r), id = simJob, plans = BB.planRuns(p).map(q => ({ ...q, startAt: cfg.start, stock: stockNow(), tipx: tipNow(), legal: legalNow() })), out = [], total = plans.length, left = plans.slice(); $('bsim').disabled = true;
  if (!BB.makeSpec(r.base, p).can && p.zone !== 'any') $('simnote').textContent = 'This shooter cannot reach the hive, so expect only parking points.';
  const show = () => { $('bsim').textContent = `Playing match ${Math.min(total, out.length + 1)} of ${total}`; }; show();
  const lane = () => new Promise(done => { // one background worker; falls back to this page if workers are blocked
    let w, cur; const next = () => { if (id !== simJob || !(cur = left.shift())) { if (w) w.terminate(); done(); return; } w.postMessage({ bot: r.base, params: p, alliance: cfg.alliance, plan: cur }); };
    try { w = new Worker(SIMJS); } catch (e) { done(); return; }
    w.onmessage = e => { if (id !== simJob) { w.terminate(); done(); return; } out.push(e.data); show(); next(); }; w.onerror = e => { e.preventDefault(); if (cur) left.unshift(cur); w.terminate(); done(); }; next();
  });
  await Promise.all(Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 2, 1, 4) }, lane));
  while (left.length && id === simJob) { await new Promise(q => setTimeout(q, 30)); if (id !== simJob) break; out.push(BB.bestRun(r.base, p, cfg.alliance, left.shift())); show(); }
  if (id !== simJob) return; out.sort((a, b) => b.score.total - a.score.total); result = out[0]; const s = result.score, box = $('simout'); box.textContent = '';
  const add = (t, v, tag = 'div') => { const d = document.createElement(tag), a = document.createElement('span'), b = document.createElement('b'); a.textContent = t; b.textContent = v; d.append(a, b); box.append(d); }, big = document.createElement('strong'); big.textContent = s.total + ' points'; box.append(big);
  add(`Auto hive tips (${s.autoTips})`, s.autoTips * 20); add(`Teleop hive tips (${s.teleTips})`, s.teleTips * 20); add('Leaving and parking', s.leave + s.autoPark + s.park); if (s.flower + s.bottom) add('Flowers', s.flower + s.bottom); if (s.cell) add('Left in the raised cell', s.cell); if (s.garden) add('Garden', s.garden);
  $('simnote').textContent = `Best of ${total} perfect matches by ${nameOf(r)} alone, with no partner and no fouls${result.opts.stock ? ', and unlimited pollen and nectar' : ''}. It launched ${result.shots} balls.`; box.hidden = $('watch').hidden = false; $('bsim').disabled = false; $('bsim').textContent = 'Simulate again';
};
let playing = false, paused = false, ended = false, watching = false;
const fireRow = () => { $('fire').disabled = cfg.aim === 'manual'; $('firenote').textContent = cfg.aim === 'manual' ? 'Needs AprilTag auto-aim.' : cfg.fire === 'enough' ? 'Shoots by itself, and stops once the hive has enough balls to tip, counting the ones in the air. ' + (touch ? 'Launch' : 'Space') + ' still shoots.' : 'Shoots by itself whenever the ball will go in. You just drive and collect.'; };
// The autoshooter can be changed before or during a match. A guest's choice goes to the host with their controls
const FIRE = ['off', 'on', 'enough'], setFire = (v, from) => { const k = from === 'pfire' ? rec && !anyRec() ? 'rfire' : 'fire' : from; cfg[k] = v; save(); $(k + '-' + v).checked = true; fireRow(); if (playing && !watching && !(mp.on && mp.watch)) { const o = sim.me.o; o.playerFire = v !== 'off'; o.enough = v === 'enough'; } };
// Robots that shoot out of their back start with their front to the wall, so their bot camera looks past the shooter unless you turn it around
const rear = r => r.s.fixed && r.s.face < 0 && cfg.cside !== 'front' ? -1 : 1, turnCam = () => { if (!document.body.classList.contains('backshot')) return; cfg.cside = cfg.cside === 'front' ? 'shoot' : 'front'; save(); $('cside-' + cfg.cside).checked = true; view.first = true; if (view.mode !== 'chase') view.mode = 'chase'; toast('Bot camera looks past the ' + (cfg.cside === 'front' ? 'intake' : 'shooter')); };
for (const d of document.querySelectorAll('.seg[data-n]')) { const n = d.dataset.n; d.innerHTML = d.dataset.o.split('|').map(o => { const [v, t] = o.split(':'); return `<label><input type="radio" id="${n}-${v}" name="${n}" value="${v}"${String(cfg[n]) === v ? ' checked' : ''}><span>${t}</span></label>`; }).join(''); d.onchange = e => { if (n === 'fire' || n === 'rfire' || n === 'pfire') { setFire(e.target.value, n); return; } if (n === 'psteer') { const k = rec && !anyRec() ? 'rsteer' : 'steer'; cfg[k] = e.target.value; save(); $(k + '-' + cfg[k]).checked = true; return; } cfg[n] = e.target.value; save(); fireRow(); if (n === 'cside') view.first = true; if (n === 'mlevel' || n === 'mfill' || n === 'mpub' || n === 'mpcpu' || n === 'tcpu') mp.publish(); if (n === 'rkind') board.open(); if (n === 'mode') bestLine(); if (n === 'srule') { stale(); syncKnobs(); buildPreview(); bestLine(); } if (n === 'stock') { stale(); bestLine(); } if (n === 'alliance') { stale(); buildPreview(); } }; }
fireRow();
showRobots(); const bestKey = (solo, stock, legal) => 'best' + (solo ? 't' : '') + (stock ? 'u' : '') + (legal ? 'l' : ''), bestLine = () => { const u = stockNow(), t = cfg.mode === 'timed', v = cfg[bestKey(t, u, legalNow())]; $('best').textContent = v ? `Your best ${t ? 'timed practice' : 'alliance'} score${u ? ' with unlimited balls' : legalNow() ? ' with legal settings' : ''}: ${v}` : ''; };
const toast = (t, c = '') => { const p = document.createElement('p'); p.textContent = t; p.className = c; $('toast').append(p); while ($('toast').children.length > 3) $('toast').firstChild.remove(); setTimeout(() => p.remove(), 2300); };
const CAMS = ['driver', 'chase', 'top', 'free'], CN = { driver: 'Driver station camera', chase: 'Chase camera, robot-centric steering', top: 'Overhead camera', crowd: 'Audience camera' };
// The audience can watch from its seat, from behind either drivers' wall, from above, or follow any robot
const seatOf = r => (r.a === 'red' ? 0 : 2) + r.i, seatCams = () => [['crowd', 'Audience'], ['red', 'Red drivers'], ['blue', 'Blue drivers'], ['top', 'Overhead'], ...sim.robots.map(r => ['r' + seatOf(r), teamOf(r) || SEATS[seatOf(r)], r.a, SEATS[seatOf(r)]]), ['free', 'Free camera']];
const showCams = () => { const B = $('cams'), L = view.sat ? seatCams() : []; if (L.length && !L.some(c => c[0] === view.mode)) view.mode = 'crowd'; B.textContent = ''; B.hidden = !L.length;
  L.forEach(([m, t, a, s], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = a || (m === 'red' || m === 'blue' ? m : ''); b.setAttribute('aria-pressed', m === view.mode); b.title = (s ? 'Follow ' + s : t) + ', key ' + (i + 1); if (s) b.setAttribute('aria-label', `Follow ${s}, team ${t}`); b.onclick = () => { setCam(m); }; B.append(b); }); };
const setCam = m => { if (m === 'free' && view.mode !== 'free') free.from(); view.mode = m; free.show(); if (pad.kind) { const k = pad.kind; pad.kind = ''; pad.list(k); } if (m === 'free') free.hint(); if (view.sat) { view.first = true; seatCams().forEach((c, i) => $('cams').children[i] && $('cams').children[i].setAttribute('aria-pressed', c[0] === m)); if (document.activeElement && $('cams').contains(document.activeElement)) document.activeElement.blur(); } else if (m !== 'free') toast(CN[m]); };
// field of view of the camera that follows a robot: one slider with the other settings and one in the pause menu, where the change shows right away
const FOV = [40, 110, 62], syncFov = () => { cfg.fov = clamp(Math.round(+cfg.fov) || FOV[2], FOV[0], FOV[1]); for (const e of document.querySelectorAll('.fov')) { e.querySelector('input').value = cfg.fov; e.querySelector('b').textContent = cfg.fov + '°' + (cfg.fov === FOV[2] ? ', normal' : ''); } };
for (const e of document.querySelectorAll('.fov input')) e.oninput = () => { cfg.fov = +e.value; syncFov(); save(); if (playing && !view.sat && view.mode !== 'chase') { view.mode = 'chase'; view.first = true; toast(CN.chase); } }; syncFov();
const DFOV = [30, 100, 58], syncDfov = () => { cfg.dfov = clamp(Math.round(+cfg.dfov) || DFOV[2], DFOV[0], DFOV[1]); for (const e of document.querySelectorAll('.dfov')) { e.querySelector('input').value = cfg.dfov; e.querySelector('b').textContent = cfg.dfov + '°' + (cfg.dfov === DFOV[2] ? ', normal' : ''); } };   // the same for the driver station camera
for (const e of document.querySelectorAll('.dfov input')) e.oninput = () => { cfg.dfov = +e.value; syncDfov(); save(); if (playing && !view.sat && view.mode !== 'driver') { setCam('driver'); view.first = true; } }; syncDfov();
// hive tip speed: the slider moves over these stops, so 1x sits in the middle
const TIPS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.25, 1.5, 2, 3, 4, 5, 6, 8, 10], syncTip = () => { const e = $('tipx'); let i = TIPS.indexOf(+cfg.tipx); if (i < 0) i = TIPS.indexOf(1); cfg.tipx = TIPS[i]; e.max = TIPS.length - 1; e.value = i; $('v-tipx').textContent = cfg.tipx + 'x' + (cfg.tipx === 1 ? ', normal' : ''); e.setAttribute('aria-valuetext', $('v-tipx').textContent); };
$('tipx').oninput = e => { cfg.tipx = TIPS[+e.target.value]; syncTip(); save(); stale(); }; syncTip();
for (const e of document.querySelectorAll('.env')) { for (const k in ENVS) e.add(new Option(ENVS[k].name, k)); e.onchange = () => { cfg.env = e.value; save(); pickEnv(); }; }
function pickEnv() { if (!Object.prototype.hasOwnProperty.call(ENVS, cfg.env)) cfg.env = 'arena'; setEnv(cfg.env); for (const e of document.querySelectorAll('.env')) e.value = cfg.env; }
pickEnv();
const nextCam = () => { const L = view.sat ? seatCams().map(c => c[0]) : CAMS; setCam(L[(L.indexOf(view.mode) + 1) % L.length]); };
// Not on an alliance: you sit in the audience and your camera starts there. Back on a robot, the camera you had before returns.
const takeSeat = sit => { if (!sit && view.back === 'free') view.back = 'driver'; if (!sit && !view.sat && view.mode === 'free') view.mode = 'driver'; setTimeout(free.show); document.body.classList.toggle('sit', sit); if (sit === !!view.sat) { showCams(); return; } view.sat = sit; if (sit) { view.back = view.mode; view.mode = 'crowd'; } else view.mode = view.back || 'driver'; view.first = true; showCams(); };
const setMute = () => { mute = !mute; $('bmute').textContent = mute ? 'Sound off' : 'Sound on'; if (mute) hush(); };
const setPause = p => { if (!playing || ended) return; if (chatOver()) $('people').hidden = true; { const v = cfg[rec && !anyRec() ? 'rfire' : 'fire']; $('pfire-' + v).checked = true; $('pfirebox').hidden = $('psteerbox').hidden = watching || mp.on && mp.watch; $('psteer-' + (opt('steer') === 'robot' ? 'robot' : 'field')).checked = true; $('psteernote').hidden = view.mode !== 'chase'; $('pfirebox').disabled = !sim.me.o.autoAim; } mp.redoBtn(); if (mp.on && !rep.on) { $('ptitle').textContent = 'Match menu'; $('restart').hidden = !mp.host; $('restart').textContent = mp.tour ? 'Stop this match without a score' : 'End match, back to lobby'; $('quit').textContent = mp.tour ? 'Leave tournament' : 'Leave match'; pauseOpen = p; $('pause').hidden = !p; keys.clear(); return; } $('ptitle').textContent = 'Paused'; $('restart').hidden = false; $('restart').textContent = 'Restart'; $('quit').textContent = rep.on ? rep.back() : 'Back to setup'; pauseOpen = paused = p; $('pause').hidden = !p; keys.clear(); if (p) hush(); };
let pauseOpen = false, at = 'home'; const chatOver = () => !$('people').hidden && $('people').classList.contains('over'), closeChat = () => { $('people').hidden = true; if (playing && !ended && pauseOpen) $('pause').hidden = false; };
const screen = n => { if (at !== n) $(n).scrollTop = 0; at = n; rec = n === 'rec'; if (n !== 'menu') recSet = false; if (rec) board.open(); for (const k of ['home', 'menu', 'mp', 'rec', 'people', 'reps']) $(k).hidden = k !== n; $('people').classList.remove('over'); if (n === 'reps') rep.open(); if (n === 'people') { $('a-home').textContent = 'Back to home'; SOCIAL.open(); } if (n !== 'mp') { $('menu').classList.toggle('forMp', !!mp.code); $('menu').classList.toggle('forRec', recSet); syncKnobs(); drawStart(); } $('go').textContent = $('go2').textContent = mp.code || recSet ? 'Done' : 'Start'; $('mhome').textContent = mp.code ? 'Back to lobby' : recSet ? 'Back to World record' : 'Back to home'; };
const demo = n => { hush(); rep.stop(); tape.drop(); pauseOpen = false; if (playing && !ended && !watching && sim.o.mode === 'match' && sim.live() && !mp.on) cue('foghorn'); playing = false;   // match stopped
  ended = false; paused = false; $('hud').hidden = $('pause').hidden = $('end').hidden = true; screen(typeof n === 'string' ? n : at); $('toast').textContent = ''; bestLine(); watching = false; load({ allAI: true, level: 1, seed: (Math.random() * 1e6 | 0) + 1 }); sim.start(); };
// Your robot rehearses its autonomous period before the match and keeps the best plan. Gives up after a few seconds with the best so far.
let planning = false;
async function rehearse(o) {
  const plans = BB.autoPlans(o.params), end = performance.now() + 5000, left = plans.slice(), out = [], W = []; let stop;
  const timeUp = new Promise(q => { stop = setTimeout(q, 5000); }), lane = () => new Promise(done => {
    let w, cur; const next = () => { if (!(cur = left.shift())) return done(); w.postMessage({ auto: { ...o, ...cur } }); };
    try { w = new Worker(SIMJS); } catch (e) { return done(); } W.push(w); w.onmessage = e => { out.push({ p: cur, v: e.data.value }); next(); }; w.onerror = e => { e.preventDefault(); if (cur) left.unshift(cur); done(); }; next();
  });
  await Promise.race([Promise.all(Array.from({ length: clamp((navigator.hardwareConcurrency || 4) - 2, 1, 4) }, lane)), timeUp]); clearTimeout(stop); for (const w of W) w.terminate();
  while (left.length && performance.now() < end && out.length < plans.length) { const p = left.shift(); out.push({ p, v: BB.tryAuto({ ...o, ...p }).value }); await new Promise(q => setTimeout(q, 0)); }
  return out.length ? out.sort((a, b) => b.v - a.v)[0].p : plans[0];
}
const restart = () => { if (rep.on) { rep.again(); return; } if (playing && !paused && !ended && !watching && opt('mode') !== 'practice' && opt('autop') === 'run') setPause(true); play(watching ? { opts: lastRun } : null); };   // hold the old match still while the new auto is rehearsed
const play = async watch => {
  if (planning) return;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {}
  const R = rec && !anyRec() ? { built: true, id: 'turret', base: 'turret' } : robot(); watching = !!(watch && watch.opts);
  if (watching) lastRun = watch.opts;
  const o = watching ? null : { bot: R.base, params: rec && !anyRec() ? recParams() : allowed(R), legal: legalNow(), mode: opt('mode') === 'timed' ? 'match' : opt('mode'), solo: opt('mode') === 'timed', alliance: opt('alliance'), level: +cfg.level, cpu: cfg.cpu, autoAim: opt('aim') === 'auto', playerAuto: opt('autop') === 'run', playerDrive: opt('autop') === 'drive', playerFire: opt('fire') !== 'off', enough: opt('fire') === 'enough', startAt: opt('start'), stock: opt('stock') === 'on' && !legalNow(), tipx: tipNow(), seed: rec ? 2027 : (Math.random() * 1e6 | 0) + 1 };   // a record run starts the same for everyone
  if (o && opt('mode') !== 'practice' && opt('autop') === 'run') { const B = ['go', 'go2', 'rgo', 'again', 'restart'].map($), T = B.map(b => b.textContent); planning = true; B.forEach(b => { b.disabled = true; b.textContent = 'Rehearsing auto'; }); const was = at + $(at).hidden; try { Object.assign(o, await rehearse(o)); } finally { planning = false; B.forEach((b, i) => { b.disabled = false; b.textContent = T[i]; }); } if (at + $(at).hidden !== was) return; }   // left the screen while it was thinking
  load({ ...(watching ? watch.opts : o), model: R.model, col: colOf(R) });
  playing = true; ended = false; paused = pauseOpen = false; intakeOn = true; wallUp = false; $('padwall').hidden = !sim.me.s.block; keys.clear(); $('menu').hidden = $('rec').hidden = $('end').hidden = $('pause').hidden = true; $('hud').hidden = false; $('pts').hidden = touch || innerWidth < 1150; $('toast').textContent = ''; if (document.activeElement) document.activeElement.blur();
  takeSeat(false); hush(); if (watching || opt('mode') === 'practice') tape.drop(); else tape.start(); sim.start(); if (rec) board.start(); if (!watching && opt('mode') !== 'practice') gradeStart(); toast(watching ? 'Perfect driver, alone on the field' : opt('mode') !== 'practice' ? (opt('autop') === 'run' ? 'Auto: your robot runs its own program' : opt('autop') === 'drive' ? 'Auto: you are driving' : 'Auto: hands off for 30 seconds') : 'Free practice: no clock', 'h');
};
$('menu').onsubmit = e => { e.preventDefault(); if (mp.code) { mp.me(); screen('mp'); } else if (recSet) screen('rec'); else play(); }; $('again').onclick = $('restart').onclick = () => mp.on ? mp.toLobby() : restart(); $('watch').onclick = () => { if (result) play(result); }; $('quit').onclick = $('quit2').onclick = () => rep.on ? demo(rep.from) : mp.on ? mp.leave() : demo(rec ? 'rec' : 'menu'); $('resume').onclick = () => setPause(false); $('padfix').onclick = $('padfix0').onclick = () => pad.reset();
$('bcam').onclick = () => { nextCam(); $('bcam').blur(); }; $('bfly').onclick = () => { free.swap(); $('bfly').blur(); }; $('bmute').onclick = () => { setMute(); $('bmute').blur(); }; $('bpause').onclick = () => setPause(true);
const P = BB.PTS, WAYS = [
  ['Auto, first 30 seconds', [['Robot leaves the wall', P.leave], ['Robot parks in your loading zone', P.park], ['Each hive tip', P.tip]]],
  ['Teleop, 2 minutes', [['Each hive tip', P.tip]]],
  ['When the match ends', [['Each ball left in your raised cell', P.cell], ['Each ball in a flower you own (top nectar is yours)', P.flower], ['Bottom nectar in a flower is yours', P.bottom], ['Each ball in your garden', P.garden], ['Robot parks in your loading zone', P.park]]],
  ['Fouls: the other alliance gets', [['Pinning a robot for 3 seconds, and every 3 seconds after', P.major], ['Hitting a robot on its side in auto', P.major], ['Shooting nectar into a flower before the last minute', P.major]]],
  ['Ranking points', [['Win the match', '3 RP'], ['Tie the match', '1 RP'], ['Swarm: 16 points from leaving and parking', '1 RP'], ['Pollinator 1: 4 hive tips', '1 RP'], ['Pollinator 2: 7 hive tips', '1 RP']]]];
const ways = WAYS.map(([h, l]) => `<h2>${h}</h2>` + l.map(([t, v]) => `<div><span>${t}</span><b>${typeof v === 'number' ? '+' + v : v}</b></div>`).join('')).join('');
$('pts').innerHTML = ways; $('ways').innerHTML = '<legend>Ways to score</legend>' + ways;
$('bpts').onclick = () => { $('pts').hidden = !$('pts').hidden; $('bpts').blur(); };
let lastRun = null;
const NAME = { red: 'Red', blue: 'Blue' };
// ---- the referee ---- a big card for every foul, and a countdown while a robot is being pinned
let calls = [], callT = 0, pinT = 0;
const FOULS = { G421: 'Pinning', G402: 'Contact in auto', G410: 'Nectar too early' }, foulName = e => FOULS[String(e.rule).slice(0, 4)] || 'Foul';
const driven = r => !!r && r === sim.me && !(mp.on && mp.watch) && !watching, whoIs = r => r ? SEATS[seatOf(r)] + (teamOf(r) ? ' (' + teamOf(r) + ')' : '') : '';
const line = (box, tag, text) => { const e = document.createElement(tag); e.textContent = text; box.append(e); };
function refCall(e) {
  const r = sim.robots.find(r => r.id === e.id), me = driven(r), B = $('call'), text = String(e.rule).replace(/^G\d+: /, ''); calls.push({ a: e.a, name: foulName(e), pts: e.pts });
  B.className = e.a; B.textContent = ''; line(B, 'b', (e.pts >= BB.PTS.major ? 'Major foul' : 'Minor foul') + (me ? ' on you' : '')); line(B, 'span', (whoIs(r) || NAME[e.a] + ' alliance') + ': ' + text); line(B, 'em', `+${e.pts} to ${e.a === 'red' ? 'Blue' : 'Red'}`); B.hidden = false; clearTimeout(callT); callT = setTimeout(() => { B.hidden = true; }, me ? 4200 : 3200);
}
function pinNote(e) {
  const p = sim.robots.find(r => r.id === e.id), v = sim.robots.find(r => r.id === e.v), B = $('pin'); clearTimeout(pinT); if (e.type === 'pinOff' || !p || !v) { B.hidden = true; return; }
  const me = driven(p), him = driven(v); if (!me && !him && !B.hidden && /me|him/.test(B.className)) return;   // your own count comes first
  B.className = me ? 'me' : him ? 'him' : ''; B.textContent = ''; line(B, 'b', String(e.n)); line(B, 'span', me ? 'You are pinning! Back up' : him ? 'You are being pinned' : `${SEATS[seatOf(p)]} is pinning ${SEATS[seatOf(v)]}`); B.hidden = false; if (me) tone(880, 0.09, 0.1, 'square'); pinT = setTimeout(() => { B.hidden = true; }, 1500);
}
function events() {
  for (const e of sim.events) {
    if (!playing) continue; tape.note(e); if ((e.type === 'shot' || e.type === 'grab') && e.id !== sim.me.id) continue; if (sfx[e.type]) sfx[e.type](e);
    if (e.type === 'tip') toast(NAME[e.a] + ' hive tips' + (sim.phase === 'settle' || sim.phase === 'done' ? ' after the buzzer' : '') + ', +20', e.a);
    if (e.type === 'foul') refCall(e); if (e.type === 'pin' || e.type === 'pinOff') pinNote(e);
    if (rep.on && (e.type === 'autoEnd' || e.type === 'teleop')) { toast(e.type === 'teleop' ? 'Teleop' : 'Auto over', 'h'); continue; }
    if (e.type === 'autoEnd') toast('Auto over, robots hold still', 'h'); if (e.type === 'teleop') toast((mp.on ? sim.me.o.playerDrive && !mp.watch : opt('autop') === 'drive') ? 'Teleop: go' : 'Teleop: you have control', 'h'); if (e.type === 'endgame') toast('One minute: nectar may go in flowers', 'h'); if (e.type === 'twenty') toast('20 seconds left', 'h'); if (e.type === 'ten') toast('10 seconds, park in your loading zone', 'h');
    if (e.type === 'done') finish();
  }
  sim.events.length = 0;
}
const RI = { cup: '<path fill="currentColor" d="M6 3h12v2h4v3c0 2.600-1.900 4.600-4.400 4.900A6 6 0 0 1 13.300 15.800V18H17v3H7v-3h3.700v-2.200A6 6 0 0 1 6.400 12.900C3.900 12.600 2 10.600 2 8V5h4zm0 4H4v1c0 1.300.8 2.400 2 2.800zm12 0v3.800c1.200-.4 2-1.500 2-2.800V7z"/>',
  bot: '<path fill="currentColor" fill-rule="evenodd" d="M11 2h2v4h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4zM8.500 9.500v3h2.500v-3zm4.500 0v3h2.500v-3zM8 15.500V17h8v-1.500zM1.500 10H4v6H1.500zM20 10h2.500v6H20z"/>',
  hive: n => `<path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M2.500 10.500 12 4l9.500 6.500V20h-19z"/><text x="12" y="18" text-anchor="middle" font-size="10" font-weight="900" font-family="Roboto,Arial" fill="currentColor">${n}</text>` };
const pic = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
let details = false;
function results(high) { // laid out like the results screen shown at FTC events
  const S = sim.score, d = S.red.total - S.blue.total;
  for (const [a, k, i, up] of [['red', 'r', 0, d > 0], ['blue', 'b', 1, d < 0]]) {
    const s = S[a], win = $('rw' + k), solo = sim.o.solo, on = !solo ? up || !d : a === sim.o.alliance; win.className = 'side ' + a + (on ? ' win' : ''); win.innerHTML = on ? `<div>${pic(RI.cup)}<span${watching && !rep.on || solo ? ' class="run"' : ''}>${watching && !rep.on ? 'PERFECT RUN' : solo ? 'SOLO RUN' : d ? `<span class="who">${a.toUpperCase()} WINS</span><span>WINNER</span>` : 'TIE'}</span></div>` : '';
    $('rsc').children[i].lastChild.textContent = s.total; const h = $('rhs').children[i]; h.className = high && a === sim.o.alliance ? 'hi' : ''; h.textContent = h.className ? '★ Your High Score ★' : '';
    const box = $('rt' + k); box.textContent = ''; // team numbers can come from other players, so they are set as plain text
    for (const r of sim.robots.filter(r => r.a === a)) { const q = document.createElement('div'); q.innerHTML = `<span>${pic(RI.bot)}<u style="text-decoration:none"></u></span>`; q.style.setProperty('--h', (parseInt(teamOf(r), 10) || 7) * 47 % 360); if (r.me && !(mp.on && mp.watch) && !(rep.on && !rep.mine)) { q.className = 'me'; const y = document.createElement('small'); y.textContent = 'YOU'; q.firstChild.append(y); } q.querySelector('u').textContent = teamOf(r) || 'Robot'; box.append(q); }
    const p = s.rp, L = [['cup', p.result > 0, 'Tie or win'], ['cup', p.result > 1, 'Win'], ['cup', p.result > 2, 'Win'], ['bot', p.swarm, 'Swarm: 16 points from leaving and parking'], [1, p.p1, 'Pollinator 1: 4 hive tips'], [2, p.p2, 'Pollinator 2: 7 hive tips']];
   
    $('rr' + k).innerHTML = '<p>Ranking Points</p>' + L.map(([n, got, t]) => `<i class="${got ? 'on' : ''}" role="img" title="${t}" aria-label="${t}, ${got ? 'earned' : 'not earned'}">${pic(n === 1 || n === 2 ? RI.hive(n) : RI[n])}</i>`).join('');
  }
  const rows = [['Leave & Park', s => s.leave + s.autoPark + s.park, [['Leaving the wall', s => s.leave], ['Auto park', s => s.autoPark], ['Final park', s => s.park]]], ['Hive', s => (s.autoTips + s.teleTips) * 20 + s.cell, [['Auto tips', s => s.autoTips * 20], ['Teleop tips', s => s.teleTips * 20], ['Left in raised cell', s => s.cell]]], ['Flower', s => s.flower + s.bottom, [['Balls in owned flowers', s => s.flower], ['Bottom nectar bonus', s => s.bottom]]], ['Garden', s => s.garden, []], ['Foul', s => s.fouls, [...new Set(calls.map(c => c.name))].map(n => [n, s => calls.filter(c => c.name === n && sim.score[c.a] !== s).reduce((t, c) => t + c.pts, 0)])]], tr = (c, n, f) => `<tr class="${c}"><td>${f(S.red)}</td><th scope="row">${n.replace('&', '&amp;')}</th><td>${f(S.blue)}</td></tr>`;
  $('etab').innerHTML = rows.map(([n, f, sub]) => `<tbody>${tr('', n, f)}${details || n === 'Foul' ? sub.map(([m, g]) => tr('sub', m, g)).join('') : ''}</tbody>`).join(''); $('bdet').textContent = details ? 'Hide details' : 'Details'; $('bdet').setAttribute('aria-expanded', details);
}
// ---- grades ---- each alliance's points, without fouls, against the best its two robots could do together with perfect drivers. That best is worked out
// in the background during the match and remembered.
const PERFECT = 'biobuzz-perfect-7', squad = a => [0, 1].map(i => { const r = sim.robots.find(r => r.a === a && r.i === i); return !r ? false : r.hum ? { bot: r.o.bot, params: r.o.params, startAt: r.o.startAt || null } : { bot: r.s.base, params: BB.cpuParams(r.s.base, r.boss), startAt: null }; });
let par = { key: '', ws: [], red: null, blue: null };
function gradeStart() {
  const stock = !!sim.o.stock, tipx = sim.tipx, jobs = ['red', 'blue'].map(a => ({ a, team: squad(a) })).filter(j => j.team.some(Boolean)); for (const j of jobs) j.key = SIMJS + JSON.stringify([j.a, j.team, stock, tipx]); const key = jobs.map(j => j.key).join('|'); if (par.key === key) return;
  for (const w of par.ws) w.terminate(); let old = {}; try { old = JSON.parse(localStorage.getItem(PERFECT) || '{}') || {}; } catch (e) {}
  const job = par = { key, ws: [], red: null, blue: null }, left = []; for (const j of jobs) { if (Number.isFinite(old[j.key])) { job[j.a] = old[j.key]; continue; } const runs = BB.teamRuns(j.team); j.top = 0; j.n = runs.length; for (const plans of runs) left.push({ j, plans }); } if (!left.length) return;
  const got = (c, v) => { const j = c.j; j.top = Math.max(j.top, v); if (--j.n) return; job[j.a] = j.top; let now = {}; try { now = JSON.parse(localStorage.getItem(PERFECT) || '{}') || {}; } catch (e) {} const keep = Object.entries(now).slice(-39); keep.push([j.key, j.top]); try { localStorage.setItem(PERFECT, JSON.stringify(Object.fromEntries(keep))); } catch (e) {} };
  const here = () => { if (par !== job) return; if (!ended) { setTimeout(here, 500); return; } const c = left.shift(); if (!c) return; got(c, BB.teamRun(c.j.team, c.j.a, c.plans, stock, tipx)); setTimeout(here, 30); };   // no background workers: wait until the match is over
  let busy = 0; const lane = () => { // a few runs at once, leaving most of the computer free for the match
    const w = new Worker(SIMJS); let cur = null; job.ws.push(w); busy++; const next = () => { cur = left.shift(); if (cur) w.postMessage({ team: cur.j.team, alliance: cur.j.a, plans: cur.plans, stock, tipx }); else { w.terminate(); busy--; } };
    w.onmessage = e => { if (par !== job) return; got(cur, e.data.total); next(); }; w.onerror = e => { e.preventDefault(); if (par !== job) return; w.terminate(); if (cur) left.unshift(cur); if (!--busy) here(); }; next();
  };
  try { for (let n = clamp(((navigator.hardwareConcurrency || 4) - 2) / 2 | 0, 1, 3); n > 0; n--) lane(); } catch (e) { if (!busy) here(); }
}
let gradeT = 0;
function gradeShow() {
  clearTimeout(gradeT); for (const c of document.querySelectorAll('.grade')) c.remove(); if (!ended || watching || !par.key) return;
  for (const a of ['red', 'blue']) { // an alliance with no robots is graded against the other side's perfect score
    const S = sim.score[a], best = par[sim.robots.some(r => r.a === a) ? a : BB.other(a)], card = document.createElement('p'), l = document.createElement('strong'), t = document.createElement('span'), h = document.createElement('b'), d = document.createElement('small'); card.setAttribute('role', 'status');
    if (best !== null) { const pts = S.total - S.fouls, q = BB.grade(pts, best); card.className = 'grade g' + q.g; l.textContent = q.g; h.textContent = `${NAME[a]} grade: ${q.pct}%`; d.textContent = `${pts} of ${best} perfect points${S.fouls ? ', fouls not counted' : ''}`; card.title = 'Points without fouls, divided by the most these robots could score together with perfect drivers'; }
    else { card.className = 'grade'; l.textContent = '…'; h.textContent = NAME[a] + ' grade'; d.textContent = 'Working out the perfect score'; gradeT = setTimeout(gradeShow, 400); }
    t.append(h, d); card.append(l, t); $('rt' + a[0]).append(card);
  }
}
// ---- world record ---- the shared list lives on the website (worker.js). Anywhere else, like the page on claude.ai, only your own best is kept.
const nick = n => String(n || '').replace(/[^\p{L}\p{N} _.'!-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
const recParams = () => BB.cleanParams('turret', { shooter: 'dual', rate: 20, speed: clamp(+cfg.rspeed || 12, 2, 12), turn: clamp(+cfg.rturn || 330, 60, 720) });
const board = { ticket: null, run: 0, data: null, off: inClaude, seen: 0, key: () => cfg.rkind === 'any' ? 'bestq' : 'bestr', list: () => cfg.rkind === 'any' ? 'any' : 'same',   // each record mode has its own list and its own best
  async ask(path, body) { const r = await fetch('/api/records' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }), d = await r.json(); if (!r.ok) throw Object.assign(new Error(d && d.error || 'No answer'), { said: true }); return d; },
  who() { if (!/^[\w-]{16,64}$/.test(cfg.rid || '')) { cfg.rid = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); save(); } return cfg.rid; },
  async open() { const seen = ++board.seen, any = cfg.rkind === 'any'; board.data = null; $('rsamebox').hidden = any; $('ranybox').hidden = !any; const R = robot(), P = params(R); $('rbot').textContent = `Now: ${nameOf(R)}, ${P.speed} ft/s, ${P.rate} balls per second, ${P.hold === 'all' ? 'unlimited balls on board' : P.hop + ' balls at most'}, ${cfg.stock === 'on' ? 'unlimited balls on the field' : 'a normal field'}, hives tip at ${cfg.tipx}x.`; $('rnick').value = cfg.rnick || (cfg.rnick = nick(cfg.name)); $('rask').hidden = true; $('rteam').value = cfg.rteam; $('rturn').value = cfg.rturn; $('rspeed').value = cfg.rspeed; $('v-rspeed').textContent = (+cfg.rspeed).toFixed(1) + ' ft/s'; $('v-rturn').textContent = cfg.rturn + '° per second'; const p = recParams(); $('rsame').innerHTML = '<h2>Robot stats, the same for everyone</h2>' + [['Robot', BB.BASES.turret.name], ['Shooter', 'Double turret: one for pollen, one for nectar'], ['Drive speed', 'Up to 12 ft/s'], ['Shooting', p.rate + ' balls per second from each turret'], ['Accuracy, standing still', p.acc + '%'], ['Accuracy, on the move', p.accm + '%'], ['Balls on board', p.hop + ' at most'], ['Starts with', p.pp + ' pollen'], ['Intake', 'All four sides'], ['Flower mech', p.mech === 'yes' ? pullTime(p.mspd) : 'No'], ['Size', `${p.len} × ${p.wid} in`], ['Alliance and start', 'Red, usual spot'], ['Field', 'Normal']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
    board.show(); if (board.off) return; let d = null; try { d = await board.ask('?list=' + board.list() + '&who=' + board.who()); } catch (e) {} if (seen === board.seen) { board.data = d; board.show(); } },
  show(note) { const d = board.data, L = $('rtop'), best = cfg[board.key()]; L.textContent = ''; $('rhead').textContent = (d ? 'Leaderboard' : 'Your best') + (cfg.rkind === 'any' ? ', any settings' : ', same robot');
    for (const [i, r] of (d && Array.isArray(d.top) ? d.top : best ? [{ name: cfg.rnick || 'You', team: cfg.rteam, score: best, at: cfg[board.key() + 't'], me: true }] : []).entries()) { const li = document.createElement('li'), n = document.createElement('b'), t = document.createElement('span'), s = document.createElement('b'), w = document.createElement('small'); n.textContent = d ? i + 1 : ''; t.textContent = r.name + (r.me && r.name !== 'You' ? ' (you)' : ''); w.textContent = [d && !i ? 'World record' : '', r.team ? 'Team ' + r.team : '', r.at ? new Date(r.at).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''].filter(Boolean).join(' · '); t.append(w); s.textContent = r.score; if (r.me) li.className = 'me'; li.append(n, t, s); if (d && r.replay) { const b = document.createElement('button'); b.type = 'button'; b.className = 'rw'; b.textContent = 'Watch'; b.setAttribute('aria-label', `Watch the replay of ${r.name}, ${r.score} points`); b.onclick = () => rep.fetch(b, r); li.append(b); } L.append(li); }
    $('rnote').textContent = d ? d.rank > 20 ? `You are number ${d.rank} of ${d.players} with ${d.best} points.` : !d.top.length ? 'Nobody is on the list yet. Be the first!' : '' : (best ? '' : 'No score yet. ') + (board.off ? 'The leaderboard is on the game’s website. Here, your best score is saved on this device only.' : 'The leaderboard can’t be reached right now, so your best score is saved on this device only.'); },
  async start() { board.ticket = null; const run = ++board.run; if (board.off) return; try { const d = await board.ask('/start', { list: board.list(), who: board.who() }); if (run === board.run) board.ticket = d.ticket; } catch (e) {} },
  async send(list, last) { // your new best is on the list: add its replay, so everyone can watch it
    try { const f = await last.file; if (!f || f.length > 600000) return; const r = await fetch('/api/records/replay?list=' + list, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-who': board.who() }, body: f }); if (r.ok && !rep.on && at === 'rec' && !$('rec').hidden) board.open(); } catch (e) {} },
  async finish(score, last) { const run = board.run, say = t => { if (run === board.run && ended && rec) $('efoul').textContent = t; }, k = board.ticket, list = board.list(); board.ticket = null;
    if (!k) { say(`Your best: ${cfg[board.key()]}. ` + (board.off ? 'Play on the game’s website to get on the leaderboard.' : 'The leaderboard couldn’t be reached, so this score is saved on this device only.')); return; }
    say('Sending your score to the leaderboard'); try { const d = board.data = await board.ask('/finish', { list, ticket: k, name: cfg.rnick, team: cfg.rteam, score }); if (last && d.best === score && d.rank <= 20) board.send(list, last); say(d.rank === 1 && d.best === score ? `World record! ${score} points.` : `You are number ${d.rank} in the world with ${d.best} points. World record: ${d.top[0].score} by ${d.top[0].name}.`); } catch (e) { say(e.said ? 'The leaderboard did not take this score: ' + e.message + '.' : 'The leaderboard couldn’t be reached, so this score is saved on this device only.'); } } };
$('rspeed').oninput = e => { cfg.rspeed = +e.target.value; $('v-rspeed').textContent = cfg.rspeed.toFixed(1) + ' ft/s'; save(); };
$('rturn').oninput = e => { cfg.rturn = +e.target.value; $('v-rturn').textContent = cfg.rturn + '° per second'; save(); };
$('rteam').oninput = e => { const t = e.target.value.replace(/\D/g, '').slice(0, 5); if (t !== e.target.value) e.target.value = t; cfg.rteam = t; save(); };
$('rnick').oninput = e => { cfg.rnick = nick(e.target.value); $('rask').hidden = true; save(); }; for (const i of ['rnick', 'rteam']) $(i).onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('rgo').click(); };
let wasHigh = false; $('bdet').onclick = () => { details = !details; $('end').classList.toggle('more', details); results(wasHigh); gradeShow(); };
function finish() {
  ended = true; if (sim.score.red.total !== sim.score.blue.total) cue(sim.score.red.total > sim.score.blue.total ? 'winred' : 'winblue'); const S = sim.score, a = sim.o.alliance, hi = rec ? board.key() : bestKey(sim.o.solo, sim.o.stock, sim.o.legal); wasHigh = !watching && !mp.on && S[a].total > (cfg[hi] || 0); if (!watching && !mp.on) { if (rec && wasHigh) cfg[hi + 't'] = Date.now(); cfg[hi] = Math.max(cfg[hi] || 0, S[a].total); if (!sim.o.solo) cfg.played = (cfg.played || 0) + 1; save(); }
  tape.end(); if (mp.on && mp.host && mp.tour) mp.record();
  $('et').textContent = rep.on ? 'Replay' : watching ? 'Best Possible Score' : mp.on ? mp.tour ? mp.now : 'Match Results' : rec ? anyRec() ? 'World Record: Any Settings' : 'World Record Run' : sim.o.solo ? 'Timed Practice' : 'Match Results'; results(wasHigh);
  $('efoul').textContent = rep.on ? rep.title : watching ? 'The perfect driver had the field alone.' : mp.on && mp.po && S.red.total === S.blue.total ? 'A tie. This match is played again.' : mp.on && !mp.host ? mp.tour ? 'The host will open the next screen.' : 'The host can take everyone back to the lobby.' : mp.watch && mp.on ? 'You watched this match.' : '';
  $('again').hidden = mp.on && !mp.host; $('again').textContent = mp.on ? mp.tour ? { pick: 'Choose alliances', done: 'See the final places' }[mp.tour.s] || 'Next match' : 'Back to lobby' : watching ? 'Watch again' : 'Play again'; $('erep').hidden = mp.on || rep.on || !tape.last; $('quit2').textContent = rep.on ? rep.back() : mp.on ? mp.tour ? 'Leave tournament' : 'Leave match' : 'Back to setup'; $('end').hidden = false; $('end').scrollTop = 0; mp.redoBtn(); gradeShow(); if (rec) board.finish(S[a].total, tape.last);
}
// ---- scorebug, laid out like the FTC event stream: alliance panels, team numbers, scores, clock ----
const ICO = { hive: '<path d="M3 11 12 4l9 7v9H3z"/><text x="12" y="18.200" text-anchor="middle" font-size="9.500" font-weight="900" fill="currentColor" stroke="none"></text>', flower: '<g fill="currentColor" stroke="none">' + [0, 1, 2, 3, 4].map(i => { const a = i * Math.PI * 0.4; return `<circle cx="${(12 + Math.sin(a) * 6.6).toFixed(1)}" cy="${(12 - Math.cos(a) * 6.6).toFixed(1)}" r="4.700"/>`; }).join('') + '</g><circle class="eye" cx="12" cy="12" r="3.200" stroke="none"/>', lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3"/><path d="M5 11h14v9H5z"/><path d="M12 14v3"/>', bot: '<path d="M5 8h14v10H5zM12 8V4M2 11v4M22 11v4M8 21h8"/><path d="M9 12v1.5M15 12v1.5"/>', pad: '<path d="M7 7h10a5 5 0 0 1 5 5.500c0 5-3 6-5 3.500l-1-1H8l-1 1c-2 2.500-5 1.500-5-3.500A5 5 0 0 1 7 7z"/><path d="M7.500 10v3M6 11.500h3M16 11.500h.5"/>' };
const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
for (const [a, n] of [['red', 'Red'], ['blue', 'Blue']]) $(a[0] + 'p').innerHTML = `<div class="mx" hidden><i>${ico('bot')}</i><b></b><b></b><i>P</i><b></b><b></b></div><div class="tips" title="Hive tips">${ico('hive')}<b>0</b><span></span></div><div class="lk" title="Nectar still locked">${ico('lock')}<b>5</b></div>`, $(a[0] + 's').innerHTML = `<small>${n}</small><b>0</b>`;
// like the FTC event stream: the nectar lock turns into a flower for the last minute, with the flowers this alliance owns above it and its bottom nectar bonuses below
for (const a of 'rb') { $(a + 'p').insertAdjacentHTML('beforeend', `<div class="fw" hidden><b>0</b>${ico('flower')}<b>0</b></div>`); $(a + 's').firstChild.insertAdjacentHTML('afterend', `<i class="own" hidden>${ico('flower')}<span>0</span></i>`); }   // the second one is under the score on small screens
function owned(a) {
  if (!mp.on || mp.host) return sim.flowers.filter(f => f.owner === a).length;
  return sim.flowers.filter(f => { let y = 0, o = ''; for (const b of sim.balls) if (b.st === 'flower' && b.kind === 'nectar' && b.y > y && Math.hypot(b.x - f.x, b.z - f.z) < 3) { y = b.y; o = b.col; } return o === a; }).length;   // guests only get the balls
}
function bug(S, c) {
  const last = sim.endgame() || sim.phase === 'done', po = !!(mp.on && mp.tour) && !/^Qual/.test(mp.now || '');
  const auto = sim.phase === 'auto', set = (e, t) => { if (e.textContent !== String(t)) e.textContent = t; };
  for (const a of ['red', 'blue']) {
    const s = S[a], n = s.autoTips + s.teleTips, p = $(a[0] + 'p'), [mx, tp, lk, fw] = p.children, R = sim.robots.filter(r => r.a === a); set($(a[0] + 's').lastChild, s.total);
    set(tp.children[1], n); set(tp.children[2], po ? '' : n < 4 ? '/4' : n < 7 ? '/7' : '✓'); set(tp.querySelector('text'), po || n < 4 ? '' : n < 7 ? 1 : 2);
    const o = owned(a), sm = $(a[0] + 's').querySelector('.own'); lk.hidden = last; fw.hidden = sm.hidden = !last; set(fw.firstChild, o); set(fw.lastChild, Math.round(s.bottom / BB.PTS.bottom)); set(sm.lastChild, o); fw.title = `Flowers owned: ${o}. Bottom nectar bonuses: ${fw.lastChild.textContent}`; set(lk.lastChild, Math.max(0, 5 - n));
    mx.hidden = auto || sim.phase === 'practice'; const q = mx.querySelectorAll('b'); [0, 1].forEach(i => { const r = R[i]; set(q[i], !r ? '' : r.left ? '✓' : '✕'); set(q[i + 2], !r ? '' : r.parked ? '✓' : '✕'); });
    const t = $(a[0] + 't').children; [0, 1].forEach(i => set(t[i], R[i] ? teamOf(R[i]) : ''));
  }
  const v = auto ? c + 120 : c; set($('clk'), (v / 60 | 0) + ':' + String(v % 60).padStart(2, '0')); const k = auto ? 'bot' : 'pad'; if ($('ckico').dataset.k !== k) { $('ckico').dataset.k = k; $('ckico').innerHTML = ico(k); } set($('mname'), modeName());
}
const modeName = () => rep.on ? 'Replay' : watching ? 'Perfect run' : mp.on ? mp.tour ? mp.now : 'Multiplayer' : sim.o.solo ? 'Timed practice' : sim.o.mode === 'practice' ? 'Free practice' : '2v2 match';   // in a tournament, which qualification or playoff match this is
const HIVE_FULL = 8 * BB.LOAD.pollen, hudTop = { red: { g: 0, n: 0 }, blue: { g: 0, n: 0 } };   // 100% on the hive meters is 8 pollen, so 12 is 150%
function hud() {
  const S = sim.score, r = sim.me, c = Math.max(0, sim.phase === 'practice' ? Math.floor(sim.clock) : Math.ceil(sim.clock - 1e-6));
  bug(S, c);
  $('slots').className = r.s.hop > 4 ? 'many' : '';
  $('slots').innerHTML = Array.from({ length: r.s.hop > 24 ? Math.min(24, r.held.length) : r.s.hop }, (_, i) => `<i class="${r.held[i] ? r.held[i].col[0] : ''}"></i>`).join('') + (r.s.hop > 24 ? `<b>${r.held.length} on board</b>` : '');
  const set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  for (const a of ['red', 'blue']) { // balls in each hive's raised cell, and how close their weight is to tipping it
    const h = sim.hives.find(h => h.a === a), el = $('hv-' + a), st = h.stable; let n = 0, g = 0;
    for (const b of sim.balls) if (b.st === 'free' && b.y > 28) { const q = sim.cellOf(b); if (q && q.h === h) { if (q.s === st) n++; g += q.s * st * BB.LOAD[b.kind]; } }
    const tip = !!h.go, top = hudTop[a]; if (tip) { top.g = g = Math.max(g, top.g); top.n = n = Math.max(n, top.n); } else top.g = top.n = 0;   // while it tips, keep the most it held: the balls fall out on the way
    const pc = tip ? Math.max(100, Math.round(g / HIVE_FULL * 100)) : clamp(Math.floor(g / HIVE_FULL * 100 + 0.01), 0, 99);
    el.style.order = a === sim.o.alliance ? 0 : 1; set(el.children[0], tip ? 'Tipping' : a === 'red' ? 'Red hive' : 'Blue hive'); set(el.children[1], pc + '%'); set(el.children[2], n + (n === 1 ? ' ball' : ' balls')); el.classList.toggle('near', tip); el.classList.toggle('tip', pc > 999); el.lastChild.firstChild.style.width = Math.min(100, pc) + '%';
  }
  let m = watching ? 'Perfect driver' : r.status; if (!m && sim.selfRun(r)) m = 'Autonomous program running'; else if (!m && sim.phase === 'trans') m = 'Waiting for teleop'; else if (!m && opt('aim') === 'manual' && !r.s.fixed) m = 'Launch speed ' + Math.round(r.power / 12 * 10) / 10 + ' ft/s'; else if (!m && r.held.length) m = r.sol && r.sol.ok ? (sim.o.playerFire && sim.o.autoAim ? 'In range, ' + (touch ? 'Launch' : 'Space') + ' shoots now' : r.s.fixed ? 'In the launch spot, hold ' + (touch ? 'Launch' : 'Space') : 'Launcher locked on') : r.sol ? r.sol.why : ''; else if (!m) m = intakeOn ? 'Intake running, collect balls' : 'Intake is off (T)';
  $('msg').textContent = mp.on && mp.lost() || m;
}
let last = performance.now(), acc = 0, tick = 0;
// On a slow device, draw fewer pixels: late frames feel like slow controls. If that does not help, go back to full sharpness.
const FULL = Math.min(devicePixelRatio, 2), speed = { ms: [], sharp: FULL, was: 0, wait: 0, step: 0, tick: 0 };
const sharpen = s => { speed.sharp = s; gl.setPixelRatio(s); fit(); }, shade = on => { sun.castShadow = on; };
// Graphics: "best" and "fast" are the player's choice. "auto" starts at the best and goes one step down each time the game is slower than about 48 pictures a second: less sharp, no shadows, then less sharp again
const setGfx = () => { Object.assign(speed, { ms: [], was: 0, wait: 1, step: 0 }); const f = cfg.gfx === 'fast'; shade(!f); sharpen(f ? Math.min(FULL, 1) : FULL); };
function pace(ms) {
  if (cfg.gfx !== 'auto' || !playing || paused || document.hidden || ms > 400) { speed.ms.length = 0; return; } speed.ms.push(ms); if (speed.ms.length < 75) return; const mid = speed.ms.sort((a, b) => a - b)[37]; speed.ms = []; if (speed.wait-- > 0) return;
  if (speed.was) { if (mid > speed.was * 0.95) sharpen(speed.back); speed.was = 0; }   // being less sharp did not help, so be sharp again and try the next step
  if (mid <= 21 || speed.step > 3) return; const n = speed.step++; speed.wait = 1;
  if (n === 1) shade(false); else if (speed.sharp > 0.75) { speed.was = mid; speed.back = speed.sharp; sharpen(Math.max(0.75, speed.sharp * 0.72)); }
}
function frame(now) {
  requestAnimationFrame(frame); pace(now - last); pad.poll(now); const dt = Math.min(0.06, (now - last) / 1000); last = now;
  if (rep.on) { if (!paused) rep.tick(dt); events(); } else if (mp.on) mp.tick(dt, now); else if (!paused) { acc += dt; const inp = playing ? input() : null; while (acc >= 1 / 120) { sim.step(inp); acc -= 1 / 120; } events(); }
  tape.tick(); if (!playing && sim.phase === 'done') demo(); if (playing && tick++ % 3 === 0) hud(); draw(paused || rep.on && rep.hold ? 0 : dt);
}
// ---- replays ---- every finished match is written down while it runs (replay.js). Your last 10 stay on this device; the best World record games also go to the website
const reel = { // a small database in this browser; if it is not allowed, replays last until the page closes
  mem: [], db: null, open() { return reel.db = reel.db || new Promise((yes, no) => { const q = indexedDB.open('biobuzz-replays', 1); q.onupgradeneeded = () => q.result.createObjectStore('games', { keyPath: 'at' }); q.onsuccess = () => yes(q.result); q.onerror = q.onblocked = () => no(q.error); }); },
  async run(mode, f) { const db = await reel.open(); return new Promise((yes, no) => { const t = db.transaction('games', mode), q = f(t.objectStore('games')); t.oncomplete = () => yes(q && q.result); t.onerror = t.onabort = () => no(t.error); }); },
  async list() { try { return (await reel.run('readonly', s => s.getAll())).sort((a, b) => b.at - a.at).slice(0, 10); } catch (e) { return reel.mem; } },
  async add(g) { reel.mem = [g, ...reel.mem].slice(0, 10); try { await reel.run('readwrite', s => s.put(g)); const L = await reel.run('readonly', s => s.getAllKeys()); if (L.length > 10) await reel.run('readwrite', s => { for (const k of L.sort((a, b) => b - a).slice(10)) s.delete(k); }); } catch (e) {} } };
const tape = { w: null, last: null,
  now: () => mp.on && !mp.host ? performance.now() / 1000 : sim.t,   // a guest is sent the match's time only now and then
  start() { const R = sim.robots; Object.assign(tape, { w: new TAPE.Writer(R.length), last: null, t0: null, next: 0, ev: [], sim, model: sim.me.s.base === 'cad' ? robot().model : null, seats: [0, 1, 2, 3].map(n => { const r = R.find(r => seatOf(r) === n); return r ? { bot: r.s.base, params: r.boss ? {} : r.s.p, team: teamOf(r), hum: r.hum, boss: r.boss, col: r.hum ? sim.o.seats ? r.o.col : r.me && colOf(rec && !anyRec() ? { built: true, id: 'turret' } : robot()) : '' } : null; }) }); },
  drop() { tape.w = null; },
  note(e) { if (!tape.w || rep.on || !TAPE.EVENTS.includes(e.type) || (e.type === 'shot' || e.type === 'grab') && e.id !== sim.me.id) return; const { t, x, z, k, at, ...q } = e; tape.ev.push([tape.w.n, q]); },
  tick(last) { const w = tape.w; if (!w || rep.on || !playing || ended && !last || paused) return; if (tape.sim !== sim) { tape.drop(); return; } const t = tape.now(); if (tape.t0 === null) tape.t0 = t; if (last !== true && t < tape.next) return; tape.next = Math.max(tape.next + TAPE.GAP, t + TAPE.GAP / 2); w.add(sim, t - tape.t0); },
  end() { // the match is over: keep it
    if (!tape.w || rep.on) return; tape.tick(true); const w = tape.w, S = sim.score; tape.w = null; if (w.full || w.n < 20) return; const me = sim.o.alliance, watched = mp.on && mp.watch, kind = rec ? anyRec() ? 'World record, any settings' : 'World record, same robot' : modeName();
    const g = { at: Date.now(), kind, red: S.red.total, blue: S.blue.total, solo: !!sim.o.solo, me: watched ? '' : me, model: tape.model }, meta = { solo: g.solo, mine: seatOf(sim.me), seats: tape.seats, ev: tape.ev }; tape.last = { g, file: TAPE.pack(meta, w.done()).catch(() => null) }; tape.last.file.then(f => { if (f) return reel.add({ ...g, file: f }); });
  } };
const rep = { on: false, hold: false, from: 'reps', title: '', mine: true, speed: 1, seen: 0,
  back: () => rep.from === 'reps' ? 'Back to replays' : rep.from === 'rec' ? 'Back to World record' : 'Back to setup', clock: t => (t / 60 | 0) + ':' + String(Math.floor(t % 60)).padStart(2, '0'),
  async open() { // the Replays page
    const seen = ++rep.seen, L = $('rplist'), all = await reel.list(); if (seen !== rep.seen) return; L.textContent = ''; $('rpnote').textContent = all.length ? '' : 'No games yet. Finish a match, and its replay shows up here.';
    for (const g of all) { const li = document.createElement('li'), t = document.createElement('span'), w = document.createElement('small'), b = document.createElement('button'), my = g.me && (g.me === 'red' ? g.red - g.blue : g.blue - g.red); t.textContent = g.solo ? `${g[g.me || 'red']} points` : `Red ${g.red}, Blue ${g.blue}` + (!g.me ? '' : my > 0 ? ': you won' : my < 0 ? ': you lost' : ': tie'); w.textContent = g.kind + (g.me ? '' : ', watched') + ' · ' + new Date(g.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); t.append(w); b.type = 'button'; b.className = 'rw'; b.textContent = 'Watch'; b.setAttribute('aria-label', 'Watch ' + t.firstChild.textContent + ', ' + w.textContent); b.onclick = () => rep.start(b, async () => g.file, g.kind, !!g.me, g.model); li.append(t, b); L.append(li); }
  },
  mineNow() { const q = tape.last; if (q) rep.start($('erep'), () => q.file, q.g.kind, !!q.g.me, q.g.model); },
  fetch(b, r) { rep.start(b, async () => { const a = await fetch('/api/records/replay?list=' + board.list() + '&id=' + encodeURIComponent(r.replay)); if (!a.ok) throw 0; return new Uint8Array(await a.arrayBuffer()); }, `World record list: ${r.name}, ${r.score} points`, !!r.me, null); },
  async start(b, get, title, mine, model) { if (rep.busy) return; rep.busy = true; const was = b.textContent, page = at, end = $('end').hidden; b.disabled = true; b.textContent = 'Loading'; let o = null; try { o = await TAPE.open(await get(), BB, NET); } catch (e) {} rep.busy = false; b.disabled = false; b.textContent = was; if (page !== at || end !== $('end').hidden || end && playing) return; if (!o) { b.textContent = 'Can’t open'; setTimeout(() => { b.textContent = was; }, 2500); return; } rep.play(o, title, mine, model); },
  play(o, title, mine, model) {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {}
    const M = o.meta; Object.assign(rep, { on: true, o, title, mine, from: at, speed: 1, hold: false, model }); rec = false; watching = true; $('spd').textContent = '1x';
    load({ cast: true, seats: M.seats, mine: M.mine, solo: M.solo, alliance: M.mine > 1 ? 'blue' : 'red', level: 0, seed: 1, model }); sim.tally = () => {}; sim.balls.length = 0; for (const f of sim.flowers) f.stack = []; for (const r of sim.robots) r.held = [];
    playing = true; for (const k of ['home', 'menu', 'mp', 'rec', 'people', 'reps', 'end', 'pause']) $(k).hidden = true; $('hud').hidden = false; $('pts').hidden = true; $('rbar').hidden = false; $('bpause').textContent = 'Menu'; $('bbrd').hidden = true; document.body.classList.add('rep'); view.mode = view.sat ? view.mode : 'driver'; takeSeat(true); setCam('r' + M.mine); $('rseek').max = Math.round(o.reader.length * 10); if (document.activeElement) document.activeElement.blur(); rep.again();
  },
  again() { hush(); ended = paused = pauseOpen = rep.hold = false; acc = 0; $('end').hidden = $('pause').hidden = true; $('toast').textContent = ''; rep.seek(0); rep.btn(); },
  btn() { $('rplay').textContent = rep.hold ? 'Play' : 'Pause'; },
  toggle() { rep.hold = !rep.hold; if (rep.hold) hush(); rep.btn(); },
  seek(t) { const R = rep.o.reader; rep.t = clamp(t, 0, R.length); const n = R.find(rep.t), ev = rep.o.meta.ev; calls = []; $('call').hidden = $('pin').hidden = true; hush(); rep.k = 0; while (rep.k < ev.length && (ev[rep.k][0] < n || ev[rep.k][0] === n && n)) { const e = ev[rep.k++][1]; if (e.type === 'done') { rep.k--; break; } if (e.type === 'foul') calls.push({ a: e.a, name: foulName(e), pts: e.pts }); } rep.A = rep.B = null; rep.show(0); view.first = view.first || /^r\d$/.test(view.mode); },
  show(dt) { const R = rep.o.reader, i = R.find(rep.t), j = Math.min(i + 1, R.times.length - 1); if (!rep.A || rep.i !== i) { rep.A = rep.B && rep.i + 1 === i ? rep.B : R.at(i); rep.B = j === i ? rep.A : R.at(j); rep.i = i; } const A = rep.A, B = rep.B, a = B.t > A.t ? clamp((rep.t - A.t) / (B.t - A.t), 0, 1) : 1; for (const q of [A, B]) if (!q.set) { q.set = true; q.robots.forEach((r, k) => { r.seat = sim.robots[k].seat; }); }
    for (let k = 0; k < sim.balls.length; k++) { const b = sim.balls[k], q = B.balls[k]; if (!q) b.st = 'out'; else if (b.col !== q.col) { b.col = q.col; b.kind = q.col === 'yellow' ? 'pollen' : 'nectar'; b.r = q.col === 'yellow' ? 1.4 : 1.8; } } NET.show(sim, A, B, a, dt); if (dt <= 0) for (const r of [...sim.robots, ...sim.balls]) r.vx = r.vz = 0;
    if (!rep.drag) $('rseek').value = Math.round(rep.t * 10); const s = rep.clock(rep.t) + ' / ' + rep.clock(R.length); if ($('rtime').textContent !== s) { $('rtime').textContent = s; $('rseek').setAttribute('aria-valuetext', s); } },
  tick(dt) { if (rep.hold || rep.drag || ended) return; const R = rep.o.reader, ev = rep.o.meta.ev; rep.t = Math.min(R.length, rep.t + dt * rep.speed); rep.show(dt); const i = R.find(rep.t); while (rep.k < ev.length && ev[rep.k][0] <= i) { const e = ev[rep.k++][1]; if (e.type === 'done') sim.rank(); sim.events.push({ ...e }); } if (rep.t >= R.length && rep.k >= ev.length && !ended && !sim.events.some(e => e.type === 'done')) { sim.rank(); sim.events.push({ type: 'done' }); } },
  key(e) { if (e.metaKey || e.ctrlKey || e.altKey) return false; if (e.code === 'Space') { if (e.target.tagName === 'BUTTON') e.target.blur(); if (!e.repeat) rep.toggle(); return true; } const d = e.code === 'ArrowLeft' ? -5 : e.code === 'ArrowRight' ? 5 : 0; if (d) { e.preventDefault(); rep.seek(rep.t + d); return true; } return false; },
  stop() { if (!rep.on) return; rep.on = false; rep.o = rep.A = rep.B = null; $('rbar').hidden = true; $('bpause').textContent = 'Pause'; document.body.classList.remove('rep'); takeSeat(false); } };
$('rplay').onclick = () => { rep.toggle(); $('rplay').blur(); }; $('rexit').onclick = () => demo(rep.from); $('spd').onclick = () => { const L = [1, 2, 4, 0.25, 0.5]; rep.speed = L[(L.indexOf(rep.speed) + 1) % L.length]; $('spd').textContent = rep.speed + 'x'; $('spd').blur(); };
$('rseek').oninput = e => { rep.drag = true; rep.seek(+e.target.value / 10); }; $('rseek').onchange = e => { rep.drag = false; e.target.blur(); };
// ---- online matches ---- the host's page runs the whole match. Everyone shares one small bundle of data through the page's live room:
// the host shares the lobby and the field, the others share their robot and their controls.
const SEATS = ['Red 1', 'Red 2', 'Blue 1', 'Blue 2'], LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', HEARD = ['start', 'shot', 'grab', 'flower', 'tip', 'crash', 'autoEnd', 'count', 'teleop', 'endgame', 'twenty', 'ten', 'end', 'done', 'foul', 'pin', 'pinOff'];
const mpSay = (t, bad) => { $('mpnote').textContent = t; $('mpnote').classList.toggle('warn', !!bad); };
const OFFLINE = !inClaude ? 'Could not reach the online service. Check your internet connection and try again.' : 'Online play is not available here. Open the game at its claude.ai link while signed in. Friends have to be invited to it by the owner, because the live connection does not reach people who only have a public link.';
Object.assign(mp, {
  reset() { Object.assign(mp, { r: null, code: '', host: false, on: false, hostId: '', hostLeft: 0, seats: [null, null, null, null], placed: new Set(), banned: new Set(), lobby: null, tour: null, deny: [], teamKey: '', tourKey: '', cur: null, now: '', po: false, shown: 0, mid: 0, snaps: [], sent: 0, n: 0, log: [], heard: 0, inp: {}, q: 0, last: '', lastAt: 0, lastTick: 0, acc: 0, askAt: -1e9, askK: 0, endK: 0, endAt: -1e9, asker: null, chat: [], chatN: 0, sayAt: [], off: mp.off || [] }); $('redo').hidden = true; CHAT.stop(); for (const f of mp.off) f(); mp.off = []; },
  advert() { // tell the public list about this match, or take it off
    const T = mp.tour, o = !mp.host || !mp.code || cfg.mpub !== 'on' ? null : T ? T.s === 'done' ? null : { c: mp.code, t: 1, name: mp.label(T.t.find(t => t.id === mp.id())) || cfg.team, n: T.t.length, st: T.s === 'join' ? 'lobby' : 'play' } : { c: mp.code, name: mp.team(), who: cfg.name || '', n: mp.seats.filter(Boolean).length, st: mp.on ? 'play' : 'lobby' }, k = JSON.stringify(o); if (!mp.room || k === mp.adv) return; mp.adv = k; if (mp.room.direct) mp.room.announce(o); else mp.room.presence({ open: o }).catch(() => {});
  },
  see() { // live list of public matches
    if (!mp.room || mp.unsee) return; $('mpsee').hidden = true; $('mpnone').textContent = `Looking for public ${mp.tmode ? 'tournaments' : 'matches'}…`;
    if (mp.room.direct) mp.unsee = mp.room.browse(mp.rows); else { const go = c => mp.rows(c.peers.filter(p => !p.sameTab).map(p => ONLINE.cleanAd(p.presence.open)).filter(Boolean)); mp.unsee = mp.room.onPeers(go, () => mp.rows(null)); }
  },
  team: () => `${cfg.team} ${TOUR.cleanTeam(cfg.tname)}`.trim(),
  by(team, who) { const t = String(team || '').replace(/[^\p{L}\p{N} _.'&!-]/gu, '').trim().slice(0, 30), w = who ? NET.cleanName(String(who)) : ''; return t || w ? 'Hosted by ' + (t && w ? `${t} (${w})` : t || w) : ''; },
  hideList() { if (mp.unsee) mp.unsee(); mp.unsee = null; $('mpsee').hidden = false; $('mplist').textContent = $('mpnone').textContent = ''; },
  rows(l) {
    if (l) l = l.filter(o => !!o.t === !!mp.tmode); const most = mp.tmode ? mp.room && !mp.room.direct ? 8 : TOUR.MAX : 4;
    $('mpnone').textContent = !l ? 'The list could not be loaded. Trying again…' : l.length ? '' : mp.tmode ? 'No public tournaments right now. Create one and it will show up here for others.' : 'No public matches right now. Make one and it will show up here for others.'; const box = $('mplist'), had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.c : ''; box.textContent = '';
    for (const o of l || []) { const b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('span'), g = document.createElement('strong'), full = o.n >= most; b.type = 'button'; b.dataset.c = o.c; t.textContent = mp.by(o.name, o.who); s.textContent = o.t ? `${o.n} ${o.n === 1 ? 'team' : 'teams'}, ${o.st === 'play' ? 'already started' : 'waiting to start'}` : `${o.n} of 4 players, ${o.st === 'play' ? 'playing now' : 'in the lobby'}`; g.textContent = o.st === 'play' || full ? 'Watch' : 'Join'; b.append(t, s, g); b.onclick = () => mp.enter(o.c, false); box.append(b); if (had === o.c) b.focus(); }
  },
  kick(id) { // host: send someone out. Their robot is handed to a computer if a match is on
    if (!mp.host || id === mp.id()) return; mp.banned.add(id); mp.sayOut(); if (mp.r.kick) mp.r.kick(id); mp.peers({ peers: mp.r.peers() });
  },
  sayOut() { const o = mp.r.peers().map(p => p.peer).filter(id => mp.banned.has(id)).slice(0, 12), k = o.join(); if (k !== mp.outKey) { mp.outKey = k; mp.share({ out: o.length ? o : null }); } },
  people() { // host: everyone else who is here, with a button to remove them
    const l = mp.host && mp.r ? mp.r.peers().filter(p => !p.sameTab && p.kind !== 'agent' && !mp.banned.has(p.peer) && p.presence.me).map(p => ({ id: p.peer, name: mp.tour ? mp.label(mp.tour.t.find(t => t.id === p.peer)) || 'Player without a team' : mp.who(p.peer).name, n: mp.tour ? -2 : mp.seats.indexOf(p.peer) })) : [], k = JSON.stringify(l); if (k === mp.peopleKey) return; mp.peopleKey = k;
    for (const box of [$('mpkick'), $('pkick')]) {
      box.textContent = ''; if (!l.length) continue; const h = document.createElement('h2'); h.textContent = mp.tour ? 'Remove a team' : 'Players'; box.append(h);
      for (const o of l) { const d = document.createElement('div'), t = document.createElement('b'), b = document.createElement('button'); t.textContent = o.name + (o.n === -2 ? '' : o.n < 0 ? ', watching' : ', ' + SEATS[o.n]); b.type = 'button'; b.textContent = 'Remove'; b.setAttribute('aria-label', 'Remove ' + o.name); let sure = 0; b.onclick = () => { if (sure) { clearTimeout(sure); mp.kick(o.id); return; } b.textContent = 'Tap again'; b.setAttribute('aria-label', 'Tap again to remove ' + o.name); sure = setTimeout(() => { sure = 0; b.textContent = 'Remove'; b.setAttribute('aria-label', 'Remove ' + o.name); }, 3000); }; d.append(t, b); box.append(d); }
    }
  },
  id() { const p = mp.r && mp.r.peers().find(p => p.sameTab); return p ? p.peer : ''; },
  async open() {
    screen('mp'); mp.draw(); if (mp.room) { mpSay(''); return true; } $('mpdirect').hidden = inClaude; mpSay('Connecting…'); $('mpgo').disabled = $('mppub').disabled = $('mpsee').disabled = $('mpjoin').disabled = $('tgo').disabled = $('tpub').disabled = true;
    try { mp.room = !inClaude ? await ONLINE.load().then(() => ONLINE) : await Promise.race([window.claude.use('room'), new Promise(q => setTimeout(() => q(null), 20000))]); } catch (e) { mp.room = null; }
    $('mpgo').disabled = $('mppub').disabled = $('mpsee').disabled = $('mpjoin').disabled = $('tgo').disabled = $('tpub').disabled = !mp.room; mpSay(mp.room ? '' : OFFLINE, !mp.room); return !!mp.room;
  },
  async enter(code, host) {
    if (!mp.room || mp.busy || mp.tmode && !mp.saveTeam()) return; mp.busy = true; if (!mp.tmode) { const n = TOUR.cleanNum($('tnum').value); if (n) cfg.team = $('team').value = n; $('tnum').value = cfg.team; cfg.tname = $('tname').value = TOUR.cleanTeam($('tname').value); later(buildPreview, 60); } cfg.name = NET.cleanName($('mpname').value); $('mpname').value = cfg.name; save(); mpSay(host ? mp.tmode ? 'Making your tournament…' : 'Making your match…' : 'Looking for that match…');
    try {
      const r = await (mp.room.direct ? mp.room.join(code.toLowerCase(), host, host && mp.tmode ? TOUR.MAX - 1 : undefined) : mp.room.join('bb-' + code.toLowerCase())); if (at !== 'mp') { r.leave().catch(() => {}); mp.busy = false; return; }   // went back while it was connecting
      mp.reset(); mp.hideList(); mp.r = r; mp.code = code; mp.host = host; CHAT.start(); if (host && mp.tmode) mp.tour = TOUR.fresh(+cfg.tper); mp.since = performance.now();
      const gone = e => { if (mp.r === r) mp.leave(e && e.code === 'not_granted' ? OFFLINE : 'The connection was lost. Join again with the same code.'); };
      mp.off = [r.onPeers(c => { if (mp.r === r) mp.peers(c); }, gone)]; mp.me(); if (host) mp.publish(); mpSay(host ? '' : 'Looking for that match…'); mp.draw();
      if (!host) setTimeout(() => { if (mp.r === r && !mp.hostId) mp.leave('No match found with that code. Check the letters, and that the host still has the lobby open.'); }, 7000);
    } catch (e) { mpSay(e && ['not_granted', 'not_permitted', 'revoked', 'offline'].includes(e.code) ? OFFLINE : e && e.code === 'no_match' ? 'No match found with that code. Check the letters, and that the host still has the lobby open.' : e && e.code === 'blocked' ? 'Found the match, but could not connect to the host. Some school and work Wi-Fi blocks this. Try another network or a phone hotspot.' : 'Could not connect. Try again in a moment.', true); }
    mp.busy = false;
  },
  leave(why) { $('board').hidden = $('bbrd').hidden = $('ebrd').hidden = true; mp.drawn = ''; const r = mp.r; mp.reset(); SOCIAL.left(); mp.advert(); if (r) r.leave().catch(() => {}); if (playing) demo('mp'); else screen('mp'); mp.draw(); mpSay(why || '', !!why); },
  share(o) { if (mp.r) mp.r.presence(o).catch(() => {}); },
  mine() { const r = robot(); return NET.cleanSeat({ bot: r.base, params: params(r), autoAim: cfg.aim === 'auto', playerAuto: cfg.autop === 'run', playerDrive: cfg.autop === 'drive', playerFire: cfg.fire !== 'off', enough: cfg.fire === 'enough', startAt: cfg.start, name: cfg.name, team: cfg.team, col: colOf(robot()) }, BB); },
  me() { mp.share({ me: NET.slimSeat(mp.mine(), BB), reg: { num: TOUR.cleanNum(cfg.team), name: TOUR.cleanTeam(cfg.tname) } }); mp.draw(); },
  who(id) { const p = mp.r && mp.r.peers().find(p => p.peer === id); return p ? NET.cleanSeat(p.presence.me, BB) : null; },
  publish() { // host: who sits where
    if (!mp.host) return; if (!mp.tour && mp.id() && !mp.placed.has(mp.id())) { mp.placed.add(mp.id()); if (!mp.seats.includes(mp.id())) mp.seats[mp.seats.indexOf(null)] = mp.id(); }
    mp.advert(); mp.share({ by: mp.tour ? null : mp.team(), host: 1, st: mp.on ? 'play' : 'lobby', seats: mp.seats, lvl: +cfg.mlevel, fill: cfg.mfill === 'on', tour: mp.tour ? TOUR.pack(mp.tour, mp.deny) : null }); mp.draw();
  },
  sit(n) { if (mp.on || mp.tour) return; if (mp.host) { if (mp.move(mp.id(), n)) mp.publish(); } else mp.share({ want: { n, k: Math.random() } }); },
  move(id, n) { // host: n is a seat, 'red', 'blue', or 'off' to sit out
    const now = mp.seats.indexOf(id), free = n === 'off' ? -1 : n === 'red' || n === 'blue' ? (n === 'red' ? [0, 1] : [2, 3]).find(k => !mp.seats[k] || k === now) : [0, 1, 2, 3].includes(n) && !mp.seats[n] ? n : undefined;
    if (free === undefined || free === now || (n === 'red' && now >= 0 && now < 2) || (n === 'blue' && now > 1)) return false; if (now >= 0) mp.seats[now] = null; if (free >= 0) mp.seats[free] = id; return true;
  },
  peers(c) {
    if (mp.host && mp.banned.size) mp.sayOut(); const all = c.peers.filter(p => p.kind !== 'agent' && !mp.banned.has(p.peer));
    if (mp.host) {
      mp.asked(all); mp.said(all); if (mp.tour) mp.teams(all);
      let ch = false; const here = new Set(all.map(p => p.peer));
      mp.seats.forEach((id, n) => { if (!id) return; const rb = mp.on && sim.robots.find(r => r.seat === n); if (here.has(id)) { if (rb && rb.ai && rb.hum) { rb.ai = false; toast(rb.o.name + ' is back', 'h'); } } else if (mp.on) { if (rb && !rb.ai) { rb.ai = true; toast(rb.o.name + ' left, a computer takes over', 'h'); } } else { mp.seats[n] = null; ch = true; } });
      if (!mp.on && !mp.tour) for (const p of all) {
        if (p.sameTab || !p.presence.me) continue; const w = p.presence.want, now = mp.seats.indexOf(p.peer);
        if (w && typeof w === 'object' && mp.inp[p.peer + 'w'] !== w.k) { mp.inp[p.peer + 'w'] = w.k; mp.placed.add(p.peer); if (mp.move(p.peer, w.n)) ch = true; }
        else if (now < 0 && !mp.placed.has(p.peer)) { const n = [2, 1, 3, 0].find(n => !mp.seats[n]); if (n !== undefined) { mp.seats[n] = p.peer; ch = true; } mp.placed.add(p.peer); }
      }
      if (!mp.tour && mp.id() && !mp.placed.has(mp.id())) ch = true; if (ch) mp.publish(); else mp.draw(); return;
    }
    const h = all.find(p => mp.hostId ? p.peer === mp.hostId : p.presence.host === 1 && !p.sameTab);
    if (!h) { if (mp.hostId && !mp.hostLeft) { mp.hostLeft = performance.now(); const r = mp.r; setTimeout(() => { if (mp.r === r && mp.hostLeft) mp.leave('The host left, so the match is over.'); }, 5000); } return; }
    if (Array.isArray(h.presence.out) && h.presence.out.includes(mp.id())) { mp.leave('The host removed you from this match.'); return; }
    if (h.presence.no && h.presence.no === mp.askK) { mp.askK = 0; toast('The host said no to a restart'); } if (h.presence.no && h.presence.no === mp.endK) { mp.endK = 0; toast('The host wants to keep playing'); }
    mp.hostId = h.peer; mp.hostLeft = 0; CHAT.room_(NET.cleanChat(h.presence.chat), mp.id()); const s = h.presence, was = mp.lobby && mp.lobby.st; mp.lobby = { st: s.st === 'play' ? 'play' : 'lobby', seats: [0, 1, 2, 3].map(n => Array.isArray(s.seats) && typeof s.seats[n] === 'string' ? s.seats[n] : null), lvl: s.lvl, fill: !!s.fill, by: typeof s.by === 'string' ? s.by : '' }; const tk = JSON.stringify(s.tour || null); if (tk !== mp.tourKey) { mp.tourKey = tk; mp.tour = TOUR.clean(s.tour); mp.draw(); }
    if (mp.lobby.st === 'lobby') { if (mp.on) { mp.on = false; mp.mid = 0; demo('mp'); } if (!playing) mpSay(''); mp.draw(); return; }
    const my = mp.lobby.seats.indexOf(mp.id()), back = mp.on && mp.watch && !ended && my >= 0 && s.set && Array.isArray(s.set.seats) && !!s.set.seats[my];   // came back in the middle of a match: take the controls again
    if (s.set && (s.set.mid !== mp.mid || back)) mp.begin(s.set); if (mp.on) mp.hear(s); if (was !== 'play') mp.draw();
  },
  start() { // host presses Start
    if (!mp.host || mp.on) return; if (mp.tour && !mp.lineUp()) return; const seats = mp.tour ? mp.tour.set : mp.seats.map(id => { const w = id && mp.who(id); return w ? NET.slimSeat(w, BB) : cfg.mfill === 'on' ? null : false; });
    const set = { ...(mp.tour ? { nm: mp.cur.name, po: mp.cur.k ? 1 : 0 } : {}), mid: (Math.random() * 1e9 | 0) + 1, seats, lvl: clamp(+cfg.mlevel || 0, 0, 4), cpu: mp.tour ? cfg.tcpu : cfg.mpcpu }; mp.go(set);
  },
  go(set) { mp.set = set; mp.begin(set); if (!mp.on) return; mp.advert(); if (mp.r.watchers) { const w = mp.tour ? mp.r.peers().map(p => p.peer).filter(id => !mp.seats.includes(id)) : []; mp.r.watchers(w, mp.gap(w.length)); }
    { const here = new Set(mp.r.peers().map(p => p.peer).filter(id => !mp.banned.has(id))); mp.seats.forEach((id, n) => { const r = sim.robots.find(r => r.seat === n); if (id && !here.has(id) && r) r.ai = true; }); }   // a team that is away: a computer drives, so its partner is not alone
    sim.start(); const o = { by: mp.tour ? null : mp.team(), host: 1, st: 'play', seats: mp.seats, set, lvl: set.lvl, fill: cfg.mfill === 'on', tour: mp.tour ? TOUR.pack(mp.tour, mp.deny) : null }; mp.fixed = new TextEncoder().encode(JSON.stringify(o)).length; mp.share({ ...o, me: null, n: 0, m: null, ev: [] });
  },
  // ---- restarting ---- the host can start the same match over; anyone else playing can ask for it
  redo() { if (!mp.host || !mp.on || mp.tour) return; $('redo').hidden = true; mp.go({ ...mp.set, mid: (Math.random() * 1e9 | 0) + 1 }); toast('Match restarted', 'h'); },
  redoBtn() { const b = $('mpredo'), wait = performance.now() - (mp.askAt || -1e9) < 15000; b.hidden = !mp.on || !!mp.tour || mp.watch && !mp.host; b.disabled = !mp.host && wait; b.textContent = mp.host ? ended ? 'Play again' : 'Restart match' : wait ? 'Asked the host' : ended ? 'Ask to play again' : 'Ask the host to restart'; $('eask').hidden = b.hidden || !ended; $('eask').disabled = b.disabled; $('eask').textContent = b.textContent; { const e = $('mpend'), w = performance.now() - (mp.endAt || -1e9) < 15000; e.hidden = !mp.on || mp.host || mp.watch || ended; e.disabled = w; e.textContent = w ? 'Asked the host' : 'Ask the host to end the match'; } },
  askRedo() { if (mp.host) { mp.redo(); return; } mp.askK = (Math.random() * 1e9 | 0) + 1; mp.askAt = performance.now(); mp.share({ ask: mp.askK }); toast('Asked the host to restart'); const r = mp.r; setTimeout(() => { if (mp.r === r) mp.redoBtn(); }, 15100); mp.redoBtn(); },
  askEnd() { if (mp.host || !mp.on || ended) return; mp.endK = (Math.random() * 1e9 | 0) + 1; mp.endAt = performance.now(); mp.share({ end: mp.endK }); toast('Asked the host to end the match'); const r = mp.r; setTimeout(() => { if (mp.r === r) mp.redoBtn(); }, 15100); mp.redoBtn(); },
  asked(all) { // host: show the newest request. Someone who was told no has to wait before asking again
    for (const p of all) for (const [f, end] of [['ask', 0], ['end', 1]]) {
      const k = p.presence[f], id = p.peer + (end ? 'e' : 'a'); if (p.sameTab || typeof k !== 'number' || mp.inp[id] === k) continue; mp.inp[id] = k; if (!mp.on || (end ? ended : mp.tour) || !mp.seats.includes(p.peer) || performance.now() - (mp.inp[id + 'no'] || -1e9) < 30000) continue;
      const B = $('redo'), who = mp.tour ? mp.label(mp.tour.t.find(t => t.id === p.peer)) || mp.who(p.peer).name : mp.who(p.peer).name; mp.asker = { id, k, end }; B.firstChild.textContent = `${who} wants to ${end ? 'end the match' : ended ? 'play again' : 'restart the match'}`; $('rdyes').textContent = end ? 'End match' : 'Restart'; B.hidden = false; clearTimeout(mp.askT); mp.askT = setTimeout(() => { B.hidden = true; }, 15000);
    }
  },
  // ---- chat ---- everyone sends their newest message to the host, and the host sends the last few to everyone
  tell(text) { // returns why it could not be sent
    const t = NET.cleanSay(text), now = performance.now(); if (!t || !mp.r) return 'That message could not be sent.'; mp.sayAt = mp.sayAt.filter(a => now - a < 15000); if (mp.sayAt.length >= 6) return 'Slow down a little.'; mp.sayAt.push(now);
    if (mp.host) { mp.heardSay(mp.id(), t); return ''; } if (!mp.hostId) return 'Still connecting. Try again.'; const say = { k: (Math.random() * 1e9 | 0) + 1, t }, r = mp.r; mp.saying = say.k; for (const ms of [0, 400, 1200]) setTimeout(() => { if (mp.r === r && mp.saying === say.k) mp.share({ say }); }, ms); return '';   // sent a few times, in case one gets lost
  },
  heardSay(id, t) {
    const T = mp.tour && mp.tour.t.find(q => q.id === id), w = mp.who(id); mp.chat = [...mp.chat, { k: ++mp.chatN, i: id, n: T ? mp.label(T) : w ? w.name + (w.team ? ', ' + w.team : '') : 'Player', t }].slice(mp.room && mp.room.direct ? -10 : -5);
    const n = mp.chatN, r = mp.r; for (const ms of [0, 400, 1200]) setTimeout(() => { if (mp.r === r && mp.chatN === n) mp.share({ chat: mp.chat }); }, ms); CHAT.room_(NET.cleanChat(mp.chat), mp.id());
  },
  said(all) { // host: collect new messages. Nobody can flood the chat
    const now = performance.now(); for (const p of all) { const s = p.presence.say; if (p.sameTab || !s || typeof s !== 'object' || typeof s.k !== 'number' || mp.inp[p.peer + 's'] === s.k) continue; mp.inp[p.peer + 's'] = s.k; const a = mp.inp[p.peer + 'st'] = (mp.inp[p.peer + 'st'] || []).filter(q => now - q < 15000), t = NET.cleanSay(s.t); if (!t || a.length >= 7) continue; a.push(now); mp.heardSay(p.peer, t); }
  },
  begin(set) { // everyone builds the same field
    const seats = [0, 1, 2, 3].map(n => { const q = Array.isArray(set.seats) ? set.seats[n] : null; return q ? NET.cleanSeat(q, BB) : q === false ? false : null; }), mine = (mp.host ? mp.seats : mp.lobby.seats).indexOf(mp.id()); if (!seats.some(q => q !== false)) return; mpSay('');
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {}
    Object.assign(mp, { mid: set.mid, on: true, snaps: [], log: [], later: [], ghost: null, n: 0, heard: 0, acc: 0, lastTick: performance.now(), watch: mine < 0 || !seats[mine], now: String(set.nm || 'Tournament match').slice(0, 40), po: !!(mp.tour && set.po), shown: 0, delay: mp.tour && mine < 0 ? 60 + 2 * mp.gap(mp.tour.t.length) : 110 }); $('end').classList.toggle('po', mp.po); watching = false; $('board').hidden = true; $('bbrd').hidden = $('ebrd').hidden = !mp.tour; hush();
    load({ seats, mine, alliance: mine >= 2 ? 'blue' : 'red', level: clamp(+set.lvl || 0, 0, 4), cpu: String(set.cpu || ''), stock: false, seed: set.mid % 1e6 + 1, model: robot().model });
    playing = true; ended = false; paused = pauseOpen = false; intakeOn = true; wallUp = false; $('padwall').hidden = !sim.me.s.block; keys.clear(); for (const k of ['home', 'menu', 'mp', 'people', 'end', 'pause']) $(k).hidden = true; $('hud').hidden = false; $('pts').hidden = touch || innerWidth < 1150; $('toast').textContent = ''; if (document.activeElement) document.activeElement.blur();
    gradeStart(); takeSeat(mp.watch); tape.start();
    toast((mp.tour ? `${mp.now}. ` : '') + (mp.watch ? 'You are in the audience' : `You are ${SEATS[mine]}. ` + (sim.me.o.playerAuto ? 'Auto: your robot drives itself' : sim.me.o.playerDrive ? 'Auto: you are driving' : 'Auto: hands off for 30 seconds')), 'h');
  },
  toLobby() { if (!mp.host) return; $('redo').hidden = true; mp.on = false; mp.mid = 0; mp.share({ set: null, m: null, ev: null, n: null, ack: null }); const here = new Set(mp.r.peers().map(p => p.peer).filter(id => !mp.banned.has(id))); mp.seats = mp.seats.map(id => !mp.tour && here.has(id) ? id : null); demo('mp'); mp.me(); mp.publish(); },
  note(ev) { for (const e of ev) if (HEARD.includes(e.type)) { const { t, x, z, ...rest } = e; mp.log.push({ k: ++mp.heard, at: performance.now(), ...rest }); } },
  tick(dt, now) {
    if (mp.host) mp.run(now); else { mp.watchFrame(now, dt); if (!mp.watch) mp.sendInput(now); }
    events();
  },
  run(now) { // host: step the match with everyone's controls, then share the field
    const c0 = input(), I = {}; mp.acc += Math.min(0.3, (now - mp.lastTick) / 1000); mp.lastTick = now;
    for (const p of mp.r.peers()) {
      const n = mp.seats.indexOf(p.peer); if (n < 0 || p.sameTab || mp.banned.has(p.peer)) continue; const k = mp.inp[p.peer] || (mp.inp[p.peer] = { q: null, at: now }); if (p.presence.q !== k.q) { k.q = p.presence.q; k.at = now; } if (now - k.at > 1000) continue;   // gone quiet: stop their robot
      const c = NET.cleanInput(p.presence.in), r = sim.robots.find(r => r.seat === n); if (!r) continue; r.power = c.power; if (c.fire !== null && r.hum) { r.o.playerFire = c.fire > 0; r.o.enough = c.fire === 2; } if (c.world) { const a = Math.cos(r.h), b = Math.sin(r.h), x = c.f, z = c.s; c.f = x * a + z * b; c.s = -x * b + z * a; } I[n] = c;
    }
    if (mp.tour) for (const p of mp.r.peers()) { const n = mp.seats.indexOf(p.peer); if (n >= 0) mp.shown |= 1 << n; }
    while (mp.acc >= 1 / 120) { sim.step(c0, I); mp.acc -= 1 / 120; }
    mp.note(sim.events);   // events() plays them here and empties the list right after
    if (now - mp.sent < (sim.phase === 'done' ? 400 : 42)) return; mp.sent = now; mp.log = mp.log.filter(e => now - e.at < 1500).slice(-16);
    const o = { n: ++mp.n, m: NET.pack(sim), ev: mp.log.map(({ at, ...e }) => e), ack: {} }; for (const p of mp.r.peers()) { const k = mp.inp[p.peer], n = mp.seats.indexOf(p.peer); if (k && k.q && n >= 0) o.ack[n] = [k.q, Math.round(now - k.at)]; } while (o.ev.length && (mp.room.direct ? 0 : mp.fixed) + JSON.stringify(o).length > 3800) o.ev.shift();   // one message holds at most 4 KB
    mp.share(o);
  },
  hear(s) { // guest: a new picture of the field
    if (!s.m || typeof s.n !== 'number' || s.n === mp.n) return; mp.n = s.n; let q; try { q = NET.unpack(s.m); } catch (e) { return; } const now = performance.now(); mp.snaps.push({ at: now, s: q }); { const L = mp.lag && mp.lag.mid === mp.mid ? mp.lag : mp.lag = Object.assign(new NET.Lag(mp.delay), { mid: mp.mid }); mp.delay = L.add(now, q.t * 1000); } { const k = s.ack && s.ack[sim.o.mine], r = q.robots.find(r => r.seat === sim.o.mine); if (mp.ghost && r && Array.isArray(k) && Number.isFinite(k[0]) && Number.isFinite(k[1])) mp.ghost.hear(r, k[0], k[1]); } if (mp.snaps.length > 40) mp.snaps.shift();
    if (Array.isArray(s.ev)) for (const e of s.ev) if (e && typeof e.k === 'number' && e.k > mp.heard && HEARD.includes(e.type)) { mp.heard = e.k; if (['red', 'blue'].includes(e.a) || !['tip', 'foul'].includes(e.type)) mp.later.push({ at: now + mp.delay, e: { ...e, rule: String(e.rule || '').slice(0, 90), pts: +e.pts || 0, n: +e.n || 0, v: +e.v || 0 } }); }
  },
  watchFrame(now, dt) { // guest: draw slightly in the past, so motion between two pictures is smooth
    const q = mp.snaps; if (q.length) {
      let off = Infinity; for (const p of q) off = Math.min(off, p.at - p.s.t * 1000); const t = (now - off - mp.delay) / 1000; let i = q.length - 1; while (i > 0 && q[i].s.t > t) i--;
      const A = q[i].s, B = q[Math.min(i + 1, q.length - 1)].s; NET.show(sim, A, B, B.t > A.t ? clamp((t - A.t) / (B.t - A.t), 0, 1) : 1, dt);
    }
    if (!mp.watch && q.length) { // your own robot answers your controls at once
      const r = sim.me, mine = !r.ai && (sim.phase === 'teleop' || sim.phase === 'auto' && r.o.playerDrive) && now - q[q.length - 1].at < 700; if (mine && !mp.ghost) mp.ghost = new NET.Ghost(r);
      const g = mp.ghost; if (g) { if (mine) g.step(sim, input(), dt, now, r); else { const e = 1 - Math.exp(-8 * dt); g.x += (r.x - g.x) * e; g.z += (r.z - g.z) * e; g.h += BB.wrap(r.h - g.h) * e; g.vx = g.vz = 0; if (Math.hypot(r.x - g.x, r.z - g.z) < 0.2) mp.ghost = null; } r.x = g.x; r.z = g.z; r.h = BB.wrap(g.h); r.vx = g.vx; r.vz = g.vz; }
    }
    while (mp.later.length && mp.later[0].at <= now) { const e = mp.later.shift().e; if (e.type === 'done') { sim.tally = () => {}; sim.rank(); } sim.events.push(e); }
  },
  sendInput(now) {
    const c = input(), z = v => Math.round(v * 100) / 100, a = [z(c.f), z(c.s), z(c.r), c.shoot ? 1 : 0, c.placeP ? 1 : 0, c.placeN ? 1 : 0, c.intake, Math.round(sim.me.power), c.world ? 1 : 0, c.block ? 1 : 0, FIRE.indexOf(cfg.fire)], k = JSON.stringify(a);
    if (now - mp.lastAt < 33 || k === mp.last && now - mp.lastAt < 200) return; mp.last = k; mp.lastAt = now; mp.share({ in: a, q: ++mp.q }); if (mp.ghost) { mp.ghost.sent.set(mp.q, now); if (mp.ghost.sent.size > 80) mp.ghost.sent.delete(mp.ghost.sent.keys().next().value); }
  },
  lost() { return !mp.host && mp.snaps.length && performance.now() - mp.snaps[mp.snaps.length - 1].at > 1500 && !ended ? 'Waiting for the host…' : ''; },
  draw() {
    mp.people(); const inLobby = !!mp.code; { const t = inLobby ? !!mp.tour : !!mp.tmode; $('mp').classList.toggle('tmode', t); $('menu').classList.toggle('forTour', inLobby && t); $('mptitle').textContent = t ? 'Tournament' : 'Multiplayer'; $('mppubh').textContent = t ? 'Public tournaments' : 'Public matches'; $('mpsee').textContent = t ? 'Show public tournaments' : 'Show public matches'; $('mpcodeh').textContent = t ? 'Tournament code' : 'Match code'; $('tme').hidden = inLobby && (!t || mp.tour.s !== 'join'); $('tsave').hidden = !inLobby; if (!$('board').hidden) mp.drawBoard(); } $('mphome').textContent = inLobby ? mp.tour ? 'Leave this tournament' : 'Leave this match' : 'Back to home'; $('mpenter').hidden = inLobby; $('mplobby').hidden = !inLobby; if (!inLobby) return;
    $('mpcode').textContent = mp.code; $('mpwait').hidden = mp.host; $('mpwho').hidden = !mp.host; if (mp.tour) { mp.drawTour(); return; } const seats = mp.host ? mp.seats : mp.lobby ? mp.lobby.seats : [null, null, null, null], fill = mp.host ? cfg.mfill === 'on' : !!(mp.lobby && mp.lobby.fill), me = mp.id();
    document.querySelectorAll('#mpseats button').forEach((b, n) => { const id = seats[n], w = id && mp.who(id); b.children[1].textContent = w ? w.name + (id === me ? ' (you)' : id === mp.hostId ? ' (host)' : '') : fill ? 'Computer' : 'Empty'; b.children[2].textContent = w ? (w.team ? w.team + ', ' : '') + BB.BASES[w.bot].name : 'Tap to sit here'; b.disabled = !!id; b.classList.toggle('mine', !!id && id === me); });
    { const w = mp.host ? cfg.name : mp.hostId && (mp.who(mp.hostId) || {}).name, t = mp.host ? mp.team() : mp.lobby && mp.lobby.by; $('tby').textContent = mp.by(t, w); $('tby').hidden = !$('tby').textContent; }
    const my = seats.indexOf(me); for (const [k, a, b] of [['red', 0, 1], ['blue', 2, 3], ['off', -1, -1]]) { const b0 = $('side-' + k), on = my === a || my === b; b0.setAttribute('aria-pressed', on); b0.disabled = !on && k !== 'off' && !!seats[a] && !!seats[b]; b0.lastChild.textContent = on ? 'You are here' : b0.disabled ? 'Full' : k === 'off' ? 'Watch the match' : 'Join this side'; }
    const bench = mp.r.peers().filter(p => p.kind !== 'agent' && p.presence.me && !mp.banned.has(p.peer) && !seats.includes(p.peer)).map(p => mp.who(p.peer).name + (p.peer === me ? ' (you)' : '')); $('mpbench').textContent = bench.length ? 'Sitting out: ' + bench.join(', ') : ''; $('mpbench').hidden = !bench.length;
    const people = seats.filter(Boolean).length; $('mpstart').disabled = !people && !fill; $('mphost').hidden = !mp.host; $('mpwait').hidden = mp.host; $('mpwait').textContent = !mp.hostId && !mp.host ? 'Looking for the host…' : mp.lobby && mp.lobby.st === 'play' ? 'A match is being played.' : 'Waiting for the host to start the match.'; $('mpstart').textContent = people > 1 ? `Start with ${people} players` : people ? 'Start with 1 player' : fill ? 'Start, computers only' : 'Nobody is playing yet';
  }
});
Object.assign(mp, { // ---- tournaments ---- the host keeps the teams, the schedule and the results, and shares them with everyone. The logic is in tour.js.
  label: t => t ? `${t.num} ${t.name}` : '',
  mineTeam() { const k = TOUR.tag(mp.id()); return mp.tour ? mp.tour.t.findIndex(t => t.tag === k) : -1; },
  saveTeam() { const num = TOUR.cleanNum($('tnum').value), name = TOUR.cleanTeam($('tname').value); if (!num) { mpSay('Type a team number first, 1 to 5 digits.', true); $('tnum').focus(); return false; } if (!name) { mpSay('Type a team name first.', true); $('tname').focus(); return false; } cfg.team = $('tnum').value = $('team').value = num; cfg.tname = $('tname').value = name; save(); later(buildPreview, 60); return true; },
  setPer(d) { const v = clamp((parseInt(d === undefined ? $('tper').value : +cfg.tper + d, 10) || +cfg.tper || 5), 1, TOUR.MOST); cfg.tper = String(v); $('tper').value = v; save(); $('tless').disabled = v <= 1; $('tmore').disabled = v >= TOUR.MOST; if (mp.host && mp.tour && mp.tour.s === 'join') { mp.tour.per = +cfg.tper; mp.publish(); } },
  teams(all) { // host: who is here, and which team are they
    const T = mp.tour; mp.deny = TOUR.enroll(T, all.filter(p => p.presence.reg && typeof p.presence.reg === 'object').map(p => ({ id: p.peer, reg: p.presence.reg })), mp.room.direct ? TOUR.MAX : 8); TOUR.settle(T); mp.acts(all);
    for (const t of T.t) if (t.old) { const n = mp.seats.indexOf(t.old); if (n >= 0) { mp.seats[n] = t.id; if (mp.on) mp.share({ seats: mp.seats }); } delete t.old; }
    const w = TOUR.pack(T, mp.deny), k = JSON.stringify(w); if (k !== mp.teamKey) { mp.teamKey = k; mp.share({ tour: w }); mp.draw(); } mp.advert();
  },
  gap: n => clamp(n * 5, 75, 160),   // milliseconds between pictures for people who watch
  acts(all) { // host: captains and invited teams answer from their own page
    const T = mp.tour; for (const p of all) { const a = p.presence.act; if (p.sameTab || !a || typeof a !== 'object' || mp.inp[p.peer + 'a'] === a.k) continue; mp.inp[p.peer + 'a'] = a.k; const i = T.t.findIndex(t => t.id === p.peer); if (i >= 0) TOUR.act(T, i, a.t, a.v); }
  },
  choose(t, v) { if (mp.host) { TOUR.act(mp.tour, mp.mineTeam(), t, v); mp.peers({ peers: mp.r.peers() }); } else mp.share({ act: { t, v: v === undefined ? -1 : v, k: Math.random() } }); },
  startTour() { const T = mp.tour; if (!mp.host || !T || T.s !== 'join' || T.t.length < 2) return; T.q = TOUR.schedule(T.t.length, T.per); T.r = []; T.s = 'quals'; mp.publish(); $('mp').scrollTop = 0; },
  again() { const T = mp.tour; if (!mp.host || !T) return; Object.assign(T, TOUR.fresh(+cfg.tper), { t: T.t }); mp.teams(mp.r.peers().filter(p => p.kind !== 'agent' && !mp.banned.has(p.peer))); mp.publish(); $('mp').scrollTop = 0; },
  lineUp() { // host: seats for the next match
    const T = mp.tour, q = mp.cur = TOUR.next(T); if (!q) return false; mp.seats = q.m.map(i => i < 0 ? null : T.t[i].id);
    T.set = q.m.map(i => { if (i < 0) return null; const t = T.t[i], w = mp.r.peers().some(p => p.peer === t.id && p.presence.me) && mp.who(t.id); if (w) t.last = w; return NET.slimSeat({ ...(t.last || NET.cleanSeat({}, BB)), name: t.name, team: t.num }, BB); }); return true;
  },
  record() { const T = mp.tour; const q = mp.cur; if (!q) return; mp.cur = null; TOUR.record(T, sim.score, q.m.reduce((b, i, n) => b | (i >= 0 && !(mp.shown >> n & 1) ? 1 << n : 0), 0)); const w = TOUR.pack(T, mp.deny); mp.teamKey = JSON.stringify(w); mp.share({ tour: w }); mp.advert(); mp.draw(); },
  board(on) { $('board').hidden = !on; if (on) { mp.drawBoard(); $('board').scrollTop = 0; $('bclose').focus({ preventScroll: true }); } },
  table(T) { // rankings
    const t = document.createElement('table'), me = mp.mineTeam(), row = (tag, c) => { const r = document.createElement('tr'); for (const [v, k] of c) { const d = document.createElement(tag); if (k) d.className = k; if (v instanceof Node) d.append(v); else d.textContent = v; r.append(d); } return r; };
    const h = document.createElement('thead'), b = document.createElement('tbody'); h.append(row('th', [['Place'], ['Team', 'l'], ['Avg RP'], ['Avg score'], ['Avg tips'], ['W-L-T', 'x'], ['Played', 'x']])); t.append(h, b);
    for (const o of TOUR.rank(T)) { const n = document.createElement('span'), num = document.createElement('b'), nm = document.createElement('small'); num.textContent = o.num; nm.textContent = o.name + (o.i === me ? ' (you)' : ''); n.append(num, nm); const f = (v, d) => o.n ? v.toFixed(d) : '–', r = row('td', [[T.r.length ? o.place : '–', 'p'], [n, 'l'], [f(o.rp, 2), 'rp'], [f(o.pts, 1)], [f(o.tips, 1)], [`${o.w}-${o.l}-${o.d}`, 'x'], [o.n, 'x']]); if (o.i === me) r.className = 'me'; b.append(r); }
    return t;
  },
  drawBoard() { const T = mp.tour; if (!T) { mp.board(false); return; } const k = JSON.stringify([T.t, T.r, T.s]); if ($('btable').dataset.k === k && $('btable').firstChild) return; $('btable').dataset.k = k; $('btable').replaceChildren(mp.table(T)); $('bnote').textContent = T.r.length && T.r.length === T.q.length ? 'Final qualification ranking.' : T.r.length ? `After ${T.r.length} of ${T.q.length} matches.` : 'No matches played yet.'; },
  drawTour() {
    const T = mp.tour, el = (tag, c, t) => { const e = document.createElement(tag); if (c) e.className = c; if (t !== undefined) e.textContent = t; return e; }, me = mp.mineTeam(), i = T.r.length, up = TOUR.next(T), bad = (mp.host ? mp.deny : T.x || []).find(x => x[0] === TOUR.tag(mp.id())), why = bad && bad[1], join = T.s === 'join', done = T.s === 'done', most = mp.room.direct ? TOUR.MAX : 8;
    $('tstat').className = why ? 'warn' : 'note'; $('tstat').textContent = why === 'taken' ? join ? 'That team number is already taken. Choose a different one, then press Save team.' : 'That team is already playing, so you are watching.' : why === 'full' ? 'This tournament is full, so you are watching.' : why === 'late' ? 'This tournament already started, so you are watching. If you were playing before, join again with the same team number.' : why === 'num' ? 'Choose a team number, then press Save team.' : me >= 0 && join ? `You are in as ${mp.label(T.t[me])}.` : ''; $('tstat').hidden = !$('tstat').textContent; const ht = TOUR.tag(mp.host ? mp.id() : mp.hostId), hn = T.t.findIndex(t => t.tag === ht); $('tby').textContent = hn >= 0 ? 'Hosted by ' + mp.label(T.t[hn]) : ''; $('tby').hidden = hn < 0;
    const k = JSON.stringify([TOUR.pack(T), me, why, hn]); if (k !== mp.drawn) {
      mp.drawn = k; const box = $('tbox'); box.textContent = '';
      const side = (q, a, r) => { const d = el('div', a ? 'blue' : 'red'); for (const s of a ? [2, 3] : [0, 1]) { const t = T.t[q.m[s]], l = el('span', q.m[s] >= 0 && q.m[s] === me ? 'me' : ''); l.append(el('b', '', t ? t.num + (q.x >> s & 1 ? '*' : '') : 'Computer')); if (!r && t) l.append(el('small', '', t.name + (t.here ? '' : ', away'))); d.append(l); } return d; };
      const tm = i => mp.label(T.t[i]) || 'Computer', ally = a => a.map(tm).join(' + '), btn = (t, c, f) => { const b = el('button', 'go ' + c, t); b.type = 'button'; b.onclick = f; return b; };
      if (done) {
        const L = TOUR.places(T), top = L.filter(o => o.place === 1), w = el('div', 'champ'), win = top[0]; w.append(el('span', '', win.a >= 0 ? 'Tournament winners' : 'Tournament winner')); for (const i of win.m) w.append(el('strong', '', T.t[i].num), el('b', '', T.t[i].name));
        const p = me >= 0 && L.find(o => o.m.includes(me)); if (p) w.append(el('em', '', p.place === 1 ? 'You won!' : `You finished ${mp.nth(p.place)}.`)); box.append(w, el('h2', '', 'Final places')); const l = el('ol', 'places');
        for (const o of L) { const d = el('li', o.m.includes(me) ? 'me' : ''), t = el('div'); d.append(el('b', '', mp.nth(o.place)), t); for (const i of o.m) { const n = el('span'); n.append(el('b', '', T.t[i].num), ' ' + T.t[i].name + (i === me ? ' (you)' : '')); t.append(n); } if (o.a >= 0) d.append(el('small', '', 'Alliance ' + (o.a + 1))); l.append(d); } box.append(l);
      }
      if (T.s === 'pick') { // alliance selection
        const c = TOUR.lead(T), inv = T.inv, all = TOUR.rank(T), K = TOUR.alliances(T.t.length), pl = i => all.find(o => o.i === i).place; box.append(el('h2', '', 'Alliance selection'));
        if (inv >= 0 && inv === me) { const d = el('div', 'ask'), two = el('div', 'two'); d.append(el('b', '', `${tm(c)} invites you to Alliance ${T.a.length + 1}!`), el('p', '', 'If you say no, nobody else can invite you. You can still play if you become a captain.')); two.append(btn('Accept', '', () => mp.choose('yes')), btn('Decline', 'alt', () => mp.choose('no'))); d.append(two); box.append(d); }
        else box.append(el('p', '', inv >= 0 ? `${tm(c)} invited ${tm(inv)}. Waiting for the answer.` : c === me ? `You are the captain of Alliance ${T.a.length + 1}. Tap a team to invite it.` : `${tm(c)} is choosing a partner.`));
        const l = el('ol', 'places'), ls = TOUR.leads(T); for (let n = 0; n < K; n++) { const a = T.a[n], cap = a ? a[0] : ls[n - T.a.length], d = el('li', n === T.a.length ? 'now' : ''), t = el('div'); t.append(el('span', '', `${tm(cap)}${cap === me ? ' (you)' : ''}, captain`), el('span', a ? '' : 'dim', a ? tm(a[1]) + (a[1] === me && me >= 0 ? ' (you)' : '') : n === T.a.length ? inv >= 0 ? tm(inv) + '?' : 'Choosing now' : 'Not chosen yet')); d.append(el('b', '', 'A' + (n + 1)), t); l.append(d); } box.append(l);
        const o = TOUR.open(T); if (o.length && inv < 0) { box.append(el('h2', '', 'Teams to choose from')); const g = el('div', 'cands'); for (const q of o) { const b = el('button'); b.type = 'button'; b.disabled = c !== me; b.append(el('b', '', q.num), el('span', '', q.name), el('small', '', `Rank ${pl(q.i)}, ${q.rp.toFixed(2)} RP, ${q.pts.toFixed(0)} points, ${q.tips.toFixed(1)} tips`)); b.onclick = () => mp.choose('inv', q.i); g.append(b); } box.append(g); }
      }
      if (up) { const c = el('div', 'next'), s = up.m.indexOf(me); c.append(side(up, 0), side(up, 1)); box.append(el('h2', '', 'Next: ' + up.name), c, el('p', '', me < 0 ? '' : s >= 0 ? `You are up! You play as ${SEATS[s]}.` : 'You sit this one out and watch.')); }
      if (T.a.length && T.s !== 'pick') { // double elimination bracket
        const B = TOUR.bracket(T), code = (n, f) => { const d = el('div'), a = T.a[n]; d.append(el('b', '', a ? 'A' + (n + 1) : f[0] === 'W' ? `Winner ${f.slice(1)}` : `Loser ${f.slice(1)}`)); if (a) d.append(el('small', '', a.map(i => i < 0 ? 'Computer' : T.t[i].num).join(' '))); if (a && a.includes(me) && me >= 0) d.classList.add('me'); return d; };
        for (const [part, name] of [['U', 'Upper bracket'], ['L', 'Lower bracket'], ['F', 'Finals']]) { const M = B.list.filter(o => o.part === part && (o.need || o.res)); if (!M.length) continue; box.append(el('h2', '', name)); const l = el('ol', 'sched br'); for (const o of M) { const d = el('li', B.next && B.next.k === o.k ? 'now' : ''), R = code(o.red, o.from[0]), U = code(o.blue, o.from[1]); R.classList.add('red'); U.classList.add('blue'); if (o.res) (o.res[1] > o.res[2] ? U : R).classList.add('out'); d.append(el('b', '', 'M' + o.k), R, el('i', '', o.res ? `${o.res[1]} – ${o.res[2]}` : B.next && B.next.k === o.k ? 'Next' : o.maybe ? 'If needed' : 'vs'), U); l.append(d); } box.append(l); }
        box.append(el('p', 'note', T.a.length > 2 ? 'Double elimination: lose once and you drop to the lower bracket, lose twice and you are out.' : 'First alliance to win 2 matches wins the tournament.')); box.append(el('h2', '', 'Alliances')); const l = el('ol', 'places'); T.a.forEach((a, n) => { const d = el('li', a.includes(me) && me >= 0 ? 'me' : ''), t = el('div'); for (const i of a) t.append(el('span', '', tm(i))); d.append(el('b', '', 'A' + (n + 1)), t); l.append(d); }); box.append(l);
      }
      if (join) { box.append(el('h2', '', `Teams, ${T.t.length} of ${most}`)); const l = el('ol', 'tlist'); T.t.forEach((t, n) => { const d = el('li', n === me ? 'me' : ''); d.append(el('b', '', t.num), el('span', '', t.name + (n === me ? ' (you)' : ''))); if (n === hn) d.append(el('small', '', 'Host')); l.append(d); }); box.append(l); }
      else { box.append(el('h2', '', 'Qualification matches')); const l = el('ol', 'sched'); T.q.forEach((q, n) => { const r = T.r[n], d = el('li', n === i ? 'now' : ''); d.append(el('b', '', 'Q' + (n + 1)), side(q, 0, 1), el('i', '', r ? `${r[0]} – ${r[1]}` : n === i ? 'Next' : 'vs'), side(q, 1, 1)); l.append(d); }); box.append(l); if (T.q.some(q => q.x)) box.append(el('p', 'note', '* Extra match to fill the field. It does not count for that team’s ranking.')); }
    }
    $('tbrd').hidden = join; $('thost').hidden = !mp.host; $('tset').hidden = !join; $('mpwait').hidden = mp.host; $('mpwait').textContent = !mp.hostId && !mp.host ? 'Looking for the host…' : done ? 'The tournament is over. The host can start a new one.' : T.s === 'pick' ? '' : join ? 'Waiting for the host to start the tournament.' : 'Waiting for the host to start the next match.';
    const n = T.t.length, m = n > 1 ? Math.ceil(n * T.per / Math.min(4, n)) : 0; const pk = T.s === 'pick', mins = Math.ceil((m + [0, 0, 3, 0, 7, 0, 11, 0, 15][TOUR.alliances(n)]) * 3.2); $('tgoq').classList.toggle('alt', pk); $('tgoq').disabled = join && n < 2; $('tgoq').textContent = done ? 'New tournament, same teams' : join ? n < 2 ? 'Waiting for another team' : `Start tournament, ${n} teams` : pk ? T.inv >= 0 ? 'Not answering? Accept for them' : 'Not choosing? Pick for them' : up ? 'Start ' + up.name.replace(/ of .*/, '') : 'Start'; $('tinfo').textContent = !join ? '' : n < 2 ? 'You need at least 2 teams.' : `${m} qualification ${m === 1 ? 'match' : 'matches'}` + (TOUR.alliances(n) ? `, then playoffs with ${TOUR.alliances(n)} alliances.` : '. Playoffs need at least 4 teams.') + ` About ${mins < 90 ? mins + ' minutes' : (mins / 60).toFixed(1) + ' hours'}.` + (n < 4 ? ' With fewer than 4 teams, computer robots fill the empty spots.' : ''); $('tinfo').hidden = !join;
  },
  nth: n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')
});
$('tnum').value = cfg.team; $('tname').value = cfg.tname; $('tnum').oninput = e => { const v = e.target.value.replace(/\D/g, '').slice(0, 5); if (v !== e.target.value) e.target.value = v; };
const saveTeam = () => { if (!mp.saveTeam()) return; mpSay(''); mp.me(); if (mp.host) mp.peers({ peers: mp.r.peers() }); $('tsave').textContent = 'Saved'; setTimeout(() => { $('tsave').textContent = 'Save team'; }, 1500); };
$('tsave').onclick = saveTeam; $('tless').onclick = () => mp.setPer(-1); $('tmore').onclick = () => mp.setPer(1); $('tper').onchange = () => mp.setPer(); $('tper').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); mp.setPer(); } }; mp.setPer(0); for (const k of ['tnum', 'tname']) $(k).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (mp.code) saveTeam(); else e.target.blur(); } };
$('tgoq').onclick = () => { const T = mp.tour; if (!T) return; if (T.s === 'join') mp.startTour(); else if (T.s === 'done') mp.again(); else if (T.s === 'pick') { TOUR.skip(T); mp.peers({ peers: mp.r.peers() }); } else mp.start(); };
$('tbrd').onclick = $('ebrd').onclick = () => mp.board(true); $('bbrd').onclick = () => { mp.board($('board').hidden); $('bbrd').blur(); $('bclose').blur(); }; $('bclose').onclick = () => { mp.board(false); $('bclose').blur(); };
mp.reset(); $('mpseats').innerHTML = SEATS.map((n, i) => `<button type="button" class="${i < 2 ? 'red' : 'blue'}"><b>${n}</b><span></span><small></small></button>`).join(''); document.querySelectorAll('#mpseats button').forEach((b, n) => { b.onclick = () => mp.sit(n); }); for (const k of ['red', 'blue', 'off']) $('side-' + k).onclick = () => mp.sit(k);
$('mpname').value = cfg.name; $('hsolo').onclick = () => screen('menu'); $('hrec').onclick = () => screen('rec'); $('hreps').onclick = () => screen('reps'); $('rphome').onclick = () => screen('home'); $('erep').onclick = () => rep.mineNow(); $('rset').onclick = () => { recSet = true; screen('menu'); }; $('rhome').onclick = () => screen('home'); $('rgo').onclick = () => { if (!cfg.rnick) { $('rask').hidden = false; $('rnick').focus(); return; } play(); }; $('hmulti').onclick = () => { mp.tmode = false; mp.open(); }; $('htour').onclick = () => { mp.tmode = true; mp.open(); }; $('mhome').onclick = () => { if (mp.code) { mp.me(); screen('mp'); } else screen(recSet ? 'rec' : 'home'); }; $('mphome').onclick = () => { if (mp.code) mp.leave(); else { mp.hideList(); screen('home'); } };
const make = pub => { cfg.mpub = pub; save(); $('mpub-' + pub).checked = true; const v = crypto.getRandomValues(new Uint32Array(5)); mp.enter([...v].map(n => LETTERS[n % LETTERS.length]).join(''), true); };
const joinCode = () => { const c = $('mpin').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 5) { mpSay('A match code is 5 letters.', true); return; } mp.enter(c, false); };
$('mpgo').onclick = $('tgo').onclick = () => make('off'); $('mppub').onclick = $('tpub').onclick = () => make('on'); $('mpsee').onclick = () => mp.see(); $('mpjoin').onclick = joinCode; $('mpin').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); }; $('mpin').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); joinCode(); } };
$('mpredo').onclick = $('eask').onclick = () => { const on = !ended; mp.askRedo(); if (on && !mp.host) setPause(false); }; $('mpend').onclick = () => { mp.askEnd(); setPause(false); }; $('rdyes').onclick = () => mp.asker && mp.asker.end ? mp.toLobby() : mp.redo(); $('rdno').onclick = () => { $('redo').hidden = true; if (mp.asker) { mp.inp[mp.asker.id + 'no'] = performance.now(); mp.share({ no: mp.asker.k }); } };
$('mpstart').onclick = () => mp.start(); $('mprobot').onclick = () => screen('menu'); $('mpcopy').onclick = async () => { try { await navigator.clipboard.writeText(mp.code); $('mpcopy').textContent = 'Copied'; } catch (e) { $('mpcopy').textContent = 'Copy blocked, read it out'; } setTimeout(() => { $('mpcopy').textContent = 'Copy code'; }, 1600); };
try { const w = new Worker('tick.js'); w.onmessage = () => { if (document.hidden && mp.on && mp.host) { mp.run(performance.now()); events(); } }; } catch (e) {}   // keep the match going for the others while the host looks at another tab
// ---- small popups ---- a new message or update, wherever you are. They go away by themselves; tapping a message opens it
const pop = (head, text, go) => { const b = document.createElement('button'), h = document.createElement('b'), s = document.createElement('span'); b.type = 'button'; b.tabIndex = -1; h.textContent = head; s.textContent = text; b.append(h, s); const L = $('pops'); L.append(b); while (L.children.length > 3) L.firstChild.remove(); const t = setTimeout(() => b.remove(), go ? 12000 : 8000); b.onclick = () => { clearTimeout(t); b.remove(); if (go) go(); }; if (ac && !mute) { tone(740, 0.12, 0.05, 'triangle'); setTimeout(() => tone(988, 0.16, 0.05, 'triangle'), 90); } };
// Messages opened over a match, the results or a lobby, so nobody has to leave to answer. Alone, the match is paused; online it keeps going
const openChat = (user, tab) => { if (at !== 'people' || playing) { if (playing && !ended && !pauseOpen) setPause(true); $('pause').hidden = true; $('people').hidden = false; $('people').classList.add('over'); $('a-home').textContent = playing ? ended ? 'Back to results' : 'Back to match' : mp.code ? 'Back to lobby' : 'Back'; } SOCIAL.open(tab); if (user) SOCIAL.talk(user); };
$('pmsg').onclick = $('mpmsg').onclick = () => openChat('', 'msg'); $('mpinv').onclick = () => openChat('', 'inv');
// Saying yes to an invite: leave whatever is going on, then join with its code
const joinInvite = async (code, tour) => { if (mp.code === code) { if (chatOver()) closeChat(); return; } if (mp.code) mp.leave(); else if (playing) demo('home'); $('people').classList.remove('over'); mp.tmode = tour; $('mpin').value = code; if (await mp.open()) await mp.enter(code, false); };
// Is there a newer version on the website? Looks every 3 minutes and when you come back to the tab. The message waits until you are not in a match or lobby
const fresh = { mine: Date.parse($('ver').querySelector('time').dateTime), found: 0, at: 0, off: 0,
  async look() { if (!/^http/.test(location.protocol) || fresh.found || performance.now() - fresh.at < 20000 && fresh.at) return; fresh.at = performance.now(); try { const q = await fetch(location.pathname, { cache: 'no-store' }), m = q.ok && /const LOG = \[\s*\["([^"]+)"/.exec(await q.text()), t = m ? Date.parse(m[1]) : 0; if (t > fresh.mine) { fresh.found = t; fresh.show(); } } catch (e) {} },
  show() { const end = !$('end').hidden; if (end && !fresh.end) fresh.off = 0; fresh.end = end; $('newver').classList.toggle('end', end); const live = end && !!mp.code; $('newver').hidden = !fresh.found || !!fresh.off || (end ? watching : playing || !!mp.code); $('nvgo').hidden = live; $('nvsay').textContent = live ? 'Refresh after you leave this lobby to get the newest version.' : 'Refresh to get the newest version.'; $('nvx').textContent = live ? 'OK' : 'Later'; if (!$('newver').hidden) fresh.told = 1; else if (fresh.found && !fresh.told && (playing && !ended && !watching || mp.code)) { fresh.told = 1; pop('New update available!', playing ? 'You can refresh after this match.' : 'You can refresh after you leave this lobby.'); } } };   // comes back on every results screen. Refreshing would drop you out of a lobby, so there it only tells you
$('nvgo').onclick = async () => { $('nvgo').disabled = true; $('nvgo').textContent = 'Refreshing…'; try { const p = await (await fetch(location.pathname, { cache: 'reload' })).text(); await Promise.all([...p.matchAll(/<script src="([^":]+)"/g)].map(m => fetch(m[1], { cache: 'reload' }))); } catch (e) {} location.reload(); };
// ---- players online ---- the website's server counts open games; on claude.ai the live room does. Where neither works, nothing is shown.
const crowdN = { at: -1e9, off: false, show(n, all) { $('online').hidden = !(n > 0); $('onlinen').textContent = (n === 1 ? '1 player online' : `${n} players online`) + (all > 0 ? ` · ${all.toLocaleString('en-US')} total` : ''); },
  // for friends: which mode this player is in
  doing: () => rep.on ? 'replay' : mp.code ? mp.tour ? 'tour' : mp.on ? 'mp' : 'lobby' : !playing || ended ? 'menu' : watching ? 'match' : rec ? 'rec' : sim.o.mode === 'practice' ? 'practice' : sim.o.solo ? 'timed' : 'match', did: '',
  async beat() { const now = performance.now() - crowdN.at, d = crowdN.doing(); if (crowdN.off || document.hidden || now < (SOCIAL.me && SOCIAL.me.show && d !== crowdN.did ? 8000 : 55000)) return; crowdN.at = performance.now(); crowdN.did = d;   // once a minute, or sooner when a signed-in player starts something else
    try { const r = await fetch('/api/online', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who: board.who(), ...(SOCIAL.me ? { doing: d } : {}) }) }); if ([404, 405, 501].includes(r.status)) crowdN.off = true; if (!r.ok) throw 0; const got = await r.json(); crowdN.show(got.n | 0, got.all | 0); SOCIAL.beat(got); } catch (e) { crowdN.show(0); } } };
if (inClaude) window.claude.use('room').then(r => { if (r) r.onPeers(c => crowdN.show(c.peers.filter(p => p.kind !== 'agent').length), () => crowdN.show(0)); }).catch(() => {});
else { crowdN.beat(); setInterval(crowdN.beat, 60000); setInterval(() => { if (SOCIAL.me && crowdN.doing() !== crowdN.did) crowdN.beat(); }, 2000); document.addEventListener('visibilitychange', crowdN.beat); addEventListener('pageshow', e => { if (e.persisted) { crowdN.at = -1e9; crowdN.beat(); } }); addEventListener('pagehide', () => { if (!crowdN.off) navigator.sendBeacon('/api/online', JSON.stringify({ who: board.who(), bye: 1 })); }); }
$('nvx').onclick = () => { fresh.off = 1; fresh.show(); }; setTimeout(fresh.look, 1500); setInterval(fresh.look, 180000); setInterval(fresh.show, 1000); addEventListener('focus', fresh.look); document.addEventListener('visibilitychange', () => { if (!document.hidden) fresh.look(); });
// ---- accounts ---- signing in fills your nickname and team number in everywhere a name is asked for
$('hacct').onclick = () => screen('people'); $('a-home').onclick = () => chatOver() ? closeChat() : screen('home');
for (const id of ['gfx0', 'gfx1', 'gfx2']) { const e = $(id); e.onchange = () => { cfg.gfx = e.value; save(); for (const o of ['gfx0', 'gfx1', 'gfx2']) $(o).value = cfg.gfx; setGfx(); }; } { if (!['auto', 'best', 'fast'].includes(cfg.gfx)) cfg.gfx = 'auto'; for (const o of ['gfx0', 'gfx1', 'gfx2']) $(o).value = cfg.gfx; setGfx(); }
{ // the intro video plays on top of the home page. YouTube is only loaded once it is asked for, and does not start by itself, because YouTube does not count those views. On claude.ai, and with a held key for a new tab, it is a normal link
  const box = $('intro'), shut = () => { if (box.hidden) return; box.hidden = true; $('i-box').textContent = ''; $('hintro').focus({ preventScroll: true }); };
  $('hintro').onclick = e => { if (inClaude || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); const f = document.createElement('iframe'); f.src = 'https://www.youtube-nocookie.com/embed/q2iwyUZ3Quw?rel=0&playsinline=1'; f.title = 'How to play Biobuzz simulator'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; $('i-box').replaceChildren(f); box.hidden = false; $('i-x').focus(); };
  $('i-x').onclick = shut; box.onclick = e => { if (e.target === box) shut(); }; box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') shut(); });
}
CHAT.init({ open: cfg.chat === 'on' || cfg.chat === '' && !touch && innerWidth > 820, keep: o => { cfg.chat = o ? 'on' : 'off'; save(); }, still: () => keys.clear(), quiet: () => { $('pops').textContent = ''; }, playing: () => playing && !ended && !pauseOpen, away: () => !$('people').hidden || !$('board').hidden, tell: t => mp.tell(t), sign: () => playing || mp.code ? openChat('', 'msg') : screen('people'), all: u => openChat(u, 'msg'), pop: (n, t) => pop(n, t, () => { CHAT.toggle(true); }) });
if (!inClaude && /^https?:$/.test(location.protocol)) SOCIAL.start({ touch, who: () => board.who(), nick: () => cfg.rnick || '', pop: (head, text, user, tab) => pop(head, text, () => openChat(user, tab)), lobby: () => mp.code ? { code: mp.code, tour: !!(mp.tour || mp.tmode) } : null, busy: () => !!mp.code || playing && !ended, join: joinInvite, beat: () => { crowdN.at = -1e9; crowdN.beat(); }, name: me => { const k = me.nick + '|' + me.team; if (cfg.acct === k) return; cfg.acct = k; cfg.name = $('mpname').value = NET.cleanName(me.nick); cfg.rnick = nick(me.nick); cfg.rteam = me.team; if (me.team) { cfg.team = $('team').value = $('tnum').value = me.team; later(buildPreview, 60); } save(); } });
window.game = { get sim() { return sim; }, view, play, keys, mp }; demo('home'); requestAnimationFrame(frame);
}
