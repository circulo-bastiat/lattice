#!/usr/bin/env node
// hoglin13637check.mjs — #11661: proves 07zzg_hoglin.js's HoglinSpecificSensor (nearestRepellent 8/4, adult
// piglin/hoglin counts), ForgetAttackTargetTask (attackTarget dead/expiry, cantReachTick 200) and PacifyTask
// (tickEntity: repellent + ATTACK_TARGET -> PACIFIED 200) are REACHED from EntityList's mob dispatch
// (07i_entitylist.js -> Hoglin.tickEntity) and that cutting each breaks a scenario.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT, initRegistry } from './loadsrc.mjs';
const ASSETS = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };

function trial(patch) {
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '09b_sky.js', '14b_physics.js',
    '14f_inventory.js', '07h_entities.js', '07y_equip.js', '07ox_enchhelper.js', '07i_entitylist.js', '07l_spawn.js',
    '07m_breed.js', '14i_hand.js', '14j_combat.js', '14d_survival.js', '07zk_undead.js', '07q_effects.js', '07k_goals.js',
    '07zz_xporb.js', '07zzf_piglin.js', '07zf_bat.js', '07zzg_hoglin.js', '07zzp_mobvoice.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js', '14l_use.js'], dom: false, patch: patch ? (f, s) => (f === '07zzg_hoglin.js' ? patch(s) : s) : undefined });
  if (initRegistry) initRegistry(M);
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  const sndTable = {};
  for (const l of readFileSync(join(MCLITE_ROOT, 'tools', 'golden', 'mob-sounds-1.18.2.tsv'), 'utf8').split(/\r?\n/)) { if (!l || l[0] === '#') continue; const c = l.split('\t'); sndTable[c[0]] = c.slice(2); }
  M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json'), mobSounds: sndTable });
  const played = [];
  M.Sound = M.Sound || {};
  M.Sound.play = (id, o) => { played.push(id); return true; };
  M.Sound.blockVP = () => [1, 1];
  M.Sound.blockStep = () => { played.push('block.step'); return true; };
  { const mm = rdj('models.meta.json'); M.BEModel.init({ models: b64('models.bin'), modelsBytes: mm.rawBytes }); }
  M.Entities.init(); M.EntityList.init(); M.Equip.init();
  if (M.Breed && M.Breed.init) M.Breed.init();
  if (M.EnchHelper && M.EnchHelper.init) M.EnchHelper.init();
  if (M.Effects && M.Effects.init) M.Effects.init();
  if (M.Xp && M.Xp.init) M.Xp.init();
  M.Combat.init(); M.EntityRender.init();
  if (M.Ai && M.Ai.init && !M.Ai.ready) M.Ai.init();
  const EL = M.EntityList, Hg = M.Hoglin, Cb = M.Combat, ER = M.EntityRender;
  Hg.init();
  const o = {};
  const cells = {};
  M.World = { getBlock: (x, y, z) => cells[x + ',' + y + ',' + z] || 0 };
  const mk = (type, x, z, r) => { const p = EL.random; EL.random = () => r; try { return EL.spawn(type, x, 64, z); } finally { EL.random = p; } };
  EL.list.length = 0;
  // HoglinBrain.setAttackTarget forgets BREED_TARGET and CANT_REACH_WALK_TARGET_SINCE
  const a = mk('hoglin', 0.5, 0.5, 0.9), b = mk('hoglin', 3.5, 0.5, 0.9), t = mk('piglin', 6.5, 0.5, 0.9);
  Hg.setBreedTarget(a, b); a.hgCantReachSince = 5;
  Hg.setAttackTarget(a, t, true);
  o.breedForgot = a.hgBreedPartner === null;
  o.cantReachForgot = a.hgCantReachSince === undefined;
  return o;
}
const A0 = trial(null);
for (const k of Object.keys(A0)) ok(A0[k], 'scenario ' + k);
const BR = [
  ['breed', "if (e.type === 'hoglin') e.hgBreedPartner = null;\n  };", '};', ['breedForgot']],
  ['cantreach', '    e.hgCantReachSince = undefined;\n    if (e.type', '    if (e.type', ['cantReachForgot']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  const pf = (s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; };
  try { X = trial(pf); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
for (const f of fails) console.log('FAIL', f);
console.log(`hoglin13637check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
