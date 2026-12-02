// Arena: node tests/arena.js [games] [players] [advanced: adv|plain] [test: new|base] [field: new|base]
// One "test" computer (hard level) against a field of the other version, real engine, seeded,
// test seat rotated through every chair. Prints win rate with a 95% interval and average money.
// The frozen baseline (tests/baseline-ai.js) is the 2026-12-01 hard computer.
var E = require('../js/engine.js');
var NEW = require('../js/ai.js'), BASE = require('./baseline-ai.js');

function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function play(cfg, brains, seed) {
  var st = E.newGame(cfg, seed), r = rng(seed * 31 + 7), n = 0;
  while (st.phase !== 'gameOver') {
    if (st.phase === 'roundEnd') { st = E.apply(st, { t: 'next' }, { mutate: true }); continue; }
    var s = E.toAct(st), L = E.legal(st);
    var a = brains[s].choose(st, s, 'hard', r, L);
    st = E.apply(st, a, { mutate: true, trust: true });
    if (++n > 50000) throw new Error('runaway game');
  }
  return st;
}

function run(games, players, adv, test, field, seed0) {
  var cfg = { players: players, edition: 'classic', advanced: adv };
  var wins = 0, money = 0, fieldMoney = 0;
  for (var g = 0; g < games; g++) {
    var seat = g % players, brains = [];
    for (var s = 0; s < players; s++) brains.push(s === seat ? test : field);
    var st = play(cfg, brains, (seed0 || 5000) + g);
    if (st.winner.seats.indexOf(seat) >= 0) wins += 1 / st.winner.seats.length;
    money += st.totals[seat];
    var o = 0; for (var q = 0; q < players; q++) if (q !== seat) o += st.totals[q];
    fieldMoney += o / (players - 1);
  }
  var p = wins / games, half = 1.96 * Math.sqrt(p * (1 - p) / games);
  return { players: players, adv: adv, games: games, winRate: +p.toFixed(3), lo: +(p - half).toFixed(3), hi: +(p + half).toFixed(3), fair: +(1 / players).toFixed(3), avgMoney: Math.round(money / games), fieldAvgMoney: Math.round(fieldMoney / games) };
}

if (require.main === module) {
  var games = +process.argv[2] || 200, players = +process.argv[3] || 4, adv = process.argv[4] === 'adv';
  var pick = function (x) { return x === 'base' ? BASE : NEW; };
  var t0 = Date.now();
  console.log(JSON.stringify(run(games, players, adv, pick(process.argv[5] || 'new'), pick(process.argv[6] || 'base'))));
  console.log('seconds', (Date.now() - t0) / 1000);
}
module.exports = { run: run, play: play };
