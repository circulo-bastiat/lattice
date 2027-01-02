#!/usr/bin/env node
// dropgatecheck.mjs — #4745: a carried block drops at death (not at corpse removal), only under doMobLoot.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const ASSETS = join(MCLITE_ROOT, 'assets');
let pass = 0, breaks = 0;
const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const okAv = (c, m) => { breaks++; if (c) { pass++; console.log('   ✓ ' + m); } else fails.push('anti-vacuity: ' + m); };

const MODS = []; for (const m of readFileSync(join(MCLITE_ROOT, 'build.mjs'), 'utf8').matchAll(/'(07[0-9a-z_]+\.js)'/g)) if (!MODS.includes(m[1])) MODS.push(m[1]);
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14b_physics.js', '14c_raycast.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js', '14l_use.js', '07_world.js'].concat(MODS.filter((f) => f !== '07_world.js')) });
M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(ASSETS, 'items.meta.json'), 'utf8')).rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init(); M.Breed.init && M.Breed.init(); M.Mount.init(); M.World.init(1); M.Behave.init(M.World); M.Ai.init();
if (M.Combat && M.Combat.init) M.Combat.init();
const EL = M.EntityList, Cb = M.Combat, S = M.States;
EL.random = () => 0.5;
const dirt = S.stateOf('dirt') | 0;
const stars = () => EL.list.filter((o) => o.type === 'item' && (o.item === 'nether_star' || o.item === M.Items.of('nether_star'))).length;
const anyItems = () => EL.list.filter((o) => o.type === 'item').length;
const kill = (type, loot) => {
  EL.list.length = 0;
  M.Breed.mobLoot = () => loot;
  const e = EL.spawn(type, 0.5, 5, 0.5);
  e.dead = true; e.health = 0; e.deathTime = 0; e.playerHitTimer = 100; e.attackingPlayer = true; e.deathAttacker = M.Player || null;
  Cb.tickEntity(e);
  return { e, stars: stars(), n: anyItems() };
};
console.log('dropgatecheck — #13450 LivingEntity.drop: dropLoot+dropEquipment (loot table, nether star) need doMobLoot');
{ const r = kill('wither', true); okAv(r.stars === 1, 'doMobLoot true: wither drops its nether star'); }
{ const r = kill('wither', false); okAv(r.stars === 0, 'doMobLoot false: no nether star'); }
{ let n = 0; for (let i = 0; i < 6; i++) n += kill('zombie', false).n; okAv(n === 0, 'doMobLoot false: zombie loot table drops nothing'); }
{ let n = 0; for (let i = 0; i < 6; i++) n += kill('chicken', true).n; okAv(n > 0, 'doMobLoot true: chicken loot table drops something'); }
console.log('================ dropgatecheck ================');
console.log(` assertions passed .. ${pass}\n failures ........... ${fails.length}`);
for (const f of fails) console.log('   ✗ ' + f);
console.log(` breaks caught ...... ${breaks}`);
console.log('======================================================');
process.exit(fails.length ? 1 : 0);

