#!/usr/bin/env node
// unbreakingdrawcheck (AUDIT-B-12 r6, #13452): Use.damage draws like UnbreakingEnchantment.shouldPreventDamage
// (nextInt(level+1) per point; armor first nextFloat). Breaks its own draw order and prints "<n> breaks caught".
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine } from './loadsrc.mjs';
import { ROOT } from './paths.mjs';
const A = join(ROOT, 'assets');
const b64 = (f) => readFileSync(join(A, f)).toString('base64');
const EXTRA = ['02f_tags.js', '02g_items.js', '14f_inventory.js', '14l_use.js'];
function run(patch) {
  const M = loadEngine({ extra: EXTRA, dom: false, patch });
  M.Items.init({ items: b64('items.bin'), itemsBytes: JSON.parse(readFileSync(join(A, 'items.meta.json'), 'utf8')).rawBytes });
  const f = [];
  for (const [item, armor] of [['diamond_pickaxe', false], ['iron_chestplate', true]]) {
    const mk = () => { const inv = M.Inventory.create(), p = { x: 0, y: 8, z: 0, instabuild: false, inventory: inv, slot: 0 };
      const st = M.Inventory.stack(item, 1); st.t = { Enchantments: [{ id: 'minecraft:unbreaking', lvl: 3 }] }; M.Inventory.setItem(inv, 0, st); return [p, st]; };
    const [p, st] = mk();
    M.Player = M.Player || {}; const R = new M.JRandom(12345n), R2 = new M.JRandom(12345n);
    M.Player.random = R;
    M.Combat = M.Combat || {}; M.Combat.enchantLevel = () => 3;
    M.Use.damage(p, st, 1);
    let prevented = armor && R2.nextFloat() < Math.fround(0.6) ? false : R2.nextInt(4) > 0;
    if (armor && !prevented) { /* float draw happened, no int draw if < .6 */ }
    // after one call both streams must be at the same position: compare the next draw
    if (R.nextInt(1 << 30) !== R2.nextInt(1 << 30)) f.push(item + ': draw count differs from vanilla');
    if ((st.d | 0) !== (prevented ? 0 : 1)) f.push(item + ': damage ' + st.d + ' vs vanilla ' + (prevented ? 0 : 1));
  }
  return f;
}
const base = run();
if (base.length) { console.log('FAIL', base.join('; ')); process.exit(1); }
const brk = [
  (s) => s.replace('rnd.nextInt(ub + 1) > 0', '(rnd.nextDouble() * (ub + 1) | 0) > 0'),
  (s) => s.replace('!(arm && rnd.nextFloat() < Math.fround(0.6)) && ', ''),
];
let caught = 0;
for (const b of brk) { let hit = false; const f = run((f, s) => f === "14l_use.js" ? (() => { const o = b(s); hit = o !== s; return o; })() : s); if (!hit) { console.log("break is a no-op (pattern not found)"); process.exit(1); } if (f.length) caught++; }
console.log(`unbreakingdrawcheck: ${caught} breaks caught of ${brk.length}`);
process.exit(caught === brk.length ? 0 : 1);
