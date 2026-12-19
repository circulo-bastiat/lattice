#!/usr/bin/env node
// lightrefcheck.mjs — #13585 (row of #10620): block + sky LIGHT after scripted builds and removals, the engine's Light (src/08_lighting.js,
// its real adapter shape incl. the sided-transparency mask) against the REAL 1.18.2 server.
//
//   node tools/referee/runlight.mjs        # once per machine/store (the real server)
//   node tools/referee/lightrefcheck.mjs [--verbose]
//
// Scenes + ops: lightscen.mjs. The engine builds the scene, seeds sky columns + emitters like Gen.lightPass, settles, then applies each ops
// phase through Light.queueEdit + settle. Compared: max(block, sky) at every probe (what the server's `location_check` light reads at clear
// noon), exact. Anti-vacuity (D-30): a golden with one reading bumped, an engine whose leaves/water/ice opacity is zeroed, and one whose
// emission is dropped must each be caught; the golden must span 0..15 and show removal. No golden -> SKIP.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadEngine, MCLITE_ROOT } from '../loadsrc.mjs';
import { SCENES, GY, origin } from './lightscen.mjs';

const VERBOSE = process.argv.includes('--verbose');
const refDir = process.env.MCLITE_REFEREE_DIR || join(homedir(), '.mclite-referee', '1.18.2');
const GOLDEN = [join(refDir, 'golden', 'light.json'), join(MCLITE_ROOT, '..', 'mclite-store', 'golden', 'light.json')].find((f) => existsSync(f));
if (!GOLDEN) { console.log('lightrefcheck: SKIP (golden not generated -- run node tools/referee/runlight.mjs)'); process.exit(process.env.MCLITE_REQUIRE_REFEREE ? 1 : 0); }
const golden = JSON.parse(readFileSync(GOLDEN, 'utf8'));

let pass = 0, breaks = 0;
const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };

function engine(hook) {
  const M = loadEngine({ extra: ['02f_tags.js', '07b_behaviour.js', '08_lighting.js'], dom: false });
  const S = M.States, R = M.Reg, Light = M.Light;
  { const w0 = { get: () => 0, set: () => {} }; w0.getBlock = w0.get; w0.setBlock = w0.set; w0.getLight = () => 0; M.Behave.init(w0); }   // Behave's property tables
  if (hook) hook(M);
  const stateOf = (spec) => {
    const mm = /^minecraft:([a-z_]+)(?:\[(.*)\])?$/.exec(spec);
    let st = mm[1] === 'air' ? 0 : S.stateOf(mm[1]);
    for (const kv of (mm[2] ? mm[2].split(',') : [])) { const [k, v] = kv.split('='); st = M.Behave.setProp(st, k, v); }
    return st;
  };
  const result = {};
  SCENES.forEach((sc, i) => {
    const o = origin(i), blocks = new Map(), light = new Map();
    const key = (x, y, z) => x + ',' + y + ',' + z;
    const lo = [o.x - 12, GY, -12], hi = [o.x + 28, GY + 14, 28];
    const stone = S.stateOf('stone'), grass = S.stateOf('grass_block');
    for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[2]; z <= hi[2]; z++) blocks.set(key(x, GY, z), grass);
    const apply = (op) => {
      if (op.set) { const st = stateOf(op.set[3]); const k = key(o.x + op.set[0], GY + op.set[1], o.z + op.set[2]); if (st) blocks.set(k, st); else blocks.delete(k); return [[o.x + op.set[0], GY + op.set[1], o.z + op.set[2]]]; }
      const f = op.fill, st = stateOf(f[6]), cells = [];
      for (let x = f[0]; x <= f[3]; x++) for (let y = f[1]; y <= f[4]; y++) for (let z = f[2]; z <= f[5]; z++) {
        const edge = x === f[0] || x === f[3] || y === f[1] || y === f[4] || z === f[2] || z === f[5];
        const inner = f[7] === 'hollow' && !edge;
        const v = inner ? 0 : st, k = key(o.x + x, GY + y, o.z + z);
        if (v) blocks.set(k, v); else blocks.delete(k);
        cells.push([o.x + x, GY + y, o.z + z]);
      }
      return cells;
    };
    const A = {
      block: (x, y, z) => blocks.get(key(x, y, z)) || 0,
      get: (x, y, z, ch) => { const b = light.get(key(x, y, z)) || 0; return ch === Light.SKY ? (b >>> 4) : (b & 15); },
      set: (x, y, z, ch, lv) => { const b = light.get(key(x, y, z)) || 0; light.set(key(x, y, z), ch === Light.SKY ? ((lv << 4) | (b & 15)) : ((b & 0xF0) | lv)); },
      opaque: (st) => S.lightSolid[st] === 1,
      atten: (st) => S.atten[st],
      side: (st) => (S.sideMask ? S.sideMask[st] : 0),
      emit: (st) => S.emit[st],
      loaded: (x, y, z) => x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2],
    };
    Light.init(); Light.setAdapter(A);
    for (const op of sc.setup) apply(op);
    // initial state, like Gen.lightPass: sky 15 straight down to the first non-air cell, emitters at their level, then settle the BFS
    for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[2]; z <= hi[2]; z++) {
      for (let y = hi[1]; y >= lo[1]; y--) {
        const st = A.block(x, y, z);
        if (st !== 0 && S.atten[st] !== 0) break;
        // #357 (Gen.lightPass): straight down, a face the neighbour covers stops the sky (a bottom slab's DOWN face, a top slab's UP)
        if (S.sideMask && y < hi[1] && ((S.sideMask[A.block(x, y + 1, z)] & 1) || (S.sideMask[st] & 2))) break;
        A.set(x, y, z, Light.SKY, 15);
      }
    }
    for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) {
      if (A.get(x, y, z, Light.SKY) > 1) Light.seed(x, y, z, 15, Light.SKY);
      const e = S.emit[A.block(x, y, z)];
      if (e) { A.set(x, y, z, Light.BLOCK, e); Light.seed(x, y, z, e, Light.BLOCK); }
    }
    ok(Light.settle(), sc.id + ': the engine did not settle');
    const read = () => { const r = {}; for (const [x, dy, z] of sc.probes) { const px = o.x + x, py = GY + dy, pz = o.z + z; r[`${x},${dy},${z}`] = Math.max(A.get(px, py, pz, Light.SKY), A.get(px, py, pz, Light.BLOCK)); } return r; };
    const phases = [read()];
    for (const ops of sc.phases) {
      for (const op of ops) for (const c of apply(op)) Light.queueEdit(c[0], c[1], c[2]);
      ok(Light.settle(), sc.id + ': the engine did not settle after an edit');
      phases.push(read());
    }
    result[sc.id] = phases;
  });
  return result;
}
function compare(g, e) {
  const bad = [];
  for (const sc of SCENES) golden.scenes[sc.id].phases.forEach((gp, p) => { for (const k of Object.keys(gp)) if (gp[k] !== e[sc.id][p][k]) bad.push(`${sc.id} phase ${p} @${k}: server ${gp[k]} | engine ${e[sc.id][p][k]}`); });
  return bad;
}

