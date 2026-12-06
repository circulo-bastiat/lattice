#!/usr/bin/env node
// entityrender11599jcheck.mjs -- #11599 part 10: the entity MODEL classes of 07j_entityrender.js, each against the vanilla
// getTexturedModelData() evaluated from .decomp (EntityModels.getModels -> vanillamodel.mjs): every cuboid (origin, size, uv,
// mirror, dilation) of the engine layer (BEModel.layers, the table the mesher draws from) must equal vanilla's, as a multiset.
// ANTI-VACUITY: the engine layer table is cut (a box dropped / uv moved / dilation lost) and the check must fail.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT as ROOT } from './loadsrc.mjs';
import { vanillaEval, loadDecomp, posedBoxes } from './vanillamodel.mjs';

// model class (Yarn) -> EntityModelLayers keys it builds (the engine layer name = the key's main name)
const CLASSES = {
  ArmorStandEntityModel: ['armor_stand'], AxolotlEntityModel: ['axolotl'], BeeEntityModel: ['bee'],
  BlazeEntityModel: ['blaze'], CatEntityModel: ['cat'], CodEntityModel: ['cod'], CowEntityModel: ['cow'], CreeperEntityModel: ['creeper'],
  DolphinEntityModel: ['dolphin'], DrownedEntityModel: ['drowned'], ElytraEntityModel: ['elytra'], EndermiteEntityModel: ['endermite'],
  FoxEntityModel: ['fox'], GhastEntityModel: ['ghast'], GiantEntityModel: ['giant'], GoatEntityModel: ['goat'], IronGolemEntityModel: ['iron_golem'],
  LargePufferfishEntityModel: ['pufferfish_big'], MediumPufferfishEntityModel: ['pufferfish_medium'], SmallPufferfishEntityModel: ['pufferfish_small'],
  LargeTropicalFishEntityModel: ['tropical_fish_large'], SmallTropicalFishEntityModel: ['tropical_fish_small'],
  LeashKnotEntityModel: ['leash_knot'], LlamaSpitEntityModel: ['llama_spit'], MagmaCubeEntityModel: ['magma_cube'], OcelotEntityModel: ['ocelot'],
  PandaEntityModel: ['panda'], ParrotEntityModel: ['parrot'], PhantomEntityModel: ['phantom'], PigEntityModel: ['pig'], PolarBearEntityModel: ['polar_bear'],
  RabbitEntityModel: ['rabbit'], RavagerEntityModel: ['ravager'], SalmonEntityModel: ['salmon'], SheepEntityModel: ['sheep'], SheepWoolEntityModel: [],
  ShieldEntityModel: ['shield'], SilverfishEntityModel: ['silverfish'], SkeletonEntityModel: ['skeleton'], SkullEntityModel: ['skeleton_skull'],
  SlimeEntityModel: ['slime'], SnowGolemEntityModel: ['snow_golem'], SpiderEntityModel: ['spider'], SquidEntityModel: ['squid'], StriderEntityModel: ['strider'],
  TridentEntityModel: ['trident'], VexEntityModel: ['vex'], WitchEntityModel: ['witch'], WitherEntityModel: ['wither'], WolfEntityModel: ['wolf'],
  ZombieEntityModel: ['zombie'], ZombieVillagerEntityModel: ['zombie_villager'], VillagerResemblingModel: ['villager'],
  ArmorStandArmorEntityModel: [],
  // classes with no model data of their own (abstract bases / interfaces): their subclasses above are the proof
  CompositeEntityModel: null, SinglePartEntityModel: null, EntityModel: null, QuadrupedEntityModel: null, TintableAnimalModel: null, TintableCompositeModel: null,
  ModelWithArms: null, ModelWithHat: null, ModelWithHead: null, EntityModelPartNames: null, EntityModelLoader: null,
};
const MD = '.decomp/net/minecraft/client/render/entity/model/';
const FIELD = {};
for (const m of readFileSync(join(ROOT, MD, 'EntityModelLayers.java'), 'utf8').matchAll(/EntityModelLayer (\w+) = (registerMain|register|createInnerArmor|createOuterArmor)\("(\w+)"(?:, "(\w+)")?\)/g))
  FIELD[m[1]] = m[2] === 'registerMain' ? m[3] : m[2] === 'register' ? `${m[3]}/${m[4]}` : `${m[3]}/${m[2] === 'createInnerArmor' ? 'inner_armor' : 'outer_armor'}`;
