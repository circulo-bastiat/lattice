#!/usr/bin/env node
// blockmarkercheck.mjs — #14657: ClientWorld.getBlockParticle / randomBlockDisplayTick (BLOCK_MARKER_ITEMS) and
// BlockMarkerParticle: a creative player holding barrier/light sees block_marker particles on those blocks, drawn.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';

let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };

const M = loadEngine({
  extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07zx_particle.js', '07zzc_lightning.js', '14_player.js', '14e_gamemode.js'], dom: false
});
const W = M.World, S = M.States, Lgt = M.Lightning, Px = M.Particle, P = M.Player, Gm = M.Gamemode, IT = M.Items;
IT.init({ items: readFileSync(new URL('../assets/items.bin', import.meta.url)).toString('base64'),
  itemsBytes: JSON.parse(readFileSync(new URL('../assets/items.meta.json', import.meta.url), 'utf8')).rawBytes });
ok(IT.of('barrier') >= 0 && IT.of('light') >= 0, 'barrier and light items exist');
W.init(1); M.Behave.init(W); Px.init();
M.DATA = Object.assign({}, M.DATA, { particleLayers: JSON.parse(readFileSync(new URL('../assets/particle-tex.meta.json', import.meta.url), 'utf8')).layers });
Px._resetLayerCacheForTest();

let held = '';
M.Inventory = Object.assign({}, M.Inventory, { getItem: () => (held ? { i: IT.of(held), n: 1 } : null) });
P.inventory = P.inventory || {};

let placed = 0;
W.getBlock = (x, y, z) => (x === 1 && y === 64 && z === 0 ? placed : 0);
const lvl = M.Reg.PROP.level;
const light = (l) => S.withProp(S.stateOf('light'), lvl, M.Reg.PVAL[String(l)]);
let seed = 1;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Run the display tick the main loop runs, `ticks` times beside the block; returns the markers spawned. */
const run = (mode, item, state, ticks = 100) => {
  P.mode = mode; held = item; placed = state; seed = 1; Px.clear();
  const got = [];
  for (let t = 0; t < ticks; t++) {
    Lgt.doRandomBlockDisplayTicks(0, 64, 0, { thundering: false, time: 0, topY: () => 65, rand });
    got.push(...Px.list.filter((p) => p.type === 'block_marker'));
    Px.clear();
  }
  return got;
};
const scenario = () => {
  const f = [];
  for (const [item, state, name] of [['barrier', S.stateOf('barrier'), 'barrier'], ['light', light(15), 'light 15'], ['light', light(3), 'light 3']]) {
    const got = run(Gm.CREATIVE, item, state);
    if (!got.length) { f.push(name + ': no marker spawned'); continue; }
    const p = got[0];
    if (p.x !== 1.5 || p.y !== 64.5 || p.z !== 0.5 || p.state !== state || p.maxAge !== 80) f.push(name + ': marker wrong');
    if (!(Px.frameLayer(p) >= 0)) f.push(name + ': marker is not drawn');
    if (Px.sizeOf(p) !== 0.5) f.push(name + ': size');
  }
  if (run(Gm.CREATIVE, 'stone', S.stateOf('barrier')).length) f.push('marker while holding stone');
  if (run(Gm.CREATIVE, '', S.stateOf('barrier')).length) f.push('marker with empty hand');
  if (run(Gm.CREATIVE, 'light', S.stateOf('barrier')).length) f.push('barrier marked while holding light');
  if (run(Gm.SURVIVAL, 'barrier', S.stateOf('barrier')).length) f.push('marker in survival');
  return f;
};
for (const m of scenario()) fails.push(m);
if (!fails.length) pass++;

// anti-vacuity
const brk = (name, apply) => {
  const undo = apply();
  const caught = scenario().length > 0;
  undo();
  if (caught) breaks++; else fails.push('break not caught: ' + name);
};
brk('no spawn', () => { const o = Lgt.markerBlock; Lgt.markerBlock = () => null; return () => { Lgt.markerBlock = o; }; });
brk('not drawn', () => { const o = Px.frameLayer; Px.frameLayer = () => -1; return () => { Px.frameLayer = o; }; });
brk('survival marks', () => { const o = Gm.isCreative; Gm.isCreative = () => true; return () => { Gm.isCreative = o; }; });
ok(breaks === 3, 'all breaks caught');

if (fails.length) { console.log('blockmarkercheck: FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(`blockmarkercheck: OK — ${pass} passed, ${breaks} breaks caught`);
