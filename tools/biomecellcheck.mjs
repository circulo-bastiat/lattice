#!/usr/bin/env node
// biomecellcheck.mjs — #14607: Climate.columnBiomeCell (the strongholds' one-cell lookup) answers what the
// Climate.columnBiomes sweep answers for that cell. structcheck's biomeAt3Sparse rows can be served by the cached
// volume, so this asks the two functions directly, on real column climates and on the table's box edges, in shuffled cell order.
import { loadEngine } from './loadsrc.mjs';

function run(patch) {
  const M = loadEngine({ patch });
  M.Gen.init(1337n, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const CL = M.Climate, CO = M.Column, c = new Float64Array(6), col = new Uint8Array(96);
  let n = 0, bad = 0;
  for (let i = 0; i < 1500; i++) {
    const x = (((i * 7919) % 4001) - 2000) * 4, z = (((i * 104729) % 3989) - 1994) * 4;
    CO.climateInto(x, z, c);
    const h = CO.heightFromClimate(c, x, z);
    CL.columnBiomes(c, x, z, h, -64, 96, col, 0, 1);
    for (let k = 0; k < 8; k++) { const j = (i * 13 + k * 37) % 96; n++; if (CL.columnBiomeCell(c, x, z, h, -64, j) !== col[j]) bad++; }
  }
  // ties: a world climate almost never lands exactly on a box edge, so also ask ON the table's own edges
  let s = 1;
  const edge = (a) => { s = (s * 48271) % 2147483647; const e = s % CL.entryCount; return CL.entryRange(e, a)[(s >> 8) & 1] / 10000; };
  for (let i = 0; i < 3000; i++) {
    c[4] = edge(0); c[5] = edge(1); c[0] = edge(2); c[1] = edge(3); c[2] = edge(5);
    CL.columnBiomes(c, 0, 0, 64, -64, 96, col, 0, 1);
    for (let k = 0; k < 4; k++) { const j = (i * 13 + k * 23) % 96; n++; if (CL.columnBiomeCell(c, 0, 0, 64, -64, j) !== col[j]) bad++; }
  }
  return { n, bad };
}
const good = run(null);
console.log(`${good.n} cells, ${good.bad} differ from the column sweep`);
const edit = (a, b) => (f, s) => {
  if (f !== '04e_climate.js') return s;
  if (!s.includes(a)) throw new Error('break target missing: ' + a);
  return s.replace(a, b);
};
const breaks = [
  edit("tScratch[4] = (surfaceY - (y0 + (j << 2))) / DEPTH_SCALE;", "tScratch[4] = 0;"),
  edit("if (r > best) continue;\n      d = q[5]", "if (r > best - 1e7) continue;\n      d = q[5]"),
  edit("(r === best && leafOrd[i] < ord)", "(r === best && leafOrd[i] > ord)"),
];
let caught = 0;
for (const b of breaks) if (run(b).bad > 0) caught++;
console.log(`${good.n} assertions, ${good.bad} failures, ${caught} breaks caught`);
process.exit(good.bad || caught !== breaks.length ? 1 : 0);
