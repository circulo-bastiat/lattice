// #13549: mobproof HITBOX VARIANTS producer. node tools/mobproofhitboxvariants.mjs [outdir] -> <outdir>/hitbox-variants.json ({ mob: {pass, checked, notCovered, failed} }, __sha stamped).
// Drives every size/state-dependent box the engine has through its OWN entry point and compares the AABB with the .decomp getDimensions/calculateBoundingBox formulas
// (computed here from the jar EntityType table, never from the engine's constants): slime + magma_cube size 1..127 (SlimeEntity.getDimensions scaled 0.255F*size), phantom size 0..64
// (PhantomEntity.getDimensions), pufferfish puff 0/1/2 (0.5/0.7/1.0), armor_stand small/marker (ArmorStandEntity.getDimensions), shulker peek x 6 faces (ShulkerEntity.calculateBoundingBox).
// Baby scale (34 mobs), villager SLEEP and goat LONG_JUMP stay in mobproofhitbox.mjs (real-server proven, #12326/#12380). A mob in this file is red on any divergence.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probesBox } from './referee/hitboxscen.mjs';
import { jarTable, goldenFile } from './mobproofhitbox.mjs';
import { probes, origin, MOVE } from './referee/hitboxscen.mjs';
import { existsSync } from 'node:fs';
const HERE = dirname(fileURLToPath(import.meta.url));
const F = Math.fround;
const near = (a, b) => Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(b));
/** EntityDimensions.scaled(f) in float */
const scaled = (d, f) => [F(d[0] * F(f)), F(d[1] * F(f))];
const FACES = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];   // Direction order DOWN UP NORTH SOUTH WEST EAST (attached face)
/** ShulkerEntity.calculateBoundingBox for a settled lid (openProgress = peek*0.01F), absolute box at feet (x,y,z) */
export function shulkerWant(face, peek, x, y, z) {
  const p = F(peek * F(0.01)), extra = F(0.5 - F(Math.sin(F(F(0.5 + p) * F(Math.PI))) * 0.5));
  const d = FACES[face].map((v) => -v);   // getAttachedFace().getOpposite()
  const b = [0, 0, 0, 1, 1, 1];
  for (let a = 0; a < 3; a++) { const st = d[a] * extra; if (st < 0) b[a] += st; else b[a + 3] += st; const sh = -d[a] * (1 + -1); if (sh < 0) b[a] -= sh; else if (sh > 0) b[a + 3] -= sh; }
  return [b[0] + x - 0.5, b[1] + y, b[2] + z - 0.5, b[3] + x - 0.5, b[4] + y, b[5] + z - 0.5];
}
/** #13549: real-server verdicts (golden mob-hitbox-variants.json, referee/runhitboxvariants.mjs) vs the ENGINE box of the same state.
 *  engineBox(mob, nbt) -> [w,h] the engine's own box for that state; the 12 probes (spawn + moved) built for the server's box must give the server's verdicts. Returns the case keys compared. */
