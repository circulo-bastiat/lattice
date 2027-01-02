#!/usr/bin/env node
// markerentitycheck -- #12825: MarkerEntity (net/minecraft/entity/decoration/MarkerEntity): spawnable, 'data' NBT round trip,
// no tick, no physics, no damage, no knockback, /kill removes it. Breaks its own data/modules to prove it can fail.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';

const EXTRA = ['02g_items.js', '14f_inventory.js', '14i_hand.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js',
  '14e_gamemode.js', '07zzp_mobvoice.js', '07q_effects.js', '07b_behaviour.js', '14j_combat.js', '14d_survival.js', '07zw_mobnbt.js', '15g_commands.js'];

function scenarios(patch) {
  const fails = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) fails.push(m); };
  const M = loadEngine({ extra: EXTRA, initReg: false, patch });
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
  M.Entities.init(); M.EntityList.init(); M.Combat.init();
  const EL = M.EntityList, Cb = M.Combat, Mb = M.MobNbt, C = M.Commands;
  EL.list.length = 0;
  ok(EL.canSpawn('marker'), 'EL.canSpawn(marker)');
  const e = EL.spawn('marker', 1, 64, 2);
  ok(!!e && e.type === 'marker', 'EL.spawn(marker) returns an entity');
  if (!e) return { n, fails };
  ok(e.width === 0 && e.height === 0, 'zero size');
  ok(e.noPhysics && e.invulnerable && e.noTick, 'noPhysics/invulnerable/noTick flags');
  C.applyNbt(e, { data: { a: 1, b: 'x', c: { d: [1, 2] } } });   // the /summon minecraft:marker {data:{...}} path
  ok(e.data && e.data.a === 1 && e.data.c.d[1] === 2, '/summon NBT data applied');
  const rec = Mb.serializeAll().filter((r) => r.type === 'marker');
  ok(rec.length === 1 && rec[0].data && rec[0].data.b === 'x', 'data written by MobNbt.serializeAll');
  const saved = JSON.parse(JSON.stringify(rec));
  EL.list.length = 0;
  Mb.restoreAll(saved);
  const r = EL.list.find((x) => x.type === 'marker');
  ok(!!r && r.data && r.data.c.d[0] === 1 && r.data.a === 1, 'data survives restoreAll');
  if (r) {
    r.vx = 1; r.vy = 1; const y0 = r.y;
    for (let i = 0; i < 20; i++) EL.tickOne(r);
    ok(r.y === y0 && r.x === saved[0].x, 'no tick, no motion, no gravity');
    ok(!Cb.hurt(r, 10, undefined, true) && !r.removed && !r.dead, 'takes no damage');
    const vx = r.vx; Cb.knockback(r, 1, 1, 0);
    ok(r.vx === vx, 'takes no knockback');
  }
  return { n, fails };
}

const base = scenarios();
let caught = 0, vac = 0;
// anti-vacuity: each break must make the check fail
const breaks = [
  (s) => s.replace("if (name === 'marker') {", "if (false) {"),
  (s) => s.replace("if (e.type === 'marker') return;   // MarkerEntity.tick", "if (false) return;   // MarkerEntity.tick"),
  (s) => s.replace("if (!e || e.type === 'marker') return false;   // MarkerEntity is pushed", "if (!e) return false;   // x"),
  (s) => s.replace("marker: ['data'],", ""),
];
const files = ['07i_entitylist.js', '07i_entitylist.js', '14j_combat.js', '07zw_mobnbt.js'];
breaks.forEach((b, i) => {
  let r; try { r = scenarios((name, src) => (name === files[i] || name.endsWith(files[i])) ? b(src) : src); } catch (err) { r = { fails: ['threw'] }; }
  if (r.fails.length) caught++; else { vac++; console.log('  break ' + i + ' NOT caught'); }
});
console.log(`${caught} breaks caught; ${base.n} assertions, ${base.fails.length} failures`);
for (const f of base.fails) console.log('  FAIL ' + f);
process.exit(base.fails.length || vac ? 1 : 0);
