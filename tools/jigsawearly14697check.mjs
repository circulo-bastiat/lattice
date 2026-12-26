#!/usr/bin/env node
// #14697: a jigsaw start the biome refuses must not be assembled. Vanilla (StructurePoolBasedGenerator.generate)
// asks at the start piece's box centre before the piece queue; MC-Lite assembled the whole village first.
// Counts Jigsaw.assemble calls that hand back a piece list which the biome test then refuses: must be 0.
import { loadEngine } from './loadsrc.mjs';
const SEED = 1337, R = 3;
function run(patch) {
  const M = loadEngine({ extra: ['07_world.js', '08_lighting.js'], patch });
  M.Gen.init(SEED, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const JG = M.Jigsaw, ST = M.Structures, real = JG.assemble;
  let calls = 0, full = 0; const built = [];
  JG.assemble = function (o) { calls++; const got = real.apply(this, arguments); if (got) { full++; built.push(got[0]); } return got; };
  const hash = [];
  for (let cz = -R; cz <= R; cz++) for (let cx = -R; cx <= R; cx++) {
    let h = 0; const col = M.Gen.genColumn(cx, cz);
    for (const s of col.sec) for (let i = 0; i < M.CFG.SECTION_VOL; i++) h = (Math.imul(h, 31) + M.Section.get(s, i)) | 0;
    hash.push(h);
  }
  // an assembled start is kept iff the structure pass returns its start piece at that piece's own chunk (the column
  // pass builds whole cache blocks, so some assembled starts lie far outside the generated area)
  const n = { calls, full };
  const refused = built.filter((p) => !ST.startsNear(p.ox >> 4, p.oz >> 4).some((st) => st.pieces.includes(p))).length;
  JG.assemble = real;
  return { ...n, hash: hash.join(), refused };
}
const base = run();
const fail = (m) => { console.log('FAIL: ' + m + ' ' + JSON.stringify({ calls: base.calls, full: base.full, refused: base.refused })); process.exit(1); };
if (base.calls < 2 || base.full < 1) fail('vacuous: the area must try several village types and keep one');
if (base.refused !== 0) fail('assembled a refused start');
let cut = false;
const broken = run((name, text) => {
  const a = 'if (opts.accept && !opts.accept(b0)) return null;';
  if (name.endsWith('04t_jigsaw.js')) { cut = text.includes(a); return text.replace(a, ''); }
  return text;
});
if (!cut || broken.refused === 0) fail('the cut survived');
if (broken.hash !== base.hash) fail('the early test changed the generated columns');
console.log(`jigsawearly14697check: 1 breaks caught, 3 assertions, 0 failures (${base.calls} calls, ${base.full} full, ${base.refused} refused; uncut ${broken.refused})`);
