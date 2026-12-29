/* The chat box at the top right. In an online match it talks to everyone in the match (sent between the players, see "chat" in view.js).
   Signed in on the website, it can also write to friends and other players (the same messages as the Messages page, see social.js). */
const CHAT = (() => {
  const $ = id => document.getElementById(id), C = { open: false, to: '', log: [], mute: new Set(), fresh: 0, seen: 0, room: false }; let hooks = null, people = [], listed = -1e9, asked = -1e9, moved = 0, drawn = '', busy = false, keyed = '';
  const make = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const say = (t, bad) => { $('c-say').textContent = t || ''; $('c-say').classList.toggle('warn', !!bad); };
  const signed = () => !!(hooks && SOCIAL.ready && SOCIAL.me), user = () => C.to[0] === '@' ? C.to.slice(1) : '';
  C.with = () => C.open && !$('chat').hidden && !document.hidden ? user().toLowerCase() : '';   // whose messages are on screen, so they do not pop up as well
  const fill = (items, empty) => { const k = JSON.stringify([C.to, items.map(m => [m.k, m.t]), empty]); if (k === drawn) return; const L = $('c-log'), low = !drawn || L.scrollHeight - L.scrollTop - L.clientHeight < 50; drawn = k;
    L.replaceChildren(...items.length ? items.map(m => { const p = make('p', undefined, m.mine ? 'mine' : ''); if (m.mine) p.append(make('b', 'You')); else if (m.i) { const b = make('button', m.n); b.type = 'button'; b.title = 'Hide messages from ' + m.n; b.onclick = () => { C.mute.add(m.i); draw(); say(`${m.n} is hidden for you.`); const u = make('button', 'Undo'); u.type = 'button'; u.onclick = () => { C.mute.delete(m.i); say(''); draw(); }; $('c-say').append(' ', u); }; p.append(b); } else p.append(make('b', m.n)); p.append(' ' + m.t); return p; }) : [make('p', empty, 'none')]); if (low) L.scrollTop = L.scrollHeight; };
  const draw = () => {
    if (!hooks) return; const box = $('chat'), can = C.room || signed(); box.hidden = !C.room && !SOCIAL.ready || hooks.away(); box.classList.toggle('open', C.open); $('c-top').setAttribute('aria-expanded', C.open);
    if (C.to === 'room' && !C.room || user() && !signed()) C.to = ''; if (!C.to && C.room) C.to = 'room'; if (C.open && C.to === 'room' && !box.hidden) C.fresh = 0;
    const n = C.fresh + (signed() ? SOCIAL.me.unread : 0); $('c-new').textContent = n || ''; $('c-new').hidden = !n;
    const opts = [...C.room ? [['room', 'Everyone in this match']] : [], ...signed() ? people.map(p => ['@' + p.user, p.nick + (p.on ? ' · ' + SOCIAL.status(p) : '') + (p.fresh && C.with() !== p.user.toLowerCase() ? ` (${p.fresh} new)` : '')]) : []]; if (!C.to) opts.unshift(['', opts.length ? 'Pick someone' : 'Nobody to message yet']);
    if (user() && !opts.some(o => o[0].toLowerCase() === C.to.toLowerCase())) opts.push([C.to, C.to]); const k = JSON.stringify(opts); if (k !== keyed) { keyed = k; $('c-to').replaceChildren(...opts.map(([v, t]) => { const o = make('option', t); o.value = v; return o; })); } $('c-to').value = C.to;
    $('c-to').hidden = !can; $('c-send').hidden = !C.to; $('c-in').hidden = can || !SOCIAL.ready; $('c-more').hidden = !signed(); if (!C.open) return;
    if (C.to === 'room') fill(C.log.filter(m => !C.mute.has(m.i)), 'Say hi to everyone in this match! Don’t share your real name or other private things.'); else if (!user()) fill([], !can ? 'Sign in to message your friends. In an online match you can chat with everyone in it.' : people.length ? 'Pick someone above to message them.' : 'Add friends in All messages, then you can write to them here.');
  };
  C.draw = draw;
  // everyone in the match. list: the newest messages, each with a number that goes up
  C.start = () => { C.log = []; C.fresh = 0; C.seen = 0; C.room = true; C.to = 'room'; C.mute.clear(); drawn = ''; say(''); draw(); };
  C.stop = () => { if (!C.room) return; C.room = false; C.log = []; C.fresh = 0; if (C.to === 'room') C.to = ''; drawn = ''; say(''); draw(); };
  C.room_ = (list, me) => { const add = list.filter(m => m.k > C.seen); if (!add.length) return; const first = !C.seen; for (const m of add) { C.seen = m.k; const mine = m.i === me; C.log.push({ ...m, mine }); if (!mine && !C.mute.has(m.i) && !first) { C.fresh++; if (!(C.open && C.to === 'room' && !$('chat').hidden)) hooks.pop(m.n, m.t); } } C.log = C.log.slice(-60); draw(); };
  const pull = async now => { // the open conversation with one player
    const u = user(); if (!u || !signed() || C.pulling) return; const t = performance.now(); if (!now && t - asked < (t - moved < 90000 ? 5000 : 15000)) return; asked = t; C.pulling = true;
    try { const c = await SOCIAL.api('chat', { user: u }); if (user().toLowerCase() === u.toLowerCase()) { const items = c.msgs.map(m => ({ k: m.n, n: c.nick, t: m.text, mine: m.mine })), was = drawn; fill(items, c.blocked ? 'You blocked this player.' : 'Say hi! Messages are deleted after 30 days.'); if (drawn !== was) { moved = t; const p = people.find(p => p.user === c.user); if (p && p.fresh || SOCIAL.me.unread) { listed = -1e9; lists(); } } } } catch (e) { say(e.message, true); } C.pulling = false; };
  const lists = async () => { if (!signed() || performance.now() - listed < 30000) return; listed = performance.now(); try { const d = await SOCIAL.api('list'), seen = new Set(); people = [...d.chats, ...d.friends.filter(f => f.friend === 'yes'), ...d.online].filter(p => !seen.has(p.user) && seen.add(p.user)).slice(0, 40); SOCIAL.set(d.me); draw(); } catch (e) {} };
  const pick = to => { C.to = to; drawn = ''; say(''); $('c-log').replaceChildren(); draw(); pull(true); };
  C.toggle = on => { C.open = on === undefined ? !C.open : on; hooks.keep(C.open); drawn = ''; draw(); if (C.open) { hooks.quiet(); lists(); pull(true); $('c-log').scrollTop = 1e9; } };
  C.type = () => { if ($('chat').hidden) return false; if (!C.open) C.toggle(true); if ($('c-send').hidden) return false; $('c-text').focus(); return true; };
  C.init = h => {
    hooks = h; C.open = h.open; const box = $('chat');
    box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') document.activeElement.blur(); }); box.addEventListener('focusin', h.still);   // typing never drives the robot
    $('c-top').onclick = () => { C.toggle(); $('c-top').blur(); }; $('c-to').onchange = () => { pick($('c-to').value); $('c-to').blur(); }; $('c-in').onclick = () => h.sign(); $('c-more').onclick = () => h.all(user());
    $('c-send').onsubmit = async e => {
      e.preventDefault(); const I = $('c-text'), text = I.value.trim(); if (!text) { I.blur(); return; } if (busy) return; const bad = NET.badSay(text); if (bad) { say(bad, true); return; } busy = true; say('');
      try { if (C.to === 'room') { const no = h.tell(text); if (no) throw new Error(no); } else { await SOCIAL.api('send', { user: user(), text }); moved = performance.now(); C.pulling = false; await pull(true); } I.value = ''; $('c-log').scrollTop = 1e9; if (h.playing()) I.blur(); } catch (x) { say(x.message, true); } busy = false;   // in a match the keys go straight back to the robot
    };
    setInterval(() => { draw(); if (C.open && !$('chat').hidden && !document.hidden) { lists(); pull(); } }, 1000); draw();
  };
  return C;
})();
