#!/usr/bin/env node
// f3linescheck.mjs - #13609. F3 position/target lines vs DebugHud.getLeftText/getRightText (.decomp).
// Format strings are read from the decomp, so the expectation is vanilla's own text. Breaks its own formatter.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const DEC = readFileSync(new URL('../.decomp/net/minecraft/client/gui/hud/DebugHud.java', import.meta.url), 'utf8');
const run = (mutate) => {
  const M = loadEngine({ extra: ['16_settings.js', '15_hud.js'], dom: false });
  const H = M.Hud, bad = [];
  if (mutate) mutate(H);
  const eq = (a, b, m) => { if (a !== b) bad.push(m + ': got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); };
  // engine yaw 0 = north (-Z); +yaw toward +X; pitch up positive
  const L = H.f3PosLines({ x: 10.5, y: 64, z: -3.25, yawDeg: 0, pitchDeg: 30, sky: 15, block: 3, biome: 'plains', inBounds: true, diff: 1.5, clamped: 0, day: 2 });
  eq(L[0], 'XYZ: 10.500 / 64.00000 / -3.250', 'xyz');
  eq(L[1], 'Block: 10 64 -4 [10 0 12]', 'block');
  eq(L[2], 'Chunk: 0 4 -1 [0 31 in r.0.-1.mca]', 'chunk');
  eq(L[3], 'Facing: north (Towards negative Z) (-180.0 / -30.0)', 'facing');
  eq(L[4], 'Client Light: 15 (15 sky, 3 block)', 'light');
  eq(L[5], 'Biome: minecraft:plains', 'biome');
  eq(L[6], 'Local Difficulty: 1.50 // 0.00 (Day 2)', 'difficulty');
  const Hh = H.f3PosLines({ x: 0, y: 64, z: 0, yawDeg: 0, pitchDeg: 0, sky: 0, block: 0, biome: 'x', inBounds: true, diff: 0, clamped: 0, day: 0, heights: { S: 70, M: 69, O: 64, ML: 68 } });
  eq(Hh[5] + '|' + Hh[6], 'CH S: 70 M: 69|SH O: 64 ML: 68', 'heightmaps');
  eq(H.f3PosLines({ x: 0, y: 64, z: 0, yawDeg: 90, pitchDeg: 0, sky: 0, block: 0, biome: 'x', inBounds: true, diff: 0, clamped: 0, day: 0 })[3],
    'Facing: east (Towards positive X) (-90.0 / 0.0)', 'east');
  eq(H.f3PosLines({ x: 0, y: 64, z: 0, yawDeg: 180, pitchDeg: 0, sky: 0, block: 0, biome: 'x', inBounds: false, diff: 0, clamped: 0, day: 0 }).length, 5, 'out of bounds drops biome+difficulty');
  const T = H.f3TargetLines(1, 2, 3, 'oak_door', [['open', 'true'], ['half', 'lower'], ['powered', 'false']]);
  eq(T.join('|'), '§nTargeted Block: 1, 2, 3|minecraft:oak_door|open: §atrue|half: lower|powered: §cfalse', 'target');
  eq(H.f3FluidLines(1, 2, 3, 1, 8, 0).join('|'), '§nTargeted Fluid: 1, 2, 3|minecraft:water|falling: §cfalse', 'fluid source');
  eq(H.f3FluidLines(1, 2, 3, 2, 5, 0).join('|'), '§nTargeted Fluid: 1, 2, 3|minecraft:flowing_lava|level: 5|falling: §cfalse', 'fluid flowing');
  eq(H.f3EntityLines('zombie').join('|'), '§nTargeted Entity|minecraft:zombie', 'entity');
  const V = H.f3VanillaLines({ entShown: 3, entTotal: 5, blockEnts: 0, simDist: 8, particles: 12, dim: 'overworld', forced: 0 });
  eq(V.join('|'), 'Minecraft 1.18.2 (1.18.2/vanilla)|E: 3/5, B: 0, SD: 8|P: 12. T: 5|minecraft:overworld FC: 0', 'vanilla head');
  const Tl = H.f3TailLines({ chunkCount: 81, counts: { monster: 3, creature: 4, misc: 1 }, streaming: 0, streamingMax: 247, stat: 2, statMax: 8, mood: 0.376 });
  eq(Tl.join('|'), 'SC: 81, M: 3, C: 4, A: 0, A: 0, U: 0, W: 0, W: 0, M: 1|Sounds: 0/247 + 2/8 (Mood 38%)', 'sc+sounds tail');
  const R = H.f3RightLines({ java: 'JS', is64: true, used: 5 * 1048576 + 7, total: 300 * 1048576, max: 4096 * 1048576, cpu: 'x', fbw: 800, fbh: 600, vendor: 'v', renderer: 'r', version: 'g' });
  eq(R.join('|'), 'Java: JS 64bit|Mem:  0% 005/4096MB|Allocated:  7% 300MB||CPU: x||Display: 800x600 (v)|r|g', 'right text');
  return bad;
};
const bad = [];
for (const lit of ['"XYZ: %.3f / %.5f / %.3f"', '"Block: %d %d %d [%d %d %d]"', '"Chunk: %d %d %d [%d %d in r.%d.%d.mca]"', '"Facing: %s (%s) (%.1f / %.1f)"',
  '"Client Light: "', '"CH"', '"SH"', '"ML"', '"Biome: "', '"Local Difficulty: %.2f // %.2f (Day %d)"', '"Targeted Block: "', '"Targeted Fluid: "', '"Targeted Entity"', '"Towards negative Z"', '"SC: "', '" (Mood %d%%)"', '"Mem: % 2d%% %03d/%03dMB"', '"Allocated: % 2d%% %03dMB"', '"Display: %dx%d (%s)"'])
  if (!DEC.includes(lit)) bad.push('decomp lacks ' + lit);
bad.push(...run());
const BREAKS = [['xyz precision', (H) => { const f = H.f3PosLines; H.f3PosLines = (c) => { const o = f(c); o[0] = o[0].replace('XYZ', 'xyz'); return o; }; }],
  ['facing swapped', (H) => { const f = H.f3PosLines; H.f3PosLines = (c) => f(Object.assign({}, c, { yawDeg: c.yawDeg + 180 })); }],
  ['entity header', (H) => { H.f3EntityLines = (t) => ['Targeted Entity', 'minecraft:' + t]; }],
  ['sc order', (H) => { H.SPAWN_GROUPS = H.SPAWN_GROUPS.slice().reverse(); }],
  ['right mem fmt', (H) => { const f = H.f3RightLines; H.f3RightLines = (c) => f(Object.assign({}, c, { used: c.used * 2 })); }],
  ['ch order', (H) => { const f = H.f3PosLines; H.f3PosLines = (c) => f(Object.assign({}, c, { heights: c.heights && { S: c.heights.M, M: c.heights.S, O: c.heights.O, ML: c.heights.ML } })); }],
  ['no colour', (H) => { H.f3TargetLines = () => ['Targeted Block: 1, 2, 3']; }]];
console.log("assertions passed ..... " + (14 + 11 - bad.length));
let caught = 0;
for (const [n, m] of BREAKS) { if (run(m).length) { caught++; console.log('   ✓ caught: ' + n); } else console.log(' NOT CAUGHT:', n); }
for (const x of bad) console.log(' FAIL:', x);
console.log(`${caught} breaks caught (f3linescheck ${bad.length ? 'FAIL' : 'OK'})`);
process.exit(bad.length || caught < BREAKS.length ? 1 : 0);
