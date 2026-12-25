/* Runs on Cloudflare. It counts who is playing right now and keeps the World record lists, one for the same robot (list "same") and one for any settings (list "any"); every other address is just the game's files.
   GET  /api/records?list=LIST&who=ID          the top 20, plus where this player is
   POST /api/records/start  {list, who}            a match begins: gives back a one-time ticket
   POST /api/records/finish {list, ticket, name, team, score}   a match ended: keeps this player's best score
   POST /api/online {who, bye}                     an open game checks in once a minute: gives back how many are open */
import { DurableObject } from 'cloudflare:workers';

const SHORTEST = 155000;          // a full match lasts about 162 seconds, so a score that comes sooner is not real
const LONGEST = 2 * 3600 * 1000;  // tickets stop working after two hours
const AWAY = 130000;              // a game that has not checked in for this long is closed
const LISTS = { same: { name: 'solo-1', most: 1500 }, any: { name: 'any-1', most: 30000 } };   // most: far above what a perfect driver can score. A new name starts an empty list
const ID = /^[\w-]{16,64}$/;
// Nicknames are public: letters, numbers and a few signs only, and the worst words are turned away. It can't catch everything.
const BAD = /f+u+c+k|s+h+i+t|b+i+t+c+h|n+i+g+g|f+a+g+g?o?t|c+u+n+t|r+a+p+e|p+o+r+n|h+i+t+l+e+r|n+a+z+i|p+e+n+i+s|v+a+g+i+n|w+h+o+r+e|s+l+u+t|r+e+t+a+r+d/;
const nickname = n => { n = typeof n === 'string' ? n.normalize('NFKC').replace(/[^\p{L}\p{N} _.'!-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() : ''; const plain = n.toLowerCase().replace(/[013457]/g, d => 'oieast'['013457'.indexOf(d)]).replace(/[^a-z]/g, ''); return n && !BAD.test(plain) ? n : ''; };

export class Records extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS best (who TEXT PRIMARY KEY, name TEXT NOT NULL, team TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS tickets (who TEXT PRIMARY KEY, ticket TEXT NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS online (who TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID');
  }
  here(who, bye, now = Date.now()) {
    this.sql.exec('DELETE FROM online WHERE at < ?', now - AWAY);
    if (bye) this.sql.exec('DELETE FROM online WHERE who = ?', who); else this.sql.exec('INSERT OR REPLACE INTO online (who, at) VALUES (?, ?)', who, now);
    return { n: this.sql.exec('SELECT COUNT(*) AS n FROM online').toArray()[0].n };
  }
  list(who) {
    const top = this.sql.exec('SELECT who, name, team, score, at FROM best ORDER BY score DESC, at ASC LIMIT 20').toArray().map(r => ({ name: r.name, team: r.team, score: r.score, at: r.at, me: r.who === who }));   // "who" itself is never sent out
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
}

const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export default {
  async fetch(request, env) {
    const url = new URL(request.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const pick = k => Object.prototype.hasOwnProperty.call(LISTS, k) ? LISTS[k] : LISTS.same, book = L => env.RECORDS.getByName(L.name);
    if (request.method === 'GET' && url.pathname === '/api/records') return reply(await book(pick(url.searchParams.get('list'))).list(String(url.searchParams.get('who') || '')));
    if (request.method !== 'POST') return reply({ error: 'Not found' }, 404);
    if (request.headers.get('origin') !== url.origin) return reply({ error: 'Play on the website' }, 403);
    let q; try { const text = await request.text(); if (text.length > 500) throw 0; q = JSON.parse(text) || {}; } catch (e) { return reply({ error: 'Bad request' }, 400); }
    if (url.pathname === '/api/online') return ID.test(q.who) ? reply(await env.RECORDS.getByName('online').here(q.who, !!q.bye)) : reply({ error: 'Bad request' }, 400);
    const L = pick(q.list), list = book(L);
    if (url.pathname === '/api/records/start') return ID.test(q.who) ? reply(await list.start(q.who)) : reply({ error: 'Bad request' }, 400);
    if (url.pathname === '/api/records/finish') {
      if (typeof q.ticket !== 'string' || typeof q.team !== 'string' || !/^\d{0,5}$/.test(q.team) || !Number.isInteger(q.score) || q.score < 0 || q.score > L.most) return reply({ error: 'Bad request' }, 400);
      const out = await list.finish(q.ticket, nickname(q.name) || 'Player', q.team, q.score); return reply(out, out.error ? 400 : 200);
    }
    return reply({ error: 'Not found' }, 404);
  },
};
