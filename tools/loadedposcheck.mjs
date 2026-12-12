#!/usr/bin/env node
// loadedposcheck.mjs -- #13575: /setblock, /fill, /clone take BlockPosArgumentType.getLoadedBlockPos: an unloaded chunk is
// `argument.pos.unloaded`, y outside [-64,320) is `argument.pos.outofworld` (unloaded checked first). Through Commands.run.
// Anti-vacuity: edited sources must fail ("<n> breaks caught").
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILES = ['00_ns.js', '01_util.js', '01b_inflate.js', '02_blocks.js', '02b_registry.js', '02c_states.js', '02f_tags.js',
  '02k_survive.js', '02g_items.js', '02i_text.js', '02n_nbt.js', '02j_sounds.js', '09b_sky.js', '14e_gamemode.js', '14f_inventory.js',
  '14d_survival.js', '14h_brigadier.js', '15g_commands.js', '07q_effects.js'];
console.log('loadedposcheck -- #13575, getLoadedBlockPos on /setblock /fill /clone');
let asserts = 0;

async function scenario(edit) {
  const NS = {}; globalThis.MCL = NS;
  for (const f of FILES) {
    let s = readFileSync(join(ROOT, 'src', f), 'utf8');
    if (edit && f === edit[0]) { if (!s.includes(edit[1])) throw new Error('edit target missing: ' + edit[1]); s = s.replace(edit[1], edit[2]); }
    new Function('MCL', s)(NS);
  }
  const raw = readFileSync(join(ROOT, 'assets/lang.bin'));
  NS.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
  const meta = JSON.parse(readFileSync(join(ROOT, 'assets/items.meta.json'), 'utf8'));
  NS.Items.init({ items: readFileSync(join(ROOT, 'assets/items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
  (await import('./loadsrc.mjs')).initRegistry(NS);
  NS.Main = { seed: 1, seed64: 1n, ticks: 0 };
  const written = [];
  // chunks with cx,cz in 0..1 are loaded; everything else is not
  NS.World = { getBlock: () => 0, setBlock: (x, y, z, id) => { written.push([x, y, z]); return true; },
               loadedAt: (x, z) => (x >> 4) >= 0 && (x >> 4) <= 1 && (z >> 4) >= 0 && (z >> 4) <= 1 };
  NS.Sky.dayTime = 0; NS.Sky.weather = NS.Sky.newWeather();
  NS.Commands.build();
  const fails = []; const ok = (c, m) => { asserts++; if (!c) fails.push(m); };
  const P = NS.Player = { x: 4, y: 64, z: 4, food: 20, health: 20, maxHealth: 20, effects: {} };
  const run = (l) => NS.Commands.run(l, P);
  const T = (k, a) => NS.Text.translate(k, a);
  const msg = (r) => (r.error ? r.error.message : 'ok:' + (r.lines[0] || ''));
  const bad = (l, key) => { const n = written.length; const r = run(l); ok(!r.ok && r.error && r.error.message === T(key, []) && written.length === n, `${l} -> ${key}: ${msg(r)}`); };
  bad('/setblock 100 64 4 stone', 'argument.pos.unloaded');
  bad('/setblock 4 400 4 stone', 'argument.pos.outofworld');
  bad('/setblock 4 -65 4 stone', 'argument.pos.outofworld');
  bad('/setblock 100 400 4 stone', 'argument.pos.unloaded');   // unloaded wins
  bad('/fill 4 64 4 100 64 4 stone', 'argument.pos.unloaded');
  bad('/fill 100 64 4 4 64 4 stone', 'argument.pos.unloaded');
  bad('/fill 4 64 4 4 320 4 stone', 'argument.pos.outofworld');
  bad('/clone 4 64 4 5 64 5 100 64 4', 'argument.pos.unloaded');
  bad('/clone 100 64 4 5 64 5 4 64 4', 'argument.pos.unloaded');
  bad('/clone 4 64 4 5 64 5 4 -65 4', 'argument.pos.outofworld');
  let r = run('/setblock 4 64 4 stone'); ok(r.ok && written.length === 1, 'loaded in-range setblock still works: ' + msg(r));
  r = run('/fill 4 64 4 5 64 5 stone'); ok(r.ok, 'loaded in-range fill still works: ' + msg(r));
  r = run('/setblock 4 -64 4 stone'); ok(r.ok, 'y=-64 is inside the build limit: ' + msg(r));
  r = run('/setblock 4 319 4 stone'); ok(r.ok, 'y=319 is inside the build limit: ' + msg(r));
  return { fails };
}

const real = await scenario(null);
if (real.fails.length) { for (const f of real.fails) console.log('FAIL  ' + f); process.exit(1); }
const E = '15g_commands.js';
const breaks = [
  [E, "!W.loadedAt(x, z)) throw new B.Err('argument.pos.unloaded'", "false) throw new B.Err('argument.pos.unloaded'"],
  [E, 'if (y < -64 || y >= 320)', 'if (y < -65 || y >= 320)'],
  [E, 'if (y < -64 || y >= 320)', 'if (y < -64 || y >= 321)'],
  [E, "var p = C.loadedPos(C.pos(get(ctx, 'pos'), ctx.source));", "var p = C.pos(get(ctx, 'pos'), ctx.source);"],
  [E, "b2 = C.loadedPos(C.pos(get(ctx, 'to'), ctx.source));", "b2 = C.pos(get(ctx, 'to'), ctx.source);"],
  [E, "var dst = C.loadedPos(C.pos(get(ctx, 'destination'), ctx.source));\n      var x0", "var dst = C.pos(get(ctx, 'destination'), ctx.source);\n      var x0"],
  [E, "var a = C.loadedPos(C.pos(get(ctx, 'begin'), ctx.source)), b2 = C.loadedPos(", "var a = C.pos(get(ctx, 'begin'), ctx.source), b2 = C.loadedPos("]
];
let caught = 0;
for (const b of breaks) { const x = await scenario(b); if (x.fails.length) { caught++; console.log('   ✓ caught: ' + b[2].trim().slice(0, 50)); } else console.log('NOT CAUGHT  ' + b[2]); }
if (caught !== breaks.length) process.exit(1);
console.log(`loadedposcheck: ${asserts / (breaks.length + 1)} assertions, 0 failures, ${caught} breaks caught`);
