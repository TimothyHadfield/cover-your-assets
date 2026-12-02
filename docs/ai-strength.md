# Computer strength (started 2026-12-01)

## 1. What "perfect" means here
Cover Your Assets is a 2–6 player hidden-hand card game with a shuffled deck. "Perfect" = the best expected
result given only what the seat has seen (own hand, face-up cards, hand sizes). It is far too large to
solve exactly. Not reachable exactly on a phone; the practical path is determinized search
(sample the unseen cards consistently with what is known, play out with the hard scorer, pick the best move).

## 2. Method
- Arena first: `node tests/arena.js [games] [players] [adv|plain] [new|base] [new|base]` plays one test
  computer against a field of the other version (real engine, seeded, test seat rotated). Frozen baseline:
  `tests/baseline-ai.js` (the 2026-12-01 Hard computer). Old vs old, 200 games, 4 players: 26.5%
  (95% 20–33%, fair 25%), so the arena is fair.
- Weight sweep: `node tests/tune.js key=v1,v2 [games] [players]` varies one weight of the Hard scorer.

## 3. Sources
Web research was NOT done this session (the session had about 15 minutes before a usage reset).

## 4. Measured results
2026-12-01, one change: Hard's exposure weight 0.6 -> 1.0 (it now protects its top set more; sweep at 4p:
0.3 = 26%, 0.6 = 25%, 0.9 = 34.5%, 1.2 = 33.5%). New Hard alone vs a field of old Hard, plain rules, 400 games each, fresh seeds:
- 2 players: 60.3% (95% 55.5–65.0%, fair 50%), avg money $1,361K vs $1,250K
- 3 players: 41.7% (95% 36.9–46.6%, fair 33.3%), avg money $988K vs $906K
- 4 players: 32.5% (95% 27.9–37.1%, fair 25%), avg money $904K vs $844K
Move time unchanged (same scorer, one weight). Advanced rules and 5–6 players NOT measured.
Other sweeps: keepAsset 0.2/0.7/1.0 no clear gain; keepAction no effect.

## 5. Next step toward perfect
Determinized Monte Carlo for the main-turn choice (pair / challenge / discard): sample unseen hands from
`CYAOdds.unseen`, roll out each candidate a few turns with the Hard scorer, keep the best average money.
Run in slices so the page never freezes.
