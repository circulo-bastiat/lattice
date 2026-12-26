#!/usr/bin/env node
// structgolden-huts.mjs — #14023: igloo + swamp hut start chunks and piece boxes vs the REAL 1.18.2 server (seed 1337).
// Part 1: the candidate chunk of both sets equals java.util.Random's (the JDK runs the reference). Before #14023 these two sets drew
// with the engine's own D-124 sequence and not one start chunk matched the server (found: the server's igloo/hut sat 2-6 chunks away).
// Part 2: tools/golden/structgolden-huts-1.18.2.json (tools/structgolden-huts-pregen.mjs): per candidate, a start exists exactly where the
// server's did; every vanilla piece's x/z box, in draw order, and its height extent equal the engine's template/blocks pieces
// (IglooGenerator: bottom, middles, top; SwampHutGenerator: one 7x7x9 box at the chunk corner). Declared deviations: docs/decisions/14023-igloo-hut-starts.md
// (Y = engine terrain; the swamp hut keeps D-243's spread veto, so 2 of 16 server huts are not started).
import { loadEngine } from './loadsrc.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const M = loadEngine({ dom: false });
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
const ST = M.Structures, NAMES = ['igloos', 'swamp_huts'];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgh-'));
fs.writeFileSync(path.join(dir, 'R.java'), `import java.util.*;public class R{public static void main(String[] a){Scanner s=new Scanner(System.in);while(s.hasNext()){long rx=s.nextLong(),rz=s.nextLong(),salt=s.nextLong();
Random r=new Random(rx*341873128712L+rz*132897987541L+1337L+salt);int d=24;int x=r.nextInt(d),z=r.nextInt(d);System.out.println((rx*32+x)+" "+(rz*32+z));}}}`);
const rows = []; for (const nm of NAMES) { const set = ST.sets.find((s) => String(s.name) === nm); for (let rz = -10; rz <= 10; rz++) for (let rx = -10; rx <= 10; rx++) rows.push({ set, rx, rz }); }
const j = spawnSync('java', [path.join(dir, 'R.java')], { input: rows.map((r) => [r.rx, r.rz, r.set.placement.salt].join(' ')).join('\n') + '\n', encoding: 'utf8' });
ok(j.status === 0, 'java reference failed: ' + (j.stderr || '').slice(0, 300));
const ref = (j.stdout || '').trim().split('\n').map((l) => l.split(' ').map(Number));
ok(ref.length === rows.length, `java rows ${ref.length}/${rows.length}`);
const cand = (mut) => rows.reduce((b, r, i) => { const o = [0, 0, 0, 0]; r.set.placement.candidateOfRegion(1337, r.rx + (mut ? 1 : 0), r.rz, o); return b + (ref[i] && (o[0] !== ref[i][0] || o[1] !== ref[i][1]) ? 1 : 0); }, 0);
ok(cand(false) === 0, `${cand(false)} of ${rows.length} igloo/swamp-hut candidates differ from java.util.Random's`);
if (cand(true) > 0) breaks++; else fails.push('anti-vacuity: shifted region not caught');

const GOLD = JSON.parse(fs.readFileSync(new URL('./golden/structgolden-huts-1.18.2.json', import.meta.url), 'utf8'));
const OWN = { igloos: /^igloo$/, swamp_huts: /^swamp_hut$/ };
function against(rows) {
  let bad = 0, started = 0, pieces = 0, missed = 0, wrongStart = 0;
  for (const r of rows) {
    const set = ST.sets.find((s) => String(s.name) === r.set);
    const van = r.starts.filter((x) => OWN[r.set].test(x.id));
    const eng = ST.startsOfRegion(set.index, r.rx, r.rz).filter((x) => x.cx === r.cx && x.cz === r.cz);
    if (van.length !== eng.length) { if (van.length && !eng.length && r.set === 'swamp_huts') missed++; else wrongStart++; bad++; continue; }
    if (!van.length) continue;
    started++;
    const ep = eng[0].pieces.filter((p) => p.kind === 'template' || p.kind === 'blocks'), vp = van[0].pieces;
    if (eng[0].def.name !== van[0].id.replace('swamp_hut', 'swamp_hut') || ep.length !== vp.length) { bad++; continue; }
    const same = vp.every((p, i) => { const q = ep[i]; pieces++; return q.x0 === p.bb[0] && q.z0 === p.bb[2] && q.x1 === p.bb[3] && q.z1 === p.bb[5] && q.y1 - q.y0 === p.bb[4] - p.bb[1]; });
    if (!same) bad++;
  }
  return { bad, started, pieces, missed, wrongStart };
}
const base = against(GOLD.rows);
ok(base.wrongStart === 0, `${base.wrongStart} golden candidates differ in start / id / piece count (engine started where the server did not, or the reverse)`);
ok(base.bad - base.missed === 0, `${base.bad - base.missed} golden starts differ in piece x/z box or height extent`);
ok(base.missed <= 2, `${base.missed} server swamp huts not started by the engine (declared D-243 spread veto allows 2)`);
ok(base.started >= 25 && base.pieces >= 60, `only ${base.started} starts / ${base.pieces} pieces compared`);
const bySet = (n) => GOLD.rows.filter((r) => r.set === n && r.starts.length).length;
ok(bySet('igloos') >= 10 && bySet('swamp_huts') >= 10 && GOLD.rows.some((r) => r.starts.some((s) => s.pieces.length >= 9)), 'golden lacks igloos with a basement shaft / enough starts per set');
// anti-vacuity: break the golden's own data
const mut = (f) => { const m = JSON.parse(JSON.stringify(GOLD.rows)); f(m); return against(m); };
const firstWith = (m, set, n) => m.find((r) => r.set === set && r.starts.length && r.starts[0].pieces.length >= (n || 1)).starts[0];
const sh = mut((m) => { firstWith(m, 'swamp_huts').pieces[0].bb[0] += 1; });
if (sh.bad > base.bad) breaks++; else fails.push('anti-vacuity: a shifted swamp hut box not caught');
const ig = mut((m) => { firstWith(m, 'igloos', 9).pieces[3].bb[5] += 1; });
if (ig.bad > base.bad) breaks++; else fails.push('anti-vacuity: a shifted igloo shaft piece not caught');
const ct = mut((m) => { firstWith(m, 'igloos', 9).pieces.pop(); });
if (ct.bad > base.bad) breaks++; else fails.push('anti-vacuity: a dropped igloo piece not caught');
const rm = mut((m) => { firstWith(m, 'igloos').id = 'igloo_x'; });
if (rm.wrongStart > base.wrongStart) breaks++; else fails.push('anti-vacuity: a renamed start not caught');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (${rows.length} candidates vs java.util.Random; ${base.started} golden starts, ${base.pieces} pieces, ${base.missed} vetoed)`);
for (const f of fails) console.log('  ✗ ' + f);
process.exit(fails.length ? 1 : 0);
