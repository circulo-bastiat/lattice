#!/usr/bin/env node
// structgolden-nether.mjs — #13604: the nether/end structure sets against the REAL 1.18.2 server's chunk NBT
// (tools/structgolden-nether-pregen.mjs wrote tools/golden/structgolden-nether-1.18.2.json: forceloaded candidate chunks in the
// Nether and End of seed 1337, structures.starts read back from the saved region files).
// EXACT (asserted): the candidate chunk of every nether_complexes / nether_fossils / end_cities region equals java.util.Random's
// (ChunkRandom.setRegionSeed, run by the JDK); nether fossils: start, id, piece count and every box equal the server's;
// nether complexes: a start in every candidate chunk (the server's too), id agrees in >= 13/16.
// End cities: start/piece count/first-piece x,z equal the server's. DECLARED (docs/decisions/13604-nether-end-piece-boxes.md): fortress/bastion piece boxes, 3/16 complex ids, and the End city gate.
import { loadEngine } from './loadsrc.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-nether-1.18.2.json', import.meta.url), 'utf8'));
const SEED = GOLD.seed;
const M = loadEngine({ dom: false });
M.Gen.init(SEED, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures;
const setOf = (n) => ST.sets.find((x) => String(x.name).replace(/^minecraft:/, '') === n);
// ── 1. candidate chunk = java.util.Random's, for every golden row (all three sets)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgn-'));
fs.writeFileSync(path.join(dir, 'R.java'), `import java.util.*;public class R{public static void main(String[] a){Scanner s=new Scanner(System.in);while(s.hasNext()){long rx=s.nextLong(),rz=s.nextLong(),salt=s.nextLong(),sp=s.nextLong(),se=s.nextLong();boolean tri=s.nextInt()==1;
Random r=new Random(rx*341873128712L+rz*132897987541L+${SEED}L+salt);int d=(int)(sp-se);int x,z;if(tri){x=(r.nextInt(d)+r.nextInt(d))/2;z=(r.nextInt(d)+r.nextInt(d))/2;}else{x=r.nextInt(d);z=r.nextInt(d);}
System.out.println((rx*sp+x)+" "+(rz*sp+z));}}}`);
const inp = GOLD.rows.map((r) => { const p = setOf(r.set).placement; return [r.rx, r.rz, p.salt, p.spacing, p.separation, p.spreadType === 'triangular' ? 1 : 0].join(' '); }).join('\n') + '\n';
const j = spawnSync('java', [path.join(dir, 'R.java')], { input: inp, encoding: 'utf8' });
ok(j.status === 0, 'java reference failed: ' + (j.stderr || '').slice(0, 300));
const ref = (j.stdout || '').trim().split('\n').map((l) => l.split(' ').map(Number));
ok(ref.length === GOLD.rows.length, 'reference rows ' + ref.length);
const candBad = (mut) => GOLD.rows.reduce((b, r, i) => { const o = [0, 0, 0, 0]; setOf(r.set).placement.candidateOfRegion(SEED, r.rx + (mut ? 1 : 0), r.rz, o); return b + ((o[0] !== ref[i][0] || o[1] !== ref[i][1] || r.cx !== ref[i][0] || r.cz !== ref[i][1]) ? 1 : 0); }, 0);
ok(candBad(false) === 0, `${candBad(false)} of ${GOLD.rows.length} candidate chunks differ from java.util.Random's / the golden file's`);
if (candBad(true) > 0) breaks++; else fails.push('anti-vacuity: a shifted region was not caught');
// ── 2. against the server's NBT
const bb = (ps) => ps.reduce((u, p) => [Math.min(u[0], p.bb[0]), Math.min(u[1], p.bb[1]), Math.min(u[2], p.bb[2]), Math.max(u[3], p.bb[3]), Math.max(u[4], p.bb[4]), Math.max(u[5], p.bb[5])], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
function against(rows) {
  const t = { fossBad: 0, fossN: 0, fossStarts: 0, cxN: 0, cxNoStart: 0, cxId: 0, cxSameBox: 0, fxN: 0, fxSame: 0, bxN: 0, bxSame: 0, bxAll: 0 };
  for (const r of rows) {
    if (r.status === '' || r.status === 'minecraft:empty') continue;
    const eng = ST.startsOfRegion(setOf(r.set).index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    if (r.set === 'nether_fossils') {
      t.fossN++; if (r.starts.length) t.fossStarts++;
      if (r.starts.length !== eng.length) { t.fossBad++; continue; }
      if (!eng.length) continue;
      const v = r.starts[0], e = eng[0], u = bb(v.pieces);
      if (v.id !== e.def.name || v.pieces.length !== e.pieces.length || [e.x0, e.y0, e.z0, e.x1, e.y1, e.z1].some((x, i) => x !== u[i])) t.fossBad++;
    } else if (r.set === 'nether_complexes') {
      t.cxN++;
      if (!r.starts.length || !eng.length) { t.cxNoStart++; continue; }
      if (r.starts[0].id === eng[0].def.name) t.cxId++;
      const u = bb(r.starts[0].pieces), e = eng[0];
      const same = [e.x0, e.y0, e.z0, e.x1, e.y1, e.z1].every((x, i) => x === u[i]);
      if (same) t.cxSameBox++;
      if (r.starts[0].id === 'bastion_remnant' && eng[0].def.name === 'bastion_remnant') { t.bxN++; if (same) t.bxSame++; const sp = r.starts[0].pieces; if (sp.length === e.pieces.length && sp.every((p, i) => { const b = e.pieces[i].__box; return b && [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1].every((x, k) => x === p.bb[k]); })) t.bxAll++; }
      if (r.starts[0].id === 'fortress') { t.fxN++; if (same && r.starts[0].pieces.length === e.pieces.length) t.fxSame++; }
    }
  }
  return t;
}
const base = against(GOLD.rows);
ok(base.fossN >= 20 && base.fossStarts >= 10, `golden fossil rows ${base.fossN}/${base.fossStarts} starts`);
ok(base.fossBad === 0, `${base.fossBad} of ${base.fossN} nether fossil chunks differ from the server (start / id / count / box)`);
ok(base.cxN >= 14 && base.cxNoStart === 0, `nether complexes: ${base.cxNoStart} of ${base.cxN} candidate chunks lack a start on one side`);
ok(base.cxId >= 16, `nether complex id agrees only ${base.cxId}/${base.cxN} (#13926: 16/16 since the bastion takes vanilla's start order)`);
ok(base.fxN >= 7 && base.fxSame === base.fxN, `fortress box + piece count equal the server's in ${base.fxSame}/${base.fxN} (#13926: all)`);
ok(base.bxN >= 7 && base.bxSame === base.bxN && base.bxAll === base.bxN, `bastion: piece count + EVERY piece box equal the server's in ${base.bxAll}/${base.bxN} (#13926: an empty-pool jigsaw costs no draw)`);
ok(base.bxSame === base.bxN, `bastion union box equal the server's in ${base.bxSame}/${base.bxN} (#13926: vanilla's start order, carver rng, fixed y 33; all equal)`);
const mutated = JSON.parse(JSON.stringify(GOLD.rows));
mutated.find((r) => r.set === 'nether_fossils' && r.starts.length).starts[0].pieces[0].bb[0] += 1;
const mc = mutated.find((r) => r.set === 'nether_complexes' && r.starts.length); mc.starts = [];
mutated.find((r) => r.set === 'nether_complexes' && r.starts.length && r.starts[0].id === 'fortress' && r.starts[0].pieces.length > 100).starts[0].pieces.pop();
const mb = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of mb) if (r.set === 'nether_complexes' && r.starts.length && r.starts[0].id === 'bastion_remnant') r.starts[0].pieces[0].bb[1] -= 5;
if (against(mb).bxSame < base.bxSame) breaks++;
const mb2 = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of mb2) if (r.set === 'nether_complexes' && r.starts.length && r.starts[0].id === 'bastion_remnant') r.starts[0].pieces[5].bb[4] += 1;
if (against(mb2).bxAll < base.bxAll) breaks++; else fails.push('anti-vacuity: a moved bastion child box was not caught');
if (against(mb).bxSame < base.bxSame) {} else fails.push('anti-vacuity: a moved bastion box was not caught');
const mm = against(mutated);
if (mm.fossBad > 0 && mm.cxNoStart > 0 && mm.fxSame < base.fxSame) breaks += 3; else fails.push('anti-vacuity: a moved fossil box / dropped complex start was not caught');
// ── 2b. Nether ruined portals (#13604): the real server's start, id and piece box equal the engine's in the Nether (the engine's rng is the carver-seeded
// ChunkRandom, the box is Structure.createBox at the chunk's start pos with the mirror; the blocks are not mirrored - declared).
M.Dim.cur = 'the_nether';
function portals(rows) {
  const t = { n: 0, bad: 0 };
  for (const r of rows) {
    if (r.set !== 'ruined_portals') continue;
    t.n++;
    const eng = ST.startsOfRegion(setOf(r.set).index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    if (r.starts.length !== eng.length) { t.bad++; continue; }
    if (!eng.length) continue;
    const u = bb(r.starts[0].pieces), e = eng[0];
    if (r.starts[0].id !== e.def.name || r.starts[0].pieces.length !== e.pieces.length || [e.x0, e.y0, e.z0, e.x1, e.y1, e.z1].some((x, i) => x !== u[i])) t.bad++;
  }
  return t;
}
const pt = portals(GOLD.rows);
ok(pt.n >= 16 && pt.bad === 0, `nether ruined portals: ${pt.bad} of ${pt.n} differ from the server (start / id / box)`);
const mport = JSON.parse(JSON.stringify(GOLD.rows)); mport.find((r) => r.set === 'ruined_portals' && r.starts.length).starts[0].pieces[0].bb[2] += 1;
if (portals(mport).bad > 0) breaks++; else fails.push('anti-vacuity: a moved ruined portal box was not caught');
M.Dim.cur = 'overworld';
// ── 3. End cities: every server start is an engine start with the same piece count and the same first-piece x/z (the piece rng is
// vanilla's setCarverSeed ChunkRandom, #13604); y is within 1 (deviation #1 drops base_3d_noise, #258). The engine also starts cities the
// server rejects on the height gate (declared); the six void candidates near the origin agree exactly (no start on either side).
function endCities(rows) {
  const t = { srv: 0, hit: 0, count: 0, xz: 0, y: 0, voidN: 0, voidOk: 0, rejN: 0, rejOk: 0 };
  for (const r of rows) {
    if (r.set !== 'end_cities') continue;
    const eng = ST.startsOfRegion(setOf(r.set).index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    if (!r.starts.length) { t.rejN++; if (!eng.length) t.rejOk++; if (Math.abs(r.cx) < 30 && Math.abs(r.cz) < 30) { t.voidN++; if (!eng.length) t.voidOk++; } continue; }
    t.srv++; if (!eng.length) continue; t.hit++;
    const v = r.starts[0].pieces, e = eng[0].pieces;
    if (v.length === e.length) t.count++;
    const vb = v[0].bb, eb = [e[0].x0, e[0].y0, e[0].z0, e[0].x1, e[0].y1, e[0].z1];
    if (vb[0] === eb[0] && vb[2] === eb[2] && vb[3] === eb[3] && vb[5] === eb[5]) t.xz++;
    if (Math.abs(vb[1] - eb[1]) <= 1) t.y++;
  }
  return t;
}
const ec = endCities(GOLD.rows);
ok(ec.srv >= 7, `golden end city starts ${ec.srv}`);
ok(ec.hit === ec.srv && ec.count === ec.srv && ec.xz === ec.srv && ec.y === ec.srv, `end cities vs server: hit ${ec.hit}/${ec.srv}, piece count ${ec.count}, first-piece x/z ${ec.xz}, y±1 ${ec.y}`);
ok(ec.voidN >= 5 && ec.voidOk === ec.voidN, `void End candidates: ${ec.voidOk}/${ec.voidN} agree on no start`);
ok(ec.rejN >= 15 && ec.rejOk === ec.rejN, `End city height gate (#13926): the engine starts a city in ${ec.rejN - ec.rejOk} of ${ec.rejN} chunks the server rejected`);
const mend = JSON.parse(JSON.stringify(GOLD.rows)); const me = mend.find((r) => r.set === 'end_cities' && r.starts.length); me.starts[0].pieces.pop(); me.starts[0].pieces[0].bb[0] += 1;
const mec = endCities(mend);
if (mec.count < ec.count && mec.xz < ec.xz) breaks += 2; else fails.push('anti-vacuity: a dropped end city piece / moved box was not caught');
const mrej = JSON.parse(JSON.stringify(GOLD.rows)); mrej.find((r) => r.set === 'end_cities' && r.starts.length).starts = [];
const mrr = endCities(mrej);
if (mrr.rejOk < mrr.rejN) breaks++; else fails.push('anti-vacuity: a city the server did start, shown as rejected, was not caught');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${GOLD.rows.length} golden chunks; complexes id ${base.cxId}/${base.cxN}, exact boxes ${base.cxSameBox}/${base.cxN} declared)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
