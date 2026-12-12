#!/usr/bin/env node
// potionfullinvcheck.mjs - #13454 (14l vs PotionItem.finishUsing): a stack of potions drunk with a full inventory
// LOSES the glass bottle (insertStack only, no dropItem); honey bottle (HoneyBottleItem) does drop it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(MCLITE_ROOT, 'assets', f)).toString('base64');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const load = (patch) => {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07q_effects.js', '07z_potion.js', '14d_survival.js', '14l_use.js'], patch, dom: false });
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  return M;
};
function scenario(NS, item, tag) {
  const Iv = NS.Inventory, drops = [];
  NS.EntityList = Object.assign(NS.EntityList || {}, { dropStack: (x, y, z, n, c) => drops.push(n) });
  const inv = Iv.create();
  for (let i = 0; i < Iv.SIZE; i++) Iv.setItem(inv, i, Iv.stack('cobblestone', 64, 0));
  Iv.setItem(inv, 0, Iv.stack(item, 2, 0, tag));
  const P = { mode: 0, instabuild: false, slot: 0, inventory: inv, food: 10, saturation: 0, health: 10, effects: {}, x: 0, y: 0, z: 0, exhaustion: 0, maxHealth: 20 };
  NS.Use.drinkStart(P, Iv.getItem(inv, 0)); NS.Use.drinkFinish(P);
  return drops.length;
}
console.log('potionfullinvcheck - #13454');
let r = scenario(load(), 'potion', { Potion: 'minecraft:regeneration' });
ok(r === 0, 'potion: full inventory drops nothing (bottle lost)');
r = scenario(load(), 'honey_bottle', null);
ok(r === 1, 'honey: bottle dropped');
const from = "else Iv.add(P.inventory, Iv.stack('glass_bottle', 1, 0)); }   // PotionItem";
const to = "else giveRemainder(P, 'glass_bottle'); }   // PotionItem";
let hit = false, rr;
try { rr = scenario(load((f, s) => { if (f === '14l_use.js' && s.includes(from)) { hit = true; return s.replace(from, to); } return s; }), 'potion', { Potion: 'minecraft:regeneration' }); } catch (e) { rr = -1; }
if (hit && rr !== 0) { breaks++; console.log('   ✓ potion drop restored caught'); } else fails.push('anti-vacuity not caught (matched=' + hit + ')');
console.log('   ' + pass + ' checks passed, ' + fails.length + ' failures, ' + breaks + ' breaks caught');
if (fails.length) { for (const f of fails) console.log('   ✗ ' + f); process.exit(1); }
