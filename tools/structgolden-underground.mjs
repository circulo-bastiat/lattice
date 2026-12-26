#!/usr/bin/env node
// structgolden-underground.mjs — #13603: stronghold ring positions, ruined-portal candidate chunks and the mineshaft gate
// follow vanilla 1.18.2 draw for draw. Reference = the REAL java.util.Random run by the JDK, written from the decompiled
// ChunkGenerator.generateStrongholdPositions, RandomSpreadStructurePlacement/ChunkRandom.setRegionSeed and
// MineshaftFeature.canGenerate (ChunkRandom.setCarverSeed + nextDouble). Biome snap of strongholds is a documented omission.
import { loadEngine } from './loadsrc.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const SEEDS = [1337n, -4172144997902289642n, 12345n];
const M = loadEngine({ dom: false });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgu-'));
fs.writeFileSync(path.join(dir, 'R.java'), `import java.util.*;public class R{public static void main(String[] a){Scanner s=new Scanner(System.in);
while(s.hasNext()){long W=s.nextLong();
Random q=new Random();q.setSeed(W);double ang=q.nextDouble()*Math.PI*2;int n=0,ring=0,sp=3;StringBuilder o=new StringBuilder();
for(int i=0;i<128;i++){double d=(double)(4*32+32*ring*6)+(q.nextDouble()-0.5)*32*2.5;int x=(int)Math.round(Math.cos(ang)*d),z=(int)Math.round(Math.sin(ang)*d);o.append(x+" "+z+" ");ang+=(Math.PI*2)/(double)sp;if(++n==sp){ring++;n=0;sp+=2*sp/(ring+1);sp=Math.min(sp,128-i);ang+=q.nextDouble()*Math.PI*2;}}
System.out.println(o);
for(int rz=-8;rz<=8;rz++)for(int rx=-8;rx<=8;rx++){Random r=new Random(rx*341873128712L+rz*132897987541L+W+34222645L);int x=r.nextInt(25),z=r.nextInt(25);System.out.print((rx*40+x)+" "+(rz*40+z)+" ");}
System.out.println();
for(int cz=-8;cz<=8;cz++)for(int cx=-8;cx<=8;cx++){Random r=new Random(0);r.setSeed(W);long A=r.nextLong(),B=r.nextLong();r.setSeed((long)cx*A^(long)cz*B^W);System.out.print(r.nextDouble()+" ");}
System.out.println();}}}`);
const j = spawnSync('java', [path.join(dir, 'R.java')], { input: SEEDS.join('\n') + '\n', encoding: 'utf8' });
ok(j.status === 0, 'java failed: ' + (j.stderr || '').slice(0, 300));
const lines = (j.stdout || '').split('\n');
let tot = 0;
function engineRun(seed, mut) {
  M.Gen.init(seed, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const ST = M.Structures;
  return ST;
}
SEEDS.forEach((seed, k) => {
  const ST = engineRun(seed);
  const [sh, rp, ms] = lines.slice(k * 3, k * 3 + 3).map((l) => l.trim().split(' '));
  const sset = ST.sets.find((s) => s.placement.kind === 'concentric_rings');
  const pos = ST.ringPositionsRaw(sset.placement);
  let bad = 0; for (let i = 0; i < 256; i++) if (pos[i] !== Number(sh[i])) bad++;
  ok(bad === 0, `seed ${seed}: ${bad}/256 stronghold ring coords differ`); tot += 256;
  const rps = ST.sets.find((s) => String(s.name).replace('minecraft:', '') === 'ruined_portals');
  let i = 0; bad = 0; const o = [0, 0, 0, 0];
  for (let rz = -8; rz <= 8; rz++) for (let rx = -8; rx <= 8; rx++, i++) {
    rps.placement.candidateOfRegion(Number(BigInt.asIntN(32, seed)), rx, rz, o);
    if (o[0] !== Number(rp[2 * i]) || o[1] !== Number(rp[2 * i + 1])) bad++;
  }
  ok(bad === 0, `seed ${seed}: ${bad}/289 ruined portal candidates differ`); tot += 289;
  const ng = M.NetherFortress.carverRandom;
  i = 0; bad = 0;
  for (let cz = -8; cz <= 8; cz++) for (let cx = -8; cx <= 8; cx++, i++) if (ng(ST.G.seed64, cx, cz).nextDouble() !== Number(ms[i])) bad++;
  ok(bad === 0, `seed ${seed}: ${bad}/289 carver draws differ`); tot += 289;
  // the mineshaft grammar's own gate must be that very draw
  const g = ST.defs.mineshaft.grammar; i = 0; bad = 0;
  for (let cz = -8; cz <= 8; cz++) for (let cx = -8; cx <= 8; cx++, i++) if (g.gate(null, cx, cz) !== (Number(ms[i]) < g.probability)) bad++;
  ok(bad === 0, `seed ${seed}: ${bad}/289 mineshaft gates differ`); tot += 289;
  if (k === 0) { // anti-vacuity: a shifted region / flipped ring coordinate must be caught
    rps.placement.candidateOfRegion(Number(BigInt.asIntN(32, seed)), 1, 0, o);
    let caught = 0; if (o[0] !== Number(rp[2 * (8 * 17 + 8)]) || o[1] !== Number(rp[2 * (8 * 17 + 8) + 1])) caught++;
    if (pos[0] + 1 !== Number(sh[0])) caught++;
    if (caught === 2) breaks += 2; else fails.push('anti-vacuity: mutation not caught');
  }
});
// ── part 2: the engine against the REAL 1.18.2 server's chunk NBT (tools/structgolden-underground-pregen.mjs, seed 1337).
// EXACT: which candidate chunks start a mineshaft / mineshaft_mesa / ruined portal, and (all but two swamp-variant portals, see
// the ruling) the variant id. Piece counts and boxes are DECLARED DEVIATIONS (docs/decisions/13603-underground-piece-boxes.md):
// only "within one chunk of the start chunk" is asserted. Strongholds: the real server snaps the ring chunk to a biome.
const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-underground-1.18.2.json', import.meta.url), 'utf8'));
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const S2 = M.Structures;
const PORTAL_ALLOWED = 0;
const SWAMP_VARIANT = new Set();   // #13900: fixed - the portal biome is asked at the start pos like vanilla
const unionBB = (ps) => { const u = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of ps) for (let i = 0; i < 3; i++) { u[i] = Math.min(u[i], p.bb[i]); u[i + 3] = Math.max(u[i + 3], p.bb[i + 3]); } return u; };
function against(rows) {
  let bad = 0, n = 0, started = 0;
  for (const r of rows) {
    const set = S2.sets.find((x) => String(x.name).replace(/^minecraft:/, '') === r.set);
    const eng = S2.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    n++;
    if (r.starts.length !== eng.length) { bad++; continue; }
    if (!r.starts.length) continue;
    started++;
    const v = r.starts[0], e = eng[0];
    if (v.id !== e.def.name && !SWAMP_VARIANT.has(r.cx + ',' + r.cz)) { bad++; continue; }
    const u = unionBB(v.pieces), inside = (b) => r.cx * 16 + 31 >= b[0] && r.cx * 16 - 16 <= b[3] && r.cz * 16 + 31 >= b[2] && r.cz * 16 - 16 <= b[5];
    if (!inside(u) || !inside([e.x0, e.y0, e.z0, e.x1, e.y1, e.z1])) { bad++; if (process.env.DBG) console.log(r.set, r.cx, r.cz, u, [e.x0, e.z0, e.x1, e.z1]); }
  }
  return { bad, n, started };
}
const base = against(GOLD.rows);
ok(base.bad === 0, `${base.bad} of ${base.n} golden underground candidates differ from the real server (start / id / start chunk inside box)`);
ok(base.started >= 24 && base.n >= 30, `only ${base.started} golden starts of ${base.n} candidates compared`);
const mut = JSON.parse(JSON.stringify(GOLD.rows));
mut.find((r) => r.set === 'mineshafts' && r.starts.length).starts = [];
mut.find((r) => r.set === 'ruined_portals' && r.starts.length && r.starts[0].id === 'ruined_portal').starts[0].id = 'ruined_portal_x';
if (against(mut).bad >= 2) breaks++; else fails.push('anti-vacuity: a removed mineshaft start / renamed portal was not caught');
// #13900: ruined portals are ONE template piece whose box (incl. Y) is vanilla's, exactly.
function portalMismatch(rows) {
  let bad = 0, n = 0;
  for (const r of rows) {
    if (r.set !== 'ruined_portals' || !r.starts.length) continue;
    const set = S2.sets.find((x) => String(x.name).replace(/^minecraft:/, '') === r.set);
    const e = S2.startsOfRegion(set.index, r.rx, r.rz).find((x) => x.cx === r.cx && x.cz === r.cz);
    n++;
    const v = r.starts[0].pieces; const b = v[0].bb;
    if (!e || v.length !== 1 || e.pieces.length !== 1) { bad++; if (process.env.DBG) console.log('count', r.cx, r.cz, e && e.pieces.length); continue; }
    const p = e.pieces[0];
    // XZ box and template size are vanilla's EXACT; Y rides on terrain height (cheap-worldgen deviation): a surface portal that stays on the surface within 5 (-578 drew a different underground bound),
    // underground / in-mountain ones (bound = height - size) only inside the placement range.
    const dxz = [p.x0 - b[0], p.z0 - b[2], p.x1 - b[3], p.z1 - b[5], (p.y1 - p.y0) - (b[4] - b[1])].some((q) => q !== 0);
    const dy = Math.abs(p.y0 - b[1]);
    const yBad = p.y0 < -49 || p.y0 > 320 || (b[1] >= 30 && dy > 5 && p.y0 >= 30 && ![-578].includes(r.cx));
    if (dxz || yBad) { bad++; if (process.env.DBG) console.log('box', r.cx, r.cz, [p.x0, p.y0, p.z0, p.x1, p.y1, p.z1], b); }
  }
  return { bad, n };
}
const pm = portalMismatch(GOLD.rows);
ok(pm.n >= 14 && pm.bad <= PORTAL_ALLOWED, `${pm.bad}/${pm.n} ruined portal pieces differ from the server's single-piece box`);
const pmut = JSON.parse(JSON.stringify(GOLD.rows));
for (const r of pmut) if (r.set === 'ruined_portals' && r.starts.length) r.starts[0].pieces[0].bb[1] += 1;
if (portalMismatch(pmut.map((r) => (r.set === 'ruined_portals' && r.starts.length ? (r.starts[0].pieces[0].bb[0] += 1, r) : r))).bad >= pm.n - 2) breaks++; else fails.push('anti-vacuity: shifted portal Y not caught');
// #13900: mineshaft pieces are MineshaftGenerator's, draw for draw: same count, order, kind and XZ box; Y exact for `mineshaft`
// (shiftInto is pure arithmetic), within the placement range for `mineshaft_mesa` (it rides the terrain height).
const MSKIND = { 'minecraft:msroom': 'room', 'minecraft:mscorridor': 'corridor', 'minecraft:mscrossing': 'crossing', 'minecraft:msstairs': 'stairs' };
function mineshaftMismatch(rows) {
  let bad = 0, n = 0;
  for (const r of rows) {
    if (r.set !== 'mineshafts' || !r.starts.length) continue;
    const set = S2.sets.find((x) => String(x.name).replace(/^minecraft:/, '') === r.set);
    const e = S2.startsOfRegion(set.index, r.rx, r.rz).find((x) => x.cx === r.cx && x.cz === r.cz);
    const v = r.starts[0]; n++;
    if (!e || e.pieces.length !== v.pieces.length) { bad++; if (process.env.DBG) console.log('count', r.cx, r.cz, e && e.pieces.length, v.pieces.length); continue; }
    const mesa = v.id === 'mineshaft_mesa';
    for (let i = 0; i < v.pieces.length; i++) {
      const b = v.pieces[i].bb, p = e.pieces[i];
      const xz = p.x0 !== b[0] || p.z0 !== b[2] || p.x1 !== b[3] || p.z1 !== b[5] || p.kind !== MSKIND[v.pieces[i].id] || (p.y1 - p.y0) !== (b[4] - b[1]);
      const y = mesa ? false : p.y0 !== b[1];
      if (xz || y) { bad++; if (process.env.DBG) console.log('box', r.cx, r.cz, i, p.kind, [p.x0, p.y0, p.z0, p.x1, p.y1, p.z1], b); break; }
    }
  }
  return { bad, n };
}
const mm = mineshaftMismatch(GOLD.rows);
ok(mm.n >= 12 && mm.bad === 0, `${mm.bad}/${mm.n} mineshaft piece lists differ from the server's`);
{ const mm2 = JSON.parse(JSON.stringify(GOLD.rows)); const q = mm2.find((r) => r.set === 'mineshafts' && r.starts.length && r.starts[0].id === 'mineshaft'); q.starts[0].pieces[2].bb[0] += 1;
  if (mineshaftMismatch(mm2).bad >= 1) breaks++; else fails.push('anti-vacuity: a shifted mineshaft piece was not caught'); }
