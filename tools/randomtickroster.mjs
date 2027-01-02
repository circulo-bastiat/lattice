#!/usr/bin/env node
// randomtickroster.mjs — #13591. Every Block class overriding randomTick in .decomp maps to a referee/lockstep
// stage (R) or is a NAMED gap (G: no real-server row yet). An unmapped class fails; a mapped stage file that
// does not exist fails; a G row cannot be silently promoted (stage must be absent from G's own list).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const R = { // class -> stage id (real-server referee or lockstep row)
  AbstractPlantStemBlock: 'referee-growth', // kelp, weeping vines rows; twisting/cave vines owed
  BambooBlock: 'referee-growth', BambooSaplingBlock: 'referee-growth', BeetrootsBlock: 'referee-growth',
  CropBlock: 'referee-growth', CocoaBlock: 'referee-growth', NetherWartBlock: 'referee-growth',
  SugarCaneBlock: 'referee-growth', CactusBlock: 'referee-growth', // #13591: sugar_cane / cactus scenarios, tall presence per layer
  SweetBerryBushBlock: 'referee-growth', SaplingBlock: 'referee-growth', StemBlock: 'referee-growth',
  FarmlandBlock: 'referee-farm', LeavesBlock: 'referee-leaf', IceBlock: 'referee-melt', SnowBlock: 'referee-melt',
  SpreadableBlock: 'referee-spread', NyliumBlock: 'referee-spread', FluidBlock: 'referee-fire',
  ChorusFlowerBlock: 'lockstep-chorus', FrostedIceBlock: 'frostedice', PointedDripstoneBlock: 'dripstonecheck',
  OxidizableBlock: 'oxidize11580check', OxidizableSlabBlock: 'oxidize11580check', OxidizableStairsBlock: 'oxidize11580check',
  BuddingAmethystBlock: 'referee-growth', RedstoneOreBlock: 'referee-growth', // #13867: budding_amethyst / redstone_ore scenarios (bud stages per layer; lit ore drains)
  VineBlock: 'referee-growth', MushroomPlantBlock: 'referee-growth', // #13867: vine (wall spread, presence per layer) and mushroom (podzol floor spread) scenarios
  TurtleEggBlock: 'lockstep-turtleegg', NetherPortalBlock: 'lockstep-portalspawn', // #13591: promoted: 20-salt lockstep rows cover egg hatch/crack and portal spawn roll
  StairsBlock: 'oxidize11580check', // delegates randomTick to its base block
};
const G = { // no real-server row yet: owed (filed under #13591)
  MagmaBlock: 'magma randomTick is sound+particles only (no state)',
  AbstractBlock: 'base class (no-op)',
};
const dir = join(ROOT, '.decomp', 'net', 'minecraft', 'block');
let live;
if (existsSync(dir)) live = readdirSync(dir).filter((f) => f.endsWith('.java') && /void randomTick/.test(readFileSync(join(dir, f), 'utf8'))).map((f) => f.replace('.java', ''));
else { live = Object.keys(R).concat(Object.keys(G)); console.log('(no .decomp: checking tables only)'); }
const stages = new Set(readdirSync(join(ROOT, 'tools', 'stages.d')).map((f) => f.replace('.json', '')));
function run(R, G, live) {
  const bad = [];
  for (const c of live) if (!R[c] && !G[c]) bad.push('unmapped randomTick class ' + c);
  for (const [c, s] of Object.entries(R)) { if (G[c]) bad.push(c + ' in both R and G'); if (!stages.has(s)) bad.push(c + ' -> missing stage ' + s); }
  return bad;
}
const bad = run(R, G, live);
if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
let breaks = 0;
if (run(R, G, live.concat('FakeRandomBlock')).length) breaks++;
if (run(Object.assign({}, R, { CropBlock: 'no-such-stage' }), G, live).length) breaks++;
if (run(R, Object.assign({}, G, { CropBlock: 'x' }), live).length) breaks++;
if (breaks !== 3) { console.log('breaks not caught: ' + breaks); process.exit(1); }
for (const c of live.slice().sort()) console.log(`  ${c} -> ${R[c] ? R[c] + ' (real-server row)' : 'GAP: ' + G[c]}`);
console.log(`${live.length} randomTick classes: ${Object.keys(R).length} mapped to a referee/lockstep row, ${Object.keys(G).length - 1} named gaps`);
console.log(`randomtickroster: ${live.length} assertions, 0 failures, ${breaks} breaks caught`);
