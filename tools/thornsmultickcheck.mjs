#!/usr/bin/env node
// thornsmultickcheck.mjs — #13441: ThornsEnchantment.onUserDamaged through EnchantmentHelper.onUserDamaged
// (.decomp enchantment/ThornsEnchantment.java, EnchantmentHelper.java:152-161, :262-278): every thorns piece runs
// its own roll; chooseEquipmentWith draws nextInt(n) first; armor is hit even with no attacker.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(MCLITE_ROOT, 'assets', f)).toString('base64');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const okAv = (c, m) => { breaks++; if (c) console.log('   ✓ break caught: ' + m); else fails.push('anti-vacuity: ' + m); };
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07q_effects.js', '14j_combat.js'], dom: true });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
const ES = M.Effects, Iv = M.Inventory;
const seq = (v) => { let i = 0; const f = () => v[Math.min(i++, v.length - 1)]; f.n = () => i; return f; };
const mk = (lv) => { const d = { inventory: Iv.create() };
  lv.forEach((l, i) => { if (l) Iv.setItem(d.inventory, Iv.ARMOR_START + i, Iv.stack('iron_chestplate', 1, 0, { Enchantments: [{ id: 'thorns', lvl: l }] })); });
  return d; };
const run = () => {
  // two pieces (feet L1, legs L3): draws = pick, float, [dmg] per piece = pick,f1(0.1<0.15),dmg, pick,f3,dmg
  const hits = []; M.Combat.hurt = (t, a) => { hits.push(a); return true; };
  const d = mk([1, 3]); const r = seq([0, 0.1, 0, 0.99, 0.9, 0, 0.0, 0.0]);
  const out = ES.thornsOnUserDamaged(d, { health: 20 }, r);
  return { out, hits, n: r.n(), d };
};
const a = run();
ok(a.out === true, 'two thorns pieces: reports a trigger');
ok(a.n === 3 + 2, `piece 1 triggers (pick,float,dmg=3 draws), piece 2 fails its float (pick,float=2 draws): ${a.n} draws`);
ok(a.hits.length === 1, `only one retaliation (${a.hits.length})`);
// no attacker: still damages the armor, no dmg draw
{ const d = mk([0, 0, 3]); const r = seq([0, 0.0]);
  const o = ES.thornsOnUserDamaged(d, null, r);
  ok(o === true && r.n() === 2, `null attacker: armor still hit, draws pick+float only (${r.n()})`); }
// a break: the old single-piece "max, last" shape fails the draw count
okAv((() => { const orig = ES.thornsOnUserDamaged; ES.thornsOnUserDamaged = function (d, at, r) { return orig.call(ES, mk([0, 0, 3]), at, r); };
  const rr = run(); ES.thornsOnUserDamaged = orig; return rr.n !== 5; })(), 'collapsing to one piece changes the draw count');
okAv((() => { const d = mk([1, 3]); const r = seq([0.5, 0.5]); return ES.thornsOnUserDamaged(d, null, r) === false && r.n() === 4; })(), 'floats at 0.5 fail both pieces (4 draws)');
console.log(fails.length ? fails.join('\n') : '');
console.log(`thornsmultickcheck: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
