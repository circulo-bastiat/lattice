#!/usr/bin/env node
// structgolden-ocean.mjs — #13602: the ocean structure sets (ocean_ruins, shipwrecks, ocean_monuments, buried_treasures)
// put their candidate start chunk where vanilla's RandomSpreadStructurePlacement.getStartChunk puts it:
// java.util.Random seeded rx*341873128712 + rz*132897987541 + worldSeed + salt (ChunkRandom.setRegionSeed), x then z via
// SpreadType.get. The reference is the REAL java.util.Random, run by the JDK (not a re-port); spacing/separation/salt/spread
// come from the engine's own structure_set data (checked against the jar by structcheck).
import { loadEngine } from './loadsrc.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const SEED = 1337n, SETS = ['ocean_ruins', 'shipwrecks', 'ocean_monuments', 'buried_treasures'];
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const M = loadEngine({ dom: false });
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures;
const rows = [];
for (const set of ST.sets) {
  const nm = String(set.name || set.id || '').replace(/^minecraft:/, '');
  if (!SETS.includes(nm)) continue;
  const pl = set.placement;
  for (let rz = -6; rz <= 6; rz++) for (let rx = -6; rx <= 6; rx++) rows.push({ nm, pl, rx, rz });
}
ok(new Set(rows.map((r) => r.nm)).size === 4, 'all four ocean sets found: ' + [...new Set(rows.map((r) => r.nm))]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-'));
fs.writeFileSync(path.join(dir, 'R.java'), `import java.util.*;public class R{public static void main(String[] a){Scanner s=new Scanner(System.in);while(s.hasNext()){long rx=s.nextLong(),rz=s.nextLong(),salt=s.nextLong(),sp=s.nextLong(),se=s.nextLong();boolean tri=s.nextInt()==1;
Random r=new Random(rx*341873128712L+rz*132897987541L+${SEED}L+salt);int d=(int)(sp-se);int x,z;if(tri){x=(r.nextInt(d)+r.nextInt(d))/2;z=(r.nextInt(d)+r.nextInt(d))/2;}else{x=r.nextInt(d);z=r.nextInt(d);}
System.out.println((rx*sp+x)+" "+(rz*sp+z));}}}`);
const inp = rows.map((r) => [r.rx, r.rz, r.pl.salt, r.pl.spacing, r.pl.separation, r.pl.spreadType === 'triangular' ? 1 : 0].join(' ')).join('\n') + '\n';
const j = spawnSync('java', [path.join(dir, 'R.java')], { input: inp, encoding: 'utf8' });
ok(j.status === 0, 'java reference failed: ' + (j.stderr || '').slice(0, 300));
const ref = (j.stdout || '').trim().split('\n').map((l) => l.split(' ').map(Number));
function run(mut) {
  let bad = 0;
  rows.forEach((r, i) => {
    const o = [0, 0, 0, 0]; r.pl.candidateOfRegion(1337, r.rx + (mut ? 1 : 0), r.rz, o);
    if (o[0] !== ref[i][0] || o[1] !== ref[i][1]) bad++;
  });
  return bad;
}
ok(rows.length > 100 && ref.length === rows.length, `reference rows ${ref.length}/${rows.length}`);
const bad = run(false);
ok(bad === 0, `${bad} of ${rows.length} ocean candidates differ from java.util.Random's`);
if (run(true) > 0) breaks++; else fails.push('anti-vacuity: a shifted region was not caught');

// ── #13602 part 2: the engine against the REAL 1.18.2 server's chunk NBT (tools/structgolden-pregen.mjs wrote the golden file).
// Per candidate chunk the set's own structure ids must start (or not) exactly as the server's did; monument and shipwreck piece
// counts and x/z boxes (and the monument's y0) are exact. DECLARED DEVIATIONS (ruling docs/decisions/13602-ocean-piece-boxes.md):
// the Y of a shipwreck (vanilla moves it at generate time from the heightmaps and a chunk-random nextInt(3)), the monument's top
// (the engine's turret-lantern superset, y1 67 vs 61) (ocean ruins: #13888 ported OceanRuinGenerator's draw order; piece count and every x/z box equal, only Y is declared).
const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-ocean-1.18.2.json', import.meta.url), 'utf8'));
const OWN = /^(ocean_ruin|shipwreck|monument|buried_treasure)/;
const unionBB = (ps) => { const u = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of ps) for (let i = 0; i < 3; i++) { u[i] = Math.min(u[i], p.bb[i]); u[i + 3] = Math.max(u[i + 3], p.bb[i + 3]); } return u; };
let ruinPieces = 0;
function against(rows, mut) {
  let bad = 0, n = 0, boxed = 0; ruinPieces = 0;
  for (const r of rows) {
    const set = ST.sets.find((x) => String(x.name).replace(/^minecraft:/, '') === r.set);
    const ownIds = { ocean_ruins: /^ocean_ruin/, shipwrecks: /^shipwreck/, ocean_monuments: /^monument/, buried_treasures: /^buried_treasure/ }[r.set];
    const van = r.starts.filter((x) => ownIds.test(x.id));
    const reg = r.set === 'buried_treasures' ? [r.cx, r.cz] : [r.rx, r.rz];
    const eng = ST.startsOfRegion(set.index, reg[0], reg[1]).filter((x) => x.cx === r.cx && x.cz === r.cz);
    n++;
    if (van.length !== eng.length) { bad++; continue; }
    if (!van.length) continue;
    const v = van[0], e = eng[0];
    if (v.id !== e.def.name) { bad++; continue; }
    if (v.pieces.length !== e.pieces.length) { bad++; continue; }
    if (r.set === 'ocean_ruins') {   // #13888: every piece's x/z box and height extent, in draw order (Y is ruling (1): vanilla moves it at generate time)
      const same = v.pieces.every((p, i) => { const q = e.pieces[i]; return p.bb[0] === q.x0 && p.bb[2] === q.z0 && p.bb[3] === q.x1 && p.bb[5] === q.z1 && p.bb[4] - p.bb[1] === q.y1 - q.y0; });
      ruinPieces += v.pieces.length; if (!same) bad++;
      continue;
    }
    const u = unionBB(v.pieces); boxed++;
    const eb = [e.x0, e.y0, e.z0, e.x1, e.y1, e.z1];
    if (u[0] !== eb[0] || u[2] !== eb[2] || u[3] !== eb[3] || u[5] !== eb[5] || (r.set === 'ocean_monuments' && u[1] !== eb[1])) bad++;
  }
  return { bad, n, boxed };
}
const base = against(GOLD.rows, false);
ok(base.bad === 0, `${base.bad} of ${base.n} golden candidate chunks differ from the real server (start / id / piece count / x-z box)`);
ok(ruinPieces >= 20, `only ${ruinPieces} golden ocean-ruin pieces compared`);
ok(base.boxed >= 20, `only ${base.boxed} golden starts with a box compared`);
const mutated = JSON.parse(JSON.stringify(GOLD.rows));
const mv = mutated.find((r) => r.set === 'ocean_monuments' && r.starts.some((x) => /^monument/.test(x.id)));
mv.starts.find((x) => /^monument/.test(x.id)).pieces[0].bb[0] += 1;
const mr = mutated.find((r) => r.set === 'ocean_ruins' && r.starts.some((x) => /^ocean_ruin/.test(x.id))); mr.starts[0].pieces[mr.starts[0].pieces.length - 1].bb[2] += 1;
const ms = mutated.find((r) => r.set === 'shipwrecks' && r.starts.some((x) => /^shipwreck/.test(x.id))); ms.starts.find((x) => /^shipwreck/.test(x.id)).id = 'shipwreck_x';
if (against(mutated, true).bad >= 3) breaks++; else fails.push('anti-vacuity: a shifted golden box / renamed id was not caught');
// the buried treasure gate is BuriedTreasureFeature.canGenerate: LegacyRandom(0).setRegionSeed(seed, x, z, 10387320).nextFloat() < 0.01, against the JDK
const tg = ST.defs.buried_treasure.grammar, pts = []; for (let i = 0; i < 4000; i++) pts.push([(i % 80) - 40, ((i / 80) | 0) - 25]);
fs.writeFileSync(path.join(dir, 'T.java'), `import java.util.*;public class T{public static void main(String[] a){Scanner s=new Scanner(System.in);while(s.hasNext()){long x=s.nextLong(),z=s.nextLong();Random r=new Random(x*341873128712L+z*132897987541L+${SEED}L+10387320L);System.out.println(r.nextFloat()<0.01f?1:0);}}}`);
const j2 = spawnSync('java', [path.join(dir, 'T.java')], { input: pts.map((p) => p.join(' ')).join('\n') + '\n', encoding: 'utf8' });
const tref = (j2.stdout || '').trim().split('\n').map(Number);
const tgate = (mut) => pts.reduce((b, p, i) => b + ((tg.gate(null, p[0] + (mut ? 1 : 0), p[1]) ? 1 : 0) !== tref[i] ? 1 : 0), 0);
ok(tref.length === pts.length && tref.some((x) => x === 1), 'java buried-treasure reference ran and produced starts');
ok(tgate(false) === 0, `${tgate(false)} of ${pts.length} buried-treasure gates differ from java.util.Random's`);
if (tgate(true) > 0) breaks++; else fails.push('anti-vacuity: a shifted treasure gate was not caught');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${rows.length} ocean candidates vs java.util.Random)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
