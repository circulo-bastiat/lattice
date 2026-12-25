#!/usr/bin/env node
// structgolden-villages.mjs — #13605: village start chunks vs the REAL 1.18.2 server (seed 1337).
// Part 1: the villages candidate chunk equals java.util.Random's (the JDK runs the reference). Before #13605 the engine drew
// villages with its own D-124 sequence, so not one candidate chunk matched the real server.
// Part 2: tools/golden/structgolden-villages-1.18.2.json (tools/structgolden-villages-pregen.mjs): per candidate, a start
// of the same variant exists exactly where the server's did, with box overlap. Declared deviations: docs/decisions/13605-village-starts.md.
import { loadEngine } from './loadsrc.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const M = loadEngine({ dom: false });
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures, set = ST.sets.find((s) => String(s.name) === 'villages'), pl = set.placement;
const rows = []; for (let rz = -8; rz <= 8; rz++) for (let rx = -8; rx <= 8; rx++) rows.push([rx, rz]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgv-'));
fs.writeFileSync(path.join(dir, 'R.java'), `import java.util.*;public class R{public static void main(String[] a){Scanner s=new Scanner(System.in);while(s.hasNext()){long rx=s.nextLong(),rz=s.nextLong();
Random r=new Random(rx*341873128712L+rz*132897987541L+1337L+${pl.salt}L);int d=${pl.spacing - pl.separation};int x=r.nextInt(d),z=r.nextInt(d);System.out.println((rx*${pl.spacing}+x)+" "+(rz*${pl.spacing}+z));}}}`);
const j = spawnSync('java', [path.join(dir, 'R.java')], { input: rows.map((r) => r.join(' ')).join('\n') + '\n', encoding: 'utf8' });
ok(j.status === 0, 'java reference failed: ' + (j.stderr || '').slice(0, 300));
const ref = (j.stdout || '').trim().split('\n').map((l) => l.split(' ').map(Number));
const cand = (mut) => rows.reduce((b, r, i) => { const o = [0, 0, 0, 0]; pl.candidateOfRegion(1337, r[0] + (mut ? 1 : 0), r[1], o); return b + (ref[i] && (o[0] !== ref[i][0] || o[1] !== ref[i][1]) ? 1 : 0); }, 0);
ok(ref.length === rows.length, 'java rows ' + ref.length);
ok(cand(false) === 0, `${cand(false)} of ${rows.length} village candidates differ from java.util.Random's`);
if (cand(true) > 0) breaks++; else fails.push('anti-vacuity: shifted region not caught');

const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-villages-1.18.2.json', import.meta.url), 'utf8'));
const unionBB = (ps) => { const u = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of ps) for (let i = 0; i < 3; i++) { u[i] = Math.min(u[i], p.bb[i]); u[i + 3] = Math.max(u[i + 3], p.bb[i + 3]); } return u; };
function against(rows) {
  let bad = 0, n = 0, started = 0, boxed = 0;
  for (const r of rows) {
    const van = r.starts.filter((x) => /^village_/.test(x.id));
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    n++;
    if (van.length !== eng.length) { if (process.env.DBG) console.log("DIFF", r.cx, r.cz, van.length, eng.length, van[0] && van[0].id); bad++; continue; }
    if (!van.length) continue;
    started++;
    if (van[0].id !== eng[0].def.name) { bad++; continue; }
    const u = unionBB(van[0].pieces), e = eng[0];
    if (u[0] > e.x1 || e.x0 > u[3] || u[2] > e.z1 || e.z0 > u[5]) { bad++; continue; }   // x/z boxes must overlap
    boxed++;
  }
  return { bad, n, started, boxed };
}
const base = against(GOLD.rows);
ok(base.bad === 0, `${base.bad} of ${base.n} golden village candidates differ from the real server (start / variant / box overlap)`);
ok(base.started >= 25 && base.boxed === base.started, `only ${base.started} starts / ${base.boxed} boxes compared`);
const mut = JSON.parse(JSON.stringify(GOLD.rows));
mut.find((r) => r.starts.some((x) => /^village_/.test(x.id))).starts = [];
mut.find((r) => r.starts.some((x) => x.id === 'village_taiga')).starts.find((x) => x.id === 'village_taiga').id = 'village_plains';
if (against(mut).bad >= 2) breaks++; else fails.push('anti-vacuity: a removed start / renamed variant not caught');
// ── #13605 (reviewer): PIECE level, per biome variant, zombie pieces included. The golden carries every vanilla piece's template path,
// rotation and box (pregen). The engine's `template` pieces are the vanilla pieces (its beard/shave pieces are not, and used to inflate the
// "engine piece count"). Reported per variant: start template / rotation / box equal, every-piece box equal, zombie pieces, and the folder rule.
const offenders = {};   // village/common = the shared animal/cat pieces; every non-plains variant ends its streets with village/plains/terminators (vanilla's own pools)
const own = (id, v) => { const k = id.startsWith('village/' + v + '/') || id.startsWith('village/common/') || id.startsWith('village/plains/terminators/'); if (!k) offenders[id.split('/').slice(0, 3).join('/')] = 1; return k; };   
const T = M.Templates, ROT = ['NONE', 'CLOCKWISE_90', 'CLOCKWISE_180', 'COUNTERCLOCKWISE_90'];
function pieceReport(rows) {
  const per = {}; let folderBad = 0, noTpl = 0;
  for (const r of rows) {
    const van = r.starts.find((x) => /^village_/.test(x.id)); if (!van) continue;
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz)[0]; if (!eng) continue;
    const v = van.id.slice(8), a = per[v] = per[v] || { starts: 0, vanPcs: 0, engPcs: 0, vanZ: 0, engZ: 0, startTpl: 0, startRot: 0, startBox: 0, startXZ: 0, boxExact: 0, xzk: 0, pre: 0, preMin: 1e9 };
    const tp = eng.pieces.filter((p) => p.kind === 'template'), ids = tp.map((p) => String((T.get(p.tpl) || {}).id));
    const vt = van.pieces.filter((p) => p.tpl);   // a feature element (decoration) has tpl '' - not a template piece
    a.starts++; a.vanPcs += vt.length; a.engPcs += tp.length;
    for (const p of van.pieces) { if (p.tpl === null || p.tpl === undefined) noTpl++; }
    for (const p of vt) { if (!own(p.tpl, v)) folderBad++; if (/\/zombie\//.test(p.tpl)) a.vanZ++; }
    for (const id of ids) { if (!own(id, v)) folderBad++; if (/\/zombie\//.test(id)) a.engZ++; }
    if (van.pieces[0].tpl === ids[0]) a.startTpl++;
    if (van.pieces[0].rot === ROT[tp[0].rot]) a.startRot++;
    const bb = (b) => b.join(','), vb = new Map(); for (const p of vt) vb.set(bb(p.bb), (vb.get(bb(p.bb)) || 0) + 1);
    if (bb(van.pieces[0].bb) === bb([tp[0].x0, tp[0].y0, tp[0].z0, tp[0].x1, tp[0].y1, tp[0].z1])) a.startBox++;
    { const vb0 = van.pieces[0].bb; if (vb0[0] === tp[0].x0 && vb0[2] === tp[0].z0 && vb0[3] === tp[0].x1 && vb0[5] === tp[0].z1) a.startXZ++; }
    { const vm = new Set(vt.map((p) => p.tpl + p.rot + [p.bb[0], p.bb[2], p.bb[3], p.bb[5]])); for (const p of tp) if (vm.has(String((T.get(p.tpl) || {}).id) + ROT[p.rot] + [p.x0, p.z0, p.x1, p.z1])) a.xzk++; }   // #13941 step 3: template + rotation + x/z footprint equal a vanilla piece (y is the engine's own terrain)
    for (const p of tp) if (vb.get(bb([p.x0, p.y0, p.z0, p.x1, p.y1, p.z1]))) a.boxExact++;
    { let n = 0; while (n < tp.length && n < vt.length && String((T.get(tp[n].tpl) || {}).id) === vt[n].tpl && ROT[tp[n].rot] === vt[n].rot && tp[n].x0 === vt[n].bb[0] && tp[n].z0 === vt[n].bb[2] && tp[n].x1 === vt[n].bb[3] && tp[n].z1 === vt[n].bb[5]) n++; a.pre += n; a.preMin = Math.min(a.preMin, n); }   // #13941: the ORDERED prefix of the piece list equals vanilla's (draw order), up to the first terrain-height-dependent decision
  }
  return { per, folderBad, noTpl };
}
const pr = pieceReport(GOLD.rows);
ok(pr.noTpl === 0, `${pr.noTpl} golden pieces carry no template path (re-run structgolden-villages-pregen.mjs)`);
ok(['plains', 'desert', 'savanna', 'snowy', 'taiga'].every((v) => pr.per[v] && pr.per[v].starts >= 4), 'every one of the five village variants has >= 4 golden starts compared: ' + Object.keys(pr.per).map((v) => v + '=' + pr.per[v].starts).join(' '));
ok(pr.folderBad === 0, `${pr.folderBad} pieces (vanilla or engine) sit outside their own variant's village/<variant>/ template folder (e.g. ${Object.keys(offenders).slice(0, 6).join(', ')})`);
// #13943: zombie villages (the start template is village/<v>/zombie/town_centers/...): the real server started one per variant in the golden; the engine's start piece must be a zombie one exactly there
{ const zs = {}; let zbad = 0;
  const zcheck = (rows) => { zbad = 0; for (const k in zs) delete zs[k]; for (const r of rows) { const van = r.starts.find((x) => /^village_/.test(x.id)); if (!van) continue;
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz)[0]; if (!eng) continue;
    const vz = /\/zombie\//.test(van.pieces[0].tpl), ez = /\/zombie\//.test(String((T.get(eng.pieces.filter((p) => p.kind === 'template')[0].tpl) || {}).id));
    if (vz) zs[van.id] = (zs[van.id] || 0) + 1; if (vz !== ez) zbad++; } return zbad; };
  const b0 = zcheck(GOLD.rows);
  ok(b0 === 0 && ['desert', 'plains', 'taiga', 'savanna', 'snowy'].every((v) => zs['village_' + v] >= 3), `zombie start pool differs from the server in ${b0} starts / zombie starts per variant ${JSON.stringify(zs)} (need >= 3 each)`);
  const mz = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of mz) for (const x of r.starts) if (/^village_/.test(x.id)) x.pieces[0].tpl = x.pieces[0].tpl.replace('/zombie/', '/');
  if (zcheck(mz) > 0) breaks++; else fails.push('anti-vacuity: zombie start flag stripped from golden not caught'); }
// #13941 ratchet: start template, rotation and x/z footprint equal the server's in every golden start (setLargeFeatureSeed, rotation first)
const tot = Object.values(pr.per).reduce((t, a) => ({ s: t.s + a.starts, t: t.t + a.startTpl, r: t.r + a.startRot, x: t.x + a.startXZ }), { s: 0, t: 0, r: 0, x: 0 });
ok(tot.t === tot.s && tot.r === tot.s, `start template ${tot.t}/${tot.s} / rotation ${tot.r}/${tot.s} differ from the server`);
ok(tot.x === tot.s, `start piece x/z box equals the server's in only ${tot.x}/${tot.s} starts`);
// #13941 step 3 ratchet: vanilla's draw order (setLargeFeatureSeed, rotation first, per-connector shuffles, FIFO queue) reproduces 664 (after #13943 sea-level clamp of the WORLD_SURFACE_WG projection, was 608 after: feature elements such as decor trees match a connector, they never did) of the golden pieces
// (template + rotation + x/z footprint) at the engine's own terrain heights; it was 0 under the old weighted-draw matcher. A floor, raised as terrain parity improves.
const xzkTot = Object.values(pr.per).reduce((t, a) => t + a.xzk, 0);
ok(xzkTot >= 640, `only ${xzkTot} engine village pieces equal a vanilla piece in template+rotation+x/z (floor 640)`);
// #13941 ordered prefix: vanilla's creation order (FIFO queue, per-connector shuffles) holds for the first pieces of EVERY village (min 1 since #13943 added the zombie starts, one plains start has a 1-piece prefix), until the first decision that
// depends on terrain height (the engine's own terrain differs from vanilla's by 1-2 blocks, which changes a collision or a ground-matched y). Floors, raised with terrain parity.
const preTot = Object.values(pr.per).reduce((t, a) => t + a.pre, 0), preMin = Math.min(...Object.values(pr.per).map((a) => a.preMin));
ok(preTot >= 590 && preMin >= 1, `ordered creation-order prefix equals vanilla's in only ${preTot} pieces (min ${preMin} per village; floor 590 / 1)`);
{ const mo = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of mo) for (const st of r.starts) { const t = st.pieces.filter((p) => p.tpl); if (t.length > 3) { const a = t[2].tpl; t[2].tpl = t[3].tpl; t[3].tpl = a; } }
  if (Object.values(pieceReport(mo).per).reduce((t, a) => t + a.pre, 0) < 590) breaks++; else fails.push('anti-vacuity: swapped piece order not caught by the ordered-prefix floor'); }
{ const mx = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of mx) for (const st of r.starts) for (const p of st.pieces.slice(1)) p.rot = 'CLOCKWISE_180x';
  if (Object.values(pieceReport(mx).per).reduce((t, a) => t + a.xzk, 0) < 640) breaks++; else fails.push('anti-vacuity: scrambled golden rotations not caught by the tpl+rot+xz floor'); }
