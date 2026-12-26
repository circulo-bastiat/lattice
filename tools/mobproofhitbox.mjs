// #9186: mobproof HITBOX dimension producer. node tools/mobproofhitbox.mjs [outdir]  -> <outdir>/hitbox.json
// Per roster mob: engine EntityType box vs the jar table (golden/entity-types), default eye height (0.85 * height),
// boxAt spawn AABB and after a move. #9196 covers eye height, baby scale and pose boxes from golden/entity-hitbox-extras. pass = no failures and only the ruled-out player swim/crouch gap left (#12832); real-server AABB stays in notCovered per mob when the golden is missing.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probes, origin, MOVE, first } from './referee/hitboxscen.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
const F = Math.fround;
const ALIAS = { fish: 'cod', llama_decor: 'llama', player_slim: 'player' };   // roster rows that are not their own EntityType
export const NOT_COVERED = ['player swim/crouch pose boxes on the real server (no rcon player; ruled in docs/decisions/12380; villager SLEEP #12326 and goat LONG_JUMP #12380 are done)', 'real-server AABB (Probe walk)', 'F3+B render per mob'];
/** #12832: the ONLY gap that may remain with pass:true (ruled in docs/decisions/12380); anything else left in notCovered, or any failure, keeps pass false */
export const RULED_OUT = /^(player swim\/crouch pose boxes|player real-server AABB ruled out)/;   // #13077: second entry = player/player_slim have no rcon-spawnable entity (docs/decisions/13077)
const PROBE_VIA = { llama_decor: 'llama' };   // #13077: the carpet-less llama box IS the llama_decor box; the llama probe covers it
export function passOf(r) { return r.failed.length === 0 && r.notCovered.every((x) => RULED_OUT.test(x)); }
const LOOK = [0, 0, 1];
/** #12832: the real-server golden is found where the lander puts the store branch's copy (<referee dir>/golden, the literal join(...,'golden','x.json') above is what goldenNames reads), else the newest run dir; '' = none */
const REFDIR = process.env.MCLITE_REFEREE_DIR || join(process.env.HOME || '', '.mclite-referee', '1.18.2');
export const goldenFile = (env, p, name) => env || (existsSync(p) ? p : execSync('ls -t ' + (process.env.HOME || '') + '/.mclite-referee/*/runs/*/golden/' + name + ' 2>/dev/null | head -1', { encoding: 'utf8' }).trim());
/** #12832: F3+B per mob: Hitbox.lines for the engine box (boxAt at c) must be 24 verts main box (edges = the box, white), eye slab (living only, red, eye+-0.01), look line blue. Returns failure texts. */
export function proveRender(H, name, box, c, eye, living) {
  const f = [], e = { x: c.x, y: c.y, z: c.z, box, eye: F(eye), living, look: LOOK }, L = H.lines(e), n = living ? 3 : 2;
  const no = (ok, t) => { if (!ok) f.push(t); };
  no(L.length === 24 * (n - 1) + 2, `F3+B vertex count ${L.length}`);
  const rel = [box[0] - c.x, box[1] - c.y, box[2] - c.z, box[3] - c.x, box[4] - c.y, box[5] - c.z].map(F);
  const xs = new Set(L.slice(0, 24).map((v) => v.p[0])), ys = new Set(L.slice(0, 24).map((v) => v.p[1])), zs = new Set(L.slice(0, 24).map((v) => v.p[2]));
  no(xs.size === 2 && xs.has(rel[0]) && xs.has(rel[3]) && ys.has(rel[1]) && ys.has(rel[4]) && zs.has(rel[2]) && zs.has(rel[5]), 'F3+B main box corners != engine box');
  no(L.slice(0, 24).every((v) => v.c.join() === '1,1,1,1'), 'F3+B main box not white');
  const slab = L.slice(24, 24 * (n - 1));
  if (living) no(slab.length === 24 && slab.every((v) => v.c.join() === '1,0,0,1' && (v.p[1] === F(F(eye) - F(0.01)) || v.p[1] === F(F(eye) + F(0.01)))), 'F3+B eye slab');
  else no(!L.some((v) => v.c.join() === '1,0,0,1'), 'F3+B non-living has eye slab');
  const a = L[L.length - 2], b = L[L.length - 1];
  no(a.c.join() === '0,0,255,255' && a.p[1] === F(eye) && b.p[2] === 2 && b.p[1] === F(eye), 'F3+B look line');
  return f;
}
const SERVER_QUIRK = { leash_knot: ['spawn', 'moved'], pufferfish: ['spawn', 'moved'], slime: ['spawn', 'moved'], magma_cube: ['spawn', 'moved'], shulker: ['moved'], ender_dragon: ['moved'], evoker_fangs: ['moved'] };   // #9205: knot snaps to its block, slimes/pufferfish summon at a size the jar row does not describe, shulker re-attaches after tp; #9197: the real server moves the dragon's parts itself / fangs expire after ~22 ticks
/** #9197: engine verdict for each runhitbox probe: does boxAt(name at c) intersect the 1-block cube at p.at */
export function engineProbes(engine, name, c, dims) {
  const b = engine.boxAt(name, c.x, c.y, c.z);
  return probes(c.x, c.y, c.z, dims[0], dims[1]).map((p) => !!b && [0, 1, 2].every((a) => b[a + 3] > p.at[a] && b[a] < p.at[a] + 1));
}
function proveServer(m, name, sv, engine, j, no) {
  if (!no(!!sv, 'no real-server row')) return;
  for (const [k, mv] of [['spawn', { x: 0, y: 0, z: 0 }], ['moved', MOVE]]) {
    if ((SERVER_QUIRK[m] || []).includes(k)) continue;
    const o = origin(Math.max(0, SERVER_ORDER.indexOf(m))), c = { x: o.x + 0.5 + mv.x, y: o.y + mv.y, z: o.z + 0.5 + mv.z };
    const eng = engineProbes(engine, name, c, j);
    no(JSON.stringify(eng) === JSON.stringify(sv[k]), `real-server AABB ${k}: engine ${eng.map(Number).join('')} vs server ${(sv[k] || []).map(Number).join('')}`);
  }
}
let SERVER_ORDER = [];
// #12380: WanderingTraderEntity.readCustomDataFromNbt clamps Age to >= 0 (decomp line 159): a trader is NEVER a baby on the real server (Age reads back 0). Its 'baby' probes (111111101111) are the ADULT 0.6x1.95 box seen through the 0.3x0.975 probe set, so it is compared with scale 1.
const ADULT_ONLY = new Set(['wandering_trader']);
/** #12326: BABY pose vs the real server (golden mob-hitbox-baby.json, runhitboxbaby.mjs): engine box = engine dimensions * engine.babyScale(m) (fround), probed at spawn and moved. Returns the mobs compared. */
export function proveBaby(roster, engine, baby, out) {
  const done = [];
  for (const m of Object.keys(baby || {})) {
    const r = out[m]; if (!r) continue;
    const name = ALIAS[m] || m, d = engine.dimensions(name), sc = ADULT_ONLY.has(name) ? 1 : engine.babyScaleOf ? engine.babyScaleOf(name) : null, order = first(roster).filter((x) => baby[x]);
    const no = (c, t) => { r.checked++; if (!c) r.failed.push(t); };
    if (!d || !sc) { no(false, 'baby: engine has no dimensions/scale'); continue; }
    const w = F(d.width * sc), h = F(d.height * sc), ps = name === 'turtle' ? 0.3 : 0.5, pw = F(d.width * ps), ph = F(d.height * ps), o = origin(order.indexOf(m));
    for (const [k, mv] of [['spawn', { x: 0, y: 0, z: 0 }], ['moved', MOVE]]) {
      const c = { x: o.x + 0.5 + mv.x, y: o.y + mv.y, z: o.z + 0.5 + mv.z };
      const b = [c.x - w / 2, c.y, c.z - w / 2, c.x + w / 2, c.y + h, c.z + w / 2];
      const eng = probes(c.x, c.y, c.z, pw, ph).map((p) => [0, 1, 2].every((a) => b[a + 3] > p.at[a] && b[a] < p.at[a] + 1));
      no(JSON.stringify(eng) === JSON.stringify(baby[m][k]), `baby real-server AABB ${k}: engine ${eng.map(Number).join('')} vs server ${(baby[m][k] || []).map(Number).join('')}`);
    }
    done.push(m);
  }
  return done;
}
/** #12326: POSE vs the real server (golden mob-hitbox-pose.json, runhitboxpose.mjs). villager_sleep: engine box = VB.SLEEP_DIM at home + VB.SLEEP_OFFSET must give the server's Pos and the same 12 probe verdicts for the 0.2x0.2 box
 *  (and the standing box must NOT match: the server's standBox probes differ). Returns the failure texts ([] = ok). */
