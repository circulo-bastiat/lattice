// tools/flatpresetscheck.mjs — #12849: per-preset structure_overrides (PresetsScreen.addPreset). Each of the nine presets is run through
// Gen.genColumn and the structure sets that START are compared with the vanilla list read from .decomp/.../PresetsScreen.java.
import { readFileSync } from 'node:fs';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const src = readFileSync(MCLITE_ROOT + '/.decomp/net/minecraft/client/gui/screen/PresetsScreen.java', 'utf8');
const keys = readFileSync(MCLITE_ROOT + '/.decomp/net/minecraft/structure/StructureSetKeys.java', 'utf8');
const keyName = {}; for (const m of keys.matchAll(/(field_\d+) = of\("([a-z_]+)"\)/g)) keyName[m[1]] = m[2];
// vanilla: [sets, features, lakes] per addPreset call, in order
const vanilla = [...src.matchAll(/addPreset\(\s*new TranslatableText\("[^"]+"\),\s*[\w.]+,\s*[\w.]+,\s*Set\.of\(([^)]*)\),\s*(true|false),\s*(true|false)/g)]
  .map((m) => ({ sets: [...m[1].matchAll(/field_\d+/g)].map((k) => keyName[k[0]]).sort(), features: m[2] === 'true', lakes: m[3] === 'true' }));
const FC = loadEngine({ extra: ['07_world.js', '08_lighting.js', '15mf_flatcustomize.js'] });
function run(mut) {
  const bad = [];
  if (vanilla.length !== 9) bad.push('decomp parse found ' + vanilla.length + ' presets');
  const M = loadEngine({ extra: ['07_world.js', '08_lighting.js', '15mf_flatcustomize.js'] });
  if (mut) mut(M);
  const presets = M.FlatCustomize.PRESETS;
  presets.forEach((p, i) => {
    const str = M.FlatCustomize.presetString(p), v = vanilla[i] || { sets: [] };
    const o = M.Gen.FLAT_PRESET_OVERRIDES[str];
    if (!o) { bad.push(p[0] + ': no override entry'); return; }
    if (o.sets.slice().sort().join() !== v.sets.join()) bad.push(`${p[0]}: sets ${o.sets} want ${v.sets}`);
    if (o.features !== v.features || o.lakes !== v.lakes) bad.push(p[0] + ': features/lakes flags');
    // engine side: which sets start over a search window
    M.Gen.init(4242, Object.assign(M.Gen.defaults(), { climate: 'vanilla', worldType: 'flat', structures: true, flatPreset: str }));
    const seen = new Set();
    for (let cx = -40; cx < 40; cx++) for (let cz = -40; cz < 40; cz++) for (const s of M.Structures.startsNear(cx, cz)) seen.add(M.Structures.sets ? s.def.name : s.def.name);
    const setOf = {}; for (const set of M.Structures.sets) for (const m of set.members) setOf[m.def.name] = set.name;
    for (const n of seen) if (v.sets.indexOf(setOf[n]) < 0) bad.push(`${p[0]}: structure ${n} (${setOf[n]}) started but is not in the preset's overrides`);
    if (v.sets.length === 0 && seen.size) bad.push(p[0] + ': started ' + [...seen]);
    M.Gen.genColumn(0, 0);
  });
  return bad;
}
const base = run(null);
if (base.length) { console.log('flatpresetscheck FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  (M) => { for (const k in M.Gen.FLAT_PRESET_OVERRIDES) if (/redstone|sandstone;minecraft:desert/.test(k) && !/sand,|sand;/.test(k)) M.Gen.FLAT_PRESET_OVERRIDES[k].sets = ['villages']; },
  (M) => { for (const k in M.Gen.FLAT_PRESET_OVERRIDES) if (/windswept/.test(k)) M.Gen.FLAT_PRESET_OVERRIDES[k].sets = []; },
  (M) => { for (const k in M.Gen.FLAT_PRESET_OVERRIDES) if (/the_void/.test(k)) M.Gen.FLAT_PRESET_OVERRIDES[k].features = false; },
  (M) => { for (const k in M.Gen.FLAT_PRESET_OVERRIDES) if (/\bsnow;/.test(k)) M.Gen.FLAT_PRESET_OVERRIDES[k].sets = ['villages']; },
  (M) => { for (const k in M.Gen.FLAT_PRESET_OVERRIDES) if (/deep_ocean/.test(k)) M.Gen.FLAT_PRESET_OVERRIDES[k].sets = []; }
];
let caught = 0;
for (const m of muts) if (run(m).length) caught++;
console.log(`flatpresetscheck: 9 presets ok; ${caught} breaks caught`);
if (caught !== muts.length) process.exit(1);
