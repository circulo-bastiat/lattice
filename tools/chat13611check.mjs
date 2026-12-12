#!/usr/bin/env node
// chat13611check.mjs — #13611: ChatScreen + CommandSuggestor through the real command tree: the suggestion window
// (Tab completes the word, second Tab cycles, Up/Down scroll with wrap, Esc closes it before the chat),
// history recall (draft kept), 256 cap, red highlight of what the parser could not read and the parse error.
// Each source cut must be noticed (D-30).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILES = ['00_ns.js', '01_util.js', '01b_inflate.js', '02_blocks.js', '02b_registry.js',
  '02c_states.js', '02f_tags.js', '02k_survive.js', '02l_dimension.js', '02g_items.js', '02i_text.js', '02n_nbt.js', '02j_sounds.js', '09b_sky.js', '14e_gamemode.js',
  '07e_loot.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '07ox_enchhelper.js', '07q_effects.js', '15g_commands.js', '15c_chat.js'];
const src = Object.fromEntries(FILES.concat(['13_input.js', '15_hud.js']).map((f) => [f, readFileSync(join(ROOT, 'src', f), 'utf8')]));
let N = 0;
async function run(patch) {
  const f = []; const ok = (c, m) => { N++; if (!c) f.push(m); };
  const NS = {}; globalThis.MCL = NS;
  try {
    for (const fn of FILES) new Function('MCL', patch && patch.file === fn ? patch.fn(src[fn]) : src[fn])(NS);
    const raw = readFileSync(join(ROOT, 'assets', 'lang.bin'));
    NS.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
    const meta = JSON.parse(readFileSync(join(ROOT, 'assets', 'items.meta.json'), 'utf8'));
    NS.Items.init({ items: readFileSync(join(ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
    const rm = JSON.parse(readFileSync(join(ROOT, 'assets', 'recipes.meta.json'), 'utf8'));
    NS.Recipes.init({ recipes: readFileSync(join(ROOT, 'assets', 'recipes.bin')).toString('base64'), recipesBytes: rm.jsonBytes });
    NS.Main = { seed: 1, seed64: 1n };
    const { initRegistry } = await import('./loadsrc.mjs'); initRegistry(NS);
    NS.DATA = NS.DATA || {}; NS.DATA.gameRules = {};
    NS.World = { getBlock: () => 0, setBlock: () => true };
    NS.Sky.dayTime = 1; NS.Sky.weather = NS.Sky.newWeather();
    const P = { x: 0, y: 70, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, dead: false, inventory: NS.Inventory.create(), syncHotbar() {}, mayFly: false, instabuild: false, flying: false, invulnerable: false, mayBuild: true };
    NS.Player = P; if (NS.Survival && NS.Survival.init) NS.Survival.init(P);
    NS.Commands.build();
    const C = NS.Chat; C.reset();
    // window opens on '/' and lists the real roots
    C.openChat('/');
    ok(C.sug && C.sug.matches.length > 10 && C.sugRows().length === 10, 'window opens on "/" with 10 rows');
    // type, Tab completes the word, never the line
    C.reset(); C.openChat(''); for (const ch of '/gamem') C.type(ch);
    ok(C.sug && C.sug.matches.join() === 'gamemode', 'typing narrows the window to gamemode');
    ok(C.complete() && C.input === '/gamemode', 'Tab completes the word');
    C.type(' '); C.type('s');
    ok(C.sug && C.sug.matches.indexOf('survival') >= 0 && C.sug.matches.indexOf('creative') < 0, 'argument window filters by prefix');
    C.reset(); C.openChat('/gamemode '); const n = C.sug.matches.length;
    ok(n === 4, 'gamemode offers 4 modes');
    C.complete(); ok(C.input === '/gamemode ' + C.sug.matches[0], 'first Tab picks selection 0');
    C.complete(); ok(C.input === '/gamemode ' + C.sug.matches[1], 'second Tab cycles to next');
    C.complete(true); ok(C.input === '/gamemode ' + C.sug.matches[0], 'Shift-Tab steps back');
    // arrows: window first, wrap, history otherwise
    C.reset(); C.openChat('/gamemode ');
    ok(C.arrow(-1) && C.sug.sel === n - 1, 'Up wraps to the last match');
    ok(C.arrow(1) && C.sug.sel === 0, 'Down wraps to the first');
    ok(C.escape() && C.sug === null && C.escape() === false, 'Esc closes the window first, then falls through');
    ok(C.arrow(1) === false, 'no window: arrows are not taken');
    // history with the draft kept
    C.reset(); C.sent = ['a', 'b']; C.openChat('draft');
    C.history(1); ok(C.input === 'b' && C.sug === null, 'Up recalls newest');
    C.history(1); ok(C.input === 'a', 'Up again recalls older');
    C.history(-1); C.history(-1); ok(C.input === 'draft', 'Down past newest restores the draft');
    C.reset(); C.openChat(''); C.type('gamem'); ok(C.sug === null && C.complete() === false, 'plain chat (no slash) has no window');
    // 256 cap
    C.reset(); C.openChat(''); C.type('x'.repeat(300)); ok(C.input.length === 256, '256-character cap');
    // highlight: argument colours and the red unreadable tail, then the parse error
    C.reset(); C.openChat('/give @s stone');
    let h = C.highlight(); ok(h.runs.map((r) => r.text).join('') === '/give @s stone' && h.runs.some((r) => r.color === 'aqua' && r.text === '@s') && h.runs.some((r) => r.color === 'yellow' && r.text === 'stone') && !h.runs.some((r) => r.color === 'red'), 'valid line: arguments aqua, yellow, no red');
    C.reset(); C.openChat('/give @s zzz');
    h = C.highlight(); ok(h.runs.some((r) => r.color === 'red' && r.text === 'zzz') && typeof h.error === 'string' && h.error.length > 0, 'bad argument is red with an error message');
    C.reset(); C.openChat('/nosuchcmd');
    h = C.highlight(); ok(h.runs.some((r) => r.color === 'red') && /unknown/i.test(h.error || ''), 'unknown command is red + unknown-command error');
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = await run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['15c_chat.js', 'Tab replaces word', (t) => t.replace("g.input.substring(0, g.start) + pick", "'' + pick")],
  ['15c_chat.js', 'second Tab cycles', (t) => t.replace('if (g.completed) C.sugScroll', 'if (false) C.sugScroll')],
  ['15c_chat.js', 'wrap', (t) => t.replace('((g.sel + d) % n + n) % n', 'Math.max(0, Math.min(n - 1, g.sel + d))')],
  ['15c_chat.js', 'esc closes window', (t) => t.replace('if (!C.sug) return false;\n    C.sug = null;', 'if (!C.sug) return false;')],
  ['15c_chat.js', 'window only for slash', (t) => t.replace("C.input.charAt(0) !== '/') return;\n    var typed", "false) return;\n    var typed")],
  ['15c_chat.js', 'cap', (t) => t.replace('C.MAX_INPUT = 256', 'C.MAX_INPUT = 300')],
  ['15c_chat.js', 'history draft', (t) => t.replace("C.draft || ''", "''")],
  ['15g_commands.js', 'red tail', (t) => t.replace("'red'); at =", "'gray'); at =")],
  ['15g_commands.js', 'arg colour', (t) => t.replace("'aqua', 'yellow'", "'gold', 'yellow'")],
  ['15g_commands.js', 'error message', (t) => t.replace("if (!nerr &&", "if (false &&")],
];
let caught = 0; const missed = [];
for (const [file, name, fn] of muts) {
  const probe = { file, fn: (t) => { const o = fn(t); if (o === t) throw new Error('mutant did not change source: ' + name); return o; } };
  let f; try { f = await run(probe); } catch (e) { console.log('FAIL ' + e.message); process.exit(1); }
  if (f.length) { caught++; console.log('   ✓ cutting ' + name + ' fails: ' + f[0].slice(0, 70)); } else { missed.push(name); console.log('  FAIL cutting ' + name + ' went unnoticed'); }
}
console.log(` assertions passed .. ${N / (muts.length + 1) | 0}`);
console.log(` failures ........... ${missed.length}`);
console.log(` breaks caught ...... ${caught}`);
process.exit(missed.length ? 1 : 0);
