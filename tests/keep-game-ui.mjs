// Starting something new while a game is running asks first.
//   node tests/keep-game-ui.mjs [--dir <folder to serve>] [--shots <folder>]
// Serves the folder itself and blocks every other address, so no room and no Firestore write can happen.
import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const DIR = resolve(arg('dir', join(dirname(fileURLToPath(import.meta.url)), '..')));
const SHOTS = arg('shots', '');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const f = join(DIR, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const URL_ = `http://127.0.0.1:${server.address().port}/`;
const pw = createRequire(join(homedir(), '.claude', 'tools', 'package.json'))('playwright');

let bad = 0;
const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };

async function run(tag, engine, ctxOpt) {
  const b = await pw[engine].launch();
  try {
    const ctx = await b.newContext({ ...ctxOpt, serviceWorkers: 'block' });
    await ctx.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(15000);
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const shot = n => (SHOTS ? p.screenshot({ path: join(SHOTS, `${tag}-${n}.png`) }) : null);
    const st = () => p.evaluate(() => {
      const d = document.querySelector('.pf-dlg'), h = window.CYAApp.host;
      return { same: !!h && h === window.__h, moved: window.CYAApp.meta.moved === true, ask: d ? d.querySelector('b').textContent + ' ' + d.querySelector('p').textContent : null, lost: window.Profile.stats().losses, tour: !!(CYAApp.tour && CYAApp.tour.active) };
    });
    const load = async () => { await p.goto(URL_); await p.waitForFunction(() => window.CYAApp); await p.waitForTimeout(500); await p.evaluate(() => { if (window.COACH) COACH.closeOffer(); }); };
    const tab = async t => { await p.click(`#tabs [data-tab="${t}"]`); await p.waitForTimeout(150); };
    const again = async () => { await tab('settings'); await p.click('[data-set-act="new"]'); await p.waitForTimeout(300); };
    const answer = async yes => { const x = p.locator(`.pf-dlg [data-a="${yes ? 1 : 0}"]`); if (await x.count()) await x.click(); await p.waitForTimeout(300); };
    // a fresh game with one real move of mine in it, tapped on the screen
    const begin = async move => {
      await load(); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('cya.settings', JSON.stringify({ players: 3, level: 'easy', format: 'quick', speed: 'fast' })); });
      await load(); await again(); await tab('play');
      await p.waitForFunction(() => { const h = CYAApp.host; return h && h.state.phase === 'turn' && CYAEngine.toAct(h.state) === CYAApp.me; }, null, { timeout: 60000 });
      if (move) {
        await p.evaluate(() => {
          const L = CYAEngine.legal(CYAApp.host.state).filter(a => a.t === 'pair' || a.t === 'discard'), a = L.find(x => x.t === 'pair') || L[0];
          (a.cards || [a.card]).forEach(id => document.querySelector('#hand .card[data-id="' + id + '"]').click());
          [...document.querySelectorAll('#bar [data-do]')].find(b => (a.t === 'pair' ? /Pair/ : /Discard/).test(b.textContent)).click();
        });
        await p.waitForFunction(() => CYAApp.meta.moved === true);
      }
      await p.evaluate(() => { window.__h = CYAApp.host; });
    };

    await begin(false); await again(); let s = await st();
    ok(!s.ask && !s.same && s.lost === 0, `${tag}: a game with no move made yet is still replaced at once`);

    await begin(true); await again(); s = await st();
    ok(s.ask === 'Quit this game? It counts as a loss.' && s.same && s.lost === 0, `${tag}: Start new game asks before it costs the running game (${JSON.stringify(s)})`);
    await p.waitForTimeout(700);
    ok(await p.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2), o = document.querySelector('.pf-ov'); return !!(e && e.closest('.pf-ask') && getComputedStyle(o).opacity === '1'); }), `${tag}: and the question stays on top of the table`); await shot('1-new');
    await answer(false); s = await st();
    ok(s.same && s.moved && !s.ask && s.lost === 0, `${tag}: Keep playing goes on with the same game`);
    if (s.same) { await again(); await answer(true); } s = await st();
    ok(!s.same && !s.moved && s.lost === 1, `${tag}: Quit starts the new one, one loss`);

    await begin(true); await p.evaluate(() => { CYAApp.startTutorial(); }); await p.waitForTimeout(300); s = await st();
    ok(s.ask && s.same && s.lost === 0, `${tag}: the tutorial asks too`);
    await answer(false); s = await st();
    ok(s.same && !s.tour, `${tag}: Keep playing: same game, no tutorial over it`);
    ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join(' | ')}`);
  } catch (e) { ok(false, `${tag}: ${e.message.split('\n')[0]}`); }
  await b.close();
}
await run('393', 'webkit', { viewport: { width: 393, height: 659 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await run('1440', 'chromium', { viewport: { width: 1440, height: 900 } });
server.close();
console.log(bad ? `\n${bad} FAILED` : '\nall ok');
process.exit(bad ? 1 : 0);
