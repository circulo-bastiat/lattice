#!/usr/bin/env node
// structgolden-pillager.mjs — #14024: pillager outposts and woodland mansions against the REAL 1.18.2 server (tools/structgolden-pillager-pregen.mjs
// wrote tools/golden/structgolden-pillager-1.18.2.json from the chunks' structures.starts, seed 1337). Part 1: the candidate chunk is vanilla's
// RandomSpreadStructurePlacement draw (linear for outposts, TRIANGULAR for mansions), checked against the JDK's own java.util.Random (the engine had kept
// D-124's legacy draw for both sets, so every candidate was in the wrong chunk). Part 2: per golden candidate chunk the engine starts (or not) exactly where the
// server did, with the same id. Outposts also: vanilla's own gate (PillagerOutpostFeature.canGenerate: nextInt(5)==0 and no village candidate within 10 chunks).
// The mansion's box is the engine's rectangular reimplementation (partial, 04w), so only its start chunk and id are compared; an outpost's x/z box must overlap the golden union box.
import { loadEngine } from './loadsrc.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const SEED = 1337n, SETS = ['pillager_outposts', 'woodland_mansions'], IDS = { pillager_outposts: 'pillager_outpost', woodland_mansions: 'mansion' };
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
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgp-'));
fs.writeFileSync(path.join(dir, 'R.java'), `import java.util.*;public class R{public static void main(String[] a){Scanner s=new Scanner(System.in);while(s.hasNext()){long rx=s.nextLong(),rz=s.nextLong(),salt=s.nextLong(),sp=s.nextLong(),se=s.nextLong(),tri=s.nextLong();
Random r=new Random(rx*341873128712L+rz*132897987541L+${SEED}L+salt);int d=(int)(sp-se);int x,z;if(tri==1){x=(r.nextInt(d)+r.nextInt(d))/2;z=(r.nextInt(d)+r.nextInt(d))/2;}else{x=r.nextInt(d);z=r.nextInt(d);}System.out.println((rx*sp+x)+" "+(rz*sp+z));}}}`);
const j = spawnSync('java', [path.join(dir, 'R.java')], { input: rows.map((r) => [r.rx, r.rz, r.pl.salt, r.pl.spacing, r.pl.separation, r.pl.spreadType === 'triangular' ? 1 : 0].join(' ')).join('\n') + '\n', encoding: 'utf8' });
ok(j.status === 0, 'java reference failed: ' + (j.stderr || '').slice(0, 300));
const ref = (j.stdout || '').trim().split('\n').map((l) => l.split(' ').map(Number));
const cands = (mut) => { let bad = 0; rows.forEach((r, i) => { const o = [0, 0, 0, 0]; r.pl.candidateOfRegion(1337, r.rx + (mut ? 1 : 0), r.rz, o); if (o[0] !== ref[i][0] || o[1] !== ref[i][1]) bad++; }); return bad; };
ok(ref.length === rows.length, `reference rows ${ref.length}/${rows.length}`);
const bad0 = cands(false);
ok(bad0 === 0, `${bad0} of ${rows.length} candidates differ from java.util.Random's`);
if (cands(true) > 0) breaks++; else fails.push('anti-vacuity: a shifted region was not caught');

const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-pillager-1.18.2.json', import.meta.url), 'utf8'));
let withStart = {}, noStart = {};
const unionBB = (ps) => { const u = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of ps) for (let i = 0; i < 3; i++) { u[i] = Math.min(u[i], p.bb[i]); u[i + 3] = Math.max(u[i + 3], p.bb[i + 3]); } return u; };
function against(rs) {
  let bad = 0; withStart = {}; noStart = {}; const why = [];
  for (const r of rs) {
    const set = ST.sets.find((x) => String(x.name).replace(/^minecraft:/, '') === r.set), id = IDS[r.set];
    const own = r.starts.filter((x) => x.id === id);
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    if (own.length !== eng.length) { bad++; why.push(`${r.set} ${r.cx},${r.cz}: vanilla ${own.length} engine ${eng.length}`); continue; }
    if (!own.length) { noStart[r.set] = (noStart[r.set] || 0) + 1; continue; }
    withStart[r.set] = (withStart[r.set] || 0) + 1;
    if (eng[0].def.name !== id) { bad++; why.push(`${r.set} ${r.cx},${r.cz}: id ${eng[0].def.name}`); continue; }
    if (r.set === 'pillager_outposts') { const u = unionBB(own[0].pieces), e = eng[0];
      if (u[0] > e.x1 || e.x0 > u[3] || u[2] > e.z1 || e.z0 > u[5]) { bad++; why.push(`${r.set} ${r.cx},${r.cz}: boxes do not overlap`); } }
  }
  against.why = why; return bad;
}
const base = against(GOLD.rows); const baseWhy = against.why.slice();
ok(base <= 3, `${base} (declared tolerance 3: docs/decisions/14024-outpost-mansion-starts.md) of ${GOLD.rows.length} golden candidate chunks differ from the real server: ${against.why.join('; ')}`);
ok((withStart.pillager_outposts || 0) >= 1 && (noStart.pillager_outposts || 0) >= 5 && (noStart.woodland_mansions || 0) >= 2, `golden coverage: starts ${JSON.stringify(withStart)}, non-starts ${JSON.stringify(noStart)}`);
const mut = JSON.parse(JSON.stringify(GOLD.rows));
const m1 = mut.find((r) => r.starts.some((x) => x.id === 'pillager_outpost')); if (m1) m1.starts = [];
const m2 = mut.find((r) => r.set === 'woodland_mansions' && !r.starts.length && !baseWhy.some((w) => w.includes(' ' + r.cx + ',' + r.cz + ':'))); if (m2) m2.starts = [{ id: 'mansion', cx: m2.cx, cz: m2.cz, pieces: [{ id: 'x', bb: [0, 0, 0, 1, 1, 1] }] }];
if (against(mut) > base) breaks++; else fails.push('anti-vacuity: a dropped / invented start was not caught');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${rows.length} candidates vs java.util.Random, ${GOLD.rows.length} golden chunks; starts ${JSON.stringify(withStart)})`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
