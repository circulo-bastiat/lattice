#!/usr/bin/env node
// piglinlootgatecheck.mjs — #13635: PiglinEntity.canGather / MobEntity.tickMovement loot gates (.decomp PiglinEntity.java:407,
// MobEntity.java:519): canPickUpLoot() && isAlive && !dead && DO_MOB_GRIEFING, box expand(1,0,1) (no vertical inflate).
// Also pins src's barter table to the jar's piglin_bartering.json (read from jars/1.18.2/1.18.2.jar via unzip).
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
let grief = true;
EL.aiCtx = (e) => ({ mobGriefing: () => grief });
function run(opts) {
  EL.list.length = 0; grief = opts.grief !== false;
  const p = EL.spawn('piglin', 0.5, 64, 0.5, { spawnReason: 'structure' });
  Eq.setEquipped(p, IT.MAINHAND, null); Eq.setEquipped(p, IT.OFFHAND, null);
  p.canPickUpLoot = opts.canPickUpLoot !== false; if (opts.dead) p.dead = true;
  const it = EL.dropStack(0.5, 64 + (opts.dy || 0), 0.5, IT.idOf ? IT.idOf(opts.item || 'golden_sword') : Eq.stackOf(opts.item || 'golden_sword').i, 1);
  const o = EL.list.find((x) => x.type === 'item'); if (o) o.pickupDelay = 0;
  Pg.lootTick(p);
  return { taken: !EL.list.some((x) => x.type === 'item' && !x.removed), main: nm(Eq.getEquipped(p, IT.MAINHAND)), gather: Pg.canGatherItem(p, opts.item || 'golden_sword', 1) };
}
const base = run({});
ok(base.taken, 'baseline: a piglin loots a golden sword at its feet (' + JSON.stringify(base) + ')');
const noLoot = run({ canPickUpLoot: false });
ok(!noLoot.taken && !noLoot.gather, 'CanPickUpLoot:0 piglin loots nothing and canGather is false (' + JSON.stringify(noLoot) + ')');
const noGrief = run({ grief: false });
ok(!noGrief.taken && !noGrief.gather, 'mobGriefing=false: no looting (' + JSON.stringify(noGrief) + ')');
const dead = run({ dead: true });
ok(!dead.taken, 'a dead piglin loots nothing (' + JSON.stringify(dead) + ')');
// vertical box: expand(1,0,1) -> an item 1.5 blocks ABOVE the head (y+1.95+..) is out of reach; the old +-0.5 inflate took items up to 0.5 beyond
const above = run({ dy: 2.2 });
ok(!above.taken, 'item 0.25 above the head top is outside the un-inflated vertical box (' + JSON.stringify(above) + ')');
// vanilla loops every item in the box each tick: two gold nuggets stacks + a golden sword in one tick are all taken
{
  EL.list.length = 0; grief = true;
  const p = EL.spawn('piglin', 0.5, 64, 0.5, { spawnReason: 'structure' });
  Eq.setEquipped(p, IT.MAINHAND, null); Eq.setEquipped(p, IT.OFFHAND, null); p.canPickUpLoot = true;
  const n1 = Eq.stackOf('gold_nugget').i;
  EL.dropStack(0.5, 64, 0.5, n1, 3); EL.dropStack(0.7, 64, 0.5, n1, 2);
  EL.list.forEach((x) => { if (x.type === 'item') x.pickupDelay = 0; });
  Pg.lootTick(p);
  ok(!EL.list.some((x) => x.type === 'item' && !x.removed), 'one lootTick takes every gatherable item in the box (loop, not first-only)');
}
// jar barter table
import { execFileSync } from 'node:child_process';
const jar = JSON.parse(execFileSync('unzip', ['-p', join(MCLITE_ROOT, 'jars/1.18.2/1.18.2.jar'), 'data/minecraft/loot_tables/gameplay/piglin_bartering.json']).toString());
const ents = jar.pools[0].entries, tb = Pg.BARTER_TABLE;
const jn = (e) => e.name.replace('minecraft:', '');
ok(ents.length === tb.length, 'barter table has the jar\'s ' + ents.length + ' entries (got ' + tb.length + ')');
ents.forEach((e, i) => {
  const t = tb[i]; if (!t) return;
  const sc = (e.functions || []).find((f) => f.function === 'minecraft:set_count');
  const nameOk = (jn(e) === t.item) || (jn(e) === 'book' && t.item === 'enchanted_book');
  ok(nameOk && e.weight === t.weight && (sc ? (sc.count.min === t.min && sc.count.max === t.max) : t.min === undefined), 'barter entry ' + i + ' ' + jn(e) + ' matches jar');
});
// anti-vacuity: break the data and the matching assertion must fail
const t2 = tb[6], saved = t2.max; t2.max = 5;
const e6 = ents[6], sc6 = e6.functions[0];
okAv(!(sc6.count.max === t2.max), 'a mutated ender_pearl max is caught by the jar comparison');
t2.max = saved;
okAv(!run({ canPickUpLoot: false }).taken === true, 'the canPickUpLoot=false case differs from the baseline');
okAv(!(run({ dy: 0 }).taken === false), 'an item at the piglin feet is taken (the vertical case is not vacuous)');
okAv((() => { const src = readFileSync(join(MCLITE_ROOT, 'src/07zzf_piglin.js'), 'utf8'); return /EL\.remove\(o\); continue; \}/.test(src) && !/EL\.remove\(o\); return; \}/.test(src); })(), 'the loop (continue, not return) is present in the source');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
if (fails.length) { fails.forEach((f) => console.log('  - ' + f)); process.exit(1); }
console.log('PASS piglinlootgatecheck: ' + pass + ' assertions, 0 failures, ' + breaks + ' breaks caught');