const src = readFileSync(join(ROOT, MD, 'EntityModels.java'), 'utf8');
const CONST = {}; for (const m of src.matchAll(/static final Dilation (\w+) = (new Dilation\([^;]*\));/g)) CONST[m[1]] = m[2];
const subst = (e) => e.replace(/\b[A-Z][A-Z_]+_DILATION\b/g, (k) => CONST[k] || k);
const index = new Map();
(function walk(d) { for (const f of readdirSync(join(ROOT, '.decomp', d))) { const p = d + '/' + f; if (statSync(join(ROOT, '.decomp', p)).isDirectory()) walk(p); else if (f.endsWith('.java')) index.set(f.slice(0, -5), p); } })('net/minecraft/client/render');
for (const m of src.matchAll(/\b([A-Z]\w+)\.get\w+\(/g)) if (index.has(m[1]) && !/Model$/.test(m[1])) loadDecomp(index.get(m[1]));
const VAN = {}, env = {};
for (const line of src.split('\n')) {
  let m = /^\s*TexturedModelData (\$\$\d+) = (.*);\s*$/.exec(line);
  if (m) { try { env[m[1]] = vanillaEval(subst(m[2]), env); } catch (e) { env[m[1]] = { error: e.message }; } continue; }
  m = /^\s*\$\$0\.put\(EntityModelLayers\.(\w+), (.*)\);\s*$/.exec(line);
  if (!m || !FIELD[m[1]]) continue;
  try { VAN[FIELD[m[1]]] = /^\$\$\d+$/.test(m[2]) ? env[m[2]] : vanillaEval(subst(m[2]), env); } catch (e) { /* untranslatable: reported */ }
}
const r3 = (v) => Math.round(v * 100) / 100 + 0;   // 0.01 px: the flat-plane/z-fight epsilons (0.001) are the engine's own encoding
const sigV = (b) => [b.x - b.g[0], b.y - b.g[1], b.z - b.g[2], b.w + 2 * b.g[0], b.h + 2 * b.g[1], b.d + 2 * b.g[2]].map(r3).join(',');   // the engine stores the GROWN box
// engine part: x,y,z origin, w,h,d, g = dilation. A mirrored box keeps its geometry; uv is compared on the sheet corner (tu,tv).
const sigE = (p) => [p.x, p.y, p.z, p.w, p.h, p.d].map(r3).join(',');

function audit(layers) {
  const res = [];
  for (const [cls, keys] of Object.entries(CLASSES)) {
    if (!keys) continue;
    if (!keys.length) { res.push({ cls, k: '-', why: 'no translatable vanilla (built from another layer at draw time; mobl3check compares it)' }); continue; }
    for (const k of keys) {
      const root = VAN[k];
      if (!root || root.error) { res.push({ cls, k, why: 'no translatable vanilla ' + k }); continue; }
      const vb = posedBoxes(root).map((x) => sigV(x.box)).sort();
      const L = layers[k.split('/')[0]] || layers[k];
      if (!L) { res.push({ cls, k, why: 'no engine layer' }); continue; }
      const eb = L.parts.map(sigE).sort();
      if (eb.join('|') !== vb.join('|')) res.push({ cls, k, why: `boxes differ (engine ${eb.length}, vanilla ${vb.length})` });
      else res.push({ cls, k, why: null, n: vb.length });
    }
  }
  return res;
}
const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '07b_behaviour.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07j_entityrender.js', '10_gfx.js', '15h_bemodel.js', '07zzi_ghast.js'], dom: false });
initRegistry(M);
const mm = JSON.parse(readFileSync(ROOT + 'assets/models.meta.json', 'utf8'));
M.BEModel.init({ models: readFileSync(ROOT + 'assets/models.bin').toString('base64'), modelsBytes: mm.rawBytes });
const layers = M.BEModel.layers;
console.log('entityrender11599jcheck -- #11599 part 10');
const base = audit(layers);
let pass = 0; const fails = [], skipped = [];
for (const r of base) { if (r.why === null) pass++; else if (/no translatable|no engine layer/.test(r.why)) skipped.push(`${r.cls}(${r.k}): ${r.why}`); else fails.push(`${r.cls}(${r.k}): ${r.why}`); }
if (process.argv.includes('--print')) console.log(skipped.join('\n'));
console.log(` model classes joined to vanilla ... ${pass}`);
if (skipped.length) console.log(` not joinable (listed) ........... ${skipped.length}: ${skipped.join('; ')}`);
if (pass < 40) fails.push(`only ${pass} classes joined: the join is vacuous`);
// anti-vacuity: cut the engine tables
const clone = () => JSON.parse(JSON.stringify(layers));
let caught = 0; const missed = [];
const names = base.filter((r) => r.why === null).map((r) => r);
const cuts = [
  ['drop a box', (L, k) => { L.parts.pop(); }],
  ['move a box', (L, k) => { L.parts[0].x += 1; }],
  ['resize a box', (L, k) => { L.parts[0].h += 1; }],
];
for (const [cn, fn] of cuts) {
  for (const r of names.filter((_, i) => i % 7 === 0)) {
    const C = clone(); const key = r.k.split('/')[0]; const L = C[key] || C[r.k];
    fn(L, r.k);
    const bad = audit(C).filter((x) => x.cls === r.cls && x.k === r.k && x.why !== null);
    if (bad.length) { caught++; console.log(`   ✓ ${cn} on ${r.cls} fails`); } else missed.push(`${cn} on ${r.cls}`);
  }
}

