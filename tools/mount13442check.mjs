#!/usr/bin/env node
// mount13442check.mjs — #13442: HorseBaseEntity.putPlayerOnBack clears eatingGrass and angry before the rider mounts (Mount.mount). Breaks its own source.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), ASSETS = join(ROOT, 'assets');
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const EXTRA = ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07_world.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js',
  '07l_spawn.js', '07m_breed.js', '07n_tame.js', '07r_mount.js', '07zzj_strider.js', '07zzp_mobvoice.js', '14f_inventory.js', '14g_menu.js', '14g2_invclasses.js', '14l_use.js',
  '14j_combat.js', '14d_survival.js', '14_player.js', '15b_gui.js'];
function trial(patch) {
  const M = loadEngine({ extra: EXTRA, ...(patch ? { patch } : {}) });
  const meta = JSON.parse(readFileSync(join(ASSETS, 'items.meta.json'), 'utf8'));
  M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
  M.DATA = Object.assign({}, M.DATA, {
    entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')),
    mobSounds: Object.fromEntries(readFileSync(join(ROOT, 'tools/golden/mob-sounds-1.18.2.tsv'), 'utf8').split(/\r?\n/).filter(l => l && l[0] !== '#').map(l => { const c = l.split('\t'); return [c[0], c.slice(2)]; }))
  });
  M.Entities.init(); M.EntityList.init(); M.Ai.init(); M.Breed.init(); M.Tame.init(); M.Mount.init();
  M.World.init(1);
  for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = M.World.makeChunk(cx, cz); c.state = M.CH.GENERATED; M.World.chunks.set(M.World.key(cx, cz), c); }
  const STONE = M.States.stateOf('stone') | 0;
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) M.World.setBlock(x, 63, z, STONE);
  const Mnt = M.Mount, EL = M.EntityList, Inv = M.Inventory, o = {};
  const h = EL.spawn('horse', 0, 64, 0); h.tamed = true; h.eatingGrass = true; h.angry = true;
  const r = Mnt.interact(h, null, {});
  o.mounted = !!r && r.mounted === true && h.rider === 'player';
  o.grassCleared = h.eatingGrass === false;
  o.angryCleared = h.angry === false;
  return o;
}
const A = trial();
for (const k of Object.keys(A)) ok(A[k], 'scenario ' + k + ' ' + JSON.stringify(A));
const BR = [
  ['noClear', "e.eatingGrass = false; e.angry = false;   // HorseBaseEntity.putPlayerOnBack", "// HorseBaseEntity.putPlayerOnBack"],
  ['grassOnly', "e.eatingGrass = false; e.angry = false;   // HorseBaseEntity.putPlayerOnBack", "e.eatingGrass = false;   // HorseBaseEntity.putPlayerOnBack"],
  ['angryOnly', "e.eatingGrass = false; e.angry = false;   // HorseBaseEntity.putPlayerOnBack", "e.angry = false;   // HorseBaseEntity.putPlayerOnBack"]
];
let breaks = 0;
for (const [name, from, to] of BR) {
  let hit = false;
  const O = trial((file, src) => { if (file !== '07r_mount.js') return src; if (!src.includes(from)) return src; hit = true; return src.replace(from, to); });
  const failed = !hit ? null : Object.keys(O).some(k => !O[k]);
  if (failed === null) fails.push('break ' + name + ': source text not found'); else if (!failed) fails.push('break ' + name + ' NOT caught'); else { breaks++; console.log('  ✓ break caught: ' + name); }
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mount13442check: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
