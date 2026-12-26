#!/usr/bin/env node
// #13659: ChunkSerializer.serializeTicks writes Registry.BLOCK.getId(block) as each tick's "i": the block AT the position.
// Behave.pendingTicks used to type every tick 'minecraft:block', so Save.chunkTicksNbt wrote an id no registry has.
import { loadEngine, initRegistry } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '07b_behaviour.js', '16bt_ticks.js', '16b_save.js'], dom: false, ...(patch ? { patch } : {}) });
  initRegistry(M);
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const B = M.Behave, St = M.States, N = M.Nbt;
  const stone = St.stateOf('stone'), rep = St.stateOf('repeater');
  const w = { m: new Map(), getBlock(x, y, z) { return this.m.get(x + ',' + y + ',' + z) || 0; }, setBlock() {} };
  w.m.set('3,64,4', rep); w.m.set('5,64,5', stone);
  B.world = w; B.clearSchedule();
  B.schedule(3, 64, 4, 2, 0); B.schedule(5, 64, 5, 1, 0);
  const l = M.Save.chunkTicksNbt(0, 0).value.map((c) => N.get(c, 'i').value).sort();
  chk(l.join() === 'minecraft:repeater,minecraft:stone', 'ids are the block names at the positions: ' + l.join());
  return f;
}
const bad = trial(); if (bad.length) { console.log('FAIL', bad.join('; ')); process.exit(1); }
const brk = [['constant type', (file, s) => file === '07b_behaviour.js' ? s.replace('type: pendingType(e)', "type: 'minecraft:block'") : s]];
let caught = 0;
for (const [n, fn] of brk) { let r; try { r = trial(fn); } catch (e) { r = ['threw']; } if (r.length) { caught++; console.log('  ✓ break caught: ' + n); } else console.log('NOT CAUGHT', n); }
console.log(`chunkticks13659check: 1 assertions, ${bad.length} failures, ${caught} breaks caught`);
process.exit(caught === brk.length ? 0 : 1);
