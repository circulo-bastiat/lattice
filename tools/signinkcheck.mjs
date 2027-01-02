#!/usr/bin/env node
// signinkcheck.mjs — AUDIT-B-12 r6 (#13452): AbstractSignBlock.onUse (.decomp) — ink_sac un-glows a glowing sign (consumes 1, not in creative),
// does nothing on a plain one; a successful use counts Stats.USED. Drives the real Use.blockUse; breaks its own data and prints '<n> breaks caught'.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const ASSETS = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');
const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
               '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js',
               '14c_raycast.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '14d_survival.js',
               '14f_inventory.js', '14j_combat.js', '14l_use.js', '07za_explosion.js', '07m_breed.js',
               '07t_fly.js', '07q_effects.js', '09b_sky.js', '07zo_bee.js'];
const MCL = loadEngine({ extra: EXTRA, dom: false });
MCL.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
MCL.DATA = Object.assign({}, MCL.DATA, { entities: rdj('entities.json') });
const { States: S, BlockEntities: BE, World: W, EntityList: EL, Inventory: Iv, Behave: B, Use } = MCL;
MCL.Entities.init(); MCL.Entities.attrs = MCL.DATA.entities.attrs;
BE.init(); W.init(1); B.init(W); EL.init(); if (MCL.Ai && MCL.Ai.init) MCL.Ai.init();
if (Use.init) Use.init(W);
for (let cx = -1; cx < 4; cx++) { const ch = W.makeChunk(cx, 0); ch.state = MCL.CH.GENERATED; W.chunks.set(W.key(cx, 0), ch); }

function verdict(sab) {
  const bad = [], x = 10, y = 64, z = 10;
  const used = [];
  MCL.Stats = MCL.Stats || {}; MCL.Stats.statName = (k, n) => k + ':' + n; MCL.Stats.increase = (k) => used.push(k);
  const run = (item, n, creative, glowing) => {
    W.setBlock(x, y - 1, z, S.stateOf("stone")); W.setBlock(x, y, z, S.stateOf("oak_sign"));
    const be = BE.get(x, y, z) || BE.create(x, y, z, 'sign'); be.lines = ['hi', '', '', '']; be.color = 'black'; be.glowing = glowing;
    const P = { x: 10.5, y: 64, z: 12.5, slot: 0, instabuild: !!creative, yaw: 0, mayBuild: true, inventory: Iv.create() };
    Iv.setItem(P.inventory, 0, Iv.stack(item, n, 0));
    const held = Iv.getItem(P.inventory, 0);
    const r = sab === 'noop' ? false : Use.blockUse(P, x, y, z, W.getBlock(x, y, z), held);
    const h = Iv.getItem(P.inventory, 0);
    return { be, r, count: Iv.isEmpty(h) ? 0 : h.n };
  };
  let t = run('ink_sac', 2, false, true);
  if (t.be.glowing) bad.push('ink sac did not clear glowing'); if (t.count !== 1) bad.push('ink sac count ' + t.count); if (!t.r) bad.push('ink sac use not consumed');
  t = run('ink_sac', 2, false, false);
  if (t.count !== 2 || t.be.glowing) bad.push('ink sac on a plain sign must do nothing');
  t = run('ink_sac', 2, true, true);
  if (t.be.glowing || t.count !== 2) bad.push('creative ink sac must clear glow and keep the stack');
  used.length = 0; t = run('ink_sac', 2, false, true);
  if (used.join() !== 'used:ink_sac') bad.push('Stats.USED ink_sac not counted: ' + used.join());
  used.length = 0; t = run('red_dye', 2, false, false);
  if (used.join() !== 'used:red_dye') bad.push('Stats.USED red_dye not counted: ' + used.join());
  return bad;
}
const real = verdict(null); let caught = 0;
const BREAKS = ['noop'];
for (const b of BREAKS) { if (verdict(b).length) caught++; else console.log(' NOT CAUGHT:', b); }
for (const f of real) console.log(' FAIL:', f);
console.log(`signinkcheck: ${caught} breaks caught (of ${BREAKS.length})`);
process.exit(real.length || caught < BREAKS.length ? 1 : 0);
