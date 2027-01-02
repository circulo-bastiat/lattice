#!/usr/bin/env node
// piglinbabyadmirecheck.mjs — #13635: PiglinBrain.consumeOffHandItem's BABY branch (.decomp PiglinBrain.java:360-385).
// A baby never barters: tryEquip the offhand item, else barter/drop the main-hand item and move the offhand item there.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT, initRegistry } from './loadsrc.mjs';
const ASSETS = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');
let pass = 0; const fails = []; let breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; ok(c, "anti-vacuity: " + m); };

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
const EL = M.EntityList, Eq = M.Equip, IT = M.Items, Pg = M.Piglin;
Pg.init();
const nm = (s) => (s ? IT.nameOf(s.i) : null);
const items = () => EL.list.filter((o) => o.type === 'item' && !o.removed).map((o) => IT.nameOf(o.item));
function run(baby, mainName, brk) {
  EL.list.length = 0;
  const prev = EL.random; EL.random = () => (baby ? 0.1 : 0.9);
  const p = EL.spawn('piglin', 0.5, 64, 0.5, { spawnReason: 'structure' }); EL.random = prev;
  p.isBaby = baby;
  Eq.setEquipped(p, IT.MAINHAND, mainName ? Eq.stackOf(mainName) : null);
  Eq.setEquipped(p, IT.OFFHAND, Eq.stackOf('gold_ingot'));
  Pg.setAdmiring(p);
  if (brk) brk(p);
  Pg.consumeOffHand(p, true);
  return { main: nm(Eq.getEquipped(p, IT.MAINHAND)), off: nm(Eq.getEquipped(p, IT.OFFHAND)), dropped: items() };
}
const b = run(true, null);
ok(b.main === 'gold_ingot' && b.dropped.length === 0, 'baby admiring an ingot equips it, no barter drop (got ' + JSON.stringify(b) + ')');
const b2 = run(true, 'stick');
ok(b2.main === 'gold_ingot' && b2.dropped.join() === 'stick', 'baby with a stick: golden ingot replaces it, stick dropped (tryEquip) (got ' + JSON.stringify(b2) + ')');
const a = run(false, null);
ok(a.main === null && a.dropped.length >= 1, 'adult barters: a drop, main hand untouched (got ' + JSON.stringify(a) + ')');
// anti-vacuity: break the data (a baby flagged adult) and the baby assertion must fail
const r = run(true, null, (p) => { p.isBaby = false; });
okAv(!(r.main === 'gold_ingot' && r.dropped.length === 0), 'a baby treated as adult is caught by the baby assertion');
const r2 = run(false, null, (p) => { p.isBaby = true; });
okAv(!(r2.main === null && r2.dropped.length >= 1), 'an adult treated as baby is caught by the adult assertion');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
if (fails.length) { fails.forEach((f) => console.log('  - ' + f)); process.exit(1); }
console.log('PASS piglinbabyadmirecheck: ' + pass + ' assertions, 0 failures, ' + breaks + ' breaks caught');
