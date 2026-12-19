#!/usr/bin/env node
// worldsurvivorscheck.mjs — #13030: pins World.setBlock's gate (support OR rule) and _takeSnap's return value.
// 07_world.js:382 (guard 4096 -> 4097) is equivalent: a safety bound only reachable after >4096 cascade pops.
import { loadEngine } from './loadsrc.mjs';
const run = (patch) => {
  const f = [], no = (c, m) => { if (!c) f.push(m); };
  const M = loadEngine({ extra: ['07_world.js'], dom: false, patch: patch && ((file, src) => { if (file !== '07_world.js') return src; if (!src.includes(patch[0])) throw new Error('target missing'); return src.replace(patch[0], patch[1]); }) });
  const W = M.World, SR = M.States;
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) {
    const c = W.makeChunk(cx, cz); c.state = M.CH.GENERATED; W.chunks.set(W.key(cx, cz), c);
  }
  let sOnly = -1, rOnly = -1;
  for (let s = 1; s < SR.support.length && (sOnly < 0 || rOnly < 0); s++) {
    const sp = SR.support[s], ru = SR.rule && SR.rule[s];
    if (sOnly < 0 && sp && !ru && !W.canSurvive(0, 100, 0, s)) sOnly = s;
    if (rOnly < 0 && !sp && ru && !W.canSurvive(0, 100, 0, s)) rOnly = s;
  }
  no(sOnly > 0, 'no support-only unsurvivable state found');
  no(rOnly > 0, 'no rule-only unsurvivable state found');
  if (sOnly > 0) no(W.setBlock(0, 100, 0, sOnly) === false && W.getBlock(0, 100, 0) === 0, 'support-only floating block placed');
  if (rOnly > 0) no(W.setBlock(2, 100, 2, rOnly) === false && W.getBlock(2, 100, 2) === 0, 'rule-only floating block placed');
  const s = W._takeSnap();
  no(s && typeof s === 'object' && s.nb && s.nb.length === 27, '_takeSnap fresh must return the snapshot');
  W._snapPool.push(s);
  no(W._takeSnap() === s, '_takeSnap pooled must return the snapshot');
  return f;
};
const base = run();
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  ['(SRW.support[id] || (SRW.rule && SRW.rule[id]))', '(SRW.support[id] && (SRW.rule && SRW.rule[id]))'],
  ['    return s;\n  };', '    return !s;\n  };'],
];
let caught = 0;
for (const m of muts) {
  const n = run(m).length;
  if (n) caught++; else { console.log('FAIL\nmutant survived: ' + m[1]); process.exit(1); }
}
console.log('worldsurvivorscheck: 6 assertions, 0 failed');
console.log('worldsurvivorscheck: ok, ' + caught + ' breaks caught');