export function proveSleepPose(sleepDim, bedOffset, bedHead, c) {
  const f = [];
  if (!c) return ['no real-server villager_sleep row'];
  if (!sleepDim || !bedOffset) return ['engine has no sleeping box'];
  const p = { x: bedHead.x + bedOffset.x, y: bedHead.y + bedOffset.y, z: bedHead.z + bedOffset.z };
  if (['x', 'y', 'z'].some((a) => Math.abs(p[a] - c.pos[a]) > 1e-6)) f.push(`sleep position ${p.x},${p.y},${p.z} vs server ${c.pos.x},${c.pos.y},${c.pos.z}`);
  const w = F(sleepDim.width), h = F(sleepDim.height), b = [p.x - w / 2, p.y, p.z - w / 2, p.x + w / 2, p.y + h, p.z + w / 2];
  const eng = probes(p.x, p.y, p.z, 0.2, 0.2).map((q) => [0, 1, 2].every((a) => b[a + 3] > q.at[a] && b[a] < q.at[a] + 1));
  if (JSON.stringify(eng) !== JSON.stringify(c.sleepBox)) f.push(`sleep box: engine ${eng.map(Number).join('')} vs server ${(c.sleepBox || []).map(Number).join('')}`);
  return f;
}
/** #12380: goat LONG_JUMPING pose vs the real server (runhitboxpose.mjs goat_long_jump, probes taken relative to the goat): the engine box (Goat.longJumpDims) must give the server's 12 verdicts
 *  for 0.63x0.91, and the standing 0.9x1.3 box must NOT (the server's standBox verdicts differ). Returns the failure texts ([] = ok). */
