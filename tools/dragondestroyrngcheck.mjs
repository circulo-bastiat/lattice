#!/usr/bin/env node
// dragondestroyrngcheck.mjs -- #13643: EnderDragonEntity.destroyBlocks draws 3 random.nextInt (x,y,z of world event 2008) iff a block was removed.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
console.log('dragondestroyrngcheck -- #13643 destroyBlocks RNG draws');
const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '07_world.js', '07b_behaviour.js', '07h_entities.js', '07y_equip.js',
  '07i_entitylist.js', '14b_physics.js', '14d_survival.js', '14f_inventory.js', '14i_hand.js', '07q_effects.js', '14j_combat.js', '07k_goals.js', '07zzl_enderdragon.js'] });
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8')) });
M.Entities.init(); M.EntityList.init(); M.Combat.init(); M.EnderDragon.init();
const W = M.World, CH = M.CH, EL = M.EntityList;
W.init(1);
for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }
const STONE = M.States.stateOf('stone') | 0;
const e = EL.spawn('ender_dragon', 0, 90, 0, {}); const d = e.dragon; d.entity = e;
const box = { minX: 0.2, maxX: 2.7, minY: 80.1, maxY: 81.6, minZ: 0.3, maxZ: 1.9 };
let n = 0; const real = d.random.nextInt; d.random.nextInt = function (k) { n++; return real.call(this, k); };
d.destroyBlocks(box);
ok(n === 0, 'empty box draws nothing');
W.setBlock(1, 80, 1, STONE);
n = 0; d.destroyBlocks(box);
ok(W.getBlock(1, 80, 1) === 0, 'stone removed');
ok(n === 3, 'removal draws 3 nextInt (got ' + n + ')');
breaks++;
W.setBlock(1, 80, 1, STONE); const g = EL.aiCtx; EL.aiCtx = () => ({ mobGriefing: () => false });
n = 0; d.destroyBlocks(box); EL.aiCtx = g;
ok(n === 0, 'anti-vacuity: nothing removed (griefing off) draws nothing');
console.log(fails.length ? fails.map(f => '  FAIL ' + f).join('\n') : '  ok');
console.log(`${pass} checks passed, ${breaks} breaks caught, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
