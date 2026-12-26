#!/usr/bin/env node
// bakedmodel13402check.mjs — #13402 PROOF-BAKEDMODEL (blocks). For EVERY real block state: the quads the running engine holds
// (Reg.toVisual -> groups -> alternatives -> qPos/qUv/qFlags/qTile, i.e. what the mesher draws) against a reference baked here
// from the 1.18.2 jar's blockstates + model JSON. Independent path: it does NOT import models.mjs / bakelib.mjs (the build's
// baker); it ports .decomp JsonUnbakedModel parent merge, ModelElement default UVs, BakedQuadFactory (CubeFace corners, element
// rotation + rescale, ModelRotation, uvLock). Compared per quad: vertex positions, uv per vertex, winding, atlas texture,
// tint index, shade, cull face, face direction; per state: group count, alternative count and weights (multipart / weighted).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';
import { Jar } from './jarlib.mjs';
import { decodePng } from './png.mjs';
import { requireJar } from './paths.mjs';
import { skipCheck } from './paths.mjs';

let jar, art; try { jar = new Jar(requireJar('1.18.2')); art = new Jar(requireJar('1.13.2')); } catch { skipCheck('bakedmodel13402check', 'no 1.18.2 jar'); }
const DIR = ['down', 'up', 'north', 'south', 'west', 'east'];
const VEC = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];
const strip = (s) => s.replace(/^minecraft:/, '');

// ---- JsonUnbakedModel
const models = new Map();
function model(id) {
  id = strip(id);
  if (models.has(id)) return models.get(id);
  const j = id.startsWith('builtin/') || !jar.has(`assets/minecraft/models/${id}.json`) ? {} : jar.readJson(`assets/minecraft/models/${id}.json`);
  const p = j.parent ? model(j.parent) : { textures: {}, elements: [] };
  const m = { textures: { ...p.textures, ...(j.textures || {}) }, elements: j.elements || p.elements };
  models.set(id, m); return m;
}
function texName(tex, ref) {
  for (let i = 0; i < 32 && ref; i++) { if (ref[0] !== '#') return strip(ref); ref = tex[ref.slice(1)]; }
  return null;
}

// ---- rotation matrices (right-handed, row-major 3x3)
const rot = (axis, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return axis === 'x' ? [[1, 0, 0], [0, c, -s], [0, s, c]] : axis === 'y' ? [[c, 0, s], [0, 1, 0], [-s, 0, c]] : [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
const mm = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
const mv = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const tr = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]);
const dirOf = (v) => { let best = 1, d = 0; for (let i = 0; i < 6; i++) { const t = v[0] * VEC[i][0] + v[1] * VEC[i][1] + v[2] * VEC[i][2]; if (t >= 0 && t > d + 1e-6) { d = t; best = i; } } return best; };
// AffineTransformations.DIRECTION_ROTATIONS
const DIRROT = [rot('x', 90), rot('x', -90), rot('y', 180), rot('y', 0), rot('y', -90), rot('y', 90)];
// CubeFace: corner signs per direction [x,y,z], 0 = from, 1 = to
const CORNERS = [
  [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
  [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]], [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]],
  [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]]];
