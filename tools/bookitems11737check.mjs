#!/usr/bin/env node
// bookitems11737check.mjs — #11737: KnowledgeBookItem.use + CommandBlockItem placement gate (07pp_bookitems.js) and their
// wiring in 14l_use.js / 14_player.js. BookItem (enchantability 1, count 1) is read off EnchTable. Breaks its own source.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const F = '07pp_bookitems.js';
function trial(patch) {
  const E = loadEngine({ extra: [F], dom: false, ...(patch ? { patch: (f, t) => (f === F ? patch(t) : t) } : {}) });
  const BI = E.BookItems, o = {};
  const mk = (creative) => ({ instabuild: creative });
  const spent = []; const spend = () => spent.push(1);
  E.Recipes = { byId: { stick: {}, 'oak_planks': {} } };
  const unl = []; E.Adv = { unlockRecipes: (p, ids) => unl.push(...ids) };
  let P = mk(false), r = BI.knowledgeUse(P, { t: { Recipes: ['minecraft:stick', 'oak_planks'] } }, spend);
  o.ok = r === 'success' && unl.join() === 'stick,oak_planks';
  o.spent = spent.length === 1;
  unl.length = 0; spent.length = 0;
  r = BI.knowledgeUse(mk(false), { t: { Recipes: ['stick', 'bogus'] } }, spend);
  o.badid = r === 'fail' && unl.length === 0;
  o.spendFirst = spent.length === 1;
  o.notag = BI.knowledgeUse(mk(false), { t: {} }, spend) === 'fail' && BI.knowledgeUse(mk(false), null, spend) === 'fail';
  spent.length = 0; BI.knowledgeUse(mk(true), { t: { Recipes: ['stick'] } }, spend);
  o.creative = spent.length === 0;
  o.ns = BI.knowledgeUse(mk(false), { t: { Recipes: ['othernam1:stick'] } }, spend) === 'fail';
  o.cmd = BI.mayPlace(mk(true), 'command_block') && !BI.mayPlace(mk(false), 'chain_command_block') && !BI.mayPlace(mk(false), 'repeating_command_block') && BI.mayPlace(mk(false), 'stone') && !BI.mayPlace(null, 'command_block');
  E.Save = { cheats: false };
  o.cheats = !BI.mayPlace(mk(true), 'command_block');
  E.Recipes.dyes = { red: { firework: 0xB02E26 }, white: { firework: 0xF0F0F0 } };
  const tr = (k) => k.replace('item.minecraft.firework_star.', '');
  const L = BI.fireworkTooltip({ Type: 3, Colors: [0xB02E26, 123], FadeColors: [0xF0F0F0], Trail: 1, Flicker: 1 }, tr).map((l) => l.text);
  o.fwShape = L[0] === 'shape.creeper';
  o.fwColors = L[1] === 'red, custom_color';
  o.fwFade = L[2] === 'fade_to white';
  o.fwFlags = L[3] === 'trail' && L[4] === 'flicker' && L.length === 5;
  o.fwPlain = BI.fireworkTooltip({ Type: 0 }, tr).length === 1;
  { let n = 0, gave = [], drop = [], snd = 0, left = 1;
    const env = (full) => ({ nextId: () => 7, center: (x, z) => ({ x: x + 1, z: z + 2 }), remaining: () => left, sound: () => snd++,
      give: (m) => { if (full) return false; gave.push(m); return true; }, drop: (m) => drop.push(m) });
    const sp = () => { n++; left--; };
    let r = BI.emptyMapUse({ instabuild: false, x: 10.5, z: -3.2 }, {}, env(false), sp);
    o.mapReplace = r.replace && r.replace.tag.map === 7 && r.replace.tag.x === 11 && r.replace.tag.z === -2 && r.replace.tag.scale === 0 && r.replace.tag.trackingPosition === true && n === 1 && snd === 1 && !gave.length;
    left = 3; n = 0; r = BI.emptyMapUse({ instabuild: false, x: 0, z: 0 }, {}, env(false), sp);
    o.mapGive = r.replace === null && gave.length === 1 && n === 1;
    r = BI.emptyMapUse({ instabuild: false, x: 0, z: 0 }, {}, env(true), sp);
    o.mapDrop = drop.length === 1;
    n = 0; left = 1; r = BI.emptyMapUse({ instabuild: true, x: 0, z: 0 }, {}, env(false), sp);
    o.mapCreative = n === 0 && r.replace === null; }
  { const c = BI.usageContext({ tx: 1.0, ty: 2, tz: 3, tface: 4, thx: 1.5, thy: 2.5, thz: 3.5, crouching: true }, { n: 1 });
    o.ctx = c.getBlockPos().y === 2 && c.getSide() === 4 && c.getHitPos().z === 3.5 && c.shouldCancelInteraction() && c.getStack().n === 1
      && !BI.usageContext({ crouching: false }, null).shouldCancelInteraction(); }
  return o;
}
const base = (() => { try { return trial(); } catch (e) { fails.push('baseline threw ' + e.message); return {}; } })();
for (const [k, v] of Object.entries(base)) ok(v, 'baseline ' + k);
const rd = (f) => readFileSync(join(ROOT, f), 'utf8');
ok(/NS\.BookItems\.knowledgeUse\(P, stack/.test(rd('src/14l_use.js')), 'rightClick calls knowledgeUse');
ok(/BookItems\.mayPlace\(NS\.BookItems\.usageContext\(P, P\.heldItem\(\)\)\.getPlayer\(\), P\.heldItemName\(\)\)/.test(rd('src/14_player.js')), 'placeBlock calls mayPlace');
ok(/NS\.BookItems\.fireworkTooltip\(/.test(rd('src/15_hud.js')), 'hud calls fireworkTooltip');
ok(/emptyMapUse\(P, stack/.test(rd('src/14l_use.js')), 'rightClick calls emptyMapUse');
ok(rd('build.mjs').includes("'" + F + "'"), 'build lists the module');
const BR = [['nospend', 'if (!P.instabuild && spend) spend();', '', ['spent', 'spendFirst']],
  ['creative', '!P.instabuild && spend', 'spend', ['creative']],
  ['badid', 'if (!R || !R.byId || !R.byId[id]) return', 'if (false) return', ['badid']],
  ['notlist', '!Array.isArray(L)', 'false', ['notag']],
  ['ns', "id.slice(0, 10) !== 'minecraft:'", 'false', ['ns']],
  ['unlock', 'NS.Adv.unlockRecipes(P, ids)', '0', ['ok']],
  ['cmd', '!CMD[name] ||', 'true ||', ['cmd']],
  ['mapspend', 'if (!P.instabuild && spend) spend();\n    if (env.sound)', 'if (env.sound)', ['mapReplace', 'mapGive']],
  ['mapkeep', 'env.remaining() <= 0', 'true', ['mapGive']],
  ['mapdrop', 'if (!env.give(made)) env.drop(made);', 'env.give(made);', ['mapDrop']],
  ['mapsnap', 'env.center(Math.floor(P.x)', 'env.center(0', ['mapReplace']],
  ['fwshape', "'shape.' + SHAPES[ty]".replace('shape.', 'item.minecraft.firework_star.shape.'), "'x'", ['fwShape']],
  ['fwfade', "if (ex.FadeColors && ex.FadeColors.length)", "if (false)", ['fwFade']],
  ['fwcustom', "return tr('item.minecraft.firework_star.custom_color')", "return ''", ['fwColors']],
  ['fwtrail', "if (ex.Trail)", "if (false)", ['fwFlags']],
  ['ctxside', 'return P.tface;', 'return 0;', ['ctx']],
  ['ctxsneak', '!!P.crouching', 'false', ['ctx']],
  ['cheats', 'NS.Save.cheats === false', 'false', ['cheats']]];
let breaks = 0;
for (const [key, a, b, expect] of BR) {
  let hit = false, X;
  const p = (s) => { const j = s.indexOf(a); if (j >= 0) { hit = true; return s.slice(0, j) + b + s.slice(j + a.length); } return s; };
  try { X = trial(p); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]); ok(caught, 'anti-vacuity: ' + key); if (caught) { breaks++; console.log('  ✓ break caught: ' + key); }
}
console.log(`bookitems11737check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
