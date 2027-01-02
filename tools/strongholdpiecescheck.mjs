#!/usr/bin/env node
// strongholdpiecescheck.mjs — #13900: NS.StrongholdPieces (StrongholdFeature.addPieces + StrongholdGenerator piece placement,
// ported draw for draw) reproduces the real 1.18.2 server's stronghold piece list (golden): count, order, id and box.
import fs from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-underground-1.18.2.json', import.meta.url), 'utf8'));
const M = loadEngine({ dom: false });
M.Gen.init(GOLD.seed, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures;
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function mismatch(rows, seed) {
  let bad = 0, first = '';
  for (const sh of rows) {
    const res = M.StrongholdPieces.generate(seed, sh.cx, sh.cz, ST.G.params.seaLevel | 0, M.CFG.WORLD_MIN_Y);
    const e = res && res.pieces;
    if (!e || e.length !== sh.pieces.length) { bad++; first = first || `count ${e && e.length} vs ${sh.pieces.length}`; continue; }
    for (let i = 0; i < e.length; i++) {
      const g = sh.pieces[i], b = g.bb, p = e[i];
      if (g.id.replace('minecraft:', '') !== p.id || p.x0 !== b[0] || p.y0 !== b[1] || p.z0 !== b[2] || p.x1 !== b[3] || p.y1 !== b[4] || p.z1 !== b[5]) {
        bad++; first = first || `piece ${i}: ${p.id} ${[p.x0, p.y0, p.z0, p.x1, p.y1, p.z1]} vs ${g.id} ${b}`; break;
      }
    }
  }
  return { bad, first };
}
const seed = BigInt(GOLD.seed);
const m = mismatch(GOLD.strongholds, seed);
ok(GOLD.strongholds.length >= 1 && m.bad === 0, `${m.bad}/${GOLD.strongholds.length} stronghold piece lists differ from the server's: ${m.first}`);
// anti-vacuity: a moved golden box, a dropped piece, and a different seed must each be caught
const mut = (f) => { const c = JSON.parse(JSON.stringify(GOLD.strongholds)); f(c[0]); return c; };
if (mismatch(mut((s) => { s.pieces[5].bb[0] += 1; }), seed).bad) breaks++; else fails.push('anti-vacuity: shifted piece not caught');
if (mismatch(mut((s) => { s.pieces.pop(); }), seed).bad) breaks++; else fails.push('anti-vacuity: dropped piece not caught');
if (mismatch(GOLD.strongholds, seed + 1n).bad) breaks++; else fails.push('anti-vacuity: wrong seed not caught');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('FAIL', f);
process.exit(fails.length ? 1 : 0);