// #13943 start-y parity: the start piece's y is WORLD_SURFACE_WG at its centre; the engine's equals its own Column.height there (no jigsaw offset),
// so every remaining dy vs the server is the cheap worldgen terrain (declared deviation), scattered -12..+27, not a systematic bias. Floors ratchet with terrain parity.
function startY(rows) { let n = 0, d0 = 0, d2 = 0, colBad = 0, sum = 0;
  for (const r of rows) { const van = r.starts.find((x) => /^village_/.test(x.id)); if (!van) continue;
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz)[0]; if (!eng) continue;
    const tp = eng.pieces.filter((p) => p.kind === 'template')[0], vb = van.pieces[0].bb, dy = tp.y0 - vb[1];
    n++; sum += dy; if (dy === 0) d0++; if (Math.abs(dy) <= 2) d2++;
    if (Math.abs(tp.y0 - M.Column.height((vb[0] + vb[3]) >> 1, (vb[2] + vb[5]) >> 1)) > 1) colBad++; }
  return { n, d0, d2, colBad, mean: sum / Math.max(1, n) }; }
const sy = startY(GOLD.rows);
ok(sy.colBad === 0, `${sy.colBad} engine village start pieces sit more than 1 block off Column.height at their centre`);
ok(sy.d0 >= 5 && sy.d2 >= 22 && Math.abs(sy.mean) < 2, `start y vs server: exact ${sy.d0}/${sy.n} (floor 5), within 2 blocks ${sy.d2}/${sy.n} (floor 22), mean dy ${sy.mean.toFixed(2)} (|mean| < 2: no systematic bias)`);
{ const my = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of my) for (const st of r.starts) for (const p of st.pieces) { p.bb[1] += 9; p.bb[4] += 9; }
  const b = startY(my); if (b.d0 < 5 && b.d2 < 22 && Math.abs(b.mean) >= 2) breaks++; else fails.push('anti-vacuity: golden y shifted by 9 not caught by the start-y floors'); }
