#!/usr/bin/env node
// featurescenecheck.mjs — #13399: feature renderers (collars, eyes, slime/drowned overlay, elytra) each draw in a real ER.visible scene, and not when off.
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT, ASSETS } from './loadsrc.mjs';
import { join } from 'node:path';

const VERBOSE = process.argv.includes('--verbose');
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
let breaks = 0;
const okAv = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); if (c) console.log('   ✓ ' + m); };
const say = (s) => { if (VERBOSE) console.log(s); };


const geom = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'mob-geometry.json'), 'utf8'));
// ═════════════════════ 2. engine + a real EntityList (no World needed, EL.list hand-built) ════
const M = loadEngine({
  extra: ['02g_items.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js',
          '07j_entityrender.js', '07n_tame.js', '07r_mount.js', '07w_passive.js', '07y_equip.js', '07zn_mooshroom.js', '07q_effects.js', '10_gfx.js', '15h_bemodel.js'],
  dom: false
});
initRegistry(M);
{
  const mm = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'models.meta.json'), 'utf8'));
  M.BEModel.init({ models: readFileSync(join(MCLITE_ROOT, 'assets', 'models.bin')).toString('base64'),
                    modelsBytes: mm.rawBytes });
}
const mobGeomRaw = readFileSync(join(MCLITE_ROOT, 'assets', 'mob-geometry.json'));
M.DATA = Object.assign({}, M.DATA, {
  mobGeometry: deflateRawSync(mobGeomRaw, { level: 9 }).toString('base64'),
  mobGeometryBytes: mobGeomRaw.length,
  entities: JSON.parse(readFileSync(join(ASSETS, 'entities.json'), 'utf8'))
});
M.DATA.itemTileMap = () => ({ 'item/arrow': M.EntityRender.itemLayers(M.Items.of('arrow'))[0] });   // the arrow tile the stuck-object sprites bake from
M.Entities.init();
M.EntityList.init();
M.EntityRender.init();
const ER = M.EntityRender;
for (const n of ['Mount', 'Passive', 'Equip', 'Mooshroom']) if (M[n] && M[n].init) M[n].init();


M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8')).rawBytes });
const BE = M.BEModel;
const mk = (type, over) => Object.assign({ type, x: 0, y: 5, z: 0, px: 0, py: 5, pz: 0, yaw: 0, pyaw: 0, age: 0, health: 20, maxHealth: 20 }, over || {});
const drawn = (type, over) => { M.EntityList.list = [mk(type, over)]; return ER.visible(0, 5, 0, 1).filter((it) => it.shape === 'mob'); };


