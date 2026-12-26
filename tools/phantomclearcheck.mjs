// phantomclearcheck.mjs — #13631: PhantomSpawner calls SpawnHelper.isClearForSpawn on the ONE target cell
// (SpawnHelper.java:285-295): no cell above, no isSpaceEmpty box pass.
import { loadEngine, initRegistry } from './loadsrc.mjs';
const M = loadEngine({ extra: ['02f_tags.js', '14b_physics.js', '07l_spawn.js'], dom: false });
initRegistry(M);
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
const S = M.States;
const solidId = S.stateOf('stone');
const cells = {};
M.World = Object.assign(M.World || {}, { getBlock: (x, y, z) => cells[x + ',' + y + ',' + z] || 0, tagBelow: () => false });
M.Entities = { fireImmune: () => false }; M.Ai = { inflictsFireDamage: () => false };
const Sp = M.Spawn;
ok(typeof Sp.clearForSpawnCell === 'function', 'Spawn.clearForSpawnCell exists');
if (typeof Sp.clearForSpawnCell === 'function' && solidId) {
  ok(Sp.clearForSpawnCell('phantom', 5, 90, 5) === true, 'air cell is clear');
  cells['5,91,5'] = solidId;   // the cell ABOVE is full: vanilla still spawns (only the target cell is tested)
  brk(Sp.clearForSpawnCell('phantom', 5, 90, 5) === true, 'solid cell above does not refuse');
  cells['5,90,5'] = solidId;
  brk(Sp.clearForSpawnCell('phantom', 5, 90, 5) === false, 'full cube in the target cell refuses');
} else fails.push('no stone state id helper');
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/07zz1_phantom.js', import.meta.url), 'utf8');
brk(/Sp\.clearForSpawnCell\('phantom'/.test(src) && !/Sp\.clearForSpawn\('phantom'/.test(src), 'PhantomSpawner calls the single-cell test');
console.log(fails.length ? 'FAIL phantomclearcheck\n' + fails.join('\n') : `PASS phantomclearcheck\n${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