// #13943 zombie piece volume: per variant the engine's zombie piece count stays within 0.6..1.45 of the server's (observed 0.70..1.36); exact counts wait for terrain parity.
const zr = (rep) => Object.values(rep.per).every((a) => a.vanZ > 0 && a.engZ / a.vanZ >= 0.6 && a.engZ / a.vanZ <= 1.45);
ok(zr(pr), `zombie piece counts per variant off the server's: ${JSON.stringify(Object.fromEntries(Object.entries(pr.per).map(([v, a]) => [v, a.engZ + '/' + a.vanZ])))}`);
{ const mz2 = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of mz2) for (const st of r.starts) for (const p of st.pieces) if (p.tpl) p.tpl = p.tpl.replace('/zombie/', '/');
  if (!zr(pieceReport(mz2))) breaks++; else fails.push('anti-vacuity: zombie pieces stripped from golden not caught by the zombie volume ratio'); }
// #13943 zombie SHARE (zombie pieces / all template pieces), independent of village size and so of terrain: per variant the engine's share stays within 0.04 of the server's (observed <= 0.021) - this is the zombie pool selection itself.
const zsh = (rep) => Object.entries(rep.per).map(([v, a]) => [v, a.vanZ / a.vanPcs, a.engZ / a.engPcs]);
const zsOk = (rep) => zsh(rep).every(([, vs, es]) => Math.abs(vs - es) <= 0.04);
ok(zsOk(pr), `zombie share of pieces differs from the server's by > 0.04: ${JSON.stringify(zsh(pr).map(([v, x, y]) => v + ' ' + x.toFixed(3) + '/' + y.toFixed(3)))}`);
{ const mz3 = JSON.parse(JSON.stringify(GOLD.rows)); for (const r of mz3) for (const st of r.starts) for (const p of st.pieces) if (p.tpl) p.tpl = p.tpl.replace('/zombie/', '/');
  if (!zsOk(pieceReport(mz3))) breaks++; else fails.push('anti-vacuity: zombie pieces stripped from golden not caught by the zombie share'); }
