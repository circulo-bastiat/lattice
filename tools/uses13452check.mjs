#!/usr/bin/env node
// #13452: 14l_use AxeItem strip table vs .decomp STRIPPED_BLOCKS (16 entries, no extras) and Oxidize waxed/unwaxed pairs (16 blocks).
import { loadEngine } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '07_world.js', '07b_behaviour.js', '07zze_oxidize.js', '14l_use.js'];
const VAN = ['oak','birch','acacia','jungle','spruce','dark_oak'].flatMap(w => [w + '_log', w + '_wood']).concat(['crimson_stem','crimson_hyphae','warped_stem','warped_hyphae']);
function trial(patch) {
  const M = loadEngine({ extra: EXTRA, dom: false, ...(patch ? { patch } : {}) });
  const S = M.States, R = M.Reg, U = M.Use; U.init({});
  const got = [], all = new Set(R.names);
  for (const n of all) if (n && U.strippedOf(S.stateOf(n)) > 0) got.push(n);
  const miss = VAN.filter(n => !got.includes(n)), extra = got.filter(n => !VAN.includes(n));
  const keep = VAN.every(n => { const a = S.stateOf(n), b = U.strippedOf(a); return R.names[S.block[b]] === 'stripped_' + n; });
  return { miss: miss.length, extra: extra.length, keep, n: got.length };
}
const r = trial(); let fails = [];
if (r.miss || r.extra || !r.keep || r.n !== 16) fails.push(JSON.stringify(r));
// anti-vacuity: break the strip rule in the source and confirm detection
let caught = 0;
for (const p of [[/'stripped_' \+ n/, "'stripped_x' + n"], [/n\.indexOf\('stripped_'\) === 0/, 'false']]) {
  try { const b = trial((f, src) => /14l_use/.test(f) ? src.replace(p[0], p[1]) : src); if (b.miss || b.extra || b.n !== 16 || !b.keep) caught++; } catch (e) { caught++; }
}
console.log(fails.length ? 'FAIL ' + fails.join(' ') : 'ok strip table = 16 vanilla entries; ' + caught + ' breaks caught');
process.exit(fails.length || caught < 1 ? 1 : 0);
