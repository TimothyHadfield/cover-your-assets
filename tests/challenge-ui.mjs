// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir]
import { check } from '../../_profile/tools/challenge-check.mjs';
// one decision of my own, the best or worst by the game's own scorer (true when the game is over)
const step = (p, best) => p.evaluate((best) => {
  const h = CYAApp.host, st = h && h.state; if (!st || st.phase === 'gameOver') return true;
  if (st.phase === 'roundEnd') { document.querySelector('[data-ov="next"]').click(); return false; }
  if (CYAEngine.toAct(st) === 0) { const r = CYAAI.rank(h.viewFor(0), 0); if (r.length) { h.submit(0, r[best ? 0 : r.length - 1].a); CYAApp.meta.moved = true; } }
  return h.state.phase === 'gameOver';
}, best);
const tab = (p, t) => p.click(`#tabs [data-tab="${t}"]`);
await check({
  game: 'cover-your-assets', url: process.argv[2], out: process.argv[3],
  init: () => { try { if (!localStorage.getItem('cya.settings')) localStorage.setItem('cya.settings', JSON.stringify({ players: 3, level: 'easy', format: 'quick', speed: 'fast' })); } catch (e) {} },
  ready: async (p) => { await p.waitForTimeout(800); const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); },
  setup: (p) => tab(p, 'settings'),
  start: async (p) => { await p.click('[data-set-act="new"]'); await p.waitForTimeout(400); const d = p.locator('.pf-dlg [data-a="1"]'); if (await d.isVisible()) { await d.click(); await p.waitForTimeout(400); } await tab(p, 'play'); },
  off: (p) => p.evaluate(() => !document.querySelector('[data-act="undo"], [data-act="hint"], #mystack .risk, #opps .chip')),
  resume: (p) => tab(p, 'play'),
  move: async (p) => { for (let i = 0; i < 30 && !(await p.evaluate(() => CYAApp.meta.moved)); i++) { await step(p, true); await p.waitForTimeout(200); } await p.waitForTimeout(300); },
  leave: async (p) => { await tab(p, 'settings'); await p.click('[data-set-act="new"]'); },
  lost: () => localStorage.removeItem('cya.game'),
  finish: async (p) => { for (let i = 0; i < 1500; i++) { if (await step(p, true)) return; await p.waitForTimeout(60); } },
  finishMs: 4000, need: ['n', 'f', 'k', 'l', 'v', 'o', 'sc', 'os'], x: ['steals', 'big', 'kept', 'lost', 'per'],
});