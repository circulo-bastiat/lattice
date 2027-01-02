// #13390: mobproof STEP/JUMP dimension producer. node tools/mobproofstep.mjs [outdir] -> <outdir>/step.json  (roster slice via MOBPROOF_SLICE=a-b, default 1-46)
// Per mob: stepHeight (parsed from the .decomp ctor chain, ItemSteerable rule), jump velocity (LivingEntity.getJumpVelocity 0.42F, rabbit override),
// fall damage (tools/golden/fall-entities-1.18.2.tsv = decomp handle/compute chain; fox/default formulas) vs the engine, measured THROUGH
// the real path: EntityList.spawn -> Ph.move into a 0.5 / 1.0 step course (climbs iff stepHeight >= rise), Ph.landed for fall damage.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..'), F = Math.fround;
export const FALLS = [2, 3, 3.5, 4, 5.5, 10, 20];
export const RISES = [0.5, 1];   // bottom slab / full block; fences & walls are 1.5 tall collision, stairs/slabs rise 0.5 (all fail/succeed with the same stepHeight test)
const DECOMP = join(ROOT, '.decomp');
let IDX = null;
function decompFile(cls) {
  if (!IDX) { IDX = {}; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(join(d, e.name)); else if (e.name.endsWith('.java')) IDX[e.name.slice(0, -5)] = join(d, e.name); } }; walk(join(DECOMP, 'net', 'minecraft', 'entity')); }
  return IDX[cls] || null;
}
const read = (f) => readFileSync(f, 'utf8');
/** facts from decomp text: { step, free, living, class } ; chainOf(cls) -> source of cls */
export function stepFacts(cls, src = (c) => (decompFile(c) ? read(decompFile(c)) : null)) {
  let c = cls, steer = false, step = null, living = false; const seen = [];
  while (c && !seen.includes(c)) {
    seen.push(c); const t = src(c); if (t == null) break;
    if (/implements[^{]*\bItemSteerable\b/.test(t)) steer = true;
    const m = t.match(/this\.stepHeight = ([\d.]+)F/); if (m && step == null) step = +m[1];
    if (c === 'LivingEntity') living = true;
    const p = t.match(/class \w+ extends (\w+)/); c = p ? p[1] : null;
  }
  const ctor = step != null ? step : living ? 0.6 : 0;   // LivingEntity ctor 0.6F; Entity field default 0
  return { living, ctor, free: steer ? 0.5 : ctor, steer };   // ItemSteerable.travel (unridden) sets 0.5F every tick
}
export function fallRows(tsv) {
  const o = {}; for (const l of tsv.split('\n')) { if (!l || l[0] === '#') continue; const [t, cls, handle, , compute, compute2] = l.split('\t'); o[t] = { cls, noFall: handle === 'false', entityOnly: handle === 'entity', compute, compute2 }; } return o;
}
export function expectFall(r, d) {
  if (r.entityOnly) return null;
  if (r.noFall) return 0;
  if (r.compute === 'override' && r.cls === 'FoxEntity') return Math.max(0, Math.ceil(F(d) - 5));
  if (r.compute === 'override' && r.cls === 'GoatEntity') return Math.max(0, Math.ceil(F(d) - 3) - 10);   // GoatEntity.computeFallDamage: super - 10
  if (r.compute === 'override' && r.compute2 === 'HorseBaseEntity') return Math.max(0, Math.ceil(F(F(F(d) * F(0.5)) - 3)));   // HorseBaseEntity.computeFallDamage: ceil((d*0.5F-3F)*mult)
  return Math.max(0, Math.ceil(F(d) - 3));
}
const ALIAS = { fish: 'cod', llama_decor: 'llama', player_slim: 'player' };
const NOCLIP = new Set(['ender_dragon']);   // EnderDragonEntity ctor `this.noClip = true`: Entity.move skips collision, so every rise is passed (#13403)
/** eng: { step(m) -> effective free step, climbs(m, rise) -> bool, fall(m, d) -> damage, jump(m) -> vy|null } */
export function prove(roster, facts, falls, eng) {
  const out = {};
  for (const m of roster) {
    const failed = []; let checked = 0; const no = (c, s) => { checked++; if (!c) failed.push(s); };
    const t = ALIAS[m] || m, f = facts[t], fr = falls[t];
    no(!!f, 'no decomp facts'); no(!!fr, 'no fall row');
    if (f && fr) {
      const s = eng.step(t); no(s != null && F(s) === F(f.free), `stepHeight engine ${s} != decomp ${f.free}`);
      for (const r of RISES) { const want = NOCLIP.has(t) || f.free >= r, got = eng.climbs(t, r); no(got === want, `climb rise ${r}: engine ${got} vs stepHeight ${f.free}`); }
      for (const d of FALLS) { const want = expectFall(fr, d), got = eng.fall(t, d); if (want !== null) no(got === want, `fall ${d}: engine ${got} vs decomp ${want}`); }
      if (f.living) { const j = eng.jump(t); const want = t === 'rabbit' ? [F(0.42), F(0.5)] : [F(0.42)]; no(j != null && want.includes(F(j)), `jump engine ${j} vs decomp 0.42F${t === 'rabbit' ? ' / 0.5F' : ''}`); }
    }
    out[m] = { pass: failed.length === 0, checked, notCovered: ['real-server step course (no referee lane yet)'], failed };
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { execFileSync } = await import('node:child_process');
  try { console.log(execFileSync(process.execPath, [join(HERE, 'mobproofstepcheck.mjs')], { encoding: 'utf8' }).trim().split('\n').pop().replace(/^mobproofstepcheck: /, 'mobproofstep break check ok: ')); } catch (e) { console.log('mobproofstep: break check FAILED'); process.exit(1); }
  const { loadEngine, initRegistry } = await import('./loadsrc.mjs');
  const A = join(ROOT, 'assets'), b64 = (f) => readFileSync(join(A, f)).toString('base64'), rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
  const EXTRA = ['02f_tags.js', '07z_potion.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js', '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js', '14l_use.js', '07za_explosion.js', '07m_breed.js', '07n_tame.js', '07o_profession.js', '07r_mount.js', '07ze_llama.js', '07t_fly.js', '07q_effects.js', '07zf_bat.js', '07zg_enderman.js', '07zh_rabbit.js', '07zj_fox.js', '07zj_goat.js', '07zl_panda.js', '07zm_axolotl.js', '07zn_mooshroom.js', '07zo_bee.js', '07zj2_dolphin.js', '07zjd_dolphin.js', '07zz2_dolphin.js', '07zj_fish.js', '07zp_turtle.js', '07zr_zvillager.js', '07s_raid.js', '07w_passive.js', '07zk_undead.js', '09b_sky.js', '16b_save.js', '07zw_mobnbt.js', '07zb_creeper.js', '07zd_slime.js', '07zi_squid.js', '07x_patrol.js', '07v_spell.js', '07zt_wtrader.js', '07zzm_wither.js', '07zzf_piglin.js', '07zzq_rail.js', '07zzr_minecart.js', '07zzt_boat.js', '07zz_xporb.js', '07zzh_blaze.js', '07zzi_ghast.js', '07zc_tnt.js', '07zzd_throw.js', '15g_commands.js', '07zzs_portal.js', '07zzj_strider.js', '07zzr_guardian.js', '07zn_silverfish.js', '07zzg_hoglin.js', '07zzn_endcrystal.js', '07zv_villagerbrain.js', '07zz1_phantom.js'];
  const MCL = loadEngine({ extra: EXTRA, dom: false }); initRegistry(MCL);
  MCL.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  MCL.DATA = Object.assign({}, MCL.DATA, { entities: rdj('entities.json') });
  MCL.Entities.init(); MCL.Entities.attrs = MCL.DATA.entities.attrs;
  MCL.World.init(1); MCL.Behave.init(MCL.World);
  if (MCL.BlockEntities && MCL.BlockEntities.init) MCL.BlockEntities.init();
  MCL.EntityList.init(); MCL.Ai.init(); if (MCL.Spawn && MCL.Spawn.init) MCL.Spawn.init();
  MCL.Breed.init(); MCL.Combat.init && MCL.Combat.init();
  for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) { const c = MCL.World.makeChunk(cx, cz); c.state = MCL.CH.GENERATED; MCL.World.chunks.set(MCL.World.key(cx, cz), c); }
  let LIVING = { has: () => true };
  const Ph = MCL.Phys || MCL.Physics, W = MCL.World, EL = MCL.EntityList, R = MCL.Reg;
  const clear = () => { for (let x = -4; x <= 8; x++) for (let z = -4; z <= 4; z++) for (let y = 60; y < 75; y++) W.setBlock(x, y, z, 0); };
  const floor = (y) => { for (let x = -4; x <= 8; x++) for (let z = -4; z <= 4; z++) W.setBlock(x, y, z, stone); };
    const mk = (t, x, y, z) => { const e = EL.spawn(t, x, y, z); if (e) { if (LIVING.has(t)) { e.ai && (e.ai = null); try { EL.tickMob(e); } catch (err) { /* the tick only has to run the per-tick step rule */ } e.x = x; e.y = y; e.z = z; } e.vx = e.vy = e.vz = 0; e.onGround = true; e.fallDistance = 0; } return e; };
  const slab = MCL.States.stateOf('stone_slab') | 0, stone = MCL.States.stateOf('stone') | 0;
  const eng = {
    step(t) { clear(); floor(64); const e = mk(t, 0.5, 65, 0.5); if (!e) return null; return e.stepHeight !== undefined ? e.stepHeight : (LIVING.has(t) ? Ph.STEP : 0); },   // non-living (fangs, spit, knot) never go through Ph.move: no step at all
    climbs(t, rise) {
      // noClip mob: its own tick sets the position and never reaches Ph.move, so assert that exclusion instead of walking it
      if (NOCLIP.has(t)) { const m = EL.motionFor(t); return !!m && m[0] === 0 && m[1] === 1; }
      clear(); floor(64);
      if (rise === 1) for (let z = -4; z <= 4; z++) W.setBlock(2, 65, z, stone); else for (let z = -4; z <= 4; z++) W.setBlock(2, 65, z, slab);
      const e = mk(t, 0.5, 65, 0.5); if (!e) return null; if (!LIVING.has(t) && e.stepHeight === undefined) return false;
      const hw = (e.width || 0.6) / 2; if (hw > 1.2) { e.x = 2 - hw - 0.3; }   // wide mobs (ghast, giant) would start overlapping the rise; back them off   // never moved by Ph.move: cannot climb

      for (let i = 0; i < 20; i++) { e.onGround = true; Ph.move(e, 0.2, -0.0784, 0); } return e.x > (hw > 1.2 ? 2 : 2.5);   // walked over the 1-wide rise (blocked ones stop at x = 1.7)
    },
    fall(t, d) { clear(); floor(64); const e = mk(t, 0.5, 65, 0.5); if (!e) return null; e.pendingFallDamage = 0; Ph.landed(e, d, -1); return e.pendingFallDamage; },
    jump(t) { clear(); floor(64); const e = mk(t, 0.5, 65, 0.5); if (!e) return null; e.jumping = true; e.onGround = true; e.vy = 0; const f = Ph.JUMP * Ph.jumpFactorOf(e); return e.jumpVelocity !== undefined ? e.jumpVelocity : f; },
  };
  const all = Object.keys(JSON.parse(read(join(HERE, 'mobl3-mobs.json'))).mobs);
  const [a, b] = (process.env.MOBPROOF_SLICE || '1-46').split('-').map(Number);
  const roster = all.slice(a - 1, b);
  const falls = fallRows(read(join(HERE, 'golden/fall-entities-1.18.2.tsv')));
  const LIVING_SET = new Set(); const facts = {}; for (const m of roster) { const t = ALIAS[m] || m; if (falls[t]) facts[t] = stepFacts(falls[t].cls); }
  for (const t of Object.keys(facts)) if (facts[t].living) LIVING_SET.add(t);
  LIVING = LIVING_SET;
  const res = prove(roster, facts, falls, eng);
  const dir = process.argv[2] || join(HERE, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
  const fp = join(dir, 'step.json'); let prev = {}; if (existsSync(fp)) { try { prev = JSON.parse(read(fp)); } catch {} }
  res.__sha = process.env.MCLITE_SHA || 'local'; writeFileSync(fp, JSON.stringify(Object.assign(prev, res), null, 1));
  const bad = roster.filter((m) => res[m].failed.length);
  for (const m of bad) console.log('FAIL ' + m + ': ' + res[m].failed.join('; '));
  console.log(`mobproofstep ok: ${roster.length} mobs, ${bad.length} with mismatches`);
  process.exit(bad.length ? 1 : 0);
}