function defaultUv(d, f, t) {
  return [[f[0], 16 - t[2], t[0], 16 - f[2]], [f[0], f[2], t[0], t[2]], [16 - t[0], 16 - t[1], 16 - f[0], 16 - f[1]],
    [f[0], 16 - t[1], t[0], 16 - f[1]], [f[2], 16 - t[1], t[2], 16 - f[1]], [16 - t[2], 16 - t[1], 16 - f[2], 16 - f[1]]][d];
}
const getU = (uv, r, i) => { const k = (i + r / 90) % 4; return uv[k !== 0 && k !== 1 ? 2 : 0]; };
const getV = (uv, r, i) => { const k = (i + r / 90) % 4; return uv[k !== 0 && k !== 3 ? 3 : 1]; };
function uvLock(uv, r, d, R) {
  const nd = dirOf(mv(R, VEC[d]));
  const M = mm(mm(tr(DIRROT[d]), tr(R)), DIRROT[nd]);
  const tp = (u, v) => { const p = mv(M, [u / 16 - 0.5, v / 16 - 0.5, -0.5]); return [16 * (p[0] + 0.5), 16 * (p[1] + 0.5)]; };
  const di = (i) => (i + 4 - r / 90) % 4;
  const u0 = getU(uv, r, di(0)), v0 = getV(uv, r, di(0)), u1 = getU(uv, r, di(2)), v1 = getV(uv, r, di(2));
  const a = tp(u0, v0), b = tp(u1, v1);
  const sg = (x) => Math.abs(x) < 1e-4 ? 0 : Math.sign(x);
  const [U0, U1] = sg(u1 - u0) === sg(b[0] - a[0]) ? [a[0], b[0]] : [b[0], a[0]];
  const [V0, V1] = sg(v1 - v0) === sg(b[1] - a[1]) ? [a[1], b[1]] : [b[1], a[1]];
  const e = mv(M, [Math.cos(r * Math.PI / 180), Math.sin(r * Math.PI / 180), 0]);
  const nr = ((-Math.round(Math.atan2(e[1], e[0]) * 180 / Math.PI / 90) * 90) % 360 + 360) % 360;
  return [[U0, V0, U1, V1], nr];
}
const partCache = new Map();
function bake(ap) {
  const key = `${ap.model}|${ap.x || 0}|${ap.y || 0}|${ap.uvlock ? 1 : 0}`;
  if (partCache.has(key)) return partCache.get(key);
  const quads = bakeElements(model(ap.model), ap);
  partCache.set(key, quads); return quads;
}
function bakeElements(m, ap) {
  const R = mm(rot('y', -(ap.y || 0)), rot('x', -(ap.x || 0))), turned = !!((ap.x || 0) || (ap.y || 0));
  const quads = [];
  for (const el of m.elements) for (let d = 0; d < 6; d++) {
    const f = el.faces[DIR[d]]; if (!f) continue;
    let uv = f.uv || defaultUv(d, el.from, el.to), r = f.rotation || 0;
    if (ap.uvlock) [uv, r] = uvLock(uv, r, d, R);
    const er = el.rotation;
    const v = CORNERS[d].map((c, i) => {
      let p = c.map((s, k) => (s ? el.to[k] : el.from[k]) / 16);
      if (er && er.angle) {
        const o = er.origin.map((x) => x / 16), k = er.rescale ? 1 / Math.cos(Math.abs(er.angle) * Math.PI / 180) : 1;
        let q = mv(rot(er.axis, er.angle), p.map((x, j) => x - o[j]));
        q = q.map((x, j) => ('xyz'[j] === er.axis ? x : x * k));
        p = q.map((x, j) => x + o[j]);
      }
      if (turned) p = mv(R, p.map((x) => x - 0.5)).map((x) => x + 0.5);
      return { p: p.map((x) => x * 16), uv: [getU(uv, r, i), getV(uv, r, i)] };
    });
    const sub = (a, b) => a.map((x, i) => x - b[i]);
    const e1 = sub(v[0].p, v[1].p), e2 = sub(v[2].p, v[1].p);
    const n = [e2[1] * e1[2] - e2[2] * e1[1], e2[2] * e1[0] - e2[0] * e1[2], e2[0] * e1[1] - e2[1] * e1[0]];
    const len = Math.hypot(...n) || 1;
    if (!er) { // BakedQuadFactory.encodeDirection: an unrotated element's quad is re-laid on its min/max box in the decoded face's order
      const fd = dirOf(n.map((x) => x / len)), lo = [0, 1, 2].map((k) => Math.min(...v.map((c) => c.p[k]))), hi = [0, 1, 2].map((k) => Math.max(...v.map((c) => c.p[k])));
      const old = v.slice();
      CORNERS[fd].forEach((c, i) => { const p = c.map((s, k) => (s ? hi[k] : lo[k])); const m = old.find((o) => o.p.every((x, k) => Math.abs(x - p[k]) < 1e-5)); v[i] = { p, uv: m ? m.uv : old[i].uv }; });
    }
    const nn = n.map((x) => x / len), dots = VEC.map((a) => a[0] * nn[0] + a[1] * nn[1] + a[2] * nn[2]), top = Math.max(...dots);
    quads.push({ dirs: dots.flatMap((t, i) => (top - t < 1e-4 ? [i] : [])), d: dirOf(nn), cull: DIR.includes(f.cullface) ? dirOf(mv(R, VEC[DIR.indexOf(f.cullface)])) : -1 /* Direction.byName: any other word (scaffolding's "bottom") is null */,
      tex: texName(m.textures, f.texture), tint: f.tintindex === undefined ? -1 : f.tintindex, shade: el.shade === false ? 0 : 1, v });
  }
  return quads;
}

