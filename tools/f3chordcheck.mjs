#!/usr/bin/env node
// f3chordcheck.mjs — G17-K4. Keyboard.processF3 chords (A reload, D clear chat, P pause-on-lost-focus, Q help) and the
// "F3 used" flag: F3 alone toggles the overlay on release, F3 + a key does not. Breaks its own module to prove it can fail.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => readFileSync(join(ROOT, f), 'utf8');
const meta = JSON.parse(rd('assets/lang.meta.json'));
function load(inputSrc) {
  const NS = {};
  globalThis.window = { addEventListener() {} };
  for (const f of ['00_ns', '01_util', '01b_inflate', '02i_text', '15c_chat']) new Function('MCL', rd(`src/${f}.js`))(NS);
  NS.Text.init({ lang: readFileSync(join(ROOT, 'assets/lang.bin')).toString('base64'), langBytes: meta.rawBytes, langOverrides: rd('assets/lang-overrides.json') });
  let remesh = 0, saved = 0;
  NS.World = { remeshAll() { remesh++; } };
  NS.Settings = { pauseOnLostFocus: true, save() { saved++; } };
  new Function('MCL', inputSrc)(NS);
  const I = NS.Input, fired = [];
  I.onAction = n => fired.push(n);
  return { NS, I, fired, st: () => ({ remesh, saved }) };
}
const down = (I, c) => { if (c === 'F3') { I.f3Held = true; I.f3Used = false; } else I.processF3(c, false); };
const up = (I, fired) => { if (I.f3Release()) fired.push('debug'); };
function verify(src) {
  const f = []; let n = 0; const no = (c, m) => { n++; if (!c) f.push(m); };
  const { NS, I, fired, st } = load(src), T = NS.Text, C = NS.Chat;
  const plain = () => C.messages.map(m => T.plain(T.resolve ? T.resolve(m.component) : m.component));
  const text = k => T.translate(k, []);
  no(T.has('debug.help.message') && T.has('debug.reload_chunks.message') && T.has('debug.pause_focus.on'), 'lang keys missing');
  // bare F3 toggles
  down(I, 'F3'); up(I, fired); no(fired.join() === 'debug', 'F3 alone must toggle the overlay');
  // F3+A
  fired.length = 0; down(I, 'F3'); down(I, 'KeyA'); up(I, fired);
  no(st().remesh === 1, 'F3+A reloads chunks'); no(!fired.length, 'F3 release after a chord must not toggle');
  no(plain().pop().endsWith(text('debug.reload_chunks.message')), 'F3+A chat line = lang value');
  // F3+P
  down(I, 'F3'); down(I, 'KeyP'); up(I, fired);
  no(NS.Settings.pauseOnLostFocus === false && st().saved === 1, 'F3+P toggles and persists');
  no(plain().pop().endsWith(text('debug.pause_focus.off')), 'F3+P off line');
  down(I, 'F3'); down(I, 'KeyP'); up(I, fired);
  no(NS.Settings.pauseOnLostFocus === true && plain().pop().endsWith(text('debug.pause_focus.on')), 'F3+P back on');
  // F3+Q
  const before = C.messages.length; down(I, 'F3'); down(I, 'KeyQ'); up(I, fired);
  const added = plain().slice(before);
  no(added.length === 16 && added[0].endsWith(text('debug.help.message')), 'F3+Q prints header + 15 help lines');
  I.HELP_KEYS.forEach((k, i) => no(added[i + 1] === text(`debug.${k}.help`), `help line ${k}`));
  // unhandled key (vanilla processF3 default: return false): no chat, and the release STILL toggles
  const c0 = C.messages.length; fired.length = 0; down(I, 'F3'); down(I, 'KeyZ'); up(I, fired);
  no(fired.join() === 'debug' && C.messages.length === c0, 'unhandled F3+key does nothing and does not suppress the toggle');
  // F3+B line, F3+F cycle (shift = -1), F3+L consumed
  NS.Hitbox = { on: false, toggle() { return this.on = !this.on; } };
  down(I, 'F3'); down(I, 'KeyB'); up(I, fired);
  no(NS.Hitbox.on && plain().pop().endsWith(text('debug.show_hitboxes.on')), 'F3+B toggles with the on line');
  NS.Settings.renderDistance = 8;
  fired.length = 0; down(I, 'F3'); I.processF3('KeyF', false); up(I, fired);
  no(NS.Settings.renderDistance === 9 && !fired.length && plain().pop().includes('9'), 'F3+F raises render distance');
  I.f3Held = true; I.f3Used = false; I.processF3('KeyF', true); I.f3Release();
  no(NS.Settings.renderDistance === 8, 'F3+Shift+F lowers it');
  NS.Settings.renderDistance = 2; I.f3Held = true; I.processF3('KeyF', true); I.f3Release();
  no(NS.Settings.renderDistance === 2, 'F3+Shift+F clamps at 2');
  fired.length = 0; down(I, 'F3'); down(I, 'KeyL'); up(I, fired); no(!fired.length, 'F3+L is consumed');
  // F3+D clears
  down(I, 'F3'); down(I, 'KeyD'); up(I, fired);
  no(C.messages.length === 0 && C.lines.length === 0, 'F3+D empties the chat model');
  // F3+G / I / C fire their actions and suppress the toggle; F3+T reloads with its lang line; F3+H is prefixed
  for (const [k, a] of [['KeyG', 'chunkBorders'], ['KeyI', 'copyLookAt'], ['KeyC', 'copyLocation']]) {
    fired.length = 0; down(I, 'F3'); down(I, k); up(I, fired);
    no(fired.join() === a, `F3+${k} fires ${a} and not the overlay toggle`);
  }
  const r0 = st().remesh; down(I, 'F3'); down(I, 'KeyT'); up(I, fired);
  no(st().remesh === r0 + 1 && (plain().pop() || '').endsWith(text('debug.reload_resourcepacks.message')), 'F3+T reload line');
  down(I, 'F3'); down(I, 'KeyH'); up(I, fired);
  no(plain().pop() === text('debug.prefix') + ' ' + text('debug.advanced_tooltips.on'), 'F3+H line has the [Debug]: prefix');
  // flag resets: F3 alone again works
  fired.length = 0; down(I, 'F3'); up(I, fired); no(fired.join() === 'debug', 'F3 alone works after a chord');
  return { f, n };
}
const base = rd('src/13_input.js');
const ok = verify(base);
ok.f.forEach(m => console.log('FAIL', m));
let caught = 0;
const breaks = [
  s => s.replace('I.f3Used = true;', ''),
  s => s.replace("KeyD: function () { if (NS.Chat && NS.Chat.clearAll) NS.Chat.clearAll(); }", "KeyD: function () {}"),
  s => s.replace("S.pauseOnLostFocus = !S.pauseOnLostFocus;", ""),
  s => s.replace("dbg('debug.help.message');", ""),
  s => s.replace("KeyG: function () { fire('chunkBorders'); },", ""),
  s => s.replace("fire('copyLookAt')", "0"),
  s => s.replace("fire('copyLocation')", "0"),
  s => s.replace("dbg('debug.reload_resourcepacks.message');", ""),
  s => s.replace("var on = Hb.toggle(); dbg(", "var on = Hb.toggle(); (function(){})("),
  s => s.replace('var h = I.F3_CHORDS[code]; if (!h) return false;', 'var h = I.F3_CHORDS[code]; I.f3Used = true; if (!h) return false;'),
  s => s.replace('(shift ? -1 : 1)', '1'),
  s => s.replace("dbg(St.advancedTooltips ?", "(function(){})(St.advancedTooltips ?"),
];
for (const b of breaks) { const m = b(base); if (m === base) { console.log('FAIL break did not apply'); continue; } if (verify(m).f.length) caught++; }
console.log(`${ok.n} asserted, ${caught} breaks caught`);
process.exit(ok.f.length || caught !== breaks.length ? 1 : 0);
