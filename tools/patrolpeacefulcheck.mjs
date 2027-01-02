#!/usr/bin/env node
// patrolpeacefulcheck.mjs — #12942: PatrolSpawner.spawn returns 0 on !spawnMonsters (peaceful) BEFORE the
// timer and any RNG draw, and refuses a mushroom_fields spawn column (PatrolSpawner.java:21-58).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PS = readFileSync(join(ROOT, 'src', '07x_patrol.js'), 'utf8');

function run(src, diff, biome, cd = 0) {
  const NS = { Sky: { dayTime: 10 * 24000, isDay: () => true }, Diff: { get: () => diff }, Player: { x: 0, y: 64, z: 0 },
    rndFb: () => () => 0, World: { loadedAt: () => true, biomeAt: () => 1 }, Biomes: { name: () => biome } };
  new Function('MCL', src)(NS);
  NS.Patrol.ready = true; NS.Patrol.state.cooldown = cd;
  let reached = false; NS.Patrol.memberCount = () => { reached = true; return 0; };
  NS.Patrol.tick(NS);
  return { cooldown: NS.Patrol.state.cooldown, reached };
}
function verify(src) {
  const bad = [];
  const want = (n, g, e) => { if (g !== e) bad.push(`${n}: got ${g}, want ${e}`); };
  try {
    const p = run(src, 'peaceful', 'minecraft:plains', 1);
    want('peaceful leaves timer', p.cooldown, 1);
    want('peaceful reaches no count', p.reached, false);
    const m = run(src, 'normal', 'minecraft:mushroom_fields');
    want('mushroom refuses', m.reached, false);
    const n = run(src, 'normal', 'minecraft:plains');
    want('plains reaches count', n.reached, true);
  } catch (e) { bad.push('threw: ' + e.message); }
  return bad;
}
let pass = 0, breaks = 0; const fails = [];
const base = verify(PS);
if (base.length) fails.push(base.join('; ')); else pass++;
const mut = (name, a, b) => {
  if (!PS.includes(a)) { fails.push('mutation target missing: ' + name); return; }
  if (verify(PS.replace(a, b)).length) breaks++; else fails.push('break not caught: ' + name);
};
mut('no peaceful gate', "if (difficulty === 'peaceful') return 0;\n    Ps.state.cooldown--;", 'Ps.state.cooldown--;');
mut('no mushroom refusal', "bn === 'minecraft:mushroom_fields'", 'false');
if (fails.length) { for (const f of fails) console.log('  ✗ ' + f); console.log(`FAIL patrolpeacefulcheck: ${fails.length} failure(s)`); process.exit(1); }
console.log(`PASS patrolpeacefulcheck: ${pass + breaks} assertions, ${breaks} breaks caught, 0 failure(s)`);
console.log(`${breaks} breaks caught`);
