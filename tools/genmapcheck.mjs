// #11774: each Yarn class of world/gen/placementmodifier + heightprovider is cited in src/04j_features.js
// AND its registry id has a real handler there. Breaks its own table to prove it can fail.
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = fs.readFileSync(path.join(ROOT, 'src/04j_features.js'), 'utf8');
const PM = { Biome: 'biome', Count: 'count', Square: 'in_square', Heightmap: 'heightmap', HeightRange: 'height_range',
  RarityFilter: 'rarity_filter', RandomOffset: 'random_offset', SurfaceWaterDepthFilter: 'surface_water_depth_filter',
  SurfaceThresholdFilter: 'surface_relative_threshold_filter', BlockFilter: 'block_predicate_filter',
  NoiseThresholdCount: 'noise_threshold_count', NoiseBasedCount: 'noise_based_count', EnvironmentScan: 'environment_scan',
  CountMultilayer: 'count_on_every_layer', CarvingMask: 'carving_mask' };
const HP = { Constant: 'constant', Uniform: 'uniform', BiasedToBottom: 'biased_to_bottom', VeryBiasedToBottom: 'very_biased_to_bottom',
  Trapezoid: 'trapezoid', WeightedList: 'weighted_list' };
const rows = [];
for (const [k, id] of Object.entries(PM)) rows.push([k + 'PlacementModifier', id]);
for (const [k, id] of Object.entries(HP)) rows.push([k + 'HeightProvider', id]);
for (const n of ['AbstractConditionalPlacementModifier', 'AbstractCountPlacementModifier', 'PlacementModifierType', 'HeightProviderType']) rows.push([n, null]);
function bad(text) {
  const out = [];
  for (const [cls, id] of rows) {
    if (!new RegExp('\\b' + cls + '\\b').test(text)) out.push(cls + ' not cited');
    if (id && !new RegExp("t === '" + id + "'").test(text)) out.push(cls + ' has no handler ' + id);
  }
  return out;
}
const base = bad(src);
if (base.length) { console.log('FAIL', base.join('; ')); process.exit(1); }
let caught = 0, n = 0;
for (const [cls, id] of rows) {
  n++;
  const m1 = src.split(cls).join('Zz' + n);
  if (bad(m1).length) caught++;
  if (id) { n++; if (bad(src.split("t === '" + id + "'").join("t === 'x" + n + "'")).length) caught++; }
}
if (caught !== n) { console.log('FAIL: only', caught, 'of', n, 'breaks caught'); process.exit(1); }
console.log(`ok: ${rows.length} Yarn classes mapped to handlers; ${caught} breaks caught\n${rows.length * 2} assertions, 0 failed`);
