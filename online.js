/* Online play for a normal website such as GitHub Pages. Players' browsers connect straight to the host's browser with WebRTC.
   PeerJS (free, no account) only introduces them to each other by match code. It offers the same few calls as Claude's live room:
   join(name, host) gives { peers, onPeers, presence, leave }. On claude.ai this file is not used. */
(function (root) {
'use strict';
const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js', SUM = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
const FULL = 7000;   // bytes still waiting to go out. On a slow connection, wait and send only the newest picture of the field, so nobody watches old ones that piled up
const MAX = 12000, GUESTS = 7, QUIET = 9000, fail = code => Object.assign(new Error(code), { code });
let lib = null, mine = null;   // mine: a guest keeps one id while the page is open, so joining again gives them their own robot back
const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.integrity = SUM; s.crossOrigin = 'anonymous'; s.onload = () => ok(root.Peer); s.onerror = () => { lib = null; s.remove(); no(fail('offline')); }; document.head.append(s); }));
const ready = p => new Promise((ok, no) => { // waits until the introduction service knows us
  if (p.open) return ok(p); const t = setTimeout(() => done(no, fail('offline')), 12000), done = (f, v) => { clearTimeout(t); p.off('open', a); p.off('error', b); f(v); }, a = () => done(ok, p), b = e => done(no, fail(e.type === 'unavailable-id' ? 'taken' : 'offline')); p.on('open', a); p.on('error', b);
});
async function join(name, host, cap = GUESTS) {   // cap: how many others can connect to this host. Only small matches pass every player's robot on to the others
  const relay = cap <= GUESTS;
  const Peer = await load(), address = 'biobuzzsim-' + name; let peer;
  if (host) { peer = new Peer(address); try { await ready(peer); } catch (e) { peer.destroy(); throw e; } }
  else { if (!mine || mine.destroyed) mine = new Peer(); peer = mine; if (peer.disconnected && !peer.destroyed) peer.reconnect(); try { await ready(peer); } catch (e) { peer.destroy(); mine = null; throw e; } }
  const me = peer.id, all = new Map([[me, {}]]), links = new Map(), subs = new Set(), blocked = new Set(); let slow = new Set(), gap = 75, alive = true, told = false, last = 0, due = 0;
  const list = () => [...all].map(([id, presence]) => ({ peer: id, by: null, isMe: id === me, sameTab: id === me, kind: 'viewer', guest: false, presence }));
  const tell = () => { if (told || !alive) return; told = true; Promise.resolve().then(() => { told = false; if (alive) for (const f of [...subs]) f({ peers: list(), joined: [], left: [], updated: [] }); }); };
  // Every field someone shares has a number that goes up. Only changed fields are sent, and an older one never replaces a newer one.
  const mark = (id, keys) => { for (const l of links.values()) if (l.id !== id) for (const k of keys) if (id === me || k === 'me') l.dirty.add(id + '\n' + k); };
  const flush = () => {
    last = performance.now(); clearTimeout(due); due = 0;
    for (const l of links.values()) { if (slow.has(l.id) && last - l.sent < gap) { if (!due) due = setTimeout(flush, gap); continue; } if (!l.c.open || !l.dirty.size && !l.gone.length || l.c.dataChannel && l.c.dataChannel.bufferedAmount > FULL) continue; const p = {}; for (const d of l.dirty) { const [id, k] = d.split('\n'), q = all.get(id); if (q) (p[id] = p[id] || {})[k] = q[k] === undefined ? null : q[k]; } l.dirty.clear(); try { l.c.send({ n: ++l.n, p, gone: l.gone.splice(0) }); l.sent = last; } catch (e) {} }
  };
  const soon = () => { const w = 30 - (performance.now() - last); if (w <= 0) flush(); else if (!due) due = setTimeout(flush, w); };
  const drop = id => { const l = links.get(id); if (!l) return; links.delete(id); try { l.c.close(); } catch (e) {} if (host) { all.delete(id); for (const o of links.values()) o.gone.push(id); soon(); } else for (const k of [...all.keys()]) if (k !== me) all.delete(k); tell(); };
  const take = (l, m) => { // everything here came from another player: check its shape and size, and let nobody speak for someone else
    l.heard = performance.now(); if (!m || typeof m !== 'object' || typeof m.n !== 'number' || JSON.stringify(m).length > MAX * (host ? 1 : 4)) return;
    const from = m.p && typeof m.p === 'object' ? Object.entries(m.p) : [];
    for (const [id, fields] of from.slice(0, 24)) {
      if (host ? id !== l.id : id === me || !/^[\w-]{1,64}$/.test(id)) continue; if (!fields || typeof fields !== 'object') continue; const was = all.get(id) || {}, now = { ...was }, ch = [];
      for (const [k, v] of Object.entries(fields).slice(0, 24)) { if (!/^[a-z]{1,12}$/.test(k)) continue; const s = id + '\n' + k; if ((l.seen.get(s) || 0) >= m.n) continue; l.seen.set(s, m.n); if (v === null) delete now[k]; else now[k] = v; ch.push(k); }
      all.set(id, now); if (host && relay && ch.includes('me')) { mark(id, ['me']); soon(); }
    }
    if (!host && Array.isArray(m.gone)) for (const id of m.gone) if (id !== me && id !== l.id) all.delete(id);
    tell();
  };
  const add = c => { const l = { c, id: c.peer, n: 0, dirty: new Set(), gone: [], seen: new Map(), heard: performance.now(), sent: 0 }; if (links.has(l.id)) drop(l.id); links.set(l.id, l); if (!all.has(l.id)) all.set(l.id, {}); for (const [id, q] of all) if (id !== l.id) for (const k in q) if (id === me || relay && k === 'me') l.dirty.add(id + '\n' + k); c.on('data', m => { if (links.get(l.id) === l) take(l, m); }); const off = () => { if (links.get(l.id) === l) drop(l.id); }; c.on('close', off); c.on('error', off); soon(); tell(); };
  const opt = { serialization: 'json', reliable: false };
  const onConn = c => { if (blocked.has(c.peer)) { c.on('open', () => { say(c, { n: 1, p: { [me]: { host: 1, out: [c.peer] } } }); setTimeout(() => c.close(), 600); }); return; } if (!alive || links.size >= cap && !links.has(c.peer)) { c.on('open', () => c.close()); return; } c.on('open', () => { if (alive) add(c); else c.close(); }); }, onLost = () => { if (alive && !peer.destroyed) setTimeout(() => { if (alive && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000); };
  if (host) { peer.on('connection', onConn); peer.on('disconnected', onLost); peer.on('error', () => {}); }
  else await new Promise((ok, no) => {
    const c = peer.connect(address, opt), end = (f, v) => { clearTimeout(t); peer.off('error', bad); f(v); }, bad = e => { if (e.type === 'peer-unavailable') end(no, fail('no_match')); }, t = setTimeout(() => { try { c.close(); } catch (e) {} end(no, fail('blocked')); }, 15000); peer.on('error', bad);
    c.on('open', () => { add(c); end(ok); }); c.on('error', () => end(no, fail('blocked')));
  });
  const beat = setInterval(() => { const now = performance.now(); for (const l of [...links.values()]) { if (now - l.heard > QUIET) drop(l.id); else if (now - l.sent > 1500 && l.c.open) try { l.c.send({ n: ++l.n }); l.sent = now; } catch (e) {} } if ([...links.values()].some(l => l.dirty.size || l.gone.length)) soon(); }, 1000);
  const bye = () => { for (const l of links.values()) try { l.c.close(); } catch (e) {} }; addEventListener('pagehide', bye);
  return {
    name, watchers(ids, ms) { slow = new Set(ids); gap = ms || 75; }, peers: list,   // watchers get fewer pictures a second, so a big tournament does not swamp the host's upload
    kick(id) { if (!host || id === me) return; blocked.add(id); setTimeout(() => drop(id), 600); },   // a moment to tell them first
    connected: () => alive, onPeers(f) { subs.add(f); tell(); return () => subs.delete(f); },
    async presence(patch) { if (!alive) throw fail('invalid_argument'); const now = { ...all.get(me) }; for (const k in patch) if (patch[k] === null) delete now[k]; else now[k] = patch[k]; all.set(me, now); mark(me, Object.keys(patch)); soon(); tell(); },
    async leave() { if (!alive) return; alive = false; clearInterval(beat); clearTimeout(due); subs.clear(); removeEventListener('pagehide', bye); bye(); if (host) peer.destroy(); }
  };
}
// ---- the list of public matches ---- there is no server to keep it, so one of the public hosts keeps it for everyone, under an address that
// only one browser can hold at a time. The other public hosts report to that one. If it leaves, another public host takes over.
const DIR = 'biobuzzsim-public-list-2', nap = ms => new Promise(q => setTimeout(q, ms));
const cleanAd = q => q && typeof q === 'object' && /^[A-Z]{5}$/.test(q.c) ? { c: q.c, name: String(q.name || '').slice(0, 40), n: Math.max(0, Math.min(q.t ? 40 : 4, q.n | 0)), ...(q.t ? { t: 1 } : {}), who: String(q.who || '').slice(0, 16), st: q.st === 'play' ? 'play' : 'lobby' } : null;
const say = (c, m) => { try { if (c.open) c.send(m); } catch (e) {} };
let ad = null, posting = false, wake = () => {}, aux = null;
async function helper() { const Peer = await load(); if (!aux || aux.destroyed) aux = new Peer(); if (aux.disconnected) aux.reconnect(); try { return await ready(aux); } catch (e) { aux.destroy(); aux = null; throw e; } }
async function ring() { // opens a line to whoever keeps the list; null when nobody does
  const p = await helper(); return new Promise(ok => { const c = p.connect(DIR, { serialization: 'json', reliable: true }), end = v => { clearTimeout(t); p.off('error', bad); if (!v) try { c.close(); } catch (e) {} ok(v); }, bad = e => { if (e.type === 'peer-unavailable') end(null); }, t = setTimeout(() => end(null), 10000); p.on('error', bad); c.on('open', () => end(c)); c.on('error', () => end(null)); });
}
function keep(peer) { // this browser keeps the list until it stops being public
  return new Promise(done => {
    const rooms = new Map(), eyes = new Set(), lines = new Set(), list = () => { const now = performance.now(), out = ad ? [ad] : []; for (const [c, r] of rooms) if (now - r.at > 20000) rooms.delete(c); else if (!out.some(o => o.c === r.ad.c)) out.push(r.ad); return out.slice(0, 40); };
    let was = ''; const tell = () => { const l = list(), s = JSON.stringify(l); if (s === was) return; was = s; for (const c of eyes) say(c, { list: l }); };
    peer.on('connection', c => { if (lines.size > 80) { c.on('open', () => c.close()); return; } lines.add(c); const off = () => { lines.delete(c); eyes.delete(c); if (rooms.delete(c)) tell(); }; c.on('close', off); c.on('error', off); c.on('data', m => { if (!m || typeof m !== 'object') return; if (m.ask) { eyes.add(c); say(c, { list: list() }); } if ('ad' in m) { const a = cleanAd(m.ad); if (a) rooms.set(c, { ad: a, at: performance.now() }); else rooms.delete(c); tell(); } }); });
    const beat = setInterval(tell, 3000), end = () => { clearInterval(beat); wake = () => {}; for (const c of lines) try { c.close(); } catch (e) {} peer.destroy(); done(); }; wake = () => ad ? tell() : end(); peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500)); peer.on('error', e => { if (e.type === 'unavailable-id') end(); });
  });
}
function report(c) { return new Promise(done => { const send = () => say(c, { ad }), beat = setInterval(send, 5000), end = () => { clearInterval(beat); wake = () => {}; try { c.close(); } catch (e) {} done(); }; wake = () => ad ? send() : end(); c.on('close', end); c.on('error', end); send(); if (!ad) end(); }); }
async function announce(info) { // info: this host's public match, or null to take it off the list
  ad = info && cleanAd(info); wake(); if (!ad || posting) return; posting = true;
  while (ad) { try { const Peer = await load(), p = new Peer(DIR), got = await ready(p).then(() => true, () => { p.destroy(); return false; }); if (got) { if (ad) await keep(p); else p.destroy(); } else if (ad) { const c = await ring(); if (c) await report(c); } } catch (e) {} if (ad) await nap(400 + Math.random() * 1600); }
  posting = false;
}
function browse(show) { // calls show(list) whenever the public matches change, or show(null) when the service cannot be reached
  let on = true, line = null; (async () => { while (on) { let c = null, bad = false; try { c = await ring(); } catch (e) { bad = true; } if (!on) { if (c) c.close(); return; } if (!c) { show(bad ? null : []); await nap(3000); continue; } line = c; await new Promise(q => { c.on('data', m => { if (on && m && Array.isArray(m.list)) show(m.list.slice(0, 40).map(cleanAd).filter(Boolean)); }); c.on('close', q); c.on('error', q); say(c, { ask: 1 }); }); line = null; await nap(700); } })();
  return () => { on = false; if (line) try { line.close(); } catch (e) {} };
}
root.ONLINE = { direct: true, load, join, announce, browse, cleanAd };
})(self);
