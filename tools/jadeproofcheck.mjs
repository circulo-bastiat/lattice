#!/usr/bin/env node
// jadeproofcheck.mjs - #13383 JADE-3: for EVERY block and EVERY entity type the overlay text equals the engine's own
// registry data; OFF costs nothing (no provider call, no player read); writes the 12-case sheet to docs/audits.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const A = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const b64 = (f) => readFileSync(join(A, f)).toString('base64');
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '02i_text.js', '07d_mining.js', '14f_inventory.js', '07c_blockentity.js', '07h_entities.js', '07y_equip.js', '15l2_jade.js'];
function run(patch, sheet) {
  const M = loadEngine({ extra: EXTRA, dom: false, patch });
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  M.Text.init({ lang: b64('lang.bin'), langBytes: rdj('lang.meta.json').rawBytes, langOverrides: readFileSync(join(A, 'lang-overrides.json'), 'utf8') });
  M.Mining.init({ mining: b64('mining.bin'), miningBytes: rdj('mining.meta.json').rawBytes });
  M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') }); M.BlockEntities.init(); M.Entities.init(); M.Entities.attrs = M.DATA.entities.attrs;
  const R = M.Reg, S = M.States, J = M.Jade, E = M.Entities;
  const world = new Map();
  M.World = { getBlock: (x, y, z) => world.get(x + ',' + y + ',' + z) || 0 };
  const fails = []; let n = 0, blocks = 0, ents = 0;
  const val = (ls, k) => { const l = ls.find((q) => q.key === k); return l ? l.text : undefined; };
  for (const name of R.names) {
    if (name === 'air' || name === 'cave_air' || name === 'void_air') continue;
    const st = S.stateOf(name); world.set('0,70,0', st);
    const lines = J.blockLines(0, 70, 0, '');
    const want = M.Text.has('block.minecraft.' + name) ? M.Text.translate('block.minecraft.' + name) : M.Text.blockName(name);
    n++; blocks++;
    if (val(lines, 'name') !== want || !want) fails.push('block ' + name + ': ' + val(lines, 'name') + ' != ' + want);
    if (lines[0].key !== 'name') fails.push('block ' + name + ': name not first');
  }
  const types = Object.keys(E.types).sort();
  for (const t of types) {
    const living = E.isLiving(t), mh = E.maxHealth(t);
    const e = { type: 'minecraft:' + t, health: living ? Math.max(1, mh - 1) : undefined };
    const lines = J.entityLines(e);
    n++; ents++;
    if (t !== 'item_frame' && t !== 'glow_item_frame' && val(lines, 'name') !== M.Text.template('entity.minecraft.' + t)) fails.push('entity ' + t + ' name ' + val(lines, 'name'));
    if (t === 'item_frame' || t === 'glow_item_frame') continue;
    const hv = val(lines, 'health');
    if (living && hv !== e.health + '/' + mh) fails.push('entity ' + t + ' health ' + hv + ' != ' + e.health + '/' + mh);
    if (!living && hv !== undefined) fails.push('entity ' + t + ' non-living shows health');
    const named = J.entityLines({ type: e.type, customName: 'Bob' });
    if (val(named, 'name') !== 'Bob') fails.push('entity ' + t + ' custom name');
  }
  if (blocks < 800 || ents < 100) fails.push('too few cases: ' + blocks + ' blocks, ' + ents + ' entities');
  if (sheet) {
    const rows = [];
    const blk = (nm, held) => { world.set('0,70,0', S.stateOf(nm)); return J.blockLines(0, 70, 0, held || ''); };
    for (const nm of ['stone', 'diamond_ore', 'oak_planks', 'grass_block', 'obsidian']) rows.push([nm, blk(nm)]);
    { world.set('0,70,0', S.stateOf('furnace')); const be = M.BlockEntities.create(0, 70, 0, 'furnace'); be.cookTime = 50; be.cookTimeTotal = 200; be.burnTime = 321; rows.push(['furnace cooking', J.blockLines(0, 70, 0, '')]); }
    { world.set('0,70,0', S.stateOf('chest')); M.BlockEntities.create(0, 70, 0, 'chest'); rows.push(['empty chest', J.blockLines(0, 70, 0, '')]); }
    for (const [t, h] of [['cow', 7], ['zombie', 12], ['villager', 20], ['creeper', 20]]) rows.push([t, J.entityLines({ type: 'minecraft:' + t, health: h })]);
    rows.push(['baby pig', J.entityLines({ type: 'minecraft:pig', health: 10, growAge: -12000 })]);
    return { fails, n, blocks, ents, rows };
  }
  return { fails, n, blocks, ents };
}
// ---- OFF cost: the HUD module, with every dependency counting its use
function offScene(on, patch) {
  let src = readFileSync(join(MCLITE_ROOT, 'src/15l3_jadehud.js'), 'utf8');
  if (patch) { if (!src.includes(patch[0])) throw new Error('target missing ' + patch[0]); src = src.replace(patch[0], patch[1]); }
  let reads = 0, provider = 0, draws = 0;
  const Hud = { screen: null, scale: 2, w: 800, h: 600, drawLinesTooltip: () => draws++, drawItem: () => draws++ };
  const P = new Proxy({}, { get() { reads++; return undefined; } });
  const NS = { Hud, Settings: { lookingAt: on, hideGui: false }, Gui: { ready: true, textWidth: () => 1 }, Player: P, Jade: { lines: () => { provider++; return []; } },
    Ray: { cast: () => { reads++; return null; } } };
  new Function('MCL', src)(NS);
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 200000; i++) Hud.drawLookingAt({});
  const ns = Number(process.hrtime.bigint() - t0) / 200000;
  return { reads, provider, draws, ns };
}
const base = run(null, true);
const fails = [...base.fails];
const off = offScene(false);
if (off.reads || off.provider || off.draws) fails.push('OFF not free: ' + JSON.stringify(off));
const on = offScene(true);
if (!on.reads) fails.push('ON never reads the target (probe is vacuous)');
if (fails.length) { console.log('FAIL\n' + fails.slice(0, 30).join('\n')); process.exit(1); }
const MUT = [
  ["L(out, 'name', NS.Text.blockName(name));", "L(out, 'name', NS.Text.blockName(name) + '!');"],
  ["e.health + '/' + mh", "e.health + '/' + (mh + 1)"],
  ["NS.Text.template('entity.minecraft.' + bare));\n    if (e.health", "'x');\n    if (e.health"],
  ["if (e.health !== undefined) {", "if (true) {"],
  ["e.customName ? e.customName :", "e.customName ? 'x' :"],
];
let caught = 0;
for (const [f, t] of MUT) {
  let seen = false;
  const r = run((name, src) => { if (name !== '15l2_jade.js') return src; seen = src.includes(f); return src.replace(f, t); });
  if (!seen) { console.log('FAIL mutant text not found: ' + f); process.exit(1); }
  if (r.fails.length) caught++; else { console.log('FAIL mutant NOT caught: ' + f); process.exit(1); }
}
for (const p of [["S.lookingAt !== true", 'false'], ['if (!H.lookingAtVisible() ||', 'if (']]) {
  const r = offScene(false, p);
  if (r.reads || r.provider || r.draws) caught++; else { console.log('FAIL OFF mutant NOT caught: ' + p[0]); process.exit(1); }
}
// the sheet (text rendering of the overlay's lines; the browser picture is not taken here)
const md = ['# Jade overlay sheet (#13383)', '', 'Generated by `tools/jadeproofcheck.mjs` from the live providers (what the overlay box prints, one case per block).', '',
  ...base.rows.flatMap(([n, ls]) => ['## ' + n, '```', ...ls.map((l) => l.key === 'name' ? l.text : '  ' + l.key + ': ' + l.text), '```', ''])].join('\n');
writeFileSync(join(MCLITE_ROOT, 'docs/audits/jade-overlay-sheet-2026-12-06.md'), md);
console.log(`jadeproofcheck: ${caught} breaks caught; ${base.blocks} blocks, ${base.ents} entity types; OFF = 0 provider calls, 0 reads, 0 draws (${off.ns.toFixed(0)} ns/frame vs ON ${on.ns.toFixed(0)})`);