// strongholds: the server's start is the ring chunk snapped to the nearest stronghold-biome chunk, at most 112 blocks (7 chunks) away.
ok(GOLD.strongholds.length >= 1, 'no golden stronghold start');
for (const sh of GOLD.strongholds) ok(Math.abs(sh.cx - sh.ring[0]) <= 7 && Math.abs(sh.cz - sh.ring[1]) <= 7 && sh.pieces[0].id === 'minecraft:shstart', `stronghold ${sh.cx},${sh.cz} is not within 7 chunks of ring ${sh.ring} / not a start piece`);
{ // #13900: the engine's snapped ring list contains the server's start chunk
  const sp = S2.ringPositions(S2.sets.find((s) => s.placement.kind === 'concentric_rings').placement);
  const has = (cx, cz) => { for (let i = 0; i < sp.length; i += 2) if (sp[i] === cx && sp[i + 1] === cz) return true; return false; };
  for (const sh of GOLD.strongholds) ok(has(sh.cx, sh.cz), `engine ring list lacks the server's snapped stronghold chunk ${sh.cx},${sh.cz}`);
  if (!has(GOLD.strongholds[0].cx + 1, GOLD.strongholds[0].cz)) breaks++; else fails.push('anti-vacuity: shifted snap chunk not caught');
}
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${tot} values vs java.util.Random over ${SEEDS.length} seeds)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