// ---- ItemModelGenerator (builtin/generated): the two 16x16 plates plus one strip per run of silhouette edge
const SIDES = [{ d: 1, ox: 0, oy: -1, vert: true }, { d: 0, ox: 0, oy: 1, vert: true }, { d: 5, ox: -1, oy: 0 }, { d: 4, ox: 1, oy: 0 }];
function generate(tex) {
  const src = art.has(`assets/minecraft/textures/${tex}.png`) ? art : jar; // D-5: the game's art is the 1.13.2 jar's where it has the file
  const img = decodePng(src.read(`assets/minecraft/textures/${tex}.png`));
  const w = img.width, h = img.height % img.width === 0 ? w : img.height;
  const clear = (f, x, y) => x < 0 || y < 0 || x >= w || y >= h || img.data[((y + f * h) * w + x) * 4 + 3] === 0;
  const frames = [];
  for (let f = 0; f < img.height / h; f++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (clear(f, x, y)) continue;
    for (const sd of SIDES) {
      if (!clear(f, x + sd.ox, y + sd.oy)) continue;
      const level = sd.vert ? y : x, at = sd.vert ? x : y;
      const fr = frames.find((q) => q.sd === sd && q.level === level);
      if (!fr) frames.push({ sd, level, min: at, max: at }); else if (at < fr.min) fr.min = at; else if (at > fr.max) fr.max = at;
    }
  }
  const face = (uv) => ({ texture: tex, uv });
  const els = [{ from: [0, 0, 7.5], to: [16, 16, 8.5], faces: { south: face([0, 0, 16, 16]), north: face([16, 0, 0, 16]) } }];
  const kx = 16 / w, ky = 16 / h;
  for (const { sd, level, min, max } of frames) {
    const run = max + 1;
    let x0, x1, y0, y1, u0, u1, v0, v1;
    if (sd.vert) { x0 = min; x1 = run; y0 = y1 = sd.d === 1 ? level : level + 1; u0 = min; u1 = run; v0 = level; v1 = level + 1; }
    else { x0 = x1 = sd.d === 5 ? level : level + 1; y0 = min; y1 = run; u0 = level; u1 = level + 1; v0 = run; v1 = min; }
    const top = 16 - y0 * ky, bot = 16 - y1 * ky;
    const from = sd.vert ? [x0 * kx, top, 7.5] : [x0 * kx, top, 7.5], to = sd.vert ? [x1 * kx, top, 8.5] : [x0 * kx, bot, 8.5];
    els.push({ from, to, faces: { [DIR[sd.d]]: face([u0 * kx, v0 * ky, u1 * kx, v1 * ky]) } });
  }
  return bakeElements({ elements: els, textures: {} }, {});
}

// ---- blockstates: variants / multipart (ModelLoader)
const bsCache = new Map();
function groups(name, props) {
  let bs = bsCache.get(name);
  if (!bs) { bs = jar.readJson(`assets/minecraft/blockstates/${name}.json`); bsCache.set(name, bs); }
  const list = (a) => (Array.isArray(a) ? a : [a]);
  if (bs.variants) {
    for (const [k, a] of Object.entries(bs.variants))
      if (k === '' || k === 'normal' || k.split(',').every((kv) => { const [p, val] = kv.split('='); return props[p] === val; })) return [list(a)];
    return [];
  }
  const match = (w) => !w ? true : w.OR ? w.OR.some(match) : w.AND ? w.AND.every(match)
    : Object.entries(w).every(([p, val]) => { const s = String(val), neg = s[0] === '!'; return (neg ? s.slice(1) : s).split('|').includes(props[p]) !== neg; });
  return bs.multipart.filter((c) => match(c.when)).map((c) => list(c.apply));
}