console.log(`lightrefcheck — block + sky light vs the real 1.18.2 server (${SCENES.length} scenes, ${golden.generatedAt})`);
let total = 0, hi = 0, lo = 99;
for (const sc of SCENES) for (const ph of golden.scenes[sc.id].phases) for (const v of Object.values(ph)) { total++; hi = Math.max(hi, v); lo = Math.min(lo, v); }
ok(lo === 0 && hi === 15, `the golden spans 0..15 (${lo}..${hi})`);
ok(!Object.values(golden.scenes).some((s) => Object.values(s.phases[0]).some((v) => v < 0)), 'every golden reading was found (no -1)');
const E = engine();
const bad = compare(golden, E);
const byScene = {};
for (const b of bad) { const id = b.split(' ')[0]; (byScene[id] = byScene[id] || []).push(b); }
for (const id of Object.keys(byScene)) { fails.push(`${id}: ${byScene[id].length} cell(s) differ, e.g. ${byScene[id].slice(0, 4).join(' ; ')}`); }
pass += total - bad.length;
if (VERBOSE) console.log(`   ${total} readings, ${bad.length} differ`);
const caught = (m, c) => { breaks++; if (c) { pass++; console.log('   ✓ break caught: ' + m); } else fails.push('anti-vacuity: ' + m); };
{ const g2 = JSON.parse(JSON.stringify(golden)); const ph = g2.scenes['block1'].phases[0]; const k = Object.keys(ph)[5]; ph[k] = (ph[k] + 1) % 16;
  const sv = golden.scenes; golden.scenes = g2.scenes; caught('one golden reading bumped is a mismatch', compare(g2, E).length > 0); golden.scenes = sv; }
caught('an engine that drops every emitter is a mismatch', compare(golden, engine((M) => { M.States.emit.fill(0); })).length > bad.length);
caught('an engine whose opacity is all zero is a mismatch', compare(golden, engine((M) => { M.States.atten.fill(0); M.States.lightSolid.fill(0); })).length > bad.length);
console.log('');
console.log('================ lightrefcheck (#13585) ================');
console.log(` assertions passed .. ${pass}`);
console.log(` failures ........... ${fails.length}`);
console.log(` ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