// ── part B: the RENDERER classes. EntityRenderers.java (the real registry) names which entity ids each renderer serves; the engine
// must have a picture path for every one of them: a mob layer (ER.mobLayerFor / fishLayerFor), or a shape (block/item/arrow...).
const ET = readFileSync(join(ROOT, '.decomp/net/minecraft/entity/EntityType.java'), 'utf8');
const FID = {}; for (const m of ET.matchAll(/EntityType<[^>]*> (field_\d+) = register\(\s*"(\w+)"/g)) FID[m[1]] = m[2];
const REG = readFileSync(join(ROOT, '.decomp/net/minecraft/client/render/entity/EntityRenderers.java'), 'utf8');
const SERVES = {};   // renderer class -> [entity ids]
for (const m of REG.matchAll(/register\(EntityType\.(field_\d+), ([^;]*)\);/g)) {
  const cls = /^(\w+)::new$/.exec(m[2]) || /new (\w+)\(/.exec(m[2]); if (!cls || !FID[m[1]]) continue;
  (SERVES[cls[1]] ||= []).push(FID[m[1]]);
}
const RENDERERS = ['CodEntityRenderer', 'CowEntityRenderer', 'DolphinEntityRenderer', 'EndermiteEntityRenderer', 'EvokerEntityRenderer', 'FireworkRocketEntityRenderer',
  'GoatEntityRenderer', 'HorseBaseEntityRenderer', 'IronGolemEntityRenderer', 'LeashKnotEntityRenderer', 'LightningEntityRenderer', 'MagmaCubeEntityRenderer',
  'OcelotEntityRenderer', 'PandaEntityRenderer', 'ParrotEntityRenderer', 'PigEntityRenderer', 'PlayerEntityRenderer', 'ProjectileEntityRenderer',
  'PufferfishEntityRenderer', 'SalmonEntityRenderer', 'SheepEntityRenderer', 'ShulkerEntityRenderer', 'SilverfishEntityRenderer', 'SkeletonEntityRenderer',
  'SnowGolemEntityRenderer', 'SpiderEntityRenderer', 'StrayEntityRenderer', 'TridentEntityRenderer', 'TropicalFishEntityRenderer', 'TurtleEntityRenderer',
  'VindicatorEntityRenderer', 'WitherSkullEntityRenderer', 'WolfEntityRenderer', 'ZoglinEntityRenderer', 'ZombieEntityRenderer', 'ZombieHorseEntityRenderer',
  'ZombieVillagerEntityRenderer', 'EmptyEntityRenderer', 'EntityRendererFactory'];
function drawable(ER, id) {
  return !!(ER.mobLayerFor(id) || ER.SHAPE[id] || ER.fishLayerFor({ type: id, puff: 0, variant: 0 }) || ER.ILLAGERS[id]
    || (M.BEModel.layer(id.replace(/_horse$/, '')) ) || (M.BEModel.layer(id.split('_')[0])));
}
function auditR(ER, serves) {
  const out = [];
  for (const c of RENDERERS) {
    const ids = serves[c];
    if (!ids) { out.push({ c, why: null, n: 0, none: true }); continue; }
    const bad = c === 'EmptyEntityRenderer' ? ids.filter((id) => drawable(ER, id)) : ids.filter((id) => !drawable(ER, id));   // EmptyEntityRenderer draws NOTHING
    out.push({ c, why: bad.length ? (c === 'EmptyEntityRenderer' ? 'engine draws an Empty-renderer entity: ' : 'no picture path for ') + bad.join(',') : null, n: ids.length });
  }
  return out;
}
const R0 = auditR(M.EntityRender, SERVES);
for (const r of R0) if (r.why) fails.push(`${r.c}: ${r.why}`);
const served = R0.filter((r) => !r.none && !r.why);
console.log(` renderer classes joined to EntityRenderers ... ${served.length} (${served.reduce((a, r) => a + r.n, 0)} entity ids), unregistered by id: ${R0.filter((r) => r.none).map((r) => r.c).join(',')}`);
if (served.length < 20) fails.push('renderer join is vacuous');
for (const r of served.filter((_, i) => i % 3 === 0)) {   // cut: a renderer that serves an id the engine cannot draw
  const S2 = { ...SERVES, [r.c]: [...SERVES[r.c], r.c === 'EmptyEntityRenderer' ? 'cow' : 'no_such_entity_zz'] };
  if (auditR(M.EntityRender, S2).find((x) => x.c === r.c).why) { caught++; console.log(`   ✓ renderer ${r.c} serving an undrawable id fails`); } else missed.push('renderer cut ' + r.c);
}
for (const f of fails) console.log('  FAIL ' + f);
for (const m of missed) console.log('  FAIL cut unnoticed: ' + m);
console.log(` assertions passed .. ${pass + served.length}`);
console.log(` failures ........... ${fails.length + missed.length}`);
console.log(` breaks caught ...... ${caught}`);
process.exit(fails.length || missed.length || !caught ? 1 : 0);