// ---- the engine side
const NS = loadEngine({ extra: ['02g_items.js'] });
initRegistry(NS);
const IT = NS.Items;
const im = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets/items.meta.json'), 'utf8'));
if (!IT.init({ items: readFileSync(join(MCLITE_ROOT, 'assets/items.bin')).toString('base64'), itemsBytes: im.rawBytes })) throw new Error('items.bin');
const R = NS.Reg;
const atlas = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets/atlas-index.json'), 'utf8'));
const tileNames = new Map();
for (const [n, t] of Object.entries(atlas.index)) { if (!tileNames.has(t)) tileNames.set(t, new Set()); tileNames.get(t).add(strip(n)); }
function propsOf(b, s) {
  const local = s - R.realFirst[b], o = {};
  for (let k = R.propFirst[b]; k < R.propFirst[b + 1]; k++)
    o[R.propNames[R.propId[k]]] = R.valueNames[R.propVals[R.propValOff[k] + (((local / R.propStride[k]) | 0) % R.propValN[k])]];
  return o;
}
function engineQuad(q, F = R.qFlags, T = R.qTile, P = R.qPos, U = R.qUv) {
  const fl = F[q], cull = (fl >> 3) & 7, tint = (fl >> 7) & 7, v = [];
  for (let i = 0; i < 4; i++) v.push({ p: [0, 1, 2].map((k) => P[q * 12 + i * 3 + k] / 16), uv: [U[q * 8 + i * 2] / 16, U[q * 8 + i * 2 + 1] / 16] });
  return { d: fl & 7, cull: cull === 7 ? -1 : cull, tile: T[q], tint: tint - 1, shade: (fl >> 6) & 1, v };
}
// The engine stores the four corners in the opposite winding to vanilla (the mesher's convention), from any start corner.
function diffQuad(e, w) {
  const out = [];
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) <= 1 / 16 + 1e-6);
  let posOk = false, uvOk = false;
  for (let s = 0; s < 4; s++) {
    if (!e.v.every((v, i) => near(v.p, w.v[(s - i + 4) % 4].p))) continue;
    posOk = true;
    if (e.v.every((v, i) => near(v.uv, w.v[(s - i + 4) % 4].uv))) { uvOk = true; break; }
  }
  if (!posOk) out.push('pos'); else if (!uvOk) out.push('uv');
  if (!tileNames.get(e.tile)?.has(w.tex)) out.push('texture');
  if (e.tint !== w.tint) out.push('tint');
  if (e.shade !== w.shade) out.push('shade');
  if (e.cull !== w.cull) out.push('cull');
  if (!w.dirs.includes(e.d)) out.push('dir');
  return out;
}
const memo = new Map();
function diffPart(pt, ap) {
  const key = pt + '#' + ap.model + '|' + (ap.x || 0) + '|' + (ap.y || 0) + '|' + (ap.uvlock ? 1 : 0);
  if (memo.has(key)) return memo.get(key);
  const want = bake(ap), got = [];
  for (let q = R.partOff[pt]; q < R.partOff[pt + 1]; q++) got.push(engineQuad(q));
  const out = [];
  if (want.length !== got.length) out.push(`count ${got.length}!=${want.length}`);
  else for (let i = 0; i < want.length; i++) for (const k of diffQuad(got[i], want[i])) out.push(k);
  const r = [...new Set(out)];
  memo.set(key, r); return r;
}
function run() {
  memo.clear();
  const bad = new Map(); let states = 0, quads = 0;
  const add = (kind, block, s, ap) => { let e = bad.get(kind); if (!e) bad.set(kind, e = { n: 0, blocks: new Set(), eg: '' }); e.n++; e.blocks.add(block); if (!e.eg) e.eg = `${block} ${JSON.stringify(propsOf(R.id[block], s))} ${ap ? JSON.stringify(ap) : ''}`; };
  for (let b = 0; b < R.names.length; b++) {
    const name = strip(R.names[b]);
    if (name === 'item_frame' || name === 'glow_item_frame') continue; // entities' fake blockstates (ModelLoader ITEM_FRAME), not blocks
    for (let s = R.realFirst[b]; s < R.realFirst[b + 1]; s++) {
      states++;
      const want = groups(name, propsOf(b, s)), v = R.toVisual[s], n = R.groupCount(v);
      if (n !== want.length) { add(`groups ${n}!=${want.length}`, name, s); continue; }
      for (let g = 0; g < n; g++) {
        const gg = R.stGroupOff[v] + g, a0 = R.grpAltOff[gg], na = R.grpAltOff[gg + 1] - a0;
        if (na !== want[g].length) { add('alternative count', name, s); continue; }
        for (let a = 0; a < na; a++) {
          const ap = want[g][a];
          if (na > 1 && R.altWeight[a0 + a] !== (ap.weight || 1)) add('weight', name, s, ap);
          quads += bake(ap).length;
          for (const k of diffPart(R.altPart[a0 + a], ap)) add(k.startsWith('count') ? 'quad count' : k, name, s, ap);
        }
      }
    }
  }
  return { bad, states, quads };
}
// ---- block-model items: the slot/hand/dropped picture (Items.modelPartOf) is the item's OWN model, not the placed state
function itemChain(n) { const c = []; for (let id = 'item/' + n; id && !id.startsWith('builtin/') && jar.has(`assets/minecraft/models/${id}.json`);) { c.push(id); const par = jar.readJson(`assets/minecraft/models/${id}.json`).parent; id = par && strip(par); if (id) c.push(id); else break; } return c; }
function runItems() {
  const bad = new Map(); let items = 0, quads = 0;
  const add = (k, n) => { let e = bad.get(k); if (!e) bad.set(k, e = []); if (!e.includes(n)) e.push(n); };
  for (let i = 0; i < IT.count; i++) {
    const name = strip(IT.nameOf(i)), part = IT.modelPartOf(i);
    if (!jar.has(`assets/minecraft/models/item/${name}.json`)) continue;
    const chain = itemChain(name), m = model('item/' + name);
    if (!chain.some((c) => c.startsWith('block/')) || !m.elements.length) { if (part >= 0) add('unexpected item part', name); continue; }
    items++;
    const want = bake({ model: 'item/' + name });
    quads += want.length;
    if (part < 0) { add('item has no part', name); continue; }
    const got = [];
    for (let q = IT.mPartOff[part]; q < IT.mPartOff[part + 1]; q++) got.push(engineQuad(q, IT.mFlags, IT.mTile, IT.mPos, IT.mUv));
    if (got.length !== want.length) { add('item quad count', name); continue; }
    got.forEach((e, k) => { for (const d of diffQuad(e, want[k])) add('item ' + d, name); });
  }
  return { bad, items, quads };
}
// ---- sprite items: layerN of a builtin/generated model -> the part the engine draws for that item-atlas tile
function runSprites() {
  const bad = new Map(), done = new Map(); let items = 0, layersN = 0, quads = 0, noTex = 0;
  const add = (k, n) => { let e = bad.get(k); if (!e) bad.set(k, e = []); if (!e.includes(n)) e.push(n); };
  const P0 = NS.DATA.spritePart0 | 0, block = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets/atlas-index.json'), 'utf8')).count;
  for (let i = 0; i < IT.count; i++) {
    const name = strip(IT.nameOf(i));
    if (!jar.has(`assets/minecraft/models/item/${name}.json`)) continue;
    const chain = itemChain(name);
    if (!chain.includes('builtin/generated') && !chain.includes('item/generated')) continue;
    const m = model('item/' + name), tiles = IT.layersOf(i), texes = [];
    for (let l = 0; l < 5 && m.textures['layer' + l]; l++) texes.push(texName(m.textures, m.textures['layer' + l]));
    items++;
    if (tiles.length !== texes.length) { add(`sprite layer count`, name); continue; }
    texes.forEach((tex, l) => {
      if (!jar.has(`assets/minecraft/textures/${tex}.png`)) { noTex++; return; }
      layersN++;
      const key = tiles[l] + '|' + tex;
      if (!done.has(key)) {
        const want = generate(tex), got = [], pt = P0 + tiles[l];
        for (let q = R.partOff[pt]; q < R.partOff[pt + 1]; q++) got.push(engineQuad(q));
        const out = [];
        if (got.length !== want.length) out.push('quad count');
        else {
          const left = got.slice();
          for (const w of want) {
            const k = left.findIndex((e) => !diffQuad({ ...e, tint: w.tint, tile: e.tile }, { ...w, tex: null }).some((d) => d !== 'texture'));
            if (k < 0) { out.push('geometry'); break; }
            if (left[k].tile !== block + tiles[l]) out.push('texture');
            left.splice(k, 1);
          }
        }
        done.set(key, { out, n: want.length });
      }
      const r = done.get(key); quads += r.n;
      for (const d of r.out) add('sprite ' + d, name);
    });
  }
  return { bad, items, layersN, quads, noTex, done };
}
const res = run();
const sres = runSprites();
for (const [k, e] of sres.bad) console.log(`  FAIL ${k}: ${e.length} items [${e.slice(0, 8).join(', ')}]`);
console.log(`bakedmodel13402check: ${sres.items} sprite items (${sres.layersN} layers, ${sres.noTex} without a 1.18.2 texture), ${sres.quads} reference quads, ${sres.bad.size} kinds of difference`);
const ires = runItems();
for (const [k, e] of ires.bad) console.log(`  FAIL ${k}: ${e.length} items [${e.slice(0, 8).join(', ')}]`);
console.log(`bakedmodel13402check: ${ires.items} block-model items, ${ires.quads} reference quads, ${ires.bad.size} kinds of difference`);
for (const [k, e] of res.bad) console.log(`  FAIL ${k}: ${e.n} hits in ${e.blocks.size} blocks [${[...e.blocks].slice(0, 6).join(', ')}] e.g. ${e.eg}`);
console.log(`bakedmodel13402check: ${res.states} states, ${res.quads} reference quads compared, ${res.bad.size} kinds of difference`);

