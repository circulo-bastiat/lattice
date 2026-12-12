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
          '07j_entityrender.js', '07n_tame.js', '07q_effects.js', '10_gfx.js', '15h_bemodel.js'],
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
M.Entities.init();
M.EntityList.init();
M.EntityRender.init();
const ER = M.EntityRender;


M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8')).rawBytes });
const BE = M.BEModel;
const mk = (type, over) => Object.assign({ type, x: 0, y: 5, z: 0, px: 0, py: 5, pz: 0, yaw: 0, pyaw: 0, age: 0 }, over || {});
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
console.log(pass + ' checks passed, ' + breaks + ' breaks caught');
if (fails.length) { for (const f of fails) console.log('  FAIL ' + f); console.log(fails.length + ' FAILED'); process.exit(1); }
