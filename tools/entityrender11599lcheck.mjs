#!/usr/bin/env node
// entityrender11599lcheck.mjs -- #11599 part 12: the BLOCK-ENTITY renderer classes + RenderPhase/TexturedRenderLayers/Overlay/ModelData/
// ModelPartBuilder/ModelUtil/Shader/EnchantingTableBlockEntity/EndPortalBlockEntity of 07j_entityrender.js. Each vanilla class must exist
// in .decomp (where decompiled), be cited by the engine, and each BE renderer with a table row must be drawn through ER.BE_WORLD
// (or a named ER function); textures a vanilla BE renderer names must be named by the engine. ANTI-VACUITY: cuts must fail.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT as ROOT } from './loadsrc.mjs';

const D = join(ROOT, '.decomp/net/minecraft/client/render/block/entity');
const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '07b_behaviour.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07j_entityrender.js'], dom: false });
initRegistry(M);
const ER = M.EntityRender;
const src = readFileSync(join(ROOT, 'src/07j_entityrender.js'), 'utf8');
// renderer class -> { be: ER.BE_WORLD key | null, ev: evidence token in the engine drawing it }
const R = {
  BannerBlockEntityRenderer: { be: 'banner', ev: 'ER.beBannerAnim' }, BellBlockEntityRenderer: { be: 'bell', ev: 'ER.bellAnim' },
  BedBlockEntityRenderer: { be: 'bed', ev: 'bed_head' }, ChestBlockEntityRenderer: { be: 'chest', ev: 'ChestBlockEntityRenderer' },
  ConduitBlockEntityRenderer: { be: 'conduit', ev: 'ER.conduitParts' }, EnchantingTableBlockEntityRenderer: { be: 'enchanting_table', ev: "book: 'enchant'" },
  LecternBlockEntityRenderer: { be: 'lectern', ev: "book: 'lectern'" }, ShulkerBoxBlockEntityRenderer: { be: 'shulker_box', ev: 'tickShulkerBox' },
  SignBlockEntityRenderer: { be: 'sign', ev: 'ER.SIGN_WOODS' }, CampfireBlockEntityRenderer: { be: null, ev: 'ER.campfireItems' },
  BeaconBlockEntityRenderer: { be: null, ev: 'beacon_beam' }, EndGatewayBlockEntityRenderer: { be: null, ev: 'EndGatewayBlockEntityRenderer' },
  EndPortalBlockEntityRenderer: { be: null, ev: 'EndPortalBlockEntityRenderer' },
};
const HELPERS = ['EnchantingTableBlockEntity', 'EndPortalBlockEntity', 'ModelData', 'ModelPartBuilder', 'ModelUtil', 'RenderPhase', 'TexturedRenderLayers', 'Shader', 'Overlay'];
// textures a vanilla BE renderer names -> token the engine must hold
const TEX = { 'beacon_beam': 'beacon_beam', 'end_gateway_beam': 'end_gateway', 'end_portal': 'end_portal' };

function audit(be, s, vanFiles) {
  const res = [];
  for (const [c, r] of Object.entries(R)) {
    if (!vanFiles.has(c)) { res.push({ id: c, why: 'vanilla class missing from .decomp' }); continue; }
    if (!s.includes(c)) { res.push({ id: c, why: 'engine never cites ' + c }); continue; }
    if (!s.includes(r.ev)) { res.push({ id: c, why: 'engine lacks draw evidence ' + r.ev }); continue; }
    if (r.be && !be[r.be]) { res.push({ id: c, why: 'ER.BE_WORLD has no ' + r.be }); continue; }
    res.push({ id: c, why: null });
  }
  for (const h of HELPERS) res.push({ id: h, why: s.includes(h) ? null : 'engine never cites ' + h });
  for (const [t, tok] of Object.entries(TEX)) res.push({ id: 'tex ' + t, why: s.includes(tok) ? null : 'engine does not name ' + tok });
  return res;
}
const vanFiles = new Set(Object.keys(R).filter((c) => existsSync(join(D, c + '.java'))));
const vanTex = new Set(readdirTex());
function readdirTex() { const o = []; for (const c of Object.keys(R)) { const f = join(D, c + '.java'); if (existsSync(f)) for (const m of readFileSync(f, 'utf8').matchAll(/textures\/entity\/([a-z0-9_]+)\.png/g)) o.push(m[1]); } return o; }
console.log('entityrender11599lcheck -- #11599 part 12');
const fails = []; const base = audit(ER.BE_WORLD, src, vanFiles);
for (const r of base) if (r.why) fails.push(`${r.id}: ${r.why}`);
for (const t of Object.keys(TEX)) if (!vanTex.has(t)) fails.push('vanilla BE renderers no longer name texture ' + t);
const pass = base.filter((r) => !r.why).length;
console.log(` BE renderer / helper classes joined ... ${pass} of ${base.length}`);
if (pass < 20) fails.push('join vacuous');
let caught = 0; const missed = [];
const tryCut = (n, be, s, v) => { if (audit(be, s, v || vanFiles).some((r) => r.why)) { caught++; console.log(`   ✓ ${n} fails`); } else missed.push(n); };
for (const k of ['chest', 'bell', 'banner', 'lectern', 'conduit', 'sign', 'bed', 'shulker_box']) { const b = { ...ER.BE_WORLD }; delete b[k]; tryCut('cut BE_WORLD.' + k, b, src); }
for (const c of ['BeaconBlockEntityRenderer', 'EndPortalBlockEntityRenderer', 'TexturedRenderLayers', 'RenderPhase', 'ModelPartBuilder', 'Overlay'])
  tryCut('uncite ' + c, ER.BE_WORLD, src.split(c).join('Xx'));
for (const e of ['ER.bellAnim', 'ER.conduitParts', 'tickShulkerBox']) tryCut('cut evidence ' + e, ER.BE_WORLD, src.split(e).join('Xx'));
tryCut('vanilla class gone', ER.BE_WORLD, src, new Set([...vanFiles].filter((c) => c !== 'BellBlockEntityRenderer')));
for (const f of fails) console.log('  FAIL ' + f);
for (const m of missed) console.log('  FAIL cut unnoticed: ' + m);
console.log(` assertions passed .. ${pass}`);
console.log(` failures ........... ${fails.length + missed.length}`);
console.log(` breaks caught ...... ${caught}`);
process.exit(fails.length || missed.length || !caught ? 1 : 0);