console.log('featurescenecheck — #13399 feature renderers in a real scene');
const has = (list, tex) => list.some((it) => it.texKey === tex);
const px = (list, tex) => { const it = list.find((i) => i.texKey === tex); return it ? ER.mobQuadCount(it.mobLayer, it.texKey) : 0; };
const cases = [
  // [feature, entity type, over-when-on, texKey, over-when-off]
  ['WolfCollarFeatureRenderer', 'wolf', { tamed: true }, 'wolf_collar', {}],
  ['CatCollarFeatureRenderer', 'cat', { tamed: true }, 'cat_collar', {}],
  ['EndermanEyesFeatureRenderer', 'enderman', {}, 'enderman_eyes', { effects: { invisibility: { duration: 99 } } }],
  ['SpiderEyesFeatureRenderer', 'spider', {}, 'spider_eyes', { effects: { invisibility: { duration: 99 } } }],
  ['SpiderEyesFeatureRenderer(cave)', 'cave_spider', {}, 'spider_eyes', { effects: { invisibility: { duration: 99 } } }],
  ['SlimeOverlayFeatureRenderer', 'slime', {}, 'slime_outer', { effects: { invisibility: { duration: 99 } } }],
  ['DrownedOverlayFeatureRenderer', 'drowned', {}, 'drowned_outer#null', { effects: { invisibility: { duration: 99 } } }],
];
for (const [name, type, on, tex, off] of cases) {
  const a = drawn(type, on), b = drawn(type, off);
  ok(has(a, tex), name + ': ' + type + ' draws ' + tex + ' (' + a.map((i) => i.texKey) + ')');
  ok(px(a, tex) > 0, name + ': the pass costs quads (pixels exist)');
  ok(!has(b, tex), name + ': absent when off');
  ok(a.length > b.length, name + ': more passes drawn when on');
  okAv(!has(drawn(type === 'wolf' ? 'zombie' : 'zombie'), tex), name + ': a zombie never draws ' + tex);
}
for (const t of ['spider', 'cave_spider', 'enderman']) ok(drawn(t).find((i) => (i.texKey || '').endsWith('eyes')).eyes === true, t + ' eyes are full-bright');
// Elytra: worn in the chest slot of an armour mob
{
  const I = M.Items;  const elytra = I.ready ? I.idOf ? I.idOf('elytra') : -1 : -1;
  const idx = I.of('elytra');
  ok(idx >= 0, 'elytra item id found');
  const equip = []; equip[I.CHEST] = { i: idx, n: 1 };
  const a = drawn('zombie', { equip }), b = drawn('zombie', {});
  ok(has(a, 'elytra') && a.find((i) => i.texKey === 'elytra').elytra === true, 'ElytraFeatureRenderer: zombie in elytra draws wings');
  ok(px(a, 'elytra') > 0, 'ElytraFeatureRenderer: wings cost quads');
  ok(!has(b, 'elytra'), 'ElytraFeatureRenderer: absent without elytra');
  okAv(!has(drawn('wolf', { equip }), 'elytra'), 'a wolf cannot wear elytra');
}
// ── the rest of the feature stack. Each row: [renderer, type, on, off, selector over every ER.visible item of the entity]
{
  const I = M.Items, inv = { effects: { invisibility: { duration: 99 } } };
  const st = (n) => ({ i: I.of(n), n: 1 });
  const eq = (slot, n) => { const q = []; q[slot] = st(n); return { equip: q }; };
  const all = (type, over) => { M.EntityList.list = [mk(type, over)]; return ER.visible(0, 5, 0, 1); };
  const tex = (re) => (it) => it.shape === 'mob' && re.test(it.texKey || '');
  const hurt = { health: 10, maxHealth: 100 };
  const rows = [
    ['StrayOverlayFeatureRenderer', 'stray', {}, inv, tex(/^stray_outer$/)],
    ['SheepWoolFeatureRenderer', 'sheep', { color: 14 }, { color: 14, sheared: true }, tex(/^fur#null$/)],
    ['SaddleFeatureRenderer(pig)', 'pig', { saddled: true }, {}, tex(/^saddle#null$/)],
    ['SaddleFeatureRenderer(strider)', 'strider', { saddled: true }, {}, tex(/^strider_saddle$/)],
    ['IronGolemCrackFeatureRenderer', 'iron_golem', hurt, { health: 100, maxHealth: 100 }, tex(/^iron_golem_crack_/)],
    ['WitherArmorFeatureRenderer', 'wither', { health: 10, maxHealth: 300 }, { health: 300, maxHealth: 300 }, tex(/^wither_armor$/)],
    ['CreeperChargeFeatureRenderer', 'creeper', { charged: true }, {}, tex(/^creeper_armor$/)],
    ['PhantomEyesFeatureRenderer', 'phantom', {}, inv, tex(/^phantom_eyes$/)],
    ['LlamaDecorFeatureRenderer', 'llama', { carpetColor: 3 }, {}, tex(/^decor#null#3$/)],
    ['LlamaDecorFeatureRenderer(trader)', 'trader_llama', {}, null, tex(/^decor#null#16$/)],
    ['HorseMarkingFeatureRenderer', 'horse', { variant: 2 << 8 }, { variant: 0 }, tex(/^horse_marking/)],
    ['HorseArmorFeatureRenderer', 'horse', { armorItem: 'iron_horse_armor' }, {}, tex(/^horse_armor/)],
    ['VillagerClothingFeatureRenderer', 'villager', { profession: 'farmer' }, Object.assign({ profession: 'farmer' }, inv), tex(/^villager#\d/)],
    ['VillagerClothingFeatureRenderer(zombie)', 'zombie_villager', { profession: 'farmer' }, Object.assign({ profession: 'farmer' }, inv), tex(/^zombie_villager#\d/)],
    ['ArmorFeatureRenderer', 'zombie', eq(I.CHEST, 'iron_chestplate'), {}, tex(/^zombie#c/)],
    ['SnowmanPumpkinFeatureRenderer', 'snow_golem', {}, { hasPumpkin: false }, (it) => !!it.pumpkin],
    ['HeadFeatureRenderer(block)', 'zombie', eq(I.HEAD, 'carved_pumpkin'), {}, (it) => !!it.pumpkin],
    ['HeadFeatureRenderer(skull)', 'zombie', eq(I.HEAD, 'creeper_head'), {}, null],
    ['StuckArrowsFeatureRenderer', 'zombie', { id: 7, stuckArrows: 3 }, { id: 7 }, (it) => !!it.stuck],
    ['StuckStingersFeatureRenderer', 'zombie', { id: 7, stingerCount: 2 }, { id: 7 }, (it) => !!it.stuck],
    ['MooshroomMushroomFeatureRenderer', 'mooshroom', {}, inv, (it) => it.shape === 'mushroom'],
    ['EndermanBlockFeatureRenderer', 'enderman', { carriedBlock: M.States.stateOf('grass_block') }, {}, (it) => it.shape === 'mushroom'],
    ['IronGolemFlowerFeatureRenderer', 'iron_golem', { lookingAtVillagerTicks: 100 }, {}, (it) => !!it.golemFlower],
    ['HeldItemFeatureRenderer', 'zombie', eq(I.MAINHAND, 'iron_sword'), {}, (it) => !!it.held],
    ['DolphinHeldItemFeatureRenderer', 'dolphin', eq(I.MAINHAND, 'cod'), {}, (it) => !!it.held],
    ['PandaHeldItemFeatureRenderer', 'panda', Object.assign({ sitting: true }, eq(I.MAINHAND, 'bamboo')), eq(I.MAINHAND, 'bamboo'), (it) => !!it.held],
    ['FoxHeldItemFeatureRenderer', 'fox', eq(I.MAINHAND, 'sweet_berries'), {}, (it) => !!it.held],
    ['WitchHeldItemFeatureRenderer', 'witch', eq(I.MAINHAND, 'potion'), {}, (it) => !!it.held],
    ['VillagerHeldItemFeatureRenderer', 'villager', eq(I.MAINHAND, 'emerald'), {}, (it) => !!it.held],
    ['TropicalFishColorFeatureRenderer', 'tropical_fish', { fishVariant: 1 << 8 }, {}, tex(/_pattern/)],
    ['EnderDragonEntityRenderer eyes', 'ender_dragon', {}, inv, tex(/^dragon_eyes$/)],
    ['EnderDragonEntityRenderer dissolve', 'ender_dragon', { dragon: { ticksSinceDeath: 50 } }, {}, tex(/^dragon_exploding$/)],
  ];
  for (const [name, type, on, off, sel0] of rows) {
    // a row with no selector: the items the feature ADDS over the off scene
    const b = off ? all(type, off) : [];
    const a = all(type, on);
    const sel = sel0 || ((it) => it.shape !== 'mob');
    const hit = a.filter(sel);
    ok(hit.length > 0, name + ': ' + type + ' draws it (' + a.map((i) => i.texKey || i.shape) + ')');
    ok(hit.every((i) => (i.shape === 'mob' ? ER.mobQuadCount(i.mobLayer, i.texKey) > 0 : !!(i.sprites || i.state || i.shape))), name + ': the pass has geometry');
    if (off) ok(!b.some(sel), name + ': absent when off (' + b.map((i) => i.texKey || i.shape) + ')');
    okAv(!all('cod', {}).some(sel), name + ': a bare cod never draws it');
  }
}
// ShoulderParrotFeatureRenderer: the third-person player entity carries a parrot per occupied shoulder
{
  const pe = mk('player', { yawO: 0, xHeadRot: 0, xHeadRotO: 0 });
  ER.playerEntity = () => pe;
  M.EntityList.list = [];
  const parrots = () => ER.visible(0, 5, 0, 1).filter((it) => it.e && it.e.type === 'parrot' && it.shape === 'mob');
  M.Player = { shoulderLeft: { type: 'parrot', parrotVariant: 1 } };
  const a = parrots();
  ok(a.length > 0 && a.every((i) => ER.mobQuadCount(i.mobLayer, i.texKey) > 0), 'ShoulderParrotFeatureRenderer: a shoulder parrot is drawn');
  M.Player = {};
  okAv(parrots().length === 0, 'ShoulderParrotFeatureRenderer: empty shoulders draw no parrot');
}
// #14676 TridentRiptideFeatureRenderer: the riptiding third-person player carries the spin_attack box (passes 1 and 2; pass 0 has scale 0)
{
  const pe = mk('player', { yawO: 0, xHeadRot: 0, xHeadRotO: 0, age: 7 });
  ER.playerEntity = () => pe;
  M.EntityList.list = []; M.Player = {};
  const aura = () => ER.visible(0, 5, 0, 1).filter((it) => it.texKey === 'spin_attack');
  pe.riptideTicks = 10;
  const a = aura();
  ok(a.length === 2 && a.every((i) => ER.mobQuadCount(i.mobLayer, i.texKey) > 0), 'TridentRiptideFeatureRenderer: two visible passes with quads (' + a.length + ')');
  ok(a.length === 2 && a[0].riptide.rotYDeg === 8 * -50 && a[0].riptide.scale === 0.75 && a[1].riptide.scale === 1.5, 'riptide pass angles and scales');
  // emitted width: scale 1.5 pass spans twice the 0.75 one (16 px box, unrotated)
  const width = (rp) => {
    const out = new Uint32Array(8192);
    const n = ER.emitMobLayer(out, 0, 'spin_attack', 0, 0, 0, 1, 0, 15, 15, 0, { riptide: rp, deltaFor: () => null }, undefined, 'spin_attack');
    return { n, key: out.slice(0, n).join() };
  };
  const w1 = width({ rotYDeg: 0, scale: 0.75, ty: 0.4 }), w2 = width({ rotYDeg: 0, scale: 1.5, ty: 1 }), r = width({ rotYDeg: 45, scale: 0.75, ty: 0.4 });
  ok(w1.n > 0 && w1.key !== w2.key && w1.key !== r.key, 'riptide pass scale and rotation reach the emitted vertices');
  pe.riptideTicks = 0;
  okAv(aura().length === 0, 'TridentRiptideFeatureRenderer: no aura when not riptiding');
}
console.log(pass + ' checks passed, ' + breaks + ' breaks caught');
if (fails.length) { for (const f of fails) console.log('  FAIL ' + f); console.log(fails.length + ' FAILED'); process.exit(1); }
