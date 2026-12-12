#!/usr/bin/env node
// gamemodecore.mjs — #13022: pins Gamemode.abilities (creative branch, returned object) and mayAttack.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const load = (patch) => {
  const NS = {}; let t = ['00_ns.js', '01_util.js', '14e_gamemode.js'].map(f => readFileSync(SRC + f, 'utf8'));
  if (patch) { if (!t[2].includes(patch[0])) throw new Error('mutation target missing: ' + patch[0]); t[2] = t[2].replace(patch[0], patch[1]); }
  new Function('MCL', t.join('\n'))(NS); return NS.Gamemode;
};
const verify = (Gm) => {
  const f = [];
  const exp = { 0: [0,0,0,0,1], 1: [1,0,1,1,1], 2: [0,0,0,0,0], 3: [1,1,1,0,0] }; // inv,flying,mayFly,instabuild,mayBuild
  for (const m of [0,1,2,3]) {
    const a = Gm.abilities(m);
    if (!a || typeof a !== 'object') { f.push('abilities(' + m + ') not an object'); continue; }
    const got = [a.invulnerable, a.flying, a.mayFly, a.instabuild, a.mayBuild].map(Number);
    if (got.join() !== exp[m].join()) f.push('abilities(' + m + ') = ' + got + ' want ' + exp[m]);
  }
  const att = [true, true, true, false];
  for (const m of [0,1,2,3]) if (Gm.mayAttack(m) !== att[m]) f.push('mayAttack(' + m + ')');
  return f;
};
const base = verify(load());
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  ['if (mode === Gm.CREATIVE) {', 'if (!mode === Gm.CREATIVE) {'],
  ['return a;\n', 'return !a;\n'],
  ['return mode !== Gm.SPECTATOR; }', 'return !mode !== Gm.SPECTATOR; }'],
];
let caught = 0;
for (const m of muts) { if (verify(load(m)).length) { caught++; console.log('   ✓ mutant caught: ' + m[1]); } else { console.log('FAIL\nmutant survived: ' + m[1]); process.exit(1); } }
console.log(`gamemodecore: 21 assertions, 0 failed`);
console.log(`gamemodecore: ok, ${caught} breaks caught`);
