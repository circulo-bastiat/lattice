#!/usr/bin/env node
// piglin13636check.mjs -- #13636 AUDIT-B9-R18: PiglinBrain.becomeAngryWith (HUNTED_RECENTLY for a hoglin target) and
// PiglinEntity.zombify/MobEntity.convertTo (invulnerable/canPickUpLoot/customNameVisible carry over). Proves it can fail.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT, initRegistry } from './loadsrc.mjs';
let pass = 0; const fails = []; let breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const ASSETS = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '09b_sky.js', '14b_physics.js',
  '14f_inventory.js', '07h_entities.js', '07y_equip.js', '07ox_enchhelper.js', '07i_entitylist.js', '07l_spawn.js',
  '07m_breed.js', '14i_hand.js', '14j_combat.js', '14d_survival.js', '07zk_undead.js', '07q_effects.js', '07k_goals.js',
  '07zz_xporb.js', '07s_raid.js', '07j_entityrender.js', '07zzf_piglin.js', '07zzg_hoglin.js', '14e_gamemode.js'], dom: false });
if (initRegistry) initRegistry(M);
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.Entities.init(); M.EntityList.init(); M.Equip.init();
if (M.Breed && M.Breed.init) M.Breed.init();
if (M.EnchHelper && M.EnchHelper.init) M.EnchHelper.init();
if (M.Effects && M.Effects.init) M.Effects.init();
if (M.Xp && M.Xp.init) M.Xp.init();
M.Combat.init();
if (M.Ai && M.Ai.init && !M.Ai.ready) M.Ai.init();
const EL = M.EntityList, Eq = M.Equip, IT = M.Items, Iv = M.Inventory, Pg = M.Piglin, Hg = M.Hoglin, T = M.Tags;
Pg.init();
if (Hg && Hg.init) Hg.init();
const clear = () => { EL.list.length = 0; };
function run() {
  clear();
  const r = { out: {} };
  const p = EL.spawn('piglin', 0.5, 64, 0.5); p.pgClock = 5;
  const h = EL.spawn('hoglin', 2.5, 64, 0.5);
  delete p.pgHuntedUntil;   // initialize already rolled one
  Pg.becomeAngryWith(p, h);
  r.hunted = p.pgHuntedUntil !== undefined;
  const q = EL.spawn('piglin', 0.5, 64, 4.5); q.pgClock = 5; q.invulnerable = true; q.canPickUpLoot = true; q.customName = 'x'; q.customNameVisible = true;
  const z = Pg.zombify(q);
  r.inv = !!(z && z.invulnerable); r.loot = !!(z && z.canPickUpLoot); r.vis = !!(z && z.customNameVisible);
  return r;
}
const good = () => { const r = run(); return r.hunted && r.inv && r.loot && r.vis; };
ok(good(), 'hoglin anger remembers hunting; zombify carries invulnerable/canPickUpLoot/customNameVisible');
const oa = Pg.becomeAngryWith;
Pg.becomeAngryWith = function (e, t) { const u = e.pgHuntedUntil; oa(e, t); e.pgHuntedUntil = u; };
if (!good()) { breaks++; console.log('   ✓ break caught: no rememberHunting'); } else fails.push('anti-vacuity: hunting memory unnoticed');
Pg.becomeAngryWith = oa;
const oz = Pg.zombify;
Pg.zombify = function (e) { const z = oz(e); if (z) { z.invulnerable = false; z.canPickUpLoot = false; z.customNameVisible = false; } return z; };
if (!good()) { breaks++; console.log('   ✓ break caught: flags dropped'); } else fails.push('anti-vacuity: flags unnoticed');
Pg.zombify = oz;
console.log('\n================ piglin13636check ================');
console.log(` assertions passed .. ${pass}`);
console.log(` failures ........... ${fails.length}`);
for (const f of fails) console.log('  ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
process.exit(fails.length ? 1 : 0);
