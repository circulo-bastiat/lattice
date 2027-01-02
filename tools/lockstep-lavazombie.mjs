#!/usr/bin/env node
// lockstep-lavazombie -- #13405 (MOBPROOF-DAMAGE-2, roster slice 24-46): the first REAL-SERVER damage row for a mob of the slice. Server half: lane `lavazombie`
// (lanes.d; NoAI zombie in the lavadamage pool; pilot.mjs --lanes lavazombie --seeds 2: both salts identical across reps). Recorded server trace (salt 0):
// Health 20 until tick 2, then LAVA 4.0 through the zombie's natural armor 2.0 (absorb = 4 * (1 - max(2 - 4/(2+0/4), 0.4)/25) = 3.936) on ticks 2, 12, 22, 32, 42
// (hurt window 10), i.e. 16.064, 12.128, 8.192, 4.256, 0.32, dead on tick 52. The engine runs the same scene and must match per tick (health within 1e-3).
import { engineZombieTrace } from './referee/lockstep/zombielane.mjs';
const T = 60, HITS = [2, 12, 22, 32, 42], DEAD = 52;
const SERVER = [20, 20, 16.064, 12.127999, 8.191999, 4.2559996, 0.31999946];   // distinct Health values the real server logged (rows 0..51)
const golden = () => { const g = []; for (let t = 0; t < DEAD; t++) { const n = HITS.filter((h) => t >= h).length; g.push(n ? SERVER[n + 1] : 20); } return g; };
const engine = (patch) => engineZombieTrace(0, { mob: 'zombie', noAI: true, lava: true, T, extra: (EL, e, t) => { if (t === 0 && patch) patch(e); return null; } }).map((r) => r.health);
let bad = 0, breaks = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const caught = (c, m) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const diff = (G, E) => { for (let t = 0; t < G.length; t++) if (!(Math.abs(G[t] - E[t]) < 1e-3)) return t; return -1; };
const G = golden(), E = engine();
ok(diff(G, E) < 0, 'zombie lava damage diverged from the real server at tick ' + diff(G, E) + ': ' + E[diff(G, E)] + ' vs ' + G[diff(G, E)]);
ok(E[DEAD] === 0 || E[DEAD] <= 0, 'zombie not dead on tick 52');
ok(Math.abs(E[2] - (20 - 3.936)) < 1e-3, 'first hit is not the armoured 3.936');
caught(diff(G, E.map((h, t) => t === 5 ? h + 1 : h)) === 5, 'health moves');
caught(diff(G, E.map((h) => h === 20 ? h : h + 0.064)) >= 0, 'unarmoured 4.0 hit differs from the armoured one');
caught(diff(G, engine((e) => { e.health = 21; })) >= 0, 'a different starting health changes the trace');
caught(diff(G, E.slice(0, 2).concat(E.slice(1, DEAD - 1))) >= 0, 'a hit one tick early');
caught(diff(G, golden().map((h, t) => t === 30 ? 20 : h)) < 0 ? false : true, 'a golden row changes');
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`lavazombie: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
