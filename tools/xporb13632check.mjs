#!/usr/bin/env node
// xporb13632check.mjs — G21: EXPERIENCE ORBS (src/07zz_xporb.js).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
const VERBOSE = process.argv.includes('--verbose');

let pass = 0, breaks = 0;
const fails = [];
const ok = (c, m) => { if (c) pass++; else if (fails.length < 60) fails.push(m); return c; };
const okAv = (c, m) => { breaks++; if (c) { pass++; if (VERBOSE) console.log('   ✓ ' + m); } else fails.push('anti-vacuity: ' + m); };
const say = (...a) => { if (VERBOSE) console.log(...a); };


const M = loadEngine({
  extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07h_entities.js', '14b_physics.js',
          '07d_mining.js', '07e_loot.js', '07i_entitylist.js', '07y_equip.js', '07m_breed.js',
          '07w_passive.js', '07zd_slime.js', '14d_survival.js', '14j_combat.js', '07ox_enchhelper.js',
          '07p_trade.js', '07zz_xporb.js', '14g_menu.js', '14g2_invclasses.js'],
  initReg: false
});
M.DATA = Object.assign({}, M.DATA, {
  entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8'))
});
M.Entities.init();
{
  const meta = JSON.parse(readFileSync(join(ASSETS, 'items.meta.json'), 'utf8'));
  M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
}
{
  const lootMeta = JSON.parse(readFileSync(join(ASSETS, 'loot.meta.json'), 'utf8'));
  M.Loot.init({ loot: readFileSync(join(ASSETS, 'loot.bin')).toString('base64'), lootBytes: lootMeta.jsonBytes });
}
// a floor at y=64, the entlistcheck/tamecheck idiom -- motion is arithmetic, not terrain
const FLOOR_Y = 64;
M.Physics.shapeAt = (x, y, z) => (y < FLOOR_Y ? M.Physics.FULL_CUBE : null);
M.Physics.blockAt = () => 0; // air: Ph.move reads it for fluids, no World loaded
M.Physics.solidAt = (x, y, z) => M.Physics.shapeAt(x, y, z) !== null;
M.Physics.grounded = (x, y, z, d) => y - d < FLOOR_Y;
M.EntityList.init();
M.Equip.init();
M.Breed.init();
M.Passive.init();
M.Xp.init();

const EL = M.EntityList, Xp = M.Xp, Br = M.Breed;
ok(Xp.ready, 'Xp module reports ready');
if (!Xp.ready) { console.log('\nFAIL  Xp did not initialise'); process.exit(1); }

M.Player = M.Player || { x: 0, y: 70, z: 0, dead: false, EYE: 1.62 };
const fresh = () => { for (const e of EL.list.slice()) EL.remove(e); };
let breaks13 = 0;
const brk = (c, m) => { if (c) breaks13++; else fails.push('anti-vacuity: ' + m); };

// 1. spawn-merge box: Box.of(pos,1,1,1) intersects the orb's own box (half-width 0.125 + 0.5)
for (const [dx, want] of [[0.6, true], [0.7, true], [0.8, false]]) {
  fresh();
  const a = Xp.spawn(0, 70, 0, 7)[0];
  const seed = a.id % 40, r = () => (seed + 0.5) / 40;
  const out = Xp.spawn(dx, 70, 0, 7, r);
  ok((out.length === 0) === want, `spawn at dx=${dx} merges=${want} (got ${out.length === 0})`);
  if (want) brk(a.pickingCount === 2, 'merge raised pickingCount'); else brk(out.length === 1 && a.pickingCount === 1, 'far spawn stays separate');
}

// 2. the 20-tick refresh reads entity age, not orbAge
{
  fresh();
  const o = Xp.spawn(0, 70, 0, 7)[0];
  let calls = 0; const orig = Xp.expensiveUpdate; Xp.expensiveUpdate = () => { calls++; };
  M.Player.dead = true;
  o.restSkipped = false; o.orbAge = 0; o.age = 20; Xp.pull(o);
  ok(calls === 1, 'age 20 (post-increment 21) refreshes although orbAge is 0');
  o.orbAge = 20; o.age = 5; Xp.pull(o);
  ok(calls === 1, 'orbAge 20 with age 5 does not refresh');
  o.restSkipped = true; o.age = 21; Xp.pull(o);
  ok(calls === 2, 'rest path: age already incremented, 21 refreshes');
  brk(calls === 2, 'timing probes count');
  Xp.expensiveUpdate = orig;
}

// 3. target acquisition is strict < 8 blocks; a held target survives exactly 8
{
  fresh();
  const o = Xp.spawn(0, 70, 0, 7)[0];
  M.Player.dead = false; M.Player.x = 8; M.Player.y = 70; M.Player.z = 0;
  o.xpTarget = false; Xp.expensiveUpdate(o);
  ok(o.xpTarget === false, 'player exactly 8 away is not acquired');
  M.Player.x = 7.9; Xp.expensiveUpdate(o);
  ok(o.xpTarget === true, 'player 7.9 away is acquired');
  M.Player.x = 8; Xp.expensiveUpdate(o);
  ok(o.xpTarget === true, 'held target kept at exactly 8');
  brk(o.xpTarget === true, 'target probes count');
}
console.log('xporb13632check — #13632: ' + breaks13 + ' breaks caught');
console.log((fails.length ? 'FAIL' : 'PASS') + '  xporb13632check — ' + pass + ' assertions, ' + fails.length + ' failures');
for (const f of fails) console.log('   x ' + f);
process.exit(fails.length ? 1 : 0);
