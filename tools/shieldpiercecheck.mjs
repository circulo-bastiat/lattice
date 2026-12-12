#!/usr/bin/env node
// shieldpiercecheck.mjs - #13454 (14l vs LivingEntity.blockedByShield / PlayerEntity.damageShield): a piercing arrow
// ignores the shield; a shield spent by damageShield leaves its own slot and plays item.shield.break.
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
  const sounds = []; NS.Sound = { play: (n) => sounds.push(n) };
  const mk = (dmg) => {
    const P = { x: 0, y: 64, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, onGround: true, slot: 0, instabuild: false };
    P.inventory = Iv.create ? Iv.create() : Iv.newInventory();
    Sv.init(P);
    Iv.setItem(P.inventory, Iv.OFFHAND, Iv.stack('shield', 1, dmg || 0));
    Use.shieldStart(P, Iv.getItem(P.inventory, Iv.OFFHAND), 1); P.useTicks = 5;
    return P;
  };
  const front = { type: 'skeleton', x: 0, y: 64, z: -2 };
  const out = {};
  let P = mk(), h = P.health;
  Sv.hurt(P, 'arrow', 4, front, { pierceLevel: 1 }); out.pierceHurt = (h - P.health) > 0;
  P = mk(); h = P.health;
  Sv.hurt(P, 'arrow', 4, front, { pierceLevel: 0 }); out.plainDmg = h - P.health;
  P = mk(336 - 1); sounds.length = 0;
  Sv.hurt(P, 'mob', 4, front);
  out.gone = Iv.isEmpty(Iv.getItem(P.inventory, Iv.OFFHAND));
  out.breakSound = sounds.includes('item.shield.break');
  out.cancelled = !P.usingItem;
  return out;
}
console.log('shieldpiercecheck - #13454');
const r = scenario(load());
ok(r.pierceHurt, 'piercing arrow is NOT blocked');
ok(r.plainDmg === 0, 'plain arrow is blocked');
ok(r.gone, 'spent shield leaves the offhand slot');
ok(r.breakSound, 'item.shield.break plays');
ok(r.cancelled, 'hold ends');
const brk = (name, file, from, to, key, want) => {
  let hit = false, rr;
  try { rr = scenario(load((f, s) => { if (f === file && s.includes(from)) { hit = true; return s.replace(from, to); } return s; })); } catch (e) { rr = null; }
  const caught = hit && (!rr || String(rr[key]) !== String(want));
  if (caught) { breaks++; console.log('   ✓ ' + name + ' caught'); } else fails.push('anti-vacuity: "' + name + '" not caught (matched=' + hit + ')');
};
brk('pierce ignored', '14l_use.js', 'if (srcEntity && (srcEntity.pierceLevel | 0) > 0) return false;', '', 'pierceHurt', true);
brk('no break sound', '14l_use.js', "NS.Sound.play('item.shield.break', { x: P.x, y: P.y, z: P.z, volume: 0.8", "NS.Sound.play('x', { x: P.x, y: P.y, z: P.z, volume: 0.8", 'breakSound', true);
brk('wrong slot', '14l_use.js', 'slot === undefined ? P.slot : slot', 'P.slot', 'gone', true);
console.log('   ' + pass + ' checks passed, ' + fails.length + ' failures, ' + breaks + ' breaks caught');
if (fails.length) { for (const f of fails) console.log('   ✗ ' + f); process.exit(1); }
