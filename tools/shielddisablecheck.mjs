#!/usr/bin/env node
// shielddisablecheck.mjs - #14017 (14j/14l vs PlayerEntity.disableShield): getEfficiency is a MAINHAND-slot
// enchantment level, so an offhand shield is disabled by the MAIN-HAND tool's Efficiency, not the shield's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(MCLITE_ROOT, 'assets', f)).toString('base64');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const load = (patch) => {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07y_equip.js', '14j_combat.js', '14d_survival.js', '14l_use.js'], patch });
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  if (M.Equip.init) M.Equip.init();
  return M;
};
function scenario(NS) {
  const Sv = NS.Survival, Use = NS.Use, Iv = NS.Inventory;
  NS.Sound = { play: () => {} };
  const mk = (mainStack) => {
    const P = { x: 0, y: 64, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, onGround: true, slot: 0, instabuild: false };
    P.inventory = Iv.create ? Iv.create() : Iv.newInventory();
    Sv.init(P);
    if (mainStack) Iv.setItem(P.inventory, 0, mainStack);
    Iv.setItem(P.inventory, Iv.OFFHAND, Iv.stack('shield', 1, 0));
    Use.shieldStart(P, Iv.getItem(P.inventory, Iv.OFFHAND), 1); P.useTicks = 5;
    return P;
  };
  const eff5 = Iv.stack('diamond_pickaxe', 1, 0, { Enchantments: [{ id: 'minecraft:efficiency', lvl: 5 }] });
  const out = {};
  let P = mk(eff5);                       // chance 0.25+0.25 = 0.5; roll 0.4 -> disabled
  Use.disableShield(P, false, () => 0.4); out.mainEff = !P.usingItem && P.shieldCooldown === 100;
  P = mk(null);                           // chance 0.25; roll 0.4 -> survives
  Use.disableShield(P, false, () => 0.4); out.noEff = P.usingItem === true;
  return out;
}
console.log('shielddisablecheck - #14017');
const r = scenario(load());
ok(r.mainEff, 'main-hand Efficiency V disables an offhand shield at roll 0.4');
ok(r.noEff, 'without Efficiency a roll of 0.4 keeps the guard');
const brk = (name, file, from, to, key, want) => {
  let hit = false, rr;
  try { rr = scenario(load((f, s) => { if (f === file && s.includes(from)) { hit = true; return s.replace(from, to); } return s; })); } catch (e) { rr = null; }
  const caught = hit && (!rr || String(rr[key]) !== String(want));
  if (caught) { breaks++; console.log('   ✓ ' + name + ' caught'); } else fails.push('anti-vacuity: "' + name + '" not caught (matched=' + hit + ')');
};
brk('efficiency read from shield', '14l_use.js', 'Iv.getItem(P.inventory, P.slot) : null;', 'Use.shieldStack(P) : null;', 'mainEff', true);
brk('efficiency ignored', '14l_use.js', "Cb.enchantLevel(mhs, 'efficiency') : 0;", '0;', 'mainEff', true);
brk('axe bonus missing base', '14l_use.js', 'var chance = 0.25 +', 'var chance = 0.0 +', 'mainEff', true);
console.log('   ' + pass + ' checks passed, ' + fails.length + ' failures, ' + breaks + ' breaks caught');
if (fails.length) { for (const f of fails) console.log('   ✗ ' + f); process.exit(1); }