// anti-vacuity: break the engine's own tables, each must be caught
let breaks = 0, tried = 0;
if (!res.bad.size && !ires.bad.size && !sres.bad.size) {
  const st = R.realFirst[R.id.stone ?? R.id['minecraft:stone']], v = R.toVisual[st];
  const q = R.partOff[R.altPart[R.grpAltOff[R.stGroupOff[v]]]];
  const brk = (arr, i, f) => { tried++; const o = arr[i]; arr[i] = f(o); if (run().bad.size) breaks++; else console.log('  FAIL break not caught #' + tried); arr[i] = o; };
  brk(R.qPos, q * 12, (x) => x + 32);
  brk(R.qUv, q * 8, (x) => x + 32);
  brk(R.qTile, q, (x) => x + 1);
  brk(R.qFlags, q, (x) => x ^ (1 << 3));
  brk(R.qFlags, q, (x) => x ^ (1 << 7));
  brk(R.qFlags, q, (x) => x ^ (1 << 6));
  brk(R.altWeight, R.grpAltOff[R.stGroupOff[v]], (x) => x + 1);
  const iq = IT.mPartOff[IT.modelPartOf(IT.of('stone'))];
  const ib = (arr, i, f) => { tried++; const o = arr[i]; arr[i] = f(o); if (runItems().bad.size) breaks++; else console.log('  FAIL item break not caught #' + tried); arr[i] = o; };
  ib(IT.mPos, iq * 12, (x) => x + 32);
  ib(IT.mUv, iq * 8, (x) => x + 32);
  ib(IT.mTile, iq, (x) => x + 1);
  ib(IT.mPart, IT.of('stone'), () => 0xFFFF);
  const sq = R.partOff[(NS.DATA.spritePart0 | 0) + IT.layersOf(IT.of('stick'))[0]];
  const sb = (arr, i, f) => { tried++; const o = arr[i]; arr[i] = f(o); if (runSprites().bad.size) breaks++; else console.log('  FAIL sprite break not caught #' + tried); arr[i] = o; };
  sb(R.qPos, sq * 12, (x) => x + 32);
  sb(R.qUv, sq * 8, (x) => x + 32);
  sb(R.qTile, sq, (x) => x + 1);
  console.log(`bakedmodel13402check: ${res.states + ires.items + sres.items} assertions, 0 failures, ${breaks} breaks caught`);
}
process.exit(res.bad.size || ires.bad.size || sres.bad.size || breaks !== tried ? 1 : 0);
