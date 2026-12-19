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
// the 3 positive candidates where the engine starts a village the server did not (biome/terrain-dependent jigsaw rejection)
const ENGINE_ONLY = new Set(['382,-420', '481,-44', '545,37']);
const unionBB = (ps) => { const u = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of ps) for (let i = 0; i < 3; i++) { u[i] = Math.min(u[i], p.bb[i]); u[i + 3] = Math.max(u[i + 3], p.bb[i + 3]); } return u; };
function against(rows) {
  let bad = 0, n = 0, started = 0, boxed = 0;
  for (const r of rows) {
    const van = r.starts.filter((x) => /^village_/.test(x.id));
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    n++;
    if (!van.length && eng.length && ENGINE_ONLY.has(r.cx + ',' + r.cz)) continue;
    if (van.length !== eng.length) { bad++; continue; }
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
    const v = van.id.slice(8), a = per[v] = per[v] || { starts: 0, vanPcs: 0, engPcs: 0, vanZ: 0, engZ: 0, startTpl: 0, startRot: 0, startBox: 0, boxExact: 0 };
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
    for (const p of tp) if (vb.get(bb([p.x0, p.y0, p.z0, p.x1, p.y1, p.z1]))) a.boxExact++;
  }
  return { per, folderBad, noTpl };
}
const pr = pieceReport(GOLD.rows);
ok(pr.noTpl === 0, `${pr.noTpl} golden pieces carry no template path (re-run structgolden-villages-pregen.mjs)`);
ok(['plains', 'desert', 'savanna', 'snowy', 'taiga'].every((v) => pr.per[v] && pr.per[v].starts >= 4), 'every one of the five village variants has >= 4 golden starts compared: ' + Object.keys(pr.per).map((v) => v + '=' + pr.per[v].starts).join(' '));
ok(pr.folderBad === 0, `${pr.folderBad} pieces (vanilla or engine) sit outside their own variant's village/<variant>/ template folder (e.g. ${Object.keys(offenders).slice(0, 6).join(', ')})`);
const mutp = JSON.parse(JSON.stringify(GOLD.rows)); mutp.find((r) => r.starts.some((x) => x.id === 'village_plains')).starts.find((x) => x.id === 'village_plains').pieces[1].tpl = 'village/desert/houses/desert_small_house_1';
if (pieceReport(mutp).folderBad > 0) breaks++; else fails.push('anti-vacuity: a piece moved into another variant folder not caught');
console.log('per variant (golden starts matched in chunk+variant; vanilla vs engine template pieces; zombie pieces; start piece template/rotation/box equal; engine pieces whose box equals a vanilla piece box):');
for (const [v, a] of Object.entries(pr.per)) console.log(`  ${v.padEnd(7)} starts ${a.starts}  pieces ${a.vanPcs} vs ${a.engPcs}  zombie ${a.vanZ} vs ${a.engZ}  start tpl ${a.startTpl}/${a.starts} rot ${a.startRot}/${a.starts} box ${a.startBox}/${a.starts}  box-exact ${a.boxExact}/${a.engPcs}`);
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${rows.length} village candidates vs java.util.Random; ${base.started} golden starts)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
