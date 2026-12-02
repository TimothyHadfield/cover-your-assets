// Weight sweep: node tests/tune.js key=v1,v2,... [games] [players]
var A = require('./arena.js'), NEW = require('../js/ai.js'), BASE = require('./baseline-ai.js');
var spec = process.argv[2].split('='), key = spec[0], vals = spec[1].split(',').map(Number);
var games = +process.argv[3] || 200, players = +process.argv[4] || 4, orig = NEW.P[key];
vals.forEach(function (v) {
  NEW.P[key] = v;
  var r = A.run(games, players, false, NEW, BASE, 9000);
  console.log(key, v, r.winRate, r.lo, r.hi, r.avgMoney);
});
NEW.P[key] = orig;
