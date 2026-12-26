#!/usr/bin/env node
// #11756: Bastion*/HoglinStable/PillagerOutpost/Plains|Snowy|Savanna|Desert|TaigaVillage data classes (04w3_structure_pools.js, generated
// from .decomp). Compared pool by pool against vanilla 1.18.2's template_pool JSON (.mcdata); reached from Structures.init (poolCount).
import fs from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
const ROOT = '.mcdata/1.18.2/data/minecraft/worldgen/template_pool/';
if (!fs.existsSync(ROOT)) { console.log('FAIL: .mcdata missing (node tools/fetch-vanilla-data.mjs)'); process.exit(1); }
const strip = (s) => String(s).replace(/^minecraft:/, '');
function vanilla(name) { return JSON.parse(fs.readFileSync(ROOT + name + '.json', 'utf8')); }
function vel(e) { // vanilla element json -> [kind, loc|feature|subs, proc]
  const t = strip(e.element_type);
  if (t === 'empty_pool_element') return ['empty'];
  if (t === 'feature_pool_element') return ['feature', strip(e.feature)];
  if (t === 'list_pool_element') return ['list', e.elements.map(vel)];
  return [t.replace('_pool_element', ''), strip(e.location), strip(e.processors)];
}
function trial(patch) {
  const M = loadEngine({ extra: ['04w2_structure_classes.js', '04w3_structure_pools.js'], dom: false, ...(patch ? { patch } : {}) });
  M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const K = M.StructureClasses, all = K.allPools();
  chk(M.Structures.poolCount === all.length && all.length === 124, 'pool count reached from Structures.init: ' + M.Structures.poolCount + '/' + all.length);
  chk(K.VillageGenerator.init().length === 61, 'VillageGenerator.init registers 61 pools');
  const seen = new Set();
  for (const p of all) {
    if (seen.has(p.name)) f.push('dup ' + p.name); seen.add(p.name);
    let v; try { v = vanilla(p.name); } catch (e) { f.push('no vanilla pool ' + p.name); continue; }
    chk(strip(v.fallback) === p.fallback, p.name + ' fallback');
    chk(v.elements.length === p.elements.length, p.name + ' element count');
    v.elements.forEach((ve, i) => {
      const m = p.elements[i]; if (!m) return;
      const want = vel(ve.element), got = m.slice(0, m[0] === 'list' ? 2 : m[0] === 'empty' ? 1 : m[0] === 'feature' ? 2 : 3);
      const w = m[m.length - 1];
      chk(w === ve.weight, p.name + '[' + i + '] weight');
      chk(JSON.stringify(want) === JSON.stringify(got.map(x => Array.isArray(x) ? x.map(y => y.slice(0, 3)) : x)), p.name + '[' + i + '] element ' + JSON.stringify(want) + ' vs ' + JSON.stringify(got));
      chk(ve.element.projection === undefined || strip(ve.element.projection) === p.projection, p.name + '[' + i + '] projection ' + ve.element.projection + ' vs ' + p.projection);
    });
  }
  return f;
}
const base = trial(); if (base.length) { console.log('FAIL:\n' + base.slice(0, 20).join('\n')); process.exit(1); }
const cuts = [
  ['"bastion/mobs/hoglin",', '"bastion/mobs/hoglinX",'], ['"village/plains/trees"', '"village/plains/treesX"'],
  ['"feature","oak",1', '"feature","spruce",1'], ['"pillager_outpost/feature_cage1","empty",1', '"pillager_outpost/feature_cage1","empty",2'],
  ['"pillager_outpost/feature_plates","empty","terrain_matching"', '"pillager_outpost/feature_plates","empty","rigid"'],
  ['"outpost_rot"', '"empty"'], ['"single","bastion/mobs/empty","empty",1', '"single","bastion/mobs/empty","empty",2'],
  ["'TaigaVillageData']", "'TaigaVillageData', 'PlainsVillageData']"], ['"village/desert/town_centers"', '"village/desert/town_centersX"'],
  ['K.poolsOf(c)); }); return r; } };', 'K.poolsOf(c).slice(1)); }); return r; } };'],
  ["Object.keys(K.POOL_DATA).forEach(function (c) { r = r.concat(K.poolsOf(c)); });", "Object.keys(K.POOL_DATA).slice(1).forEach(function (c) { r = r.concat(K.poolsOf(c)); });"],
  ['K.poolsOf = function (cls) { return (K.POOL_DATA[cls] || [])', 'K.poolsOf = function (cls) { return (K.POOL_DATA[cls] || []).slice(0, -1)'],
  ['"legacy_single","village/savanna/', '"single","village/savanna/'],
];
let caught = 0;
for (const [a, c] of cuts) {
  let r; try { r = trial((file, s) => /04w3/.test(file) ? s.replace(a, c) : s); } catch (e) { r = ['threw']; }
  if (r.length) caught++; else console.log('uncaught cut', a);
}
if (caught !== cuts.length) { console.log('FAIL: only ' + caught + '/' + cuts.length); process.exit(1); }
console.log('PASS structpooldata11756check — ' + caught + ' breaks caught');
