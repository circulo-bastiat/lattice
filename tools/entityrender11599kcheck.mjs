#!/usr/bin/env node
// entityrender11599kcheck.mjs -- #11599 part 11: the FEATURE renderer classes of 07j_entityrender.js. Every texture a vanilla
// client/render/entity/feature/*.java names (read from .decomp, not memory) must map to engine mob layer(s) that exist in the
// table the mesher draws from (BEModel.layers) with the right count (llama decor x17, horse markings x4, crackiness x3), and
// each feature class must be cited by the engine source that draws it. ANTI-VACUITY: layers are cut / a texture is unmapped.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT as ROOT } from './loadsrc.mjs';

const FD = join(ROOT, '.decomp/net/minecraft/client/render/entity/feature');
// vanilla texture -> [engine layer keys]
const MAP = {
  'bee/bee_stinger': null,              // drawn as the 'arrow'-family sprite item by StuckStingers (ER stuck objects), not a mob layer
  'cat/cat_collar': ['cat_collar'], 'creeper/creeper_armor': ['creeper_armor'], 'elytra': ['elytra'],
  'enderman/enderman_eyes': ['enderman_eyes'], 'phantom_eyes': ['phantom_eyes'], 'spider_eyes': ['spider_eyes'],
  'wither/wither_armor': ['wither_armor'], 'wolf/wolf_collar': ['wolf_collar'],
  'skeleton/stray_overlay': ['stray_outer'], 'zombie/drowned_outer_layer': ['drowned_outer#null'],
  'iron_golem/iron_golem_crackiness_low': ['iron_golem_crack_low'], 'iron_golem/iron_golem_crackiness_medium': ['iron_golem_crack_medium'],
  'iron_golem/iron_golem_crackiness_high': ['iron_golem_crack_high'],
  'horse/horse_markings_white': ['horse_marking'], 'horse/horse_markings_whitefield': ['horse_marking#1'],
  'horse/horse_markings_whitedots': ['horse_marking#2'], 'horse/horse_markings_blackdots': ['horse_marking#3'],
  'trident_riptide': null,              // proven by TridentRiptideFeatureRenderer's own stage (status proven)
  'sheep/sheep_fur': null,              // SheepWoolEntityModel layer, joined by part 10
};
const LLAMA = ['decor#null', ...Array.from({ length: 16 }, (_, i) => `decor#null#${i + 1}`)];   // 16 dyes + trader carpet = 17 variants

function vanillaTextures() {
  const set = new Set();
  for (const f of readdirSync(FD)) if (f.endsWith('.java'))
    for (const m of readFileSync(join(FD, f), 'utf8').matchAll(/new Identifier\("textures\/entity\/([a-z0-9_\/]*)\.png"\)/g))
      set.add(m[1].startsWith('llama/decor/') ? 'llama/decor' : m[1]);
  return set;
}
const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '07b_behaviour.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js', '07zzi_ghast.js'], dom: false });
initRegistry(M);
const mm = JSON.parse(readFileSync(ROOT + 'assets/models.meta.json', 'utf8'));
M.BEModel.init({ models: readFileSync(ROOT + 'assets/models.bin').toString('base64'), modelsBytes: mm.rawBytes });
const layers = M.BEModel.layers;
const geo = JSON.parse(readFileSync(ROOT + 'assets/mob-geometry.json', 'utf8')).layers;   // the mob-tile layer table the mesher draws
const engSrc = readFileSync(join(ROOT, 'src/07j_entityrender.js'), 'utf8') + readFileSync(join(ROOT, 'src/07n_tame.js'), 'utf8') + readFileSync(join(ROOT, 'src/07zzl_shulkerdraw.js'), 'utf8');
// classes the engine draws under another name: the evidence token that must appear instead (the cut tests remove it)
const ALIAS = { HorseMarkingFeatureRenderer: "texKey: markFam === 0 ? 'horse_marking'", ShulkerHeadFeatureRenderer: 'NS.ShulkerDraw.delta(partName' };

function audit(van, geoT, src) {
  const res = [];
  for (const t of van) {
    if (t === 'llama/decor') { const miss = LLAMA.filter((k) => !geoT[k]); res.push({ id: t, why: miss.length ? 'missing ' + miss.join(',') : null }); continue; }
    if (!(t in MAP)) { res.push({ id: t, why: 'vanilla feature texture has no mapping (new/unaccounted)' }); continue; }
    const ks = MAP[t]; if (!ks) { res.push({ id: t, why: null, skip: true }); continue; }
    const miss = ks.filter((k) => !geoT[k]);
    res.push({ id: t, why: miss.length ? 'engine has no layer ' + miss.join(',') : null });
  }
  // every feature class in the classmap for this module is cited by the engine
  const classes = readdirSync(FD).filter((f) => f.endsWith('FeatureRenderer.java')).map((f) => f.slice(0, -5))
    .filter((c) => !['FeatureRenderer', 'FeatureRendererContext'].includes(c));
  for (const c of classes) res.push({ id: c, why: (src.includes(ALIAS[c] || c)) ? null : 'engine source never cites ' + (ALIAS[c] || c) });
  return res;
}
console.log('entityrender11599kcheck -- #11599 part 11');
const van = vanillaTextures();
const base = audit(van, geo, engSrc);
const fails = base.filter((r) => r.why).map((r) => `${r.id}: ${r.why}`);
const pass = base.filter((r) => !r.why).length;
console.log(` feature textures/classes joined ... ${pass} of ${base.length} (${van.size} distinct textures)`);
if (pass < 35) fails.push('join vacuous');
// the BEModel layer table must also hold the structurally-needed entity layers the features draw on
let caught = 0; const missed = [];
const tryCut = (name, mk) => { const [g, s, v] = mk(); const bad = audit(v || van, g, s).filter((r) => r.why); if (bad.length) { caught++; console.log(`   ✓ ${name} fails`); } else missed.push(name); };
const cl = () => JSON.parse(JSON.stringify(geo));
for (const k of ['cat_collar', 'spider_eyes', 'wither_armor', 'iron_golem_crack_high', 'horse_marking#2', 'drowned_outer#null', 'decor#null#9', 'elytra'])
  tryCut('cut layer ' + k, () => { const g = cl(); delete g[k]; return [g, engSrc]; });
for (const c of ['SaddleFeatureRenderer', 'CapeFeatureRenderer', 'StuckArrowsFeatureRenderer', 'HeldItemFeatureRenderer', 'HorseMarkingFeatureRenderer', 'ShulkerHeadFeatureRenderer'])
  tryCut('uncite ' + c, () => [geo, engSrc.split(ALIAS[c] || c).join('Xx')]);
tryCut('unmapped vanilla texture', () => [geo, engSrc, new Set([...van, 'zz/new_feature_tex'])]);
for (const f of fails) console.log('  FAIL ' + f);
for (const m of missed) console.log('  FAIL cut unnoticed: ' + m);
console.log(` assertions passed .. ${pass}`);
console.log(` failures ........... ${fails.length + missed.length}`);
console.log(` breaks caught ...... ${caught}`);
process.exit(fails.length || missed.length || !caught ? 1 : 0);
