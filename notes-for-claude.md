# Notes for Claude

Read this first in a new chat about the Biobuzz simulator. Keep private things out of this file, even though the repo is private. Written December 25, 2026.

## What it is
A 3D FTC BIOBUZZ (2026-27) robot driving game by AH from FTC Team 11138. Plain JavaScript and three.js r128, no build step.

## Where everything is
- Game code: this repo (it is private)
- GitHub: https://github.com/quadanthony/abcefghftcbiobuzzsim
- Website: https://ftcbiobuzzsim.team11138.workers.dev (Cloudflare Worker, updates by itself after a push)
- There is also a private Claude page, "Biobuzz robot simulator". Ask me for the link, or find it in my artifacts.
- Only on my Mac, in the folder that holds this repo: the paste-able versions and `tools/`

## Files in the repo
- `index.html` pages, styles, update log | `view.js` 3D drawing, menus, controls | `sim.js` physics, scoring, computer drivers
- `net.js` checks multiplayer data | `online.js` website multiplayer (PeerJS) | `tour.js` tournaments | `teams.js` Washington teams
- `replay.js` writes matches down as small pictures (10 a second, only what changed) and reads them back. It never re-runs the physics, so old replays survive game updates: keep the file format readable
- `cad.js` shrinks uploaded STLs | `bot11138.js` and `bot3954.js` CAD robots | `tick.js` background timer
- `worker.js` and `wrangler.jsonc` Cloudflare server: leaderboards, player count, accounts, friends and messages
- `social.js` the account, friends and messages page (the server side is `People` in `worker.js`)

## How I like to work
- Simple words and short, friendly messages.
- I commit and push myself in GitHub Desktop. Claude never commits or pushes, and tells me which files to commit.
- After each game change, Claude also updates the Claude page (not `worker.js`, `wrangler.jsonc` or `.assetsignore`).

## Do this with every update
1. If the current `?v=` number is already pushed, raise it by 1 on all 11 script tags in `index.html`. Check with `git show HEAD:index.html`.
2. Add a row at the top of `LOG` in `index.html`: time, title, what changed. Use a time 5 minutes ahead of now (Pacific).
3. Set the "Last updated" `<time>` to match.
4. Test in the browser: the "biobuzz" server at http://localhost:8765. Put my saved settings back after testing.

## Decisions to keep
- Online matches and tournaments: legal settings only, 12 ft/s and 20 balls per second at most, 1x flower mech, 100% shooter accuracy for everyone.
- Singleplayer: "any settings" or "legal settings", with my own accuracy sliders in both.
- Hive tips depend only on the total weight in the hive, about 200 g. "Any settings" can change tip speed from 0.1x to 10x; legal is 1x.
- A tip after the buzzer still counts for the full 20.
- World record has two lists: same robot for everyone, and any settings. The same robot is the Turret bot with a double turret, 20 balls per second from each turret (`recParams` in `view.js`).
- Intake Monster is credited to team 3954. Its CAD was added with permission.
- No yellow or red cards. No foul for balls landing on a robot.
- Do not copy code, art or music from the ElectroHive game (it has no license), and do not take audio from YouTube.