const mutp = JSON.parse(JSON.stringify(GOLD.rows)); mutp.find((r) => r.starts.some((x) => x.id === 'village_plains')).starts.find((x) => x.id === 'village_plains').pieces[1].tpl = 'village/desert/houses/desert_small_house_1';
if (pieceReport(mutp).folderBad > 0) breaks++; else fails.push('anti-vacuity: a piece moved into another variant folder not caught');
console.log('per variant (golden starts matched in chunk+variant; vanilla vs engine template pieces; zombie pieces; start piece template/rotation/box equal; engine pieces whose box equals a vanilla piece box):');
for (const [v, a] of Object.entries(pr.per)) console.log(`  ${v.padEnd(7)} starts ${a.starts}  pieces ${a.vanPcs} vs ${a.engPcs}  zombie ${a.vanZ} vs ${a.engZ}  start tpl ${a.startTpl}/${a.starts} rot ${a.startRot}/${a.starts} box ${a.startBox}/${a.starts} xz ${a.startXZ}/${a.starts}  box-exact ${a.boxExact}/${a.engPcs}  tpl+rot+xz-exact ${a.xzk}/${a.engPcs}  ordered-prefix ${a.pre} (min ${a.preMin})`);
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${rows.length} village candidates vs java.util.Random; ${base.started} golden starts)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
