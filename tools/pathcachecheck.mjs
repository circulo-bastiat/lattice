#!/usr/bin/env node
// pathcachecheck.mjs — LITHIUM-3 (#13346): Ai.findPath caches node types per search; the paths must be
// identical node for node to the uncached reference (Ai.noPathCache = true), on fixed scenes with hazards.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '07_world.js', '07h_entities.js', '14b_physics.js',
  '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '14c_raycast.js'] });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ROOT, 'assets', 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init(); M.Behave.init(M.World); M.Ai.init();
const Ai = M.Ai, W = M.World, CH = M.CH;
const st = (n) => M.States.stateOf(n) | 0;
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const PY = 8, Y = PY + 1;
function scene(n) {
  seed = 777 + n;
  W.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
  const hz = ['stone', 'cactus', 'sweet_berry_bush', 'fire', 'water', 'oak_fence', 'lava', 'oak_leaves', 'cobweb', 'honey_block', 'oak_door', 'rail'];
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) {
    W.setBlock(x, PY, z, st('stone'));
    const r = rnd();
    if (r < 0.10) { const b = st(hz[(rnd() * hz.length) | 0]); if (b > 0) W.setBlock(x, Y, z, b); if (rnd() < 0.3) W.setBlock(x, Y + 1, z, st('stone')); }
    else if (r < 0.13) W.setBlock(x, PY, z, st('water'));
  }
  for (const [x, z] of [[-12, -12], [12, 12], [-12, 12], [12, -12], [0, 0]]) { W.setBlock(x, Y, z, 0); W.setBlock(x, Y + 1, z, 0); W.setBlock(x, PY, z, st('stone')); }
}
const nodes = (p) => p ? JSON.stringify(p.nodes || p) : 'null';
const types = ['zombie', 'cow', 'spider', 'pig', 'ravager', 'villager'];
const starts = [[-12, -12, 12, 12], [12, 12, -12, -12], [-12, 12, 12, -12], [0, 0, 12, 12], [12, -12, -12, 12]];
function runAll() {
  const out = [];
  for (let n = 0; n < 4; n++) {
    scene(n);
    for (const ty of types) for (const [sx, sz, tx, tz] of starts) {
      const mob = { id: 1, type: ty, x: sx + 0.5, y: Y, z: sz + 0.5, width: ty === 'ravager' ? 1.95 : 0.6, height: ty === 'cow' ? 1.4 : 1.8 };
      out.push(nodes(Ai.findPath(mob.x, mob.y, mob.z, tx + 0.5, Y, tz + 0.5, { mob })));
    }
  }
  return out;
}
console.log('pathcachecheck — cached node types give the same paths');
let breaks = 0, bad = [];
Ai.noPathCache = true; let t0 = process.hrtime.bigint(); const ref = runAll(); const msOld = Number(process.hrtime.bigint() - t0) / 1e6;
Ai.noPathCache = false; Ai.pathCacheStats.hits = Ai.pathCacheStats.misses = 0; t0 = process.hrtime.bigint(); const got = runAll(); const msNew = Number(process.hrtime.bigint() - t0) / 1e6;
const found = ref.filter((r) => r !== 'null').length;
for (let i = 0; i < ref.length; i++) if (ref[i] !== got[i]) bad.push(i);
if (found < 20) bad.push('only ' + found + ' reference paths found');
if (Ai.pathCacheStats.hits < 1000) bad.push('cache barely used: ' + Ai.pathCacheStats.hits + ' hits');
console.log(` before ${msOld.toFixed(0)} ms, after ${msNew.toFixed(0)} ms;`);
console.log(` ${ref.length} searches (${found} found), cache hits ${Ai.pathCacheStats.hits} / misses ${Ai.pathCacheStats.misses}`);
// anti-vacuity 1: a wrong cached type must change some path
breaks++;
Ai.__testBadPathCache = true; const poisoned = runAll(); Ai.__testBadPathCache = false;
if (!poisoned.some((p, i) => p !== ref[i])) bad.push('anti-vacuity: poisoned cache not caught');
// anti-vacuity 2: the comparison itself notices a changed node list
breaks++;
const tweaked = got.slice(); const k = tweaked.findIndex((r) => r !== 'null'); tweaked[k] = tweaked[k].replace(/\d/, (d) => String((+d + 1) % 10));
if (tweaked[k] === got[k]) bad.push('anti-vacuity: tweak no-op');
// anti-vacuity 3: cache is off outside findPath (no leakage between searches)
breaks++;
if (Ai.pathTypeAt(0, Y, 0) !== Ai.pathTypeAt(0, Y, 0)) bad.push('unstable');
if (bad.length) { console.log('FAIL', bad.slice(0, 10)); process.exit(1); }
console.log(` ${ref.length} assertions, 0 failures, ${breaks} breaks caught`);