## Latest work
- v62: replays. The last 10 finished games are kept in the browser (IndexedDB `biobuzz-replays`), and top 20 World record scores send theirs to the website (`replays` table in `worker.js`, 600 KB at most each). Records set before v62 have none. The shape of an uploaded robot is never sent. In `view.js`: `tape` records, `rep` plays, `reel` stores. Tests: `tools/tests/rp.mjs` and `rs.mjs`
- v62: steering in the pause menu, and the overhead camera fits the whole field in the free part of the screen (`topFit`)
- v61: total player count next to the online count (`ever` and `total` tables in `worker.js`). It counts browsers, so one person on two devices is two players
- v61: free practice has the missing robots' starting pollen
- v60: small popups for messages, friend requests, invites and new updates (also during a match), Messages in the pause menu and lobby, invites to matches and tournaments with an Invites tab. Tested with two players on a copy of the server, not checked on the real website
- v59: Autoshooter outside Adjust this robot and in the pause menu, guests can change it and ask the host to restart, bot camera for back-shooting robots looks at the field (V turns it around), no match number in singleplayer results, opponents' starting pollen in one row. Tested online with two tabs
- v58: accounts, friends, online list and messages (website only), Reset controller, update popup on the results screen. Tested on a copy of the server, not checked on the real website
- v57: double turret and 20 balls per second for the same robot record
- v54: turrets on a flat deck, double and quad intakes that fit, accuracy sliders back for legal settings
- v55: "Label the parts" fixed for real CADs, with a Paint brush. Tested on a small V1 and Intake Monster, not on the full 610 MB V1 file
- v56: players online count on the home page. Tested on a copy of the server, not checked on the real website

## Good to know (learned the hard way)
- The browser keeps old copies of files. When testing, re-fetch changed files with `cache: 'reload'`, then reload the page.
- If the Browser pane is hidden, 3D screenshots can come out blank or white. Take another one before looking for a bug.
- The normal test server has no leaderboard or player count, so 404 and 501 errors from `/api/` there are fine. To test those, run `node tools/tests/cf.mjs serve` and open http://localhost:8766.
- `sim.js` must give the same result every time for the same seed. Do not use `Math.random` in it.
- `sim.js` also runs inside background workers, so it cannot touch the page.
- Check everything that comes from other players in `net.js`. Never trust it.
- Accounts: the browser stretches the password into a key, and the server keeps only a salted hash of it. Never send, save or log real passwords. No email is asked for, so a forgotten password cannot be reset. Messages are deleted after 30 days.
- Signed-in players check for news every 15 seconds (`/api/people/news`, which only reads). Do not make it much faster, because of Cloudflare's daily limits. Invites end after 10 minutes, or when the sender leaves.
- Players may be kids, so keep the block button, word filter and no-links rule in messages.
- In `wrangler.jsonc`, only add new migrations. Never change or remove old ones, or the saved data can be lost.
- To start an empty leaderboard, change the list's name in `LISTS` in `worker.js` (`solo-1`, `any-1`). This hides all the old scores, so ask me first.
- Cloudflare's free plan has daily limits. The player count checks in once a minute for that reason, so do not make it faster.
- Many CADs have parts stuck together as one piece. That is why Label the parts has Paint.
- Robots uploaded before v55 keep their old, blurrier shape until they are uploaded again.
- Everything the website loads can be downloaded by anyone, even though the repo is private.
- Game facts come from the 2026-27 FTC Competition Manual. The hive's own weight and drag are estimates, because FIRST gives no numbers.

## Not done yet
- Try Label the parts with the full V1 STL
- Check the player count on the real website with two devices
- Ideas nobody decided on: restart the same robot leaderboard, and match the hive's tipping speed to a real video

## Paste-able versions (only on my Mac, do not commit these)
- `biobuzz-one-file.html`: the full game in one file
- `biobuzz-url-v2.txt`: the full game as a link, 406,949 characters
- `biobuzz-mini-url.txt` and `biobuzz-mini.html`: a separate small singleplayer game, link is 16,330 characters
- Old, can be deleted: `biobuzz-data-url.txt` and `biobuzz-short-url.txt`
- Chrome cuts address bar pastes at 512,000 characters. All versions need internet for three.js.
- Pasting the links into a real address bar has not been confirmed yet.

These do not update with the game. To rebuild, from the folder that holds this repo:
- Full: `python3 tools/1-one-file.py`, then `node tools/2-short-link.js`, then `node tools/3-sturdy-link.js`
- Mini: edit `tools/mini/src.html`, then `node tools/mini/build.js`
- Server tests: `node tools/tests/on.mjs`, `node tools/tests/wt.mjs` and `node tools/tests/pt.mjs` (accounts)
