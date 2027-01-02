#!/usr/bin/env node
// dragonfightsavecheck.mjs -- #14736: the EnderDragonFight survives save -> fresh engine load, and W.init drops it.
// Real path: setDimension('the_end') -> kill the dragon -> Save.save -> fresh engine: Save.load, World.init, restoreEndFight,
// MobNbt.restoreAll (finishBoot's order) -> setDimension('the_end'). Breaks its own source and prints "<n> breaks caught".
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const T = dirname(fileURLToPath(import.meta.url)), ASSETS = join(T, '..', 'assets'), SRC = join(T, '..', 'src');
let pass = 0, breaks = 0; const fails = [];
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
console.log('dragonfightsavecheck -- #14736 the dragon fight is saved, loaded and reset');
function build(patch) {
  const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '02n_nbt.js', '07_world.js', '07b_behaviour.js', '07h_entities.js', '07y_equip.js',
    '07i_entitylist.js', '14b_physics.js', '14d_survival.js', '14f_inventory.js', '14i_hand.js', '07q_effects.js', '14j_combat.js', '07k_goals.js',
    '07zw_mobnbt.js', '07zzl_enderdragon.js', '07zzn_endcrystal.js', '07za_explosion.js', '16bs_region.js', '16b_save.js', '16bl_leveldat.js'], patch });
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
  M.Entities.init(); M.EntityList.init(); M.Combat.init(); M.EnderDragon.init(); M.Explosion.init();
  M.Player = { toJSON: () => ({ x: 0, y: 64, z: 0 }), fromJSON: () => false };
  M.Hud = M.Hud || { say() {} };
  M.Save.backend = 'local'; M.Save.frozen = false;
  M.blocks = new Map(); M.World.setBlock = (x, y, z, id) => { M.blocks.set(x + ',' + y + ',' + z, id); return true; };
  M.World.init(1); M.EntityList.list.length = 0;
  return M;
}
const dragons = (M) => M.World.allEntities().filter((e) => e.type === 'ender_dragon' && !e.removed);
const crystals = (M) => M.World.allEntities().filter((e) => e.type === 'end_crystal' && !e.removed);
function run(patch) {
  store.clear();
  const A = build(patch), r = {};
  A.World.setDimension('the_end');
  const f = A.EnderDragon.activeFight;
  f.onDragonKilled(f.dragon);
  for (const e of dragons(A)) A.EntityList.remove(e);
  f.dragon = null;
  r.gw = JSON.stringify(f.gateways); r.ring = crystals(A).length;
  A.World.setDimension('overworld');   // saved from outside the End: the stashed fight must be written
  r.saved = A.Save.save(false);
  const B = build(patch);
  B.Save.load();
  B.World.restoreEndFight(B.Save.dragonFight);
  B.MobNbt.restoreAll(B.Save.mobRecords || []);
  B.World.setDimension('the_end');
  const g = B.EnderDragon.activeFight;
  r.dragons = dragons(B).length; r.crystals = crystals(B).length; r.prev = !!(g && g.previouslyKilled); r.killed = !!(g && g.dragonKilled);
  r.writes = B.blocks.size; r.gwSame = !!g && JSON.stringify(g.gateways) === r.gw;
  B.World.init(2); r.cleared = B.EnderDragon.activeFight === null;
  return r;
}
// a LIVING dragon comes back once, in the End's own fight
function alive(patch) {
  store.clear();
  const A = build(patch);
  A.World.setDimension('the_end'); A.World.setDimension('overworld'); A.Save.save(false);
  const B = build(patch);
  B.Save.load(); B.World.restoreEndFight(B.Save.dragonFight); B.MobNbt.restoreAll(B.Save.mobRecords || []);
  const overworld = B.EnderDragon.activeFight;
  B.World.setDimension('the_end');
  const g = B.EnderDragon.activeFight, d = dragons(B);
  return { n: d.length, c: crystals(B).length, linked: !!(g && d[0] && d[0].dragon && g.dragon === d[0].dragon), leak: !!overworld };
}
// level.dat round trip of the DragonFight compound
function dat(patch) {
  const M = build(patch), L = M.LevelDat;
  const df = { NeedsStateScanning: false, Dragon: '0123abcd-4567-89ab-cdef-0123456789ab', DragonKilled: false, PreviouslyKilled: true, ExitPortalLocation: { X: 0, Y: 61, Z: 0 }, Gateways: [3, 1, 2] };
  const D = M.Nbt.get(M.Nbt.read(M.Nbt.write(L.build(L.fromSave({ dragonFight: df })))), 'Data');
  const canon = (o) => JSON.stringify(o, Object.keys(Object.assign({}, o, o && o.ExitPortalLocation)).sort());
  return canon(L.toSave(D).dragonFight) === canon(df);
}
const good = (r) => r.saved && r.ring === 10 && r.dragons === 0 && r.crystals === 10 && r.prev && r.killed && r.writes === 0 && r.gwSame && r.cleared;
const goodAlive = (r) => r.n === 1 && r.c === 10 && r.linked && !r.leak;
const sub = (file, a, b) => (f, t) => { if (f !== file) return t; if (!t.includes(a)) throw new Error('break text missing: ' + a); return t.replace(a, b); };
try {
  const r = run(), a = alive();
  if (good(r)) pass++; else fails.push('killed dragon after reload: ' + JSON.stringify(r));
  if (goodAlive(a)) pass++; else fails.push('living dragon after reload: ' + JSON.stringify(a));
  if (dat()) pass++; else fails.push('level.dat DragonFight does not round-trip');
  const brk = [
    ['fight not saved', () => !good(run(sub('16b_save.js', 'dragonFight: S.dragonFightToJSON(),', '')))],
    ['W.init keeps the old fight', () => !good(run(sub('07_world.js', 'if (EDi) EDi.activeFight = null;', '')))],
    ['loaded fight respawns the ring', () => !good(run(sub('07_world.js', 'noRing: true', 'noRing: false')))],
    ['restored dragon makes its own fight', () => !goodAlive(alive(sub('07zzl_enderdragon.js', "e.dimension === 'the_end' ? ED.endFight() : null", 'null')))],
    ['level.dat drops DragonFight', () => !dat(sub('16bl_leveldat.js', 'p.dragonFight = fightToNbt(o.dragonFight)', 'void 0'))],
  ];
  for (const [n, caught] of brk) { if (caught()) { breaks++; console.log('   ✓ ' + n); } else fails.push('NOT CAUGHT: ' + n); }
} catch (e) { fails.push('check crashed: ' + e.message + ' @ ' + String(e.stack).split('\n').slice(1, 4).join(' | ')); }
for (const f of fails) console.log('FAIL  ' + f);
console.log(`dragonfightsavecheck: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught (of 5)`);
process.exit(fails.length ? 1 : 0);
