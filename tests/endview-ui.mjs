// End of a game (Tim, 2026-12-09): "Once a game finishes, the user wants to be able to see how everything
// went ... or just have a picture of the board". A real finished game (seeded, medium computers played to
// the end), then: the final scores show; "See the board" hides them and the table (every stack, your own
// stack, the piles) is in view with nothing on top; a "Game over" bar with "Show result" is on screen;
// "Show result" brings the scores back (New game + Review). Phone 393x659 (WebKit) and laptop 1280x800.
//   node tests/endview-ui.mjs [url] [--shots dir]      (no url: serves this folder itself)
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
const req = createRequire(import.meta.url);
const pw = createRequire(join(homedir(), '.claude/tools/') + 'x.js')('playwright');
const E = req('../js/engine.js'), AI = req('../js/ai.js');

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
let url = args.find((a) => a.startsWith('http')), server = null;
if (!url) {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  server = createServer(async (rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    try { const d = await readFile(join(ROOT, p)); rs.writeHead(200, { 'Content-Type': T[extname(p)] || 'application/octet-stream' }); rs.end(d); } catch { rs.writeHead(404); rs.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
}
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };

// a real 4-player game to the end
function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let st = E.newGame({ players: 4, edition: 'classic', format: 'three' }, 7), r = rng(99), n = 0;
while (st.phase !== 'gameOver' && n++ < 20000) {
  if (st.phase === 'roundEnd') { st = E.apply(st, { t: 'next' }, { mutate: true, trust: true }); continue; }
  const s = E.toAct(st);
  st = E.apply(st, AI.choose(st, s, 'medium', r, E.legal(st)), { mutate: true, trust: true });
}
const saved = { state: st, seats: ['You', 'Ann', 'Ben', 'Cal'].map((nm, i) => ({ kind: i ? 'bot' : 'human', level: 'medium', name: nm })), me: 0, meta: {} };

const LOOK = () => {
  const ov = document.getElementById('overlay');
  const parts = [...document.querySelectorAll('#opps .opp, #opps > *, #mystack, #piles')].filter((e) => e.getBoundingClientRect().height > 0);
  const covered = parts.filter((e) => { const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + Math.min(b.height / 2, 20); const hit = document.elementFromPoint(x, y); return !hit || !e.contains(hit); }).length;
  const bar = document.querySelector('#tab-play .endbar');
  const bb = bar && bar.getBoundingClientRect();
  const tabs = document.getElementById('tabs').getBoundingClientRect();
  const limit = tabs.top > innerHeight / 2 ? tabs.top : innerHeight;
  return { panel: !ov.hidden && !!ov.querySelector('.scorepad'), parts: parts.length, covered, bar: bar ? bar.textContent : '', barOn: !!bb && bb.height > 0 && bb.top >= 0 && bb.bottom <= limit + 1, scrollW: document.scrollingElement.scrollWidth - innerWidth };
};

for (const [label, engine, vp] of [['phone 393x659', 'webkit', { width: 393, height: 659 }], ['laptop 1280x800', 'chromium', { width: 1280, height: 800 }]]) {
  const browser = await pw[engine].launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  await ctx.addInitScript((g) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('cya.game', g); sessionStorage.setItem('seeded', '1'); } localStorage.setItem('coach-offer:cya-first', '1'); } catch (e) {} }, JSON.stringify(saved));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('.coach-offer, .coach-note').forEach((e) => e.remove()));
  check(st.phase === 'gameOver', `${label}: finished game built`);
  const a = await page.evaluate(LOOK);
  check(a.panel, `${label}: final scores show`);
  if (shots) await page.screenshot({ path: join(shots, `${vp.width}-1-result.png`) });
  const see = page.locator('#overlay [data-act="seeboard"]');
  check(await see.count() === 1, `${label}: "See the board" on the final scores`);
  if (await see.count()) {
    await see.click(); await page.waitForTimeout(300);
    const b = await page.evaluate(LOOK);
    check(!b.panel && b.parts >= 3 && b.covered === 0, `${label}: table uncovered (${b.covered}/${b.parts} covered, scores ${b.panel})`);
    check(/Game over/.test(b.bar) && /Show result/.test(b.bar) && b.barOn, `${label}: Game over bar on screen ("${b.bar}")`);
    check(b.scrollW <= 0, `${label}: no sideways scroll`);
    if (shots) await page.screenshot({ path: join(shots, `${vp.width}-2-board.png`) });
    await page.locator('#tab-play .endbar [data-act="showresult"]').click(); await page.waitForTimeout(300);
    const c = await page.evaluate(LOOK);
    check(c.panel && await page.locator('#overlay [data-ov="new"]').count() === 1 && await page.locator('#overlay [data-act="review"]').count() === 1, `${label}: Show result brings the scores back (New game, Review)`);
  }
  check(!errors.length, `${label}: no console errors ${errors.join(' | ')}`);
  await browser.close();
}
if (server) server.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
