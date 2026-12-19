#!/usr/bin/env node
// modelgeomaudit12945check.mjs — #12945 AUDIT-B5b: every entity model LAYER the renderer draws (07j_entityrender /
// 15h_bemodel's BEModel.layers) compared line by line against .decomp 1.18.2 `*EntityModel.getTexturedModelData`:
// texture size, per-cuboid UV origin (tu,tv), box (x,y,z,w,h,d), dilation, mirror, and for root-level parts the pivot + pose.
// Parses the Java (ModelPartBuilder chains, builder variables, nested addChild); no model names are typed in here.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
const DIR = join(MCLITE_ROOT, '.decomp/net/minecraft/client/render/entity/model');
const fails = []; let pass = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const num = (s) => { s = s.trim().replace(/\(float\)/g, '').replace(/F\b/g, '').replace(/\bMath\.PI\b/g, String(Math.PI)).replace(/\s+/g, '');
  if (!/^[-+*/().0-9eE]+$/.test(s)) return NaN; try { return Function('return (' + s + ')')(); } catch { return NaN; } };
function args(s) { const o = []; let d = 0, c = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { o.push(c.trim()); c = ''; } else c += ch; } if (c.trim()) o.push(c.trim()); return o; }
function balanced(s, i) { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')') { d--; if (d === 0) return j; } } return -1; }
let DIL = {};
function parseBuilder(expr, vars) {
  expr = expr.trim(); if (/^\$\$\d+$/.test(expr)) return (vars[expr] || []).map((b) => ({ ...b }));
  const boxes = []; let u = 0, v = 0, mir = false; const re = /\.(uv|cuboid|mirrored)\(/g; let m;
  while ((m = re.exec(expr))) { const e = balanced(expr, m.index + m[0].length - 1); const a = args(expr.slice(m.index + m[0].length, e));
    if (m[1] === 'uv') { u = num(a[0]); v = num(a[1]); } else if (m[1] === 'mirrored') mir = a.length ? a[0] === 'true' : true;
    else { let named = false; if (a[0].startsWith('"')) { a.shift(); named = true; }
      if (named && a.length === 8) { u = num(a[6]); v = num(a[7]); a.length = 6; } // cuboid(name,x,y,z,w,h,d,u,v)
      for (let i = 0; i < a.length; i++) { const nd = /^new Dilation\((.*)\)$/.exec(a[i]); if (nd) a[i] = String(num(nd[1])); else if (a[i] === 'Dilation.NONE') a[i] = '0'; }
      for (let i = 0; i < a.length; i++) if (DIL[a[i]] !== undefined) a[i] = String(DIL[a[i]]);
      const f = a.map(num); const flag = a.length === 7 && (a[6] === 'true' || a[6] === 'false'); boxes.push({ tu: u, tv: v, x: f[0], y: f[1], z: f[2], w: f[3], h: f[4], d: f[5], g: f.length > 6 && !isNaN(f[6]) ? f[6] : 0, m: flag ? a[6] === 'true' : mir }); }
    re.lastIndex = e; }
  return boxes;
}
let TF = {};
function parsePose(expr) { expr = TF[expr.trim()] || expr; const m = /ModelTransform\.(pivot|of|rotation)\(/.exec(expr); if (!m) return { p: [0, 0, 0], r: [0, 0, 0] };
  const a = args(expr.slice(m.index + m[0].length, balanced(expr, m.index + m[0].length - 1))).map(num);
  if (m[1] === 'rotation') return { p: [0, 0, 0], r: a };
  return m[1] === 'pivot' ? { p: a, r: [0, 0, 0] } : { p: a.slice(0, 3), r: a.slice(3, 6) }; }
export function parseModel(src) {
  const i = src.indexOf('getTexturedModelData'); if (i < 0) return null;
  const body = src.slice(i); const out = { parts: [], tw: 0, th: 0, rootOK: true };
  DIL = {}; for (const d of body.matchAll(/Dilation\s+(\$\$\d+)\s*=\s*new Dilation\(([^)]*)\)/g)) DIL[d[1]] = num(d[2]);
  TF = {}; for (const t of body.matchAll(/ModelTransform\s+(\$\$\d+)\s*=\s*([^;]*);/g)) TF[t[1]] = t[2];
  const vars = {}, rootName = {}; const CONSTS = {}; for (const c of src.matchAll(/String\s+(\w+)\s*=\s*"([^"]*)"/g)) CONSTS[c[1]] = c[2]; // var -> part path
  // builder variables
  for (const m of body.matchAll(/ModelPartBuilder\s+(\$\$\d+)\s*=\s*([^;]*);/g)) vars[m[1]] = parseBuilder(m[2], vars);
  const re = /(?:(\$\$\d+)\s*=\s*)?(\$\$\d+)\.addChild\(/g; let m; const parentOf = {};
  const root = /ModelPartData\s+(\$\$\d+)\s*=\s*\$\$\d+\.getRoot\(\)/.exec(body); const rootVar = root ? root[1] : '$$1';
  while ((m = re.exec(body))) { const op = m.index + m[0].length - 1; const e = balanced(body, op); const a = args(body.slice(op + 1, e));
    const consts = CONSTS; const name = consts[a[0]] || a[0].replace(/"/g, ''); const pose = parsePose(a[2] || '');
    const isRoot = m[2] === rootVar; const rn = isRoot ? name : (rootName[m[2]] || name); if (m[1]) rootName[m[1]] = rn; const boxes = parseBuilder(a[1], vars);
    if (m[1]) parentOf[m[1]] = true;
    for (const b of boxes) out.parts.push({ name, rn, root: isRoot, ...b, p: pose.p, r: pose.r });
    re.lastIndex = op + 1; }
  const t = /TexturedModelData\.of\([^,]+,\s*(\d+),\s*(\d+)\)/.exec(body); if (t) { out.tw = +t[1]; out.th = +t[2]; }
  return out;
}

// ---- loop-built models (#12945 part 3): the Java body is translated to JS and executed against a tiny ModelPartBuilder/ModelTransform
// shim, so for-loops, int[][] segment tables, local arithmetic and if/else chains evaluate exactly as the Java does.
class JRandom { constructor(seed) { this.s = (BigInt(seed) ^ 0x5DEECE66Dn) & ((1n << 48n) - 1n); }
  next(bits) { this.s = (this.s * 0x5DEECE66Dn + 0xBn) & ((1n << 48n) - 1n); return Number(BigInt.asIntN(32, this.s >> (48n - BigInt(bits)))); }
  nextInt(b) { if ((b & -b) === b) return Number((BigInt(b) * BigInt(this.next(31))) >> 31n); let bits, val; do { bits = this.next(31); val = bits % b; } while (bits - val + (b - 1) > 0x7fffffff); return val; } }
export function runLoopModel(src) {
  const i = src.indexOf('getTexturedModelData'); if (i < 0) return null;
  const fb = src.indexOf('{', src.indexOf(')', i)); let d = 0, e = fb; for (; e < src.length; e++) { if (src[e] === '{') d++; else if (src[e] === '}' && --d === 0) break; }
  let body = src.slice(fb + 1, e); if (!/\bfor \(/.test(body)) return null;
  let pre = '';
  for (const m of src.matchAll(/static final int\[\]\[\]\s+(\w+)\s*=\s*new int\[\]\[\]\{([^;]*)\};/g)) pre += `const ${m[1]} = ${m[2].replace(/\{/g, '[').replace(/\}/g, ']').replace(/^/, '[').replace(/$/, ']')};\n`;
  for (const m of src.matchAll(/static final String\s+(\w+)\s*=\s*("[^"]*");/g)) pre += `const ${m[1]} = ${m[2]};\n`;
  for (const m of src.matchAll(/static String (\w+)\(int (\$\$\d+)\)\s*\{\s*return ([^;]*);\s*\}/g)) pre += `function ${m[1]}(${m[2]}) { return ${m[3]}; }\n`;
  body = body.replace(/(\$\$\d+) \/ (\d+)(?!\.)/g, 'Math.trunc($1 / $2)') // int division (loop counters)
    .replace(/\((float|int|double)\)/g, '').replace(/(\d)[FfL]\b/g, '$1').replace(/\bnew Dilation\(/g, 'new Dilation(').replace(/\bDilation\.NONE\b/g, 'new Dilation(0)')
    .replace(/\b(?:int|float|double|boolean|long)(?:\[\])?\s+(\$\$\d+)/g, 'let $1').replace(/\bnew float\[(\d+)\]/g, 'new Array($1).fill(0)')
    .replace(/\b[A-Z]\w*\s+(\$\$\d+)\s*=/g, 'let $1 =').replace(/return TexturedModelData\.of\(([^,]+),\s*(\d+),\s*(\d+)\);/, 'return { tw: $2, th: $3 };').replace(/\bMath\.PI\b/g, 'Math.PI')
    .replace(/\bfor \(int /g, 'for (let ');
  const parts = [];
  class Dilation { constructor(a) { this.g = a; } }
  class PD { constructor(rn, root) { this.rn = rn; this.root = root; } addChild(name, b, t) { for (const x of b.boxes) parts.push({ name, rn: this.root ? name : this.rn, root: this.root, ...x, p: t.p, r: t.r }); return new PD(this.root ? name : this.rn, false); } }
  class MD { getRoot() { return new PD('', true); } }
  class MPB { constructor() { this.boxes = []; this.u = 0; this.v = 0; this.mir = false; } static create() { return new MPB(); } uv(u, v) { this.u = u; this.v = v; return this; } mirrored(m = true) { this.mir = m; return this; }
    cuboid(...a) { if (typeof a[0] === 'string') a.shift(); let g = 0, m = this.mir; let u = this.u, v = this.v; if (a.length === 8) { u = a[6]; v = a[7]; a.length = 6; }
      if (a.length > 6) { const l = a[6]; if (l instanceof Dilation) g = l.g; else if (typeof l === 'boolean') m = l; else g = +l; } this.boxes.push({ tu: u, tv: v, x: a[0], y: a[1], z: a[2], w: a[3], h: a[4], d: a[5], g, m }); return this; } }
  const MT = { NONE: { p: [0, 0, 0], r: [0, 0, 0] }, pivot: (x, y, z) => ({ p: [x, y, z], r: [0, 0, 0] }), of: (x, y, z, a, b, c) => ({ p: [x, y, z], r: [a, b, c] }), rotation: (a, b, c) => ({ p: [0, 0, 0], r: [a, b, c] }) };
  const Math2 = Math;
  let res; try { res = new Function('ModelData', 'ModelPartBuilder', 'ModelTransform', 'Dilation', 'Random', 'Math', pre + body)(MD, MPB, MT, Dilation, JRandom, Math2); }
  catch (er) { return null; }
  if (!res || !parts.length || parts.some((p) => [p.x, p.y, p.z, p.w, p.h, p.d, ...p.p, ...p.r].some((n) => typeof n !== 'number' || isNaN(n)))) return null;
  return { parts, tw: res.tw, th: res.th, rootOK: true };
}
// Biped-composed models (Player, ZombieVillager, ArmorStandArmor): execute BipedEntityModel.getModelData, then the class body, on a
// tree shim where addChild on an existing name REPLACES that part's cuboids/pose (as ModelPartData.addChild does) and keeps its children.
function jsBody(src, name) {
  const i = src.search(new RegExp('static (?:TexturedModelData|ModelData) ' + name + '\\(')); if (i < 0) return null;
  const ps = src.indexOf('(', i), pe = balanced(src, ps); const fb = src.indexOf('{', pe); let d = 0, e = fb;
  for (; e < src.length; e++) { if (src[e] === '{') d++; else if (src[e] === '}' && --d === 0) break; }
  const params = src.slice(ps + 1, pe).split(',').map((x) => x.trim().split(/\s+/).pop()).filter(Boolean); const ptypes = src.slice(ps + 1, pe).split(',').map((x) => x.trim().split(/\s+/)[0]);
  const body = src.slice(fb + 1, e).replace(/\((float|int|double)\)/g, '').replace(/(\d)[FfL]\b/g, '$1').replace(/\bDilation\.NONE\b/g, 'new Dilation(0)')
    .replace(/\b(?:int|float|double|boolean|long)\s+(\$\$\d+)/g, 'let $1').replace(/\b[A-Z]\w*\s+(\$\$\d+)\s*=/g, 'let $1 =')
    .replace(/BipedEntityModel\.getModelData/g, 'BIPED').replace(/new ModelPartBuilder\(/g, 'ModelPartBuilder.create(')
    .replace(/return TexturedModelData\.of\(([^,]+),\s*(\d+),\s*(\d+)\);/, 'return { md: $1, tw: $2, th: $3 };');
  return { params, ptypes, body };
}
export function runBipedModel(src, g0 = 0) {
  if (!/BipedEntityModel\.getModelData/.test(src)) return null;
  const bsrc = readFileSync(join(DIR, 'BipedEntityModel.java'), 'utf8'); const bb = jsBody(bsrc, 'getModelData');
  const mb = jsBody(src, 'getTexturedModelData'); if (!bb || !mb) return null;
  class Dilation { constructor(a) { this.g = a; } add(x) { return new Dilation(this.g + x); } }
  class PD { constructor(name, b, t) { this.name = name; this.b = b; this.t = t; this.kids = new Map(); }
    addChild(name, b, t) { let k = this.kids.get(name); if (k) { k.b = b; k.t = t; } else { k = new PD(name, b, t); this.kids.set(name, k); } return k; } getChild(n) { return this.kids.get(n); } }
  class MD { constructor() { this.root = new PD('', { boxes: [] }, null); } getRoot() { return this.root; } }
  class MPB { constructor() { this.boxes = []; this.u = 0; this.v = 0; this.mir = false; } static create() { return new MPB(); } uv(u, v) { this.u = u; this.v = v; return this; } mirrored(m = true) { this.mir = m; return this; }
    cuboid(...a) { let g = 0; if (a.length > 6) { const l = a[6]; g = l instanceof Dilation ? l.g : +l; } this.boxes.push({ tu: this.u, tv: this.v, x: a[0], y: a[1], z: a[2], w: a[3], h: a[4], d: a[5], g, m: this.mir }); return this; } }
  const MT = { NONE: { p: [0, 0, 0], r: [0, 0, 0] }, pivot: (x, y, z) => ({ p: [x, y, z], r: [0, 0, 0] }), of: (x, y, z, a, b, c) => ({ p: [x, y, z], r: [a, b, c] }), rotation: (a, b, c) => ({ p: [0, 0, 0], r: [a, b, c] }) };
  const biped = new Function('ModelData', 'ModelPartBuilder', 'ModelTransform', 'Dilation', 'Math', ...bb.params, bb.body);
  const BIPED = (d, y) => biped(MD, MPB, MT, Dilation, Math, d, y);
  let res; try { res = new Function('ModelData', 'ModelPartBuilder', 'ModelTransform', 'Dilation', 'Math', 'BIPED', ...mb.params, mb.body)(MD, MPB, MT, Dilation, Math, BIPED, ...mb.ptypes.map((t) => (t === 'Dilation' ? new Dilation(g0) : false))); } catch (er) { return null; }
  if (!res) return null; if (res instanceof MD) res = { md: res, tw: 64, th: 64 }; const parts = [];
  const walk = (n, rn, root) => { for (const [nm, k] of n.kids) { for (const x of k.b.boxes) parts.push({ name: nm, rn: root ? nm : rn, root, ...x, p: k.t.p, r: k.t.r }); walk(k, root ? nm : rn, false); } };
  walk(res.md.root, '', true);
  return parts.length ? { parts, tw: res.tw, th: res.th, rootOK: true } : null;
}
// Dilation is compared as the effective (inflated) box: some baked layers pre-expand the box by the dilation (g=0), others keep g.
const key = (b) => { const g = +(b.g || 0); return [b.tu, b.tv, b.x - g, b.y - g, b.z - g, b.w + 2 * g, b.h + 2 * g, b.d + 2 * g]; };
const raw = (b) => [b.tu, b.tv, b.x, b.y, b.z, b.w, b.h, b.d];
const keyR = (b) => raw(b).map((n) => +(+n).toFixed(4)).join(',');
// layer part p matches java part jp: effective boxes equal; or the layer pre-inflated the box (jp has a dilation); or jp's dilation is the
// 0.001 anti-z-fight epsilon on a flat cuboid (Bee wings) which the baked layer may omit (sub-visual, 0.001 model units).
const eq = (p, jp) => keyS(p) === keyS(jp) || (+jp.g !== 0 && keyR(p) === keyS(jp)) || (+jp.g > 0 && +jp.g <= 0.001 && keyR(p) === keyR(jp));
const keyS = (b) => key(b).map((n) => +(+n).toFixed(4)).join(',');
export function compare(java, layer, tag, log, subset) {
  const L = layer.parts.map((p) => ({ ...p })); let good = true; const bad = (m) => { good = false; log(tag + ': ' + m); };
  if (java.tw !== layer.tw || java.th !== layer.th) bad(`texture ${layer.tw}x${layer.th} != ${java.tw}x${java.th}`);
  if (!subset && java.parts.length !== L.length) bad(`${L.length} cuboids != ${java.parts.length}`);
  const pool = L.slice();
  for (const jp of java.parts) {
    const k = pool.findIndex((p) => eq(p, jp) && p.n === jp.rn && !!p.m === !!jp.m);
    const k1 = k >= 0 ? k : pool.findIndex((p) => eq(p, jp) && !!p.m === !!jp.m);
    const k2 = k1 >= 0 ? k1 : pool.findIndex((p) => eq(p, jp));
    if (k2 < 0) { bad(`no cuboid ${jp.name} ${keyS(jp)}`); continue; }
    const p = pool.splice(k2, 1)[0];
    if (!!p.m !== !!jp.m && p.m !== undefined && !(p.m === 0 && !jp.m)) bad(`${jp.name} mirror ${p.m} != ${jp.m}`);
    if (jp.root) {
      const q = [p.px, p.py, p.pz, p.rx, p.ry, p.rz]; const e = [...jp.p, ...jp.r];
      if (q.some((n, i) => Math.abs(n - e[i]) > 1e-4)) bad(`${jp.name} pose ${q} != ${e}`);
    }
  }
  return good;
}
function engine(patch) {
  const M = loadEngine({ extra: ['10_gfx.js', '15h_bemodel.js'], dom: false });
  initRegistry(M);
  const mm = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'models.meta.json'), 'utf8'));
  M.BEModel.init({ models: readFileSync(join(MCLITE_ROOT, 'assets', 'models.bin')).toString('base64'), modelsBytes: mm.rawBytes });
  return M.BEModel;
}
const BE = engine();
const models = [];
for (const f of readdirSync(DIR)) { if (!/\.java$/.test(f)) continue; const srcT = readFileSync(join(DIR, f), 'utf8'); if (f === 'ArmorStandArmorEntityModel.java') { // armour layers are baked at the vanilla inner/outer dilations (ArmorFeatureRenderer: 0.5 / 1.0), not at 0
    for (const g of [0.5, 1.0]) { const jj = runBipedModel(srcT, g); if (jj) models.push(['ArmorStandArmorEntityModel@' + g, jj]); } continue; }
    const j = runLoopModel(srcT) || runBipedModel(srcT) || parseModel(srcT); if (j && j.parts.length) { // water_patch is the depth-only mask (ER.emitWaterPatch), not a baked layer part: it must be `bottom` lifted to pivot y -3 (checked), then dropped
    const wp = j.parts.find((q) => q.name === 'water_patch'), bt = j.parts.find((q) => q.name === 'bottom');
    if (wp && bt) { ok(keyS(wp) === keyS(bt) && wp.p[1] === -bt.p[1] && wp.p[1] === -3, f + ' water_patch is bottom at pivot y -3'); j.parts = j.parts.filter((q) => q !== wp); }
    models.push([f.replace('.java', ''), j]); } }
// match each Java model to the layers with the same cuboid multiset (UV+box); a layer named for the class is expected.
const layerNames = Object.keys(BE.layers);
let matched = 0, subsetN = 0, unmatched = [];
const used = new Set();
const sig = (parts) => parts.map(keyS).sort().join('|');
const sigR = (parts) => parts.map(keyR).sort().join('|');
for (const [name, j] of models) {
  const js = sig(j.parts); const cands = layerNames.filter((n) => { const L = BE.layers[n].parts; if (L.length !== j.parts.length) return false; const pool = L.slice();
    return j.parts.every((q) => { const k = pool.findIndex((p) => eq(p, q) && p.tu === q.tu && p.tv === q.tv); if (k < 0) return false; pool.splice(k, 1); return true; }); });
  if (!cands.length) { // subset mode: the class's own cuboids (super adds the rest) all sit in one layer
    let sb = null; for (const n of layerNames) { const L = BE.layers[n]; if (L.parts.length < j.parts.length) continue; const pool = L.parts.slice();
      if (j.parts.every((q) => { const k = pool.findIndex((p) => eq(p, q) && p.tu === q.tu && p.tv === q.tv); if (k < 0) return false; pool.splice(k, 1); return true; })) { sb = n; if (name.toLowerCase().includes(n.replace(/_/g, ''))) break; } }
    if (sb) { subsetN++; ok(compare(j, { ...BE.layers[sb], tw: j.tw, th: j.th }, name + '⊂' + sb, (m) => fails.push(m), true), name + ' subset compares'); continue; }
    unmatched.push(name); continue; }
  matched++; cands.forEach((c) => used.add(c));
  const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
  const clean = (c) => compare(j, BE.layers[c], '', () => {}); // several layers can share boxes (giant vs armor_stand#b): prefer a name match, then one whose poses/texture agree
  const best = cands.find((c) => (norm(name).includes(norm(c)) || norm(c).includes(norm(name).replace('entitymodel', ''))) && clean(c)) || cands.find(clean) || cands.find((c) => norm(name).includes(norm(c)) || norm(c).includes(norm(name).replace('entitymodel', ''))) || cands[0];
  ok(compare(j, BE.layers[best], name + '→' + best, (m) => fails.push(m)), name + ' compares');
  if (process.env.V) console.log('  ' + name + ' -> ' + best + ' (' + cands.length + ')');
}
console.log(`models parsed ${models.length}, matched to a layer ${matched}, subset-matched ${subsetN}, layers covered ${used.size}/${layerNames.length}`);
if (process.env.V) { console.log('unmatched: ' + unmatched.join(' '));
  for (const n of unmatched) { const j = models.find(([x]) => x === n)[1]; const ks = new Set(j.parts.map(keyS)); let best = '', bs = 0; const lk = (p) => ks.has(keyS(p)) || ks.has(keyR(p)) || j.parts.some((q) => eq(p, q));
    for (const l of layerNames) { const sc = BE.layers[l].parts.filter(lk).length; if (sc > bs) { bs = sc; best = l; } }
    if (process.env.D === n) { const lp = BE.layers[best].parts.map(keyS); const jk = j.parts.map(keyS); console.log('  only java:', jk.filter((k) => !lp.includes(k)), ' only layer:', lp.filter((k) => !jk.includes(k))); }
    console.log(`  ~ ${n}: ${j.parts.length} cuboids, best layer ${best} shares ${bs}/${best ? BE.layers[best].parts.length : 0}`); } }
if (!process.env.NOBREAK) {
  // anti-vacuity: break the data of a layer, expect compare to fail
  const [n, j] = models.find(([nm]) => nm === 'CowEntityModel') || models[0];
  const lay = Object.keys(BE.layers).find((c) => sig(BE.layers[c].parts) === sig(j.parts));
  const muts = [['uv', (p) => { p.tu += 1; }], ['box', (p) => { p.w += 1; }], ['pivot', (p) => { p.py += 1; }], ['dilation', (p) => { p.g = (p.g || 0) + 0.5; }], ['rot', (p) => { p.rx += 0.5; }], ['tex', null], ['count', null]];
  let breaks = 0;
  for (const [mn, fn] of muts) {
    const cp = JSON.parse(JSON.stringify(BE.layers[lay]));
    if (mn === 'tex') cp.tw += 1; else if (mn === 'count') cp.parts.pop(); else fn(cp.parts[0]);
    let msgs = []; if (!compare(j, cp, mn, (m) => msgs.push(m))) breaks++; else fails.push('break not caught: ' + mn);
  }
  // loop-built models: the executed Java loop must catch a mutated baked layer (uv, box, pose) for each
  for (const nm of ['SilverfishEntityModel', 'EndermiteEntityModel', 'MagmaCubeEntityModel', 'GhastEntityModel', 'PlayerEntityModel', 'ZombieVillagerEntityModel', 'ArmorStandArmorEntityModel@0.5']) {
    const jm = models.find(([x]) => x === nm); if (!jm) { fails.push('loop model missing: ' + nm); continue; }
    const ln = layerNames.find((c) => sig(BE.layers[c].parts) === sig(jm[1].parts)) || layerNames.find((c) => { const L = BE.layers[c]; const pool = L.parts.slice(); return L.tw === jm[1].tw && L.th === jm[1].th && jm[1].parts.every((q) => { const k = pool.findIndex((p) => eq(p, q) && p.tu === q.tu && p.tv === q.tv); if (k < 0) return false; pool.splice(k, 1); return true; }); }); // exact layer, else the layer that contains every Java cuboid if (!ln) { fails.push('loop model has no layer: ' + nm); continue; }
    for (const [mn, fn] of [['uv', (p) => { p.tu += 1; }], ['box', (p) => { p.h += 1; }], ['pivot', (p) => { p.pz += 1; }]]) {
      const cp = JSON.parse(JSON.stringify(BE.layers[ln])); const lq = jm[1].parts[jm[1].parts.length - 1]; fn(cp.parts.find((p) => eq(p, lq) && p.tu === lq.tu && p.tv === lq.tv) || cp.parts[cp.parts.length - 1]);
      if (!compare(jm[1], cp, nm + mn, () => {})) breaks++; else fails.push('loop break not caught: ' + nm + ' ' + mn);
    }
  }
  console.log(`modelgeomaudit12945check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
}
for (const f of fails.slice(0, 80)) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
