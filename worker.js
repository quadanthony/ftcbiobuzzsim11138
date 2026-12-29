/* Runs on Cloudflare. It counts who is playing right now and keeps the World record lists, one for the same robot (list "same") and one for any settings (list "any"); every other address is just the game's files.
   GET  /api/records?list=LIST&who=ID          the top 20, plus where this player is
   POST /api/records/start  {list, who}            a match begins: gives back a one-time ticket
   POST /api/records/finish {list, ticket, name, team, score}   a match ended: keeps this player's best score
   POST /api/records/replay?list=LIST  (header x-who, body: the file)   adds the replay of a score that was just set
   GET  /api/records/replay?list=LIST&id=ID   that replay
   POST /api/online {who, bye}                     an open game checks in once a minute: gives back how many are open, how many players there ever were, and for someone signed in, how many new messages
   POST /api/people/...                            accounts, who is online and messages: see People below */
import { DurableObject } from 'cloudflare:workers';

const SHORTEST = 155000;          // a full match lasts about 162 seconds, so a score that comes sooner is not real
const LONGEST = 2 * 3600 * 1000;  // tickets stop working after two hours
const AWAY = 130000;              // a game that has not checked in for this long is closed
const LISTS = { same: { name: 'solo-1', most: 1500 }, any: { name: 'any-1', most: 30000 } };   // most: far above what a perfect driver can score. A new name starts an empty list
const ID = /^[\w-]{16,64}$/;
const REPLAY = 600000;            // most bytes in one replay; a normal one has about 100 thousand
// Nicknames are public: letters, numbers and a few signs only, and the worst words are turned away. It can't catch everything.
const BAD = /f+u+c+k|s+h+i+t|b+i+t+c+h|n+i+g+g|f+a+g+g?o?t|c+u+n+t|r+a+p+e|p+o+r+n|h+i+t+l+e+r|n+a+z+i|p+e+n+i+s|v+a+g+i+n|w+h+o+r+e|s+l+u+t|r+e+t+a+r+d/;
const nickname = n => { n = typeof n === 'string' ? n.normalize('NFKC').replace(/[^\p{L}\p{N} _.'!-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() : ''; const plain = n.toLowerCase().replace(/[013457]/g, d => 'oieast'['013457'.indexOf(d)]).replace(/[^a-z]/g, ''); return n && !BAD.test(plain) ? n : ''; };

export class Records extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS best (who TEXT PRIMARY KEY, name TEXT NOT NULL, team TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS tickets (who TEXT PRIMARY KEY, ticket TEXT NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS replays (who TEXT PRIMARY KEY, id TEXT NOT NULL, at INTEGER NOT NULL, data BLOB NOT NULL)');   // one for each score on the list. at: when that score was set
    this.sql.exec('CREATE TABLE IF NOT EXISTS online (who TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ever (who TEXT PRIMARY KEY) WITHOUT ROWID'); this.sql.exec('CREATE TABLE IF NOT EXISTS total (k TEXT PRIMARY KEY, n INTEGER NOT NULL)');   // everyone who ever played, and how many that is, so nobody has to count them each time
    this.sql.exec('CREATE TABLE IF NOT EXISTS stats (who TEXT PRIMARY KEY, people INTEGER NOT NULL, hours REAL NOT NULL)');   // for the owner, who reads it in Cloudflare's Data Studio. One row: how many people ever played, and the hours of everyone added together
    this.sql.exec("INSERT OR IGNORE INTO stats (who, people, hours) VALUES ('everyone', COALESCE((SELECT n FROM total WHERE k = 'players'), 0), 5)");   // starts from the players counted before this table was here, and the 5 hours the owner knows were played before it
  }
  here(who, bye, now = Date.now()) {
    const was = this.sql.exec('SELECT at FROM online WHERE who = ?', who).toArray()[0], ms = was ? now - was.at : 0;   // time since this game last checked in. Games check in only while they are on screen, so a longer gap is time away
    if (ms > 0 && ms <= AWAY) this.sql.exec('UPDATE stats SET hours = hours + ?', ms / 3600000);
    this.sql.exec('DELETE FROM online WHERE at < ?', now - AWAY);
    if (bye) this.sql.exec('DELETE FROM online WHERE who = ?', who); else this.sql.exec('INSERT OR REPLACE INTO online (who, at) VALUES (?, ?)', who, now);
    if (!bye && !this.sql.exec('SELECT 1 AS y FROM ever WHERE who = ?', who).toArray().length) { this.sql.exec('INSERT INTO ever (who) VALUES (?)', who); this.sql.exec("INSERT INTO total (k, n) VALUES ('players', 1) ON CONFLICT (k) DO UPDATE SET n = n + 1"); this.sql.exec('UPDATE stats SET people = people + 1'); }
    const t = this.sql.exec("SELECT n FROM total WHERE k = 'players'").toArray()[0]; return { n: this.sql.exec('SELECT COUNT(*) AS n FROM online').toArray()[0].n, all: t ? t.n : 0 };
  }
  list(who) {
    const top = this.sql.exec('SELECT b.who, b.name, b.team, b.score, b.at, r.id FROM best b LEFT JOIN replays r ON r.who = b.who AND r.at = b.at ORDER BY b.score DESC, b.at ASC LIMIT 20').toArray().map(r => ({ ...(r.id ? { replay: r.id } : {}), name: r.name, team: r.team, score: r.score, at: r.at, me: r.who === who }));   // "who" itself is never sent out
    const me = this.sql.exec('SELECT score, at FROM best WHERE who = ?', who).toArray()[0];
    const rank = me ? this.sql.exec('SELECT COUNT(*) AS n FROM best WHERE score > ? OR (score = ? AND at < ?)', me.score, me.score, me.at).toArray()[0].n + 1 : 0;
    return { top, rank, best: me ? me.score : 0, players: this.sql.exec('SELECT COUNT(*) AS n FROM best').toArray()[0].n };
  }
  start(who, now = Date.now()) {
    this.sql.exec('DELETE FROM tickets WHERE at < ?', now - LONGEST);
    const ticket = crypto.randomUUID(); this.sql.exec('INSERT OR REPLACE INTO tickets (who, ticket, at) VALUES (?, ?, ?)', who, ticket, now);
    return { ticket };
  }
  finish(ticket, name, team, score, now = Date.now()) {
    const t = this.sql.exec('SELECT who, at FROM tickets WHERE ticket = ?', ticket).toArray()[0]; if (!t) return { error: 'No match was started for this score' };
    this.sql.exec('DELETE FROM tickets WHERE ticket = ?', ticket);
    if (now - t.at < SHORTEST || now - t.at > LONGEST) return { error: 'That match was not a normal length' };
    const old = this.sql.exec('SELECT score FROM best WHERE who = ?', t.who).toArray()[0];
    if (!old || score > old.score) this.sql.exec('INSERT OR REPLACE INTO best (who, name, team, score, at) VALUES (?, ?, ?, ?, ?)', t.who, name, team, score, now);
    else this.sql.exec('UPDATE best SET name = ?, team = ? WHERE who = ?', name, team, t.who);   // a new nickname shows even without a new best
    return this.list(t.who);
  }
  // Only for a score that is on the list and was just set, and only once for each score. Replays of scores that are beaten or drop off the list are thrown away
  keep(who, data, now = Date.now()) {
    const me = this.sql.exec('SELECT who, at FROM best ORDER BY score DESC, at ASC LIMIT 20').toArray().find(r => r.who === who); if (!me || now - me.at > 600000) return { error: 'There is no new score for this replay' };
    if (this.sql.exec('SELECT 1 AS y FROM replays WHERE who = ? AND at = ?', who, me.at).toArray().length) return { error: 'This score already has a replay' };
    this.sql.exec('INSERT OR REPLACE INTO replays (who, id, at, data) VALUES (?, ?, ?, ?)', who, crypto.randomUUID(), me.at, data);
    this.sql.exec('DELETE FROM replays WHERE who NOT IN (SELECT who FROM best ORDER BY score DESC, at ASC LIMIT 20)'); return { ok: true };
  }
  replay(id) { const r = this.sql.exec('SELECT data FROM replays WHERE id = ?', id).toArray()[0]; return r ? r.data : null; }
}

// ---- accounts, who is online, and messages ----
// The browser turns the password into a long key before it is sent, so the real password never gets here (see stretch in social.js). Only a salted hash of that key is kept.
const USER = /^[A-Za-z0-9_]{3,16}$/, KEY = /^[0-9a-f]{64}$/, TOKEN = /^[0-9a-f]{64}$/;
const MIN = 60000, DAY = 86400000, STAY = 90 * DAY, KEEP = 30 * DAY;   // sign-ins last 90 days after the last visit, messages 30 days
const LINK = /https?:|www\.|[\p{L}\p{N}-]\.(com|net|org|gg|io|dev|me|co|app|xyz|tv|ly|us|link|site)\b/iu;
const SWEAR = /^(f+u+c+k|s+h+i+t|b+i+t+c+h|n+i+g+g|f+a+g+(g?o?t)?s?$|c+u+n+t|r+a+p+(e|ist)|p+o+r+n|p+e+n+i+s|v+a+g+i+n|w+h+o+r+e|s+l+u+t|r+e+t+a+r+d|motherf)/;
const clean = s => (typeof s === 'string' ? s.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim() : '').replace(/\S+/g, w => SWEAR.test(w.toLowerCase().replace(/[013457$@!]/g, d => 'oieastsai'['013457$@!'.indexOf(d)]).replace(/[^a-z]/g, '')) ? '****' : w);
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''), random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return !d; };   // takes the same time however much of it matches
const NUMBER = /(?:\d[\s().-]*){7,}/;   // looks like a phone number
const DOING = ['menu', 'match', 'timed', 'practice', 'rec', 'lobby', 'mp', 'tour', 'replay'];   // what a signed-in player is doing. Only their friends are told
const KINDS = ['idea', 'bug', 'nice', 'other'];
const no = (error, status = 400) => ({ status, data: { error } });

export class People extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; const x = q => this.sql.exec(q);
    x('CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, user TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, nick TEXT NOT NULL, team TEXT NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL, show INTEGER NOT NULL, mail INTEGER NOT NULL)');   // id: the username in small letters. show: is on the online list. mail: takes messages from people who are not friends
    x('CREATE TABLE IF NOT EXISTS logins (token TEXT PRIMARY KEY, id TEXT NOT NULL, at INTEGER NOT NULL)');
    x('CREATE TABLE IF NOT EXISTS tries (k TEXT PRIMARY KEY, n INTEGER NOT NULL, ends INTEGER NOT NULL)');
    x('CREATE TABLE IF NOT EXISTS msgs (n INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL)');   // from a to b
    x('CREATE INDEX IF NOT EXISTS msgs_a ON msgs (a, b)'); x('CREATE INDEX IF NOT EXISTS msgs_b ON msgs (b, a)');
    x('CREATE TABLE IF NOT EXISTS blocks (a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY (a, b))');   // a does not want to hear from b
    x('CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, ok INTEGER NOT NULL, PRIMARY KEY (a, b))'); x('CREATE INDEX IF NOT EXISTS friends_b ON friends (b)');   // a asked b. ok: b said yes. One row for each pair
    x('CREATE TABLE IF NOT EXISTS doing (id TEXT PRIMARY KEY, what TEXT NOT NULL)');   // only means something while the player is online
    x('CREATE TABLE IF NOT EXISTS invites (n INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, code TEXT NOT NULL, tour INTEGER NOT NULL, at INTEGER NOT NULL, UNIQUE (a, b))');
    x('CREATE TABLE IF NOT EXISTS notes (n INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, name TEXT NOT NULL, team TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)');   // the first feedback section (v64 to v65), not used any more. Kept so nothing players wrote is lost
    x('CREATE TABLE IF NOT EXISTS feedback (n INTEGER PRIMARY KEY AUTOINCREMENT, sent TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, name TEXT NOT NULL, team TEXT NOT NULL, a TEXT NOT NULL)');   // feedback from the home page. Never sent out; the owner reads it in Cloudflare's Data Studio. sent: Pacific time. a: the account, or a hash of the browser's own id
    x('CREATE TABLE IF NOT EXISTS flags (n INTEGER NOT NULL, a TEXT NOT NULL, PRIMARY KEY (n, a))');   // who reported which feedback
  }
  // Invites to an online match or tournament. They stop counting after 10 minutes, or once the one who sent it is gone
  invites(id, now) { return this.all('SELECT i.n, i.code, i.tour, i.at, u.user, u.nick, u.team FROM invites i JOIN users u ON u.id = i.a WHERE i.b = ? AND i.at > ? AND u.seen > ? AND i.a NOT IN (SELECT b FROM blocks WHERE a = ?) ORDER BY i.n DESC LIMIT 20', id, now - 10 * MIN, now - AWAY, id); }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  get(id) { return this.all('SELECT * FROM users WHERE id = ?', id)[0]; }
  // Counts tries; true once there have been too many. Addresses are only kept as a hash, and only until the count ends.
  over(k, most, ms, now) {
    this.sql.exec('DELETE FROM tries WHERE ends < ?', now); const t = this.all('SELECT n FROM tries WHERE k = ?', k)[0]; if (t && t.n >= most) return true;
    if (t) this.sql.exec('UPDATE tries SET n = n + 1 WHERE k = ?', k); else this.sql.exec('INSERT INTO tries (k, n, ends) VALUES (?, 1, ?)', k, now + ms); return false;
  }
  blocked(a, b) { return !!this.all('SELECT 1 AS y FROM blocks WHERE a = ? AND b = ?', a, b).length; }
  friend(a, b) { const r = this.all('SELECT a, ok FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a)[0]; return !r ? '' : r.ok ? 'yes' : r.a === a ? 'asked' : 'wants'; }   // how a sees b
  what(id) { const r = this.all('SELECT what FROM doing WHERE id = ?', id)[0]; return r ? r.what : ''; }
  asks(id) { return this.all('SELECT COUNT(*) AS n FROM friends WHERE b = ? AND ok = 0', id)[0].n; }
  unread(id) { return this.all('SELECT COUNT(*) AS n FROM msgs WHERE b = ? AND seen = 0 AND a NOT IN (SELECT b FROM blocks WHERE a = ?)', id, id)[0].n; }
  card(u) { return { user: u.user, nick: u.nick, team: u.team, show: !!u.show, mail: !!u.mail, unread: this.unread(u.id), asks: this.asks(u.id), blocks: this.all('SELECT u.user FROM blocks b JOIN users u ON u.id = b.b WHERE b.a = ? ORDER BY u.user', u.id).map(r => r.user) }; }
  async enter(u, now) { const token = random(32), t = await sha(token); this.sql.exec('DELETE FROM logins WHERE at < ?', now - STAY); this.sql.exec('INSERT INTO logins (token, id, at) VALUES (?, ?, ?)', t, u.id, now); return { status: 200, token, data: this.card(this.get(u.id)) }; }
  async run(what, q, token, ip, now = Date.now()) {
    const t = TOKEN.test(token || '') ? await sha(token) : '', id = typeof q.user === 'string' ? q.user.toLowerCase() : '';
    if (what === 'new') {
      if (!USER.test(q.user) || !KEY.test(q.key)) return no('Usernames are 3 to 16 letters, numbers or _.'); if (!nickname(q.user)) return no('Please choose another username.');
      const salt = random(16), hash = await sha(salt + q.key);   // no waiting between the check below and saving, so two people cannot take one name
      if (this.get(id)) return no('That username is taken.', 409); if (this.over('new ' + ip, 40, DAY, now)) return no('Too many new accounts from here today. Try again tomorrow.', 429);
      this.sql.exec('INSERT INTO users (id, user, salt, hash, nick, team, made, seen, show, mail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)', id, q.user, salt, hash, nickname(q.nick) || q.user, /^\d{1,5}$/.test(q.team) ? q.team : '', now, now); return this.enter({ id }, now);
    }
    if (what === 'in') {
      if (!USER.test(q.user) || !KEY.test(q.key)) return no('Wrong username or password.', 401); const mine = 'in ' + id + ' ' + ip;
      if (this.over('ip ' + ip, 100, 15 * MIN, now) || this.over(mine, 10, 15 * MIN, now) || this.over('all ' + id, 60, 15 * MIN, now)) return no('Too many tries. Wait 15 minutes and try again.', 429);
      const u = this.get(id), h = await sha((u ? u.salt : 'x') + q.key); if (!u || !same(h, u.hash)) return no('Wrong username or password.', 401);
      this.sql.exec('DELETE FROM tries WHERE k = ?', mine); this.sql.exec('UPDATE users SET seen = ? WHERE id = ?', now, id); return this.enter(u, now);
    }
    const L = t && this.all('SELECT id FROM logins WHERE token = ? AND at > ?', t, now - STAY)[0], me = L && this.get(L.id);
    if (what === 'me') { if (!me) return { status: 200, data: { user: '' }, token: '' }; this.sql.exec('UPDATE logins SET at = ? WHERE token = ?', now, t); this.sql.exec('UPDATE users SET seen = ? WHERE id = ?', now, me.id); return { status: 200, data: this.card(me), token }; }
    if (what === 'beat') { if (!me) return { status: 200, data: {} }; this.sql.exec('UPDATE users SET seen = ? WHERE id = ?', q.bye ? 0 : now, me.id); if (!q.bye && DOING.includes(q.doing) && this.what(me.id) !== q.doing) this.sql.exec('INSERT OR REPLACE INTO doing (id, what) VALUES (?, ?)', me.id, q.doing); return { status: 200, data: { user: me.user, unread: this.unread(me.id), asks: this.asks(me.id) } }; }
    if (what === 'news') { // anything since message number `after`? Asked often, so it only reads
      if (!me) return { status: 200, data: {} }; const after = Number.isInteger(q.after) ? q.after : -1, inv = this.invites(me.id, now), top = this.all('SELECT MAX(n) AS n FROM msgs WHERE b = ?', me.id)[0].n || 0;
      const msgs = after < 0 || top <= after ? [] : this.all('SELECT m.n, m.text, u.user, u.nick FROM msgs m JOIN users u ON u.id = m.a WHERE m.b = ? AND m.n > ? AND m.seen = 0 AND m.a NOT IN (SELECT b FROM blocks WHERE a = ?) ORDER BY m.n DESC LIMIT 3', me.id, after, me.id).reverse();
      return { status: 200, data: { user: me.user, unread: this.unread(me.id), asks: this.asks(me.id), top, msgs, inv } };
    }
    if (what === 'note') { // feedback: no account needed, and nothing is sent back, so players can't read it
      const from = me ? 'u ' + me.id : ID.test(q.who) ? 'd ' + await sha('note ' + q.who) : '', text = clean(q.text); if (!from) return no('Bad request');
      if (!text || text.length > 500) return no('Feedback can be up to 500 letters.'); if (LINK.test(text) || NUMBER.test(text)) return no('Please leave out links, emails and phone numbers.');
      if (this.over('note ' + from, 3, 10 * MIN, now) || this.over('notes ' + ip, 30, DAY, now)) return no('Thanks! That is a lot of feedback. Try again later.', 429);
      this.sql.exec('INSERT INTO feedback (sent, kind, text, name, team, a) VALUES (?, ?, ?, ?, ?, ?)', new Date(now).toLocaleString('sv-SE', { timeZone: 'America/Los_Angeles' }), KINDS.includes(q.kind) ? q.kind : 'other', text, me ? me.nick : nickname(q.name) || 'Player', me ? me.team : '', from);
      this.sql.exec('DELETE FROM feedback WHERE n <= (SELECT MAX(n) FROM feedback) - 2000'); return { status: 200, data: { sent: 1 } };
    }
    if (!me) return { ...no('Sign in first.', 401), token: '' }; const ok = () => ({ status: 200, data: this.card(this.get(me.id)) });
    if (what === 'out') { this.sql.exec('DELETE FROM logins WHERE token = ?', t); this.sql.exec('UPDATE users SET seen = 0 WHERE id = ?', me.id); return { status: 200, data: { user: '' }, token: '' }; }
    if (what === 'save') {
      const nick = nickname(q.nick); if (!nick) return no('Please choose another nickname.'); if (typeof q.team !== 'string' || !/^\d{0,5}$/.test(q.team)) return no('Team numbers are up to 5 digits.');
      this.sql.exec('UPDATE users SET nick = ?, team = ?, show = ?, mail = ? WHERE id = ?', nick, q.team, q.show ? 1 : 0, q.mail ? 1 : 0, me.id); return ok();
    }
    if (what === 'password' || what === 'delete') { // both ask for the password again
      if (!KEY.test(q.old) || what === 'password' && !KEY.test(q.key)) return no('Bad request'); if (this.over('old ' + me.id, 10, 15 * MIN, now)) return no('Too many tries. Wait 15 minutes and try again.', 429);
      if (!same(await sha(me.salt + q.old), me.hash)) return no('That is not your password now.', 403); this.sql.exec('DELETE FROM tries WHERE k = ?', 'old ' + me.id);
      if (what === 'delete') { for (const s of ['DELETE FROM users WHERE id = ?', 'DELETE FROM logins WHERE id = ?', 'DELETE FROM msgs WHERE a = ?', 'DELETE FROM msgs WHERE b = ?', 'DELETE FROM blocks WHERE a = ?', 'DELETE FROM blocks WHERE b = ?', 'DELETE FROM friends WHERE a = ?', 'DELETE FROM friends WHERE b = ?', 'DELETE FROM invites WHERE a = ?', 'DELETE FROM invites WHERE b = ?']) this.sql.exec(s, me.id); for (const s of ['notes', 'feedback']) this.sql.exec(`DELETE FROM ${s} WHERE a = ?`, 'u ' + me.id); this.sql.exec('DELETE FROM doing WHERE id = ?', me.id); return { status: 200, data: { user: '' }, token: '' }; }
      const salt = random(16), hash = await sha(salt + q.key); this.sql.exec('UPDATE users SET salt = ?, hash = ? WHERE id = ?', salt, hash, me.id); this.sql.exec('DELETE FROM logins WHERE id = ? AND token <> ?', me.id, t); return ok();   // every other device is signed out
    }
    if (what === 'list') {
      const on = u => !!u.show && u.seen > now - AWAY && !this.blocked(u.id, me.id), line = u => { const o = { user: u.user, nick: u.nick, team: u.team, on: on(u), friend: this.friend(me.id, u.id) }; if (o.on && o.friend === 'yes') o.doing = this.what(u.id); return o; };
      const online = this.all('SELECT * FROM users WHERE seen > ? AND show = 1 AND id <> ? ORDER BY nick COLLATE NOCASE LIMIT 200', now - AWAY, me.id).filter(on).map(line);
      const chats = this.all('SELECT CASE WHEN a = ? THEN b ELSE a END AS o, MAX(n) AS n, text, at, a, SUM(b = ? AND seen = 0) AS fresh FROM msgs WHERE (a = ? OR b = ?) AND at > ? GROUP BY o ORDER BY n DESC LIMIT 50', me.id, me.id, me.id, me.id, now - KEEP).map(m => ({ m, u: this.get(m.o) })).filter(c => c.u && !this.blocked(me.id, c.u.id)).map(c => ({ ...line(c.u), text: c.m.text, at: c.m.at, mine: c.m.a === me.id, fresh: c.m.fresh }));
      return { status: 200, data: { me: this.card(me), inv: this.invites(me.id, now), online, chats, friends: this.all('SELECT u.* FROM friends f JOIN users u ON u.id = CASE WHEN f.a = ? THEN f.b ELSE f.a END WHERE f.a = ? OR f.b = ? ORDER BY u.nick COLLATE NOCASE LIMIT 300', me.id, me.id, me.id).map(line) } };
    }
    if (what === 'uninvite') { this.sql.exec('DELETE FROM invites WHERE a = ?', me.id); return { status: 200, data: {} }; }   // left the lobby: take back what was sent
    const u = this.get(id); if (!u || u.id === me.id) return no('No player has that username.', 404);
    if (what === 'chat') {
      const msgs = this.all('SELECT n, a, text, at FROM msgs WHERE ((a = ? AND b = ?) OR (a = ? AND b = ?)) AND at > ? ORDER BY n DESC LIMIT 100', me.id, u.id, u.id, me.id, now - KEEP).reverse().map(m => ({ n: m.n, mine: m.a === me.id, text: m.text, at: m.at }));
      if (this.all('SELECT 1 AS y FROM msgs WHERE a = ? AND b = ? AND seen = 0 LIMIT 1', u.id, me.id).length) this.sql.exec('UPDATE msgs SET seen = 1 WHERE a = ? AND b = ? AND seen = 0', u.id, me.id);
      return { status: 200, data: { user: u.user, nick: u.nick, team: u.team, on: !!u.show && u.seen > now - AWAY && !this.blocked(u.id, me.id), blocked: this.blocked(me.id, u.id), friend: this.friend(me.id, u.id), ...(!!u.show && u.seen > now - AWAY && !this.blocked(u.id, me.id) && this.friend(me.id, u.id) === 'yes' ? { doing: this.what(u.id) } : {}), msgs } };
    }
    const drop = () => this.sql.exec('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', me.id, u.id, u.id, me.id);
    if (what === 'friend') { // ask, say yes, or take it back
      const is = this.friend(me.id, u.id); if (!q.on) { drop(); return ok(); } if (is === 'wants') { this.sql.exec('UPDATE friends SET ok = 1 WHERE a = ? AND b = ?', u.id, me.id); return ok(); } if (is) return ok();
      if (this.blocked(me.id, u.id)) return no('You blocked this player. Unblock them first.'); if (this.blocked(u.id, me.id)) return no('This player is not taking friend requests.', 403); if (this.over('ask ' + me.id, 30, 60 * MIN, now)) return no('That is a lot of friend requests. Try again in an hour.', 429);
      if (this.all('SELECT COUNT(*) AS n FROM friends WHERE a = ? OR b = ?', me.id, me.id)[0].n >= 300) return no('You can have up to 300 friends.'); this.sql.exec('INSERT INTO friends (a, b, ok) VALUES (?, ?, 0)', me.id, u.id); return ok();
    }
    if (what === 'invite') {
      if (!/^[A-Z]{5}$/.test(q.code)) return no('Make or join a match first.'); if (this.blocked(me.id, u.id)) return no('You blocked this player. Unblock them first.');
      if (this.blocked(u.id, me.id) || !u.mail && this.friend(me.id, u.id) !== 'yes') return no('This player is not taking invites.', 403); if (this.over('inv ' + me.id, 60, 10 * MIN, now) || this.over('inv ' + me.id + ' ' + u.id, 3, 5 * MIN, now)) return no('You sent a lot of invites. Wait a few minutes.', 429);
      this.sql.exec('INSERT OR REPLACE INTO invites (a, b, code, tour, at) VALUES (?, ?, ?, ?, ?)', me.id, u.id, q.code, q.tour ? 1 : 0, now); return { status: 200, data: { sent: 1 } };
    }
    if (what === 'answer') { this.sql.exec('DELETE FROM invites WHERE a = ? AND b = ?', u.id, me.id); return { status: 200, data: {} }; }   // joined, or said no
    if (what === 'block') { if (q.on) { drop(); this.sql.exec('DELETE FROM invites WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', me.id, u.id, u.id, me.id); } if (q.on) this.sql.exec('INSERT OR REPLACE INTO blocks (a, b) VALUES (?, ?)', me.id, u.id); else this.sql.exec('DELETE FROM blocks WHERE a = ? AND b = ?', me.id, u.id); return ok(); }
    if (what === 'send') {
      const text = clean(q.text); if (!text || text.length > 300) return no('Messages can be up to 300 letters.'); if (LINK.test(text)) return no('Links and emails are not allowed in messages.');
      if (this.blocked(me.id, u.id)) return no('You blocked this player. Unblock them to write to them.');
      const wrote = !!this.all('SELECT 1 AS y FROM msgs WHERE a = ? AND b = ? LIMIT 1', u.id, me.id).length; if (this.blocked(u.id, me.id) || !u.mail && !wrote && this.friend(me.id, u.id) !== 'yes') return no('This player is not taking messages.', 403);
      if (this.over('say ' + me.id, 20, MIN, now)) return no('Slow down a little. Try again in a minute.', 429);
      if (!wrote && !this.all('SELECT 1 AS y FROM msgs WHERE a = ? AND b = ? LIMIT 1', me.id, u.id).length && this.over('meet ' + me.id, 15, 60 * MIN, now)) return no('That is a lot of new people. Try again in an hour.', 429);
      this.sql.exec('DELETE FROM msgs WHERE n IN (SELECT n FROM msgs WHERE at < ? ORDER BY n LIMIT 200)', now - KEEP); this.sql.exec('INSERT INTO msgs (a, b, text, at, seen) VALUES (?, ?, ?, ?, 0)', me.id, u.id, text, now); return { status: 200, data: { sent: 1 } };
    }
    return no('Not found', 404);
  }
}

const reply = (data, status = 200, more = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...more } });
const cookie = (t, secs) => ({ 'set-cookie': `bb=${t}; Path=/api; Max-Age=${secs}; HttpOnly; Secure; SameSite=Strict` });   // the page itself can never read it
export default {
  async fetch(request, env) {
    const url = new URL(request.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const pick = k => Object.prototype.hasOwnProperty.call(LISTS, k) ? LISTS[k] : LISTS.same, book = L => env.RECORDS.getByName(L.name);
    if (request.method === 'GET' && url.pathname === '/api/records') return reply(await book(pick(url.searchParams.get('list'))).list(String(url.searchParams.get('who') || '')));
    if (request.method === 'GET' && url.pathname === '/api/records/replay') { const d = await book(pick(url.searchParams.get('list'))).replay(String(url.searchParams.get('id') || '')); return d ? new Response(d, { headers: { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400' } }) : reply({ error: 'Not found' }, 404); }
    if (request.method !== 'POST') return reply({ error: 'Not found' }, 404);
    if (request.headers.get('origin') !== url.origin) return reply({ error: 'Play on the website' }, 403);
    if (url.pathname === '/api/records/replay') {
      const who = request.headers.get('x-who') || ''; if (!ID.test(who) || !(+request.headers.get('content-length') <= REPLAY)) return reply({ error: 'Bad request' }, 400);
      const d = await request.arrayBuffer(), b = new Uint8Array(d); if (b.length < 100 || b.length > REPLAY || b[0] !== 31 || b[1] !== 139) return reply({ error: 'Bad request' }, 400);
      const out = await book(pick(url.searchParams.get('list'))).keep(who, d); return reply(out, out.error ? 400 : 200);
    }
    let q; try { const text = await request.text(); if (text.length > (url.pathname === '/api/people/send' || url.pathname === '/api/people/note' ? 2000 : 500)) throw 0; q = JSON.parse(text) || {}; if (typeof q !== 'object') throw 0; } catch (e) { return reply({ error: 'Bad request' }, 400); }
    const token = (/(?:^|;\s*)bb=([0-9a-f]{64})(?:;|$)/.exec(request.headers.get('cookie') || '') || [])[1] || '', people = () => env.PEOPLE.getByName('all');
    if (url.pathname === '/api/online') { if (!ID.test(q.who)) return reply({ error: 'Bad request' }, 400); const n = await env.RECORDS.getByName('online').here(q.who, !!q.bye); return reply(token ? { ...n, ...(await people().run('beat', { bye: !!q.bye, doing: q.doing }, token, '')).data } : n); }
    if (url.pathname.startsWith('/api/people/')) {
      const o = await people().run(url.pathname.slice(12), q, token, await sha('biobuzz ' + (request.headers.get('cf-connecting-ip') || ''))); return reply(o.data, o.status, o.token ? cookie(o.token, STAY / 1000) : o.token === '' && token ? cookie('', 0) : {});
    }
    const L = pick(q.list), list = book(L);
    if (url.pathname === '/api/records/start') return ID.test(q.who) ? reply(await list.start(q.who)) : reply({ error: 'Bad request' }, 400);
    if (url.pathname === '/api/records/finish') {
      if (typeof q.ticket !== 'string' || typeof q.team !== 'string' || !/^\d{0,5}$/.test(q.team) || !Number.isInteger(q.score) || q.score < 0 || q.score > L.most) return reply({ error: 'Bad request' }, 400);
      const out = await list.finish(q.ticket, nickname(q.name) || 'Player', q.team, q.score); return reply(out, out.error ? 400 : 200);
    }
    return reply({ error: 'Not found' }, 404);
  },
};
