#!/usr/bin/env node
// audit14015check.mjs — #14015: .decomp comparison of 07_world.js 1-600. BigDripleafStemBlock.getStateForNeighborUpdate
// does createAndScheduleBlockTick(pos, this, 1) when it cannot survive (scheduledTick then breakBlock), like the other
// AbstractPlantPart blocks; the engine broke the stem the same tick. Pinned: deferredBreak(big_dripleaf_stem), and the
// vanilla-immediate blocks (big_dripleaf, tall_grass) stay immediate.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
function trial(patch) {
  const M = loadEngine({ extra: ['07_world.js'], dom: false, ...(patch ? { patch } : {}) });
  const S = M.States, W = M.World;
  const d = n => W.deferredBreak(S.stateOf(n));
  return { stem: d('big_dripleaf_stem'), cane: d('sugar_cane'), leaf: d('big_dripleaf'), grass: d('tall_grass') };
}
const A = trial();
ok(A.stem, 'big_dripleaf_stem defers its break one tick (BigDripleafStemBlock)');
ok(A.cane, 'sugar_cane still deferred');
ok(!A.leaf && !A.grass, 'big_dripleaf (BigDripleafBlock returns AIR) and tall_grass stay immediate');
const B = [(f, t) => { if (f !== '07_world.js') return t; if (!t.includes(", 'big_dripleaf_stem'];")) throw new Error('mutation target not found'); return t.replace(", 'big_dripleaf_stem'];", '];'); }];
B.forEach(p => { breaks++; ok(!trial(p).stem, 'anti-vacuity: break must be seen'); });
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
