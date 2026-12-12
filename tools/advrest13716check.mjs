#!/usr/bin/env node
// advrest13716check.mjs — #13716: adventure/walk_on_powder_snow_with_leather_boots (Player.tick location trigger, stepping_on +
// equipment.feet) and husbandry/obtain_netherite_hoe (Inventory.add -> Survival.inventoryChanged) through the real call sites.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => readFileSync(join(ROOT, 'src', f + '.js'), 'utf8');
const aj = (f) => JSON.parse(readFileSync(join(ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(ROOT, 'assets', f)).toString('base64');
const meta = aj('advancements.meta.json');
const mut = (s, a, b) => { if (!s.includes(a)) throw new Error('anchor gone: ' + a); return s.replace(a, b); };

function engine(src) {
  const NS = {};
  for (const f of ['00_ns', '01_util', '01b_inflate', '02_blocks', '02b_registry', '02c_states', '02f_tags', '02g_items', '14f_inventory'])
    new Function('MCL', rd(f))(NS);
  new Function('MCL', src.adv)(NS);
  new Function('MCL', src.sv)(NS);
  NS.Reg.init({ runtime: b64('block-runtime.bin'), runtimeBytes: aj('block-runtime.meta.json').rawBytes,
    geometry: b64('block-geometry.bin'), geometryBytes: aj('block-geometry.meta.json').rawBytes,
    tileAlpha: aj('block-tiles.meta.json').alpha, tags: b64('tags.bin'), tagsBytes: aj('tags.meta.json').blobBytes });
  NS.Items.init({ items: b64('items.bin'), itemsBytes: aj('items.meta.json').rawBytes });
  NS.Adv.init({ advancements: b64('advancements.bin'), advancementsBytes: meta.rawBytes });
  // the location-trigger block of Player.tick, cut out of the real source
  const p = src.player, a = p.indexOf('P.age = (P.age | 0) + 1;'), b = p.indexOf('// PLAN G10d');
  if (a < 0 || b < 0) throw new Error('Player.tick call site anchors gone');
  NS.tickLocation = new Function('P', 'NS', p.slice(a, b));
  return NS;
}
let asserted = 0;
function verify(NS) {
  const f = [], no = (c, m) => { asserted++; if (!c) f.push(m); };
  const Inv = NS.Inventory, IT = NS.Items, S = NS.States;
  const done = (P, id) => P.advancements.getProgress(NS.Adv.manager.get(id)).isDone();
  const powder = S.stateOf('powder_snow'), stone = S.stateOf('stone');
  const mk = (under, boots) => {
    const P = { x: 10.5, y: 64, z: 10.5, age: 19, dimension: 'overworld', inventory: Inv.create ? Inv.create() : { slots: new Array(Inv.SIZE), selected: 0 },
      advancements: new NS.Adv.Tracker({}) };
    for (let i = 0; i < Inv.SIZE; i++) P.inventory.slots[i] = Inv.EMPTY || null;
    if (boots) P.inventory.slots[Inv.ARMOR_START] = Inv.stack(IT.of(boots), 1, 0);
    NS.World = { getBlock: (x, y, z) => (y === 63 ? under : 0), biomeAt: () => 0, getLight: () => 0 };
    return P;
  };
  const WID = 'minecraft:adventure/walk_on_powder_snow_with_leather_boots';
  const tick = (P) => NS.tickLocation(P, NS);
  let P = mk(powder, 'leather_boots'); tick(P);
  no(done(P, WID), 'leather boots on powder snow did not grant');
  P = mk(powder, 'leather_boots'); P.age = 5; tick(P);
  no(!done(P, WID), 'granted off the age%20 tick');
  P = mk(stone, 'leather_boots'); tick(P);
  no(!done(P, WID), 'leather boots on stone granted');
  P = mk(powder, 'iron_boots'); tick(P);
  no(!done(P, WID), 'iron boots on powder snow granted');
  P = mk(powder, null); tick(P);
  no(!done(P, WID), 'bare feet on powder snow granted');
  // netherite hoe through the pickup path
  const HID = 'minecraft:husbandry/obtain_netherite_hoe';
  P = mk(stone, null);
  NS.Survival.inventoryChanged(P);
  Inv.add(P.inventory, Inv.stack(IT.of('netherite_pickaxe'), 1, 0));
  NS.Survival.inventoryChanged(P);
  no(!done(P, HID), 'a netherite pickaxe granted obtain_netherite_hoe');
  Inv.add(P.inventory, Inv.stack(IT.of('netherite_hoe'), 1, 0));
  NS.Survival.inventoryChanged(P);
  no(done(P, HID), 'picking up a netherite hoe did not grant');
  return f;
}
const SRC = { adv: rd('02l_advancements'), sv: rd('14d_survival'), player: rd('14_player') };
const fails = verify(engine(SRC));
const m = (k, a, b) => Object.assign({}, SRC, { [k]: mut(SRC[k], a, b) });
const mutants = [
  ['stepping_on ignored', m('adv', 'if (has(j.stepping_on) &&', 'if (false &&')],
  ['no equipment', m('adv', 'var eq = e && NS.Adv.equipmentOf ? NS.Adv.equipmentOf(e) : e && e.equipment;', 'var eq = e && e.equipment;')],
  ['wrong feet slot', m('adv', "['feet', A]", "['feet', A + 1]")],
  ['raw state from blockAt', m('player', 'NS.Adv.blockSubject(Wd.getBlock(x, y, z))', 'Wd.getBlock(x, y, z)')],
  ['no location tick', m('player', 'P.age % 20 === 0 && P.advancements', 'false && P.advancements')],
  ['no inventory trigger', m('sv', "A.trigger(e, 'minecraft:inventory_changed'", "0 && A.trigger(e, 'minecraft:inventory_changed'")],
];
let caught = 0;
for (const [name, s] of mutants) {
  let bad; try { bad = verify(engine(s)); } catch (e) { bad = [e.message]; }
  if (bad.length) { caught++; console.log('   ✓ broken (' + name + ') → ' + bad[0]); } else fails.push('mutant NOT caught: ' + name);
}
if (fails.length) { console.log('advrest13716check: FAIL'); fails.forEach((x) => console.log('   x ' + x)); process.exit(1); }
console.log(`assertions passed ..... ${asserted}`);
console.log(`advrest13716check: OK — ${caught} breaks caught`);
