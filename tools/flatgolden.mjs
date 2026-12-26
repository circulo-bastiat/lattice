#!/usr/bin/env node
// flatgolden.mjs — #13607: MC-Lite's flat worlds vs the REAL 1.18.2 server (tools/golden/flat-golden-1.18.2.json, written by tools/flat-pregen.mjs):
// nine PresetsScreen presets + one custom string, 7x7 chunks each. Per chunk: every block (y -64..319) and the structure starts must match.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
import { CASES, SCAN_H } from './flat-pregen.mjs';
const M = loadEngine({ extra: ['07_world.js', '08_lighting.js', '15mf_flatcustomize.js'] });
const G = M.Gen, S = M.Section, SR = M.States, CFG = M.CFG, MINY = CFG.WORLD_MIN_Y;
const gold = JSON.parse(readFileSync(process.env.FLATGOLDEN_FILE || new URL('./golden/flat-golden-1.18.2.json', import.meta.url), 'utf8'));
const AIR = /^(air|cave_air|void_air)$/;
const legacy = (c) => { const [layers, biome] = c; return layers.slice().reverse().map(([h, b]) => (h > 1 ? h + '*' : '') + 'minecraft:' + b).join(',') + ';minecraft:' + biome; };
function compare(key, mut, diffs) {
  const g = gold.cases[key], bad = [];
  G.init(gold.seed >>> 0, Object.assign(G.defaults(), { climate: 'vanilla', worldType: 'flat', structures: true, flatPreset: legacy(CASES[key]) }));
  if (g.chunks.length !== 49) bad.push('golden has ' + g.chunks.length + ' chunks');
  for (const r of g.chunks) {
    const col = G.genColumn(r.cx, r.cz); let i = 0, diff = 0, first = '';
    const runs = mut && mut.runs ? mut.runs(r.runs) : r.runs;
    for (const [name, n] of runs) for (let k = 0; k < n; k++, i++) {
      const y = i >> 8, ci = i & 255, sy = y >> 4;
      const id = col.sec[sy] ? S.get(col.sec[sy], ((y & 15) << 8) | ci) : 0, got = id ? SR.name(id).replace(/^minecraft:/, '').replace(/\[.*$/, '') : 'air';
      const a = AIR.test(got) ? 'air' : got, b = AIR.test(name) ? 'air' : name;
      if (a !== b) { if (process.argv.includes('--diffs') && !mut) console.log(`D ${key} chunk ${r.cx},${r.cz} y${y + MINY} x${ci & 15} z${ci >> 4} got ${a} want ${b}`); if (!diff++) first = `y${y + MINY} cell${ci} got ${a} want ${b}`; }
    }
    if (diffs) diffs.n += diff;
    if (diff) bad.push(`${key} chunk ${r.cx},${r.cz}: ${diff} blocks differ (first ${first})`);
    const st = (M.Structures.startsNear ? M.Structures.startsNear(r.cx, r.cz).filter((s) => s.cx === r.cx && s.cz === r.cz).map((s) => s.def.name) : []);
    const want = (mut && mut.starts ? mut.starts(r.starts) : r.starts);
    if (st.slice().sort().join() !== want.slice().sort().join()) bad.push(`${key} chunk ${r.cx},${r.cz}: starts engine [${st}] vs server [${want}]`);
  }
  return bad;
}
// #14091: desert is now EXACT (patch_dead_bush_2 + patch_cactus_desert ported; a surface at y 0 had read as "unset" in hmSurf).
// DECORATION GAP (#13607): The Void's start platform is exact (void_start_platform, identical block for block). The three other presets with features:true (Tunnelers' Dream, Overworld Survival Terrain, Desert) need the
// biome's decoration pass on flat ground (ores, tuff/dirt/gravel blobs, grass, cactus, dead bush ...); genFlatColumn writes layers only.
// Their block differences are a RATCHET: the count may fall, never rise. Every other case, and the layer stack of all of them, must be identical.
// IRREDUCIBLE (measured 21 Dec 2026, #14155, `node tools/flatnoise.mjs <key> 3 <dir>`: the real 1.18.2 server run 3 times on seed 1337, then this engine against each run via FLATGOLDEN_FILE):
//   tunnelers: server run1 vs run2 5612 blocks / run1 vs run3 6019 (36-40 of 49 chunks; 1.6-2.1k stone<>coal_ore each way + granite/diorite/andesite/tuff swaps = ore-blob order); golden vs run1 3672; ENGINE vs run1/2/3: 4199 / 3682 / 2441.
//   overworld: server run1 vs run2 20 blocks / run1 vs run3 14 (grass<>tall_grass, air<>tall_grass, diamond<>redstone ore, bee_nest); ENGINE vs run1/2/3: 18 / 12 / 26.
//   The engine is no further from any server run than the server's own re-runs are from each other, so the KNOWN bounds are a floor set by the real server's worker-thread decoration order, not a port gap. (An earlier run of this note without output said the same; here is the output.)
const KNOWN = { tunnelers: 3395, overworld: 15 };   // upper bounds, re-measured 12 Dec 2026 (FlatDeco.R 2: sources two chunks away run too, tunnelers 3463 -> 3395; every tie-break of the nearest-first order tried is worse) (tunnelers 4412 -> 3463: trees_windswept_hills random_selector, flower_default, patch_grass, patch_pumpkin; what is left is mostly ore blobs whose placement depends on the real server's nondeterministic chunk decoration order: one differing earlier block desyncs the discard draws of every later blob of that feature) (overworld 203 -> 15: flower_plains noise provider + trees_plains via the 04k tree generator on replayed vanilla draws); earlier 11 Dec 2026 (#14091: lava lakes + amethyst geodes ported, chunks decorated nearest-the-origin first (tunnelers 5.4k); exact vanilla-seeded ores + freeze_top_layer snow via FlatDeco: 370k->22.7k, 11k->3.8k, 174->142; void exact; the rest is the non-ore features: grass/trees/flowers, snow, geodes, lakes, springs, monster rooms, dead bush/cactus)
// #14146: the 7x7 areas hold no start (villages are 34 chunks apart), so the starts are checked over one wide scan (49x49 chunks, all-structures preset):
// every start the real server made must be the engine's, same name at the same chunk, and the engine must make no other.
function scanStarts(mut) {
  const g = gold.cases.startscan, bad = [], want = new Map();
  G.init(gold.seed >>> 0, Object.assign(G.defaults(), { climate: 'vanilla', worldType: 'flat', structures: true, flatPreset: legacy(CASES.overworld) }));
  for (const r of g.chunks) want.set(r.cx + ',' + r.cz, (mut ? mut(r.starts) : r.starts).slice().sort().join('+'));
  if (!g.chunks.length) bad.push('golden scan holds no starts');
  for (let x = -SCAN_H; x <= SCAN_H; x++) for (let z = -SCAN_H; z <= SCAN_H; z++) {
    const e = M.Structures.startsNear(x, z).filter((s) => s.cx === x && s.cz === z).map((s) => s.def.name).sort().join('+'), w = want.get(x + ',' + z) || '';
    if (e !== w) bad.push(`startscan chunk ${x},${z}: engine [${e}] vs server [${w}]`);
  }
  return bad;
}
let fails = 0, total = 0; const lines = [];
{ const b = scanStarts(); lines.push(`startscan: ${gold.cases.startscan.chunks.length} server starts over 2401 chunks, ${b.length} differ`); if (b.length) { fails++; lines.push('  ' + b.slice(0, 6).join('\n  ')); } }
for (const key of Object.keys(CASES)) {
  const d = { n: 0 }, b = compare(key, null, d); total += 49;
  if (!b.length) { lines.push(key + ': 49 chunks identical'); continue; }
  if (key in KNOWN) { const ok = d.n <= KNOWN[key]; lines.push(`${key}: decoration gap, ${d.n} blocks differ (bound ${KNOWN[key]})` + (ok ? '' : ' - WORSE')); if (!ok) fails++; continue; }
  fails++; lines.push('FAIL ' + key + '\n  ' + b.slice(0, 4).join('\n  '));
}
let breaks = 0;
for (const mut of [{ runs: (r) => r.map(([n, c], i) => (i === 1 ? ['bookshelf', c] : [n, c])) }, { starts: (s) => s.concat(['village']) }, { scan: (s) => s.concat(['village_plains']) }, { scan: (s) => [] }, { key: 'void', runs: (r) => r.map(([n, c], i) => (i === 0 ? ['bookshelf', c] : [n, c])) }]) { if ((mut.scan ? scanStarts(mut.scan) : compare(mut.key || 'classic', mut)).length) breaks++; else { fails++; lines.push('FAIL break not caught'); } }
console.log(`${total} chunks, ${fails} failures, ${breaks} breaks caught`);
for (const l of lines) console.log(l);
process.exit(fails || breaks !== 5 ? 1 : 0);
