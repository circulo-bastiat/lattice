#!/usr/bin/env node
// trapdoorsuffixcheck.mjs - #13447: DamageTracker.setFallDeathSuffix gives "ladder" for ladder AND the trapdoors tag.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
console.log('trapdoorsuffixcheck -- #13447');
function run(src) {
  const NS = {}; globalThis.MCL = NS;
  for (const f of ['00_ns.js', '01_util.js']) new Function('MCL', readFileSync(join(ROOT, 'src', f), 'utf8'))(NS);
  new Function('MCL', src)(NS);
  const out = {};
  for (const n of ['ladder', 'oak_trapdoor', 'iron_trapdoor', 'crimson_trapdoor', 'vine', 'scaffolding', 'cave_vines']) {
    NS.Reg = { names: ['air', n] };
    NS.Physics = { onClimbable: () => true, blockIdAt: () => 1 };
    out[n] = NS.DamageTracker.fallDeathSuffix({ x: 0, y: 0, z: 0 });
  }
  return out;
}
const want = { ladder: 'ladder', oak_trapdoor: 'ladder', iron_trapdoor: 'ladder', crimson_trapdoor: 'ladder', vine: 'vines', scaffolding: 'scaffolding', cave_vines: 'other_climbable' };
const src = readFileSync(join(ROOT, 'src/14d2_damagetracker.js'), 'utf8');
let bad = 0;
const got = run(src);
for (const k in want) { const ok = got[k] === want[k]; if (!ok) bad++; console.log((ok ? '  ok ' : '  FAIL ') + k + ': ' + got[k]); }
const g2 = run(src.replace('|| /(^|_)trapdoor$/.test(n)', ''));
let caught = 0;
for (const k in want) if (g2[k] !== want[k]) caught++;
if (!caught) bad++;
console.log('   ✓ reverting the trapdoor clause (' + caught + ' breaks caught)');
console.log(' assertions passed .. ' + (Object.keys(want).length - bad));
console.log(' failures ........... ' + bad);
process.exit(bad ? 1 : 0);
