#!/usr/bin/env node
// wirereachcheck.mjs — #14748. Dust reads a conductor's strong power from ANY side of it, so a change at a source
// must re-read wires two cells away (LeverBlock.updateNeighbors: the neighbours of the lever AND of its support;
// RedstoneTorchBlock.onBlockAdded: updateNeighborsAlways of all six neighbours). Real path: World.setBlock's shape.
// Anti-vacuity (D-30): the conductor's strong power is knocked out and every far-side scenario must fail.
//
//   node tools/wirereachcheck.mjs [--quiet]

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUIET = process.argv.includes('--quiet');
const say = (...a) => { if (!QUIET) console.log(...a); };
const EXTRA = ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07c_blockentity.js',
               '14b_physics.js', '14f_inventory.js', '07f_redstone.js'];
const rdj = (f) => JSON.parse(readFileSync(join(ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(ROOT, 'assets', f)).toString('base64');

const X = 'none', SD = 'side', UP = 'up';
const CROSS = [SD, SD, SD, SD], DOT = [X, X, X, X], LINE_EW = [X, SD, X, SD], LINE_NS = [SD, X, SD, X];

/** An engine bound to a world; `scene()` wipes it to a stone floor at y = -1. `hook(M)` may break the engine. */
function engine(hook) {
  const M = loadEngine({ extra: EXTRA, dom: false });
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  const N = 32, MID = 16;
  const cells = new Uint16Array(N * N * N);
  const inside = (x, y, z) => x + MID >= 0 && x + MID < N && y + MID >= 0 && y + MID < N && z + MID >= 0 && z + MID < N;
  const idx = (x, y, z) => (((y + MID) * N + (z + MID)) * N + (x + MID));
  const get = (x, y, z) => (inside(x, y, z) ? cells[idx(x, y, z)] : 0);
  const B = M.Behave, S = M.States, Rs = M.Redstone;
  // World.setBlock's shape: write, then Behave.changed(x, y, z, old)
  const w = {
    get, getBlock: get,
    setBlock: (x, y, z, s) => { if (!inside(x, y, z)) return false; const old = get(x, y, z); cells[idx(x, y, z)] = s; B.changed(x, y, z, old); return true; },
    getLight: () => 15 << 4,
  };
  w.set = w.setBlock;
  B.init(w);
  if (M.BlockEntities && M.BlockEntities.init) M.BlockEntities.init();
  Rs.init();
  if (hook) hook(M);
  const stone = S.stateOf('stone');
  const scene = () => {
    cells.fill(0);
    B.clearSchedule();
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) cells[idx(x, -1, z)] = stone;
    return api;
  };
  const state = (name, props) => {
    let st = S.stateOf(name);
    if (!st) throw new Error('no state ' + name);
    for (const [k, v] of Object.entries(props || {})) st = B.setProp(st, k, v);
    return st;
  };
  const api = {
    M, w, Rs, B,
    /** the player's path: Behave.place, then World.setBlock */
    place: (x, y, z, name, props) => w.setBlock(x, y, z, B.place(state(name, props), x, y, z)),
    /** /setblock: the state as given (a dust arrives as the all-none dot), then the neighbour updates */
    setblock: (x, y, z, name, props) => w.setBlock(x, y, z, name === 'air' ? 0 : state(name, props)),
    use: (x, y, z) => Rs.wireUse(x, y, z),
    conn: (x, y, z) => { const st = get(x, y, z); return ['north', 'east', 'south', 'west'].map((p) => B.propName(st, p) || '-'); },
    power: (x, y, z) => Rs.powerOf(get(x, y, z)),
    lit: (x, y, z) => B.propName(get(x, y, z), 'lit') === 'true',
    ticks: (n) => {
      const real = B.scheduledTick;
      B.scheduledTick = (x, y, z) => { if (!Rs.lampTick(x, y, z)) Rs.diodeTick(x, y, z); };
      for (let t = 0; t < n; t++) B.tick();
      B.scheduledTick = real;
    },
  };
  return scene;
}

// [id, support cell is stone at (0,0,0); source cell, how it is switched on, the wire cell]
const lever = (s, x, y, z, face, facing) => s.setblock(x, y, z, 'lever', { face, facing, powered: false });
const flip = (s, p, on) => s.w.setBlock(p[0], p[1], p[2], s.B.setProp(s.w.get(...p), 'powered', on));
const LEVERS = [
  ['far_side', [-1, 0, 0], 'wall', 'west', [1, 0, 0]],
  ['beside', [-1, 0, 0], 'wall', 'west', [0, 0, 1]],
  ['under', [0, 1, 0], 'floor', 'north', [0, -1, 0]],
];

function run(scene) {
  const out = [];
  const want = (label, got, w) => out.push([label, got, w]);
  for (const [id, L, face, facing, W] of LEVERS) {
    const s = scene();
    s.w.setBlock(0, -1, 0, 0);
    s.setblock(0, 0, 0, 'stone'); s.setblock(...W, 'redstone_wire'); lever(s, ...L, face, facing);
    want(id + ' off', s.power(...W), 0);
    flip(s, L, true); want(id + ' on', s.power(...W), 15);
    flip(s, L, false); want(id + ' off again', s.power(...W), 0);
    flip(s, L, true); s.setblock(...L, 'air'); want(id + ' lever broken', s.power(...W), 0);
  }
  // a torch strongly powers the block above it: the dust on top of that block
  const s = scene();
  s.setblock(0, 1, 0, 'stone'); s.setblock(0, 2, 0, 'redstone_wire');
  s.setblock(0, 0, 0, 'redstone_torch'); want('torch under block', s.power(0, 2, 0), 15);
  s.setblock(0, 0, 0, 'air'); want('torch broken', s.power(0, 2, 0), 0);
  return out;
}

const bad = (rows) => rows.filter(([, got, want]) => got !== want);
const rows = run(engine());
const fails = bad(rows).map(([l, g, w]) => `${l}: power ${g}, want ${w}`);
const broken = bad(run(engine((M) => { M.Redstone.strongPowerTo = () => 0; })));
const breaks = ['far_side on', 'beside on', 'under on', 'torch under block'].filter((l) => broken.some((r) => r[0] === l));
if (breaks.length !== 4) fails.push('anti-vacuity: only ' + breaks.length + ' of 4 breaks caught');
if (fails.length) { console.log('wirereachcheck FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
say(rows.length + ' rows');
console.log(`wirereachcheck: ${rows.length} assertions, 0 failures, ${breaks.length} breaks caught`);
