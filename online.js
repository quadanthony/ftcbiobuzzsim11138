/* Online play for a normal website such as GitHub Pages. Players' browsers connect straight to the host's browser with WebRTC.
   PeerJS (free, no account) only introduces them to each other by match code. It offers the same few calls as Claude's live room:
   join(name, host) gives { peers, onPeers, presence, leave }. On claude.ai this file is not used. */
(function (root) {
'use strict';
const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js', SUM = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
const MAX = 12000, GUESTS = 7, QUIET = 9000, fail = code => Object.assign(new Error(code), { code });
let lib = null, mine = null;   // mine: a guest keeps one id while the page is open, so joining again gives them their own robot back
const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.integrity = SUM; s.crossOrigin = 'anonymous'; s.onload = () => ok(root.Peer); s.onerror = () => { lib = null; s.remove(); no(fail('offline')); }; document.head.append(s); }));
const ready = p => new Promise((ok, no) => { // waits until the introduction service knows us
  if (p.open) return ok(p); const t = setTimeout(() => done(no, fail('offline')), 12000), done = (f, v) => { clearTimeout(t); p.off('open', a); p.off('error', b); f(v); }, a = () => done(ok, p), b = e => done(no, fail(e.type === 'unavailable-id' ? 'taken' : 'offline')); p.on('open', a); p.on('error', b);
});
async function join(name, host) {
  const Peer = await load(), address = 'biobuzzsim-' + name; let peer;
  if (host) { peer = new Peer(address); try { await ready(peer); } catch (e) { peer.destroy(); throw e; } }
  else { if (!mine || mine.destroyed) mine = new Peer(); peer = mine; if (peer.disconnected && !peer.destroyed) peer.reconnect(); try { await ready(peer); } catch (e) { peer.destroy(); mine = null; throw e; } }
  const me = peer.id, all = new Map([[me, {}]]), links = new Map(), subs = new Set(); let alive = true, told = false, last = 0, due = 0;
  const list = () => [...all].map(([id, presence]) => ({ peer: id, by: null, isMe: id === me, sameTab: id === me, kind: 'viewer', guest: false, presence }));
  const tell = () => { if (told || !alive) return; told = true; Promise.resolve().then(() => { told = false; if (alive) for (const f of [...subs]) f({ peers: list(), joined: [], left: [], updated: [] }); }); };
  // Every field someone shares has a number that goes up. Only changed fields are sent, and an older one never replaces a newer one.
  const mark = (id, keys) => { for (const l of links.values()) if (l.id !== id) for (const k of keys) if (id === me || k === 'me') l.dirty.add(id + '\n' + k); };
  const flush = () => {
    last = performance.now(); clearTimeout(due); due = 0;
    for (const l of links.values()) { if (!l.c.open || !l.dirty.size && !l.gone.length || l.c.dataChannel && l.c.dataChannel.bufferedAmount > 40000) continue; const p = {}; for (const d of l.dirty) { const [id, k] = d.split('\n'), q = all.get(id); if (q) (p[id] = p[id] || {})[k] = q[k] === undefined ? null : q[k]; } l.dirty.clear(); try { l.c.send({ n: ++l.n, p, gone: l.gone.splice(0) }); l.sent = last; } catch (e) {} }
  };
  const soon = () => { const w = 30 - (performance.now() - last); if (w <= 0) flush(); else if (!due) due = setTimeout(flush, w); };
  const drop = id => { const l = links.get(id); if (!l) return; links.delete(id); try { l.c.close(); } catch (e) {} if (host) { all.delete(id); for (const o of links.values()) o.gone.push(id); soon(); } else for (const k of [...all.keys()]) if (k !== me) all.delete(k); tell(); };
  const take = (l, m) => { // everything here came from another player: check its shape and size, and let nobody speak for someone else
    l.heard = performance.now(); if (!m || typeof m !== 'object' || typeof m.n !== 'number' || JSON.stringify(m).length > MAX * (host ? 1 : 4)) return;
    const from = m.p && typeof m.p === 'object' ? Object.entries(m.p) : [];
    for (const [id, fields] of from.slice(0, GUESTS + 1)) {
      if (host ? id !== l.id : id === me || !/^[\w-]{1,64}$/.test(id)) continue; if (!fields || typeof fields !== 'object') continue; const was = all.get(id) || {}, now = { ...was }, ch = [];
      for (const [k, v] of Object.entries(fields).slice(0, 24)) { if (!/^[a-z]{1,12}$/.test(k)) continue; const s = id + '\n' + k; if ((l.seen.get(s) || 0) >= m.n) continue; l.seen.set(s, m.n); if (v === null) delete now[k]; else now[k] = v; ch.push(k); }
      all.set(id, now); if (host && ch.includes('me')) { mark(id, ['me']); soon(); }
    }
    if (!host && Array.isArray(m.gone)) for (const id of m.gone) if (id !== me && id !== l.id) all.delete(id);
    tell();
  };
  const add = c => { const l = { c, id: c.peer, n: 0, dirty: new Set(), gone: [], seen: new Map(), heard: performance.now(), sent: 0 }; if (links.has(l.id)) drop(l.id); links.set(l.id, l); if (!all.has(l.id)) all.set(l.id, {}); for (const [id, q] of all) if (id !== l.id) for (const k in q) if (id === me || k === 'me') l.dirty.add(id + '\n' + k); c.on('data', m => { if (links.get(l.id) === l) take(l, m); }); const off = () => { if (links.get(l.id) === l) drop(l.id); }; c.on('close', off); c.on('error', off); soon(); tell(); };
  const opt = { serialization: 'json', reliable: false };
  const onConn = c => { if (!alive || links.size >= GUESTS && !links.has(c.peer)) { c.on('open', () => c.close()); return; } c.on('open', () => { if (alive) add(c); else c.close(); }); }, onLost = () => { if (alive && !peer.destroyed) setTimeout(() => { if (alive && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000); };
  if (host) { peer.on('connection', onConn); peer.on('disconnected', onLost); peer.on('error', () => {}); }
  else await new Promise((ok, no) => {
    const c = peer.connect(address, opt), end = (f, v) => { clearTimeout(t); peer.off('error', bad); f(v); }, bad = e => { if (e.type === 'peer-unavailable') end(no, fail('no_match')); }, t = setTimeout(() => { try { c.close(); } catch (e) {} end(no, fail('blocked')); }, 15000); peer.on('error', bad);
    c.on('open', () => { add(c); end(ok); }); c.on('error', () => end(no, fail('blocked')));
  });
  const beat = setInterval(() => { const now = performance.now(); for (const l of [...links.values()]) { if (now - l.heard > QUIET) drop(l.id); else if (now - l.sent > 1500 && l.c.open) try { l.c.send({ n: ++l.n }); l.sent = now; } catch (e) {} } if ([...links.values()].some(l => l.dirty.size || l.gone.length)) soon(); }, 1000);
  const bye = () => { for (const l of links.values()) try { l.c.close(); } catch (e) {} }; addEventListener('pagehide', bye);
  return {
    name, peers: list, connected: () => alive, onPeers(f) { subs.add(f); tell(); return () => subs.delete(f); },
    async presence(patch) { if (!alive) throw fail('invalid_argument'); const now = { ...all.get(me) }; for (const k in patch) if (patch[k] === null) delete now[k]; else now[k] = patch[k]; all.set(me, now); mark(me, Object.keys(patch)); soon(); tell(); },
    async leave() { if (!alive) return; alive = false; clearInterval(beat); clearTimeout(due); subs.clear(); removeEventListener('pagehide', bye); bye(); if (host) peer.destroy(); }
  };
}
root.ONLINE = { direct: true, load, join };
})(self);
