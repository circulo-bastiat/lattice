#!/usr/bin/env node
// summonvariantcheck.mjs — #14850: /summon and /data read and write the horse/llama Variant (and llama Strength) tags.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; if (c) { pass++; void 0; } else fails.push('anti-vacuity: ' + m); };

const EXTRA = ['02g_items.js', '02h_recipes.js', '07e_loot.js', '02j_sounds.js', '16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '07y_equip.js', '07r_mount.js', '07ze_llama.js', '02l_advancements.js','15g_gamerules.js','15g_commands.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
initRegistry(M);
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
{
  const raw = readFileSync(join(MCLITE_ROOT, 'assets', 'lang.bin'));
  M.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
}
{
  const meta = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8'));
  M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
}
M.Entities.init();
const W = M.World, EL = M.EntityList, Sp = M.Spawn, Diff = M.Diff, C = M.Commands;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {} };
M.DATA.gameRules = {}; for (const line of readFileSync(join(MCLITE_ROOT, 'tools', 'golden', 'gamerules-1.18.2.tsv'), 'utf8').split(/\r?\n/)) { if (!line || line.startsWith('#')) continue; const c = line.split('\t'); if (c.length >= 3) M.DATA.gameRules[c[0]] = { t: c[1] === 'integer' ? 'i' : 'b', d: c[2] }; }
M.Adv.init({ advancements: readFileSync(join(MCLITE_ROOT,'assets','advancements.bin')).toString('base64'), advancementsBytes: JSON.parse(readFileSync(join(MCLITE_ROOT,'assets','advancements.meta.json'),'utf8')).rawBytes });
C.build();
const run = (l) => C.run(l, M.Player, {});
let last = null; const spawn = EL.spawn;
EL.spawn = function (...a) { const e = spawn.apply(this, a); last = e; return e; };
const Mn = M.Mount;
const summon = (type, tag) => { last = null; const r = run(`/summon ${type} 0 64 0 ${tag}`); ok(r.ok && last, `summon ${type} ${tag}: ${JSON.stringify(r.error)}`); return last; };
const get = (type, path) => { const r = run(`/data get entity @e[type=${type},limit=1] ${path}`); return r.ok ? r.lines[0].split('entity data: ')[1] : r.error.key; };
const clear = () => run('/kill @e[type=!player]');

// colour 3, marking 2 -> 3 | 2<<8 = 515; a missing Variant is 0 (white, no marking), never a fresh roll
for (const [tag, v, colour, marking] of [['{Variant:515}', 515, 3, 2], ['{Variant:0}', 0, 0, 0], ['{Tame:1b}', 0, 0, 0], ['{}', 0, 0, 0], ['{Variant:1545}', 1545, 2, 1]]) {
  for (let i = 0; i < 12; i++) {   // repeated: a surviving random roll cannot pass by luck
    const h = summon('horse', tag);
    if (!ok(h.variant === v && Mn.horseColor(h) === colour && Mn.horseMarking(h) === marking, `horse ${tag}: variant ${h.variant} colour ${Mn.horseColor(h)} marking ${Mn.horseMarking(h)}`)) break;
    clear();
  }
}
let h = summon('horse', '{Variant:515}');
ok(get('horse', 'Variant') === '515', 'data get horse Variant: ' + get('horse', 'Variant'));
run('/data merge entity @e[type=horse,limit=1] {Variant:260}');
ok(h.variant === 260 && get('horse', 'Variant') === '260', 'data merge horse Variant: ' + h.variant);
run('/data merge entity @e[type=horse,limit=1] {Tame:1b}');
ok(h.variant === 260, 'an unrelated merge keeps Variant: ' + h.variant);
okAv(!(Mn.horseColor(h) === 3 && Mn.horseMarking(h) === 2), 'the old colour/marking must no longer read back');
clear();
for (const type of ['llama', 'trader_llama']) {
  const l = summon(type, '{Variant:2,Strength:4,ChestedHorse:1b}');
  ok(l.variant === 2 && l.strength === 4 && (type !== 'llama' || l.mountItems.length === 14), `${type}: ${l.variant} ${l.strength} ${l.mountItems && l.mountItems.length}`);
  ok(get(type, 'Variant') === '2' && get(type, 'Strength') === '4', `${type} data get: ${get(type, 'Variant')} ${get(type, 'Strength')}`);
  run(`/data merge entity @e[type=${type},limit=1] {Variant:9,Strength:9}`);
  ok(l.variant === 3 && l.strength === 5, `${type} merge clamps: ${l.variant} ${l.strength}`);
  okAv(get(type, 'Variant') !== '2' && get(type, 'Strength') !== '4', type + ' stale values must not read back');
  clear();
  for (let i = 0; i < 12; i++) {
    const b = summon(type, '{}');
    if (!ok(b.variant === 0 && b.strength === 1, `${type} {}: ${b.variant} ${b.strength}`)) break;
    clear();
  }
}
// a passenger tag is read the same way
last = null; run('/summon pig 0 64 0 {Passengers:[{id:"minecraft:llama",Variant:1,Strength:3}]}');
ok(last && last.type === 'llama' && last.variant === 1 && last.strength === 3, 'passenger llama: ' + (last && [last.type, last.variant, last.strength]));
// without a tag the spawn still initialises (rolls vary)
const seen = new Set(); for (let i = 0; i < 40; i++) { seen.add(summon('horse', '').variant); clear(); }
okAv(seen.size > 1, 'untagged summon still rolls: ' + [...seen]);
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
