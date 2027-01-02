#!/usr/bin/env node
// flatnoise.mjs — #14155: how much does the REAL 1.18.2 server disagree with ITSELF on a flat preset with features?
//   node tools/flatnoise.mjs [key=tunnelers] [runs=2]     (needs jars/1.18.2/server.jar + java; ~1-2 min per run)
// Runs the server `runs` times on the same seed (flat-pregen's run()), then prints how many blocks differ between run 1 and every later run,
// and the golden file against run 1. flatgolden.mjs's KNOWN bound is "a floor, not a gap" only if our diff is inside this noise.
import { readFileSync, writeFileSync } from 'node:fs';
import { run } from './flat-pregen.mjs';
const key = process.argv[2] || 'tunnelers', runs = +(process.argv[3] || 2);
const blocks = (chunks) => { const m = new Map(); for (const c of chunks) { const a = []; for (const [n, k] of c.runs) for (let i = 0; i < k; i++) a.push(n); m.set(c.cx + ',' + c.cz, a); } return m; };
const diff = (A, B) => { let n = 0, ch = 0; const kinds = new Map(); for (const [k, a] of A) { const b = B.get(k); if (!b) continue; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { d++; const t = a[i] + '<>' + b[i]; kinds.set(t, (kinds.get(t) || 0) + 1); } if (d) ch++; n += d; } return { n, ch, kinds }; };
const sets = [], SAVE = process.argv[4];   // optional dir: each run is saved as <dir>/<key>-<n>.json in golden format, for FLATGOLDEN_FILE=... node tools/flatgolden.mjs
for (let r = 0; r < runs; r++) { const o = await run(key, 25700 + r); sets.push(blocks(o.chunks)); if (SAVE) writeFileSync(`${SAVE}/${key}-${r + 1}.json`, JSON.stringify({ minecraft: '1.18.2', seed: 1337, cases: { [key]: o } })); console.log(`run ${r + 1}: ${o.chunks.length} chunks`); }
const gold = JSON.parse(readFileSync(new URL('./golden/flat-golden-1.18.2.json', import.meta.url), 'utf8')).cases[key];
const G = blocks(gold.chunks);
for (let r = 1; r < runs; r++) {
  const d = diff(sets[0], sets[r]);
  console.log(`${key}: server run 1 vs run ${r + 1}: ${d.n} blocks differ in ${d.ch} of ${sets[0].size} chunks`);
  console.log([...d.kinds].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, c]) => '  ' + c + ' ' + t).join('\n'));
}
const g = diff(G, sets[0]);
console.log(`${key}: golden file vs server run 1: ${g.n} blocks differ in ${g.ch} chunks`);
