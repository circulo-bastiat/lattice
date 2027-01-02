#!/usr/bin/env node
// structgolden-land.mjs — #14022: desert pyramids and jungle temples against the REAL 1.18.2 server (tools/structgolden-land-pregen.mjs
// wrote tools/golden/structgolden-land-1.18.2.json from the chunks' structures.starts). Part 1: the candidate chunk is vanilla's
// RandomSpreadStructurePlacement draw, checked against the JDK's own java.util.Random (the engine had kept D-124's legacy draw for
// these two sets, so every candidate was in the wrong chunk). Part 2: per golden candidate chunk, the engine starts (or not) exactly
// as the server did, with the same id, piece count and exact x/z box (21x21, or 12x15 / 15x12 by orientation). Y is NOT compared: it is the engine's own surface survey.
import { loadEngine } from './loadsrc.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const SEED = 1337n, SETS = ['desert_pyramids', 'jungle_temples'];
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const M = loadEngine({ dom: false });
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures;
const rows = [];
for (const set of ST.sets) {
  const nm = String(set.name).replace(/^minecraft:/, ''); if (!SETS.includes(nm)) continue;
  for (let rz = -8; rz <= 8; rz++) for (let rx = -8; rx <= 8; rx++) rows.push({ nm, pl: set.placement, rx, rz });
}
ok(new Set(rows.map((r) => r.nm)).size === 2, 'both sets found');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgl-'));
fs.writeFileSync(path.join(dir, 'R.java'), `import java.util.*;public class R{public static void main(String[] a){Scanner s=new Scanner(System.in);while(s.hasNext()){long rx=s.nextLong(),rz=s.nextLong(),salt=s.nextLong(),sp=s.nextLong(),se=s.nextLong();
Random r=new Random(rx*341873128712L+rz*132897987541L+${SEED}L+salt);int d=(int)(sp-se);int x=r.nextInt(d),z=r.nextInt(d);System.out.println((rx*sp+x)+" "+(rz*sp+z));}}}`);
const j = spawnSync('java', [path.join(dir, 'R.java')], { input: rows.map((r) => [r.rx, r.rz, r.pl.salt, r.pl.spacing, r.pl.separation].join(' ')).join('\n') + '\n', encoding: 'utf8' });
ok(j.status === 0, 'java reference failed: ' + (j.stderr || '').slice(0, 300));
const ref = (j.stdout || '').trim().split('\n').map((l) => l.split(' ').map(Number));
const cands = (mut) => { let bad = 0; rows.forEach((r, i) => { const o = [0, 0, 0, 0]; r.pl.candidateOfRegion(1337, r.rx + (mut ? 1 : 0), r.rz, o); if (o[0] !== ref[i][0] || o[1] !== ref[i][1]) bad++; }); return bad; };
ok(ref.length === rows.length, `reference rows ${ref.length}/${rows.length}`);
const bad0 = cands(false);
ok(bad0 === 0, `${bad0} of ${rows.length} candidates differ from java.util.Random's`);
if (cands(true) > 0) breaks++; else fails.push('anti-vacuity: a shifted region was not caught');

const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-land-1.18.2.json', import.meta.url), 'utf8'));
let withStart = 0, noStart = 0, borderline = 0;
function against(rs) {
  let bad = 0; withStart = 0; noStart = 0; borderline = 0; const why = [];
  for (const r of rs) {
    const set = ST.sets.find((x) => String(x.name).replace(/^minecraft:/, '') === r.set);
    const own = r.starts.filter((x) => x.id === (r.set === 'desert_pyramids' ? 'desert_pyramid' : 'jungle_pyramid'));
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    if (own.length !== eng.length) {
      // DECLARED (docs/decisions/14022-scattered-piece-gate.md): the gate is vanilla's (lowest of the 4 corner NOISE heights >= 63); what
      // differs is Column.height against vanilla's noise heights, a terrain-approximation question. A mismatch is tolerated only when the
      // engine's own lowest corner is within 3 blocks of sea level, i.e. when the terrain approximation can flip the gate.
      const W = r.set === 'desert_pyramids' ? 21 : 12, D = r.set === 'desert_pyramids' ? 21 : 15, X = r.cx * 16, Z = r.cz * 16, CH = M.Column.height;
      const lo = Math.min(CH(X, Z), CH(X, Z + D), CH(X + W, Z), CH(X + W, Z + D));
      if (Math.abs(lo - 63) <= 3) { borderline++; continue; }
      bad++; why.push(`${r.set} ${r.cx},${r.cz}: vanilla ${own.length} engine ${eng.length}`); continue; }
    if (!own.length) { noStart++; continue; }
    withStart++;
    const v = own[0], e = eng[0];
    // the engine's beard/shave pieces are terrain work; the structure's own box is its one 'blocks' piece
    const body = e.pieces.filter((p) => p.kind === 'blocks');
    if (v.id !== e.def.name || v.pieces.length !== body.length) { bad++; why.push(`${r.set} ${r.cx},${r.cz}: id/pieces`); continue; }
    const bb = v.pieces[0].bb, q = body[0];
    // x/z box exact (it starts at the chunk corner, and its extent turns with the orientation); Y is the engine's own surface survey
    if (bb[0] !== q.x0 || bb[2] !== q.z0 || bb[3] !== q.x1 || bb[5] !== q.z1) { bad++; why.push(`${r.set} ${r.cx},${r.cz}: box ${[q.x0, q.z0, q.x1, q.z1]} vs ${[bb[0], bb[2], bb[3], bb[5]]}`); }
  }
  against.why = why; return bad;
}
const base = against(GOLD.rows);
ok(base === 0, `${base} of ${GOLD.rows.length} golden candidate chunks differ from the real server: ${against.why.join('; ')}`);
ok(borderline <= 4, `${borderline} gate mismatches inside the terrain-approximation band`);
ok(withStart >= 10 && noStart >= 3, `golden coverage (${borderline} borderline gates): ${withStart} starts, ${noStart} non-starts`);
const mut = JSON.parse(JSON.stringify(GOLD.rows));
const m1 = mut.find((r) => r.starts.length); m1.starts = [];
const m2 = mut.filter((r) => r.starts.length)[1]; m2.starts[0].pieces[0].bb[3] += 1;
if (against(mut) >= 2) breaks++; else fails.push('anti-vacuity: a dropped start / widened box was not caught');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${rows.length} candidates vs java.util.Random, ${GOLD.rows.length} golden chunks)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