export function proveLongJumpPose(dimsOf, c) {
  const f = [];
  if (!c) return ['no real-server goat_long_jump row'];
  if (!dimsOf) return ['engine has no long-jump box'];
  const d = dimsOf({ isBaby: false }), hw = F(d.width) / 2, h = F(d.height), b = [-hw, 0, -hw, hw, h, hw];
  const eng = probes(0, 0, 0, 0.63, 0.91).map((q) => [0, 1, 2].every((a) => b[a + 3] > q.at[a] && b[a] < q.at[a] + 1));
  if (JSON.stringify(eng) !== JSON.stringify(c.jumpBox)) f.push(`goat long-jump box: engine ${eng.map(Number).join('')} vs server ${(c.jumpBox || []).map(Number).join('')}`);
  if (JSON.stringify(c.standBox) === JSON.stringify(c.jumpBox)) f.push('goat long-jump: server cannot tell the pose from standing');
  return f;
}
export function jarTable(tsv) {
  const t = {};
  for (const l of tsv.split('\n')) { if (!l || l[0] === '#') continue; const c = l.split('\t'); t[c[0]] = [+c[1], +c[2]]; }
  return t;
}
/** #9196: golden/entity-hitbox-extras tsv -> { mob: {living, eye, eyeBaby, scale, sleep, swim, crouch, sit, longJump} } (boxes as [w,h]) */
export function extrasTable(tsv) {
  const t = {}, num = (v) => (v === '-' ? null : +v), bx = (v) => (v === '-' ? null : v.split('x').map(Number));
  for (const l of tsv.split('\n')) {
    if (!l || l[0] === '#') continue; const c = l.split('\t');
    t[c[0]] = { living: c[1] === '1', eye: num(c[2]), eyeBaby: num(c[3]), scale: num(c[4]), sleep: bx(c[5]), swim: bx(c[6]), crouch: bx(c[7]), sit: bx(c[8]), longJump: bx(c[9]), eyeSleep: num(c[10]) };
  }
  return t;
}
const same = (a, b) => a != null && b != null && Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(b));
const boxIs = (b, w, h) => !!b && same(b[0], w) && same(b[1], h);
/** engine: (optional) eyeHeight(name, baby, height), babyScale(name) */
function proveExtras(m, x, j, engine, no) {
  if (!no(!!x, 'no extras row') || !x) return;
  const std = [j[0], j[1]];
  no(x.eye != null && x.eye > 0 && x.eye <= j[1] * 1.001 + 1e-6 || m === 'giant' || m === 'ghast' || m === 'enderman' || m === 'shulker' || m === 'boat', `eye ${x.eye} outside height ${j[1]}`);
  if (x.living) {
    no(boxIs(x.sleep, 0.2, 0.2), `sleeping box ${x.sleep} != 0.2x0.2`);
    no(same(x.eyeSleep, 0.2), `sleeping eye ${x.eyeSleep} != 0.2`);
    const pl = m === 'player' || m === 'player_slim';
    no(boxIs(x.swim, pl ? 0.6 : std[0], pl ? 0.6 : std[1]), `swim box ${x.swim}`);
    no(boxIs(x.crouch, pl ? 0.6 : std[0], pl ? 1.5 : std[1]), `crouch box ${x.crouch}`);
    no(boxIs(x.sit, std[0], std[1]), `sit box ${x.sit} (1.18.2 has no sitting pose)`);
    no(m === 'goat' ? boxIs(x.longJump, 0.9 * 0.7, 1.3 * 0.7) : x.longJump == null, `longJump box ${x.longJump}`);
    no(x.scale == null || x.scale === (m === 'turtle' ? 0.3 : 0.5), `baby scale ${x.scale}`);
    no((x.scale == null) === (x.eyeBaby == null), 'baby scale / baby eye disagree');
  }
  if (engine.eyeHeight) {
    const e = engine.eyeHeight(m, false, j[1]);
    no(e != null && same(e, x.eye), `engine eye ${e} != table ${x.eye}`);
    if (x.scale != null) { const eb = engine.eyeHeight(m, true, F(j[1] * x.scale)); no(eb != null && same(eb, x.eyeBaby), `engine baby eye ${eb} != table ${x.eyeBaby}`); }
  }
  if (engine.babyScale) { const s = engine.babyScale(m); no((s || null) === ((x.scale) || null) || s === 1 && x.scale == null, `engine baby scale ${s} != table ${x.scale}`); }
}
/** engine: { dimensions(name), boxAt(name,x,y,z) } -> { mob: {pass, checked, notCovered, failed} } */
export function prove(roster, jar, engine, extras, server, hitbox) {
  const out = {};
  SERVER_ORDER = server ? first(roster) : [];
  for (const m of roster) {
    const failed = []; let checked = 0; const no = (c, s) => { checked++; if (!c) failed.push(s); return !!c; };
    const j = jar[ALIAS[m] || m], d = engine.dimensions(ALIAS[m] || m);
    no(!!j, 'no jar row'); no(!!d, 'engine has no dimensions');
    if (j && d) {
      no(F(d.width) === F(j[0]), `width ${d.width} != jar ${j[0]}`);
      no(F(d.height) === F(j[1]), `height ${d.height} != jar ${j[1]}`);
      for (const [x, y, z] of [[0, 64, 0], [10.5, 70.25, -3.75]]) {
        const b = engine.boxAt(ALIAS[m] || m, x, y, z), w = F(j[0]) / 2;
        const want = [x - w, y, z - w, x + w, y + F(j[1]), z + w];
        no(!!b && want.every((v, i) => Math.abs(b[i] - v) < 1e-6), `boxAt ${x},${y},${z} ${b}`);
      }
    }
    if (extras) proveExtras(m, extras[m], j || [0, 0], engine, no);
    const inSrv = server && SERVER_ORDER.includes(PROBE_VIA[m] || m);
    if (inSrv && j) proveServer(m, ALIAS[m] || m, server[PROBE_VIA[m] || m], engine, j, no);
    let rend = false;
    if (hitbox && j && d && extras && extras[m]) {
      const c = { x: 10.5, y: 70.25, z: -3.75 }, bx = engine.boxAt(ALIAS[m] || m, c.x, c.y, c.z), x = extras[m];
      const rf = bx ? proveRender(hitbox, m, bx, c, x.eye == null ? j[1] * 0.85 : x.eye, x.living) : ['no engine box'];
      no(!rf.length, rf.join('; ')); rend = true;
    }
    const isPl = m === 'player' || m === 'player_slim';
    const nc = NOT_COVERED.filter((x) => !(inSrv && /Probe walk/.test(x)) && !(rend && /F3\+B/.test(x))).map((x) => isPl && /Probe walk/.test(x) ? 'player real-server AABB ruled out (no rcon-spawnable player; docs/decisions/13077)' : x);
    out[m] = { notCovered: nc, checked, failed };
    out[m].pass = passOf(out[m]);
    out[m] = { pass: out[m].pass, checked, notCovered: nc, failed };
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // #12373: the suite row shows the producer can fail: run its own data-breaking check and print its count
  try { const t = (await import('node:child_process')).execFileSync(process.execPath, [join(HERE, 'mobproofhitboxcheck.mjs')], { encoding: 'utf8' }); console.log(t.trim().split('\n').pop()); } catch (e) { console.log('mobproofhitbox: break check FAILED'); process.exit(1); }
  const { loadEngine, initRegistry } = await import('./loadsrc.mjs');
  const M = loadEngine({ extra: ['07h_entities.js', '07m_breed.js', '14j_combat.js', '07zv_villagerbrain.js', '07zj_goat.js'], dom: false }); initRegistry(M);
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(HERE, '..', 'assets', 'entities.json'), 'utf8')) });
  const E = M.Entities; E.init();
  const NSx = M, Cb = NSx.Combat, Br = NSx.Breed;   // #9196: engine eye height / baby scale per mob
  if (Cb && Cb.eyeHeightOf) {
    const prev = Br && Br.isBaby;
    E.eyeHeight = (n, baby, h) => { n = ALIAS[n] || n; if (Br) Br.isBaby = () => baby; try { return Cb.eyeHeightOf({ type: n, height: h, baby }); } finally { if (Br) Br.isBaby = prev; } };
  }
  if (Br && E.BREED) E.babyScaleOf = (n) => Br.SCALE_OVERRIDE[ALIAS[n] || n] || E.BREED.babyScale;   // #12326: the engine's own baby rule (Br.refreshDimensions)
  const roster = Object.keys(JSON.parse(readFileSync(join(HERE, 'mobl3-mobs.json'), 'utf8')).mobs);
  const jar = jarTable(readFileSync(join(HERE, 'golden/entity-types-1.18.2.tsv'), 'utf8'));
  const extras = extrasTable(readFileSync(join(HERE, 'golden/entity-hitbox-extras-1.18.2.tsv'), 'utf8'));
  const gl = goldenFile(process.env.MOBHITBOX_GOLDEN, join(REFDIR, 'golden', 'mob-hitbox.json'), 'mob-hitbox.json');
  const server = gl ? JSON.parse(readFileSync(gl, 'utf8')).cases : null;
  if (!server) console.log('mobproofhitbox: no mob-hitbox golden (node tools/referee/runhitbox.mjs): real-server AABB not compared');
  const HB = new Function('MCL', readFileSync(join(HERE, '..', 'src', '07zzu_hitbox.js'), 'utf8') + '; return MCL.Hitbox;')({});
  const res = prove(roster, jar, E, extras, server, HB);
  const bgl = goldenFile(process.env.MOBHITBOX_BABY_GOLDEN, join(REFDIR, 'golden', 'mob-hitbox-baby.json'), 'mob-hitbox-baby.json');
  const babyDone = bgl ? proveBaby(roster, E, JSON.parse(readFileSync(bgl, 'utf8')).cases, res) : [];
  console.log(`mobproofhitbox: baby pose vs real server: ${babyDone.length} mobs (${babyDone.join(' ')})`);
  const pgl = goldenFile(process.env.MOBHITBOX_POSE_GOLDEN, join(REFDIR, 'golden', 'mob-hitbox-pose.json'), 'mob-hitbox-pose.json');
  if (pgl && M.VB) { const pf = proveSleepPose(M.VB.SLEEP_DIM, M.VB.SLEEP_OFFSET, { x: 8, y: -60, z: 105 }, JSON.parse(readFileSync(pgl, 'utf8')).cases.villager_sleep); console.log(`mobproofhitbox: villager sleeping pose vs real server: ${pf.length ? 'FAIL ' + pf.join('; ') : 'match'}`); if (pf.length) { res.villager.failed.push(...pf); } }
  if (pgl && M.Goat) { const lf = proveLongJumpPose(M.Goat.longJumpDims, JSON.parse(readFileSync(pgl, 'utf8')).cases.goat_long_jump); console.log(`mobproofhitbox: goat long-jump pose vs real server: ${lf.length ? 'FAIL ' + lf.join('; ') : 'match'}`); if (lf.length) res.goat.failed.push(...lf); }
  const dir = process.argv[2] || join(HERE, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
  for (const m of roster) res[m].pass = passOf(res[m]);   // #12832: after the pose proofs may have added failures
  res.__sha = process.env.MCLITE_SHA || 'local';
  writeFileSync(join(dir, 'hitbox.json'), JSON.stringify(res, null, 1));
  const bad = roster.filter((m) => res[m].failed.length);
  for (const m of bad) console.log('FAIL ' + m + ': ' + res[m].failed.join('; '));
  console.log(`mobproofhitbox: ${roster.length} mobs, ${bad.length} with mismatches `);
  process.exit(bad.length ? 1 : 0);
}