export function proveVariantsServer(engineBox, golden, out) {
  const done = [];
  for (const [key, g] of Object.entries(golden.cases || {})) {
    const r = out[g.mob]; if (!r) continue;
    const e = g.shulker ? [1, 1] : engineBox(g.mob, g.nbt), idx = Object.keys(golden.cases).indexOf(key), o = origin(idx);
    const no = (c, t) => { r.checked++; if (!c) r.failed.push(t); };
    if (!e) { no(false, `${key}: engine has no box`); continue; }
    for (const [k, mv] of [['spawn', { x: 0, y: 0, z: 0 }], ['moved', g.move || MOVE]]) {
      const c = { x: o.x + 0.5 + mv.x, y: o.y, z: o.z + 0.5 + mv.z }; c.y += mv.y;
      const sb = g.shulker ? engineBox(g.mob, g.nbt, c) : null;
      if (g.shulker && !sb) { no(false, `${key}: engine has no shulker box`); continue; }
      const b = sb || [c.x - e[0] / 2, c.y, c.z - e[0] / 2, c.x + e[0] / 2, c.y + e[1], c.z + e[0] / 2];
      const pl = g.shulker ? probesBox(shulkerWant(g.shulker[0], g.shulker[1], c.x, c.y, c.z).slice(0, 3), shulkerWant(g.shulker[0], g.shulker[1], c.x, c.y, c.z).slice(3)) : probes(c.x, c.y, c.z, g.box[0], g.box[1]);
      const eng = pl.map((p) => [0, 1, 2].every((a) => b[a + 3] > p.at[a] && b[a] < p.at[a] + 1));
      no(JSON.stringify(eng) === JSON.stringify(g[k]), `${key} real-server AABB ${k}: engine ${eng.map(Number).join('')} vs server ${(g[k] || []).map(Number).join('')}`);
    }
    done.push(key);
    r.notCovered = r.notCovered.filter((x) => !/real-server/.test(x));
  }
  return done;
}
/** NS = engine namespace, jar = jarTable -> { mob: {pass, checked, notCovered, failed} } */
export function proveVariants(NS, jar) {
  const out = {}, row = (m) => out[m] || (out[m] = { pass: false, checked: 0, notCovered: [], failed: [] });
  const put = (m, c, t) => { const r = row(m); r.checked++; if (!c) r.failed.push(t); };
  const wh = (m, e, w, h, t) => { put(m, near(e.width, w) && near(e.height, h), `${t}: engine ${e.width}x${e.height} vs decomp ${w}x${h}`); };
  const ent = (type, extra) => Object.assign({ type, x: 3.5, y: 70, z: -2.5, width: 0, height: 0 }, extra);
  const SIZES = [1, 2, 3, 4, 8, 16, 64, 127];
  for (const m of ['slime', 'magma_cube']) for (const s of SIZES) {
    const e = ent(m); NS.Slime.setSize(e, s, true);
    const [w, h] = scaled(jar[m], 0.255 * s); wh(m, e, w, h, `size ${s}`);
  }
  for (const s of [0, 1, 2, 5, 20, 64]) {
    const e = ent('phantom', { phantomSize: s }); NS.Phantom.applySize(e);
    const d = jar.phantom, f = F(F(d[0] + F(0.2 * s)) / d[0]), [w, h] = scaled(d, f); wh('phantom', e, w, h, `size ${s}`);
  }
  for (const [s, k] of [[0, 0.5], [1, 0.7], [2, 1.0]]) {
    const e = ent('pufferfish', { baseWidth: jar.pufferfish[0], baseHeight: jar.pufferfish[1] }); NS.Fish.setPuffState(e, s);
    const [w, h] = scaled(jar.pufferfish, k); wh('pufferfish', e, w, h, `puff ${s}`);
  }
  for (const [small, marker, w, h] of [[false, false, ...jar.armor_stand], [true, false, ...scaled(jar.armor_stand, 0.5)], [false, true, 0, 0], [true, true, 0, 0]]) {
    const e = ent('armor_stand', { small, marker }); NS.ArmorStand.refresh(e); wh('armor_stand', e, w, h, `small ${small} marker ${marker}`);
  }
  for (let face = 0; face < 6; face++) for (const peek of [0, 1, 30, 50, 100]) {
    const e = ent('shulker', { shulkerFace: face, shulkerOpen: F(peek * F(0.01)) }), b = NS.Shulker.boundingBox(e), w = shulkerWant(face, peek, e.x, e.y, e.z);
    put('shulker', b && w.every((v, i) => near(b[i], v)), `face ${face} peek ${peek}: engine ${b && b.map((v) => +v.toFixed(5))} vs decomp ${w.map((v) => +v.toFixed(5))}`);
  }
  for (const m of Object.keys(out)) { out[m].notCovered = ['real-server AABB for this size/state (node tools/referee/runhitboxvariants.mjs golden; shulker via probesBox)']; out[m].pass = out[m].failed.length === 0 && out[m].checked > 0; }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { const t = (await import('node:child_process')).execFileSync(process.execPath, [join(HERE, 'mobproofhitboxvariantscheck.mjs')], { encoding: 'utf8' }); console.log(t.trim().split('\n').pop()); } catch (e) { console.log('mobproofhitboxvariants: break check FAILED'); process.exit(1); }
  const { loadEngine, initRegistry } = await import('./loadsrc.mjs');
  const M = loadEngine({ extra: ['07h_entities.js', '07m_breed.js', '07zd_slime.js', '07zz1_phantom.js', '07zj_fish.js', '07zzt_armorstand.js', '07zzk_shulker.js'], dom: false }); initRegistry(M);
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(HERE, '..', 'assets', 'entities.json'), 'utf8')) });
  M.Entities.init();
  const jar = jarTable(readFileSync(join(HERE, 'golden/entity-types-1.18.2.tsv'), 'utf8'));
  const res = proveVariants(M, jar);
  const REFDIR = process.env.MCLITE_REFEREE_DIR || join(process.env.HOME || '', '.mclite-referee', '1.18.2');
  const gp = goldenFile(process.env.MOBHITBOX_VARIANTS_GOLDEN, join(REFDIR, 'golden', 'mob-hitbox-variants.json'), 'mob-hitbox-variants.json');
  if (gp && existsSync(gp)) {
    const num = (nbt, k) => +(nbt.match(new RegExp(k + ':(\\d+)')) || [])[1], flag = (nbt, k) => new RegExp(k + ':1b').test(nbt);
    const engineBox = (mob, nbt, c) => {
      const e = { type: mob, x: 0, y: 0, z: 0, width: 0, height: 0 };
      if (mob === 'slime' || mob === 'magma_cube') M.Slime.setSize(e, num(nbt, 'Size') + 1, true);
      else if (mob === 'phantom') { e.phantomSize = num(nbt, 'Size'); M.Phantom.applySize(e); }
      else if (mob === 'pufferfish') { e.baseWidth = jar.pufferfish[0]; e.baseHeight = jar.pufferfish[1]; M.Fish.setPuffState(e, num(nbt, 'PuffState')); }
      else if (mob === 'armor_stand') { e.small = flag(nbt, 'Small'); e.marker = flag(nbt, 'Marker'); M.ArmorStand.refresh(e); }
      else if (mob === 'shulker') { const se = { type: 'shulker', x: c.x, y: c.y, z: c.z, shulkerFace: num(nbt, 'AttachFace'), shulkerOpen: F(num(nbt, 'Peek') * F(0.01)) }; return M.Shulker.boundingBox(se); }
      else return null;
      return [e.width, e.height];
    };
    const done = proveVariantsServer(engineBox, JSON.parse(readFileSync(gp, 'utf8')), res);
    console.log(`mobproofhitboxvariants: real-server AABB: ${done.length} states (${done.join(' ')})`);
  } else console.log('mobproofhitboxvariants: no mob-hitbox-variants golden (node tools/referee/runhitboxvariants.mjs): real-server AABB not compared');
  const dir = process.argv[2] || join(HERE, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
  res.__sha = process.env.MCLITE_SHA || 'local';
  writeFileSync(join(dir, 'hitbox-variants.json'), JSON.stringify(res, null, 1));
  const bad = Object.keys(res).filter((m) => m !== '__sha' && res[m].failed.length);
  for (const m of bad) console.log('FAIL ' + m + ': ' + res[m].failed.join('; '));
  console.log(`mobproofhitboxvariants: ${Object.keys(res).length - 1} mobs, ${bad.length} with mismatches`);
  process.exit(bad.length ? 1 : 0);
}
