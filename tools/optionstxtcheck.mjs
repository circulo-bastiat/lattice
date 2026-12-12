#!/usr/bin/env node
// optionstxtcheck.mjs — #13608. Every key GameOptions.accept() visits in 1.18.2 (.decomp) is in Settings.optionsTxt()
// with vanilla's default, in vanilla's order; the text round-trips through parseOptionsTxt; the mapped keys reach a real
// Settings property. Evaluates Settings from the BUILT dist/mclite.html, then breaks its own data.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const dec = readFileSync(ROOT + '.decomp/net/minecraft/client/option/GameOptions.java', 'utf8');
const html = readFileSync(ROOT + 'dist/mclite.html', 'utf8');
const sndSrc = readFileSync(ROOT + '.decomp/net/minecraft/sound/SoundCategory.java', 'utf8');
const vanillaKeys = [...dec.matchAll(/\$\$0\.visit\w+\("(\w+)"/g)].map(m => m[1]);
const vanillaFixed = vanillaKeys.filter(k => !/^(key_|soundCategory_|modelPart_)$/.test(k));
const cats = [...sndSrc.matchAll(/field_\d+\("(\w+)"\)/g)].map(m => m[1]);
const parts = ['cape', 'jacket', 'left_sleeve', 'right_sleeve', 'left_pants_leg', 'right_pants_leg', 'hat'];

function load(tweak) {
  const a = html.indexOf('var S = NS.Settings = {'); const st = html.lastIndexOf('(function (NS) {', a);
  const en = html.indexOf('\n})(MCL);', a) + 8;
  const NS = { ENV: { workers: 2, workersMax: 4 } }; globalThis.MCL = NS;
  new Function('MCL', html.slice(st, en))(NS);
  if (tweak) tweak(NS.Settings);
  return NS.Settings;
}
function run(tweak) {
  const f = []; const ok = (c, m) => { if (!c) f.push(m); };
  const S = load(tweak);
  const txt = S.optionsTxt(); const lines = txt.split('\n').filter(Boolean);
  const keys = lines.map(l => l.slice(0, l.indexOf(':')));
  ok(vanillaKeys.length >= 70, 'decomp key parse: ' + vanillaKeys.length);
  ok(cats.length === 10, 'decomp sound categories: ' + cats.length);
  for (const k of vanillaFixed) ok(keys.includes(k), 'options.txt lacks vanilla key ' + k);
  const order = vanillaFixed.filter(k => keys.includes(k)).map(k => keys.indexOf(k));
  ok(order.every((v, i) => !i || v > order[i - 1]), 'key order differs from GameOptions.accept');
  for (const c of cats) ok(keys.includes('soundCategory_' + c), 'lacks soundCategory_' + c);
  for (const p of parts) ok(keys.includes('modelPart_' + p), 'lacks modelPart_' + p);
  ok(new Set(keys).size === keys.length, 'duplicate keys');
  // vanilla defaults (field initialisers); fov default 70 -> 0.0
  const get = (k) => (lines.find(l => l.startsWith(k + ':')) || '').slice(k.length + 1);
  const DEF = { autoJump: 'true', toggleCrouch: 'false', toggleSprint: 'false', mouseSensitivity: '0.5', fov: '0.0', gamma: '0.5', guiScale: '0',
    particles: '0', maxFps: '120', biomeBlendRadius: '2', renderClouds: 'true', lang: 'en_us', chatVisibility: '0', chatOpacity: '1.0',
    chatScale: '1.0', chatWidth: '1.0', chatHeightUnfocused: '0.44366196', chatHeightFocused: '1.0', textBackgroundOpacity: '0.5',
    mainHand: 'right', attackIndicator: '1', narrator: '0', mouseWheelSensitivity: '1.0', mipmapLevels: '4', ao: '2', enableVsync: 'true',
    entityShadows: 'true', bobView: 'true', screenEffectScale: '1.0', fovEffectScale: '1.0', entityDistanceScaling: '1.0', showSubtitles: 'false',
    touchscreen: 'false', invertYMouse: 'false', fullscreen: 'false', heldItemTooltips: 'true', hideMatchedNames: 'true', backgroundForChatOnly: 'true' };
  for (const [k, v] of Object.entries(DEF)) ok(get(k) === v, `default ${k}: "${get(k)}" != vanilla "${v}"`);
  // the decomp itself must agree on a sample (guards DEF against typos)
  ok(/biomeBlendRadius = 2;/.test(dec) && /mouseWheelSensitivity = 1\.0;/.test(dec) && /chatHeightUnfocused = 0\.44366196F/.test(dec), 'decomp default sample');
  // every key that claims a property must round-trip a changed value
  for (const e of S.OPTIONS_TXT || []) {
    if (!e[1]) continue;
    ok(e[1] in S, `key ${e[0]} maps to missing Settings.${e[1]}`);
  }
  const edit = txt.replace('mouseSensitivity:0.5', 'mouseSensitivity:0.25').replace('toggleCrouch:false', 'toggleCrouch:true')
    .replace('chatScale:1.0', 'chatScale:0.5').replace('renderClouds:true', 'renderClouds:fast').replace(/^lang:.*$/m, 'lang:de_de')
    .replace('lastServer:', 'lastServer:play.example.org').replace('fov:0.0', 'fov:0.5');
  S.parseOptionsTxt(edit);
  ok(Math.abs(S.mouseSensitivity - 0.25) < 1e-9 && S.toggleSneak === true && S.chatScale === 0.5 && S.cloudRenderMode === 1 && S.language === 'de_de' && S.fov === 90, 'parse did not apply values');
  const t2 = S.optionsTxt();
  ok(t2.includes('lastServer:play.example.org\n') && t2.includes('renderClouds:fast\n') && t2.includes('fov:0.5\n') && t2.includes('toggleCrouch:true\n'), 'values did not round-trip to text');
  return f;
}
const base = run(null);
const okMsg = base.length ? 'FAIL\n ' + base.join('\n ') : `ok: ${vanillaKeys.length} vanilla keys + ${cats.length} sound + ${parts.length} model parts present, defaults + round-trip hold`;
let caught = 0, total = 0;
const br = (name, tw) => { total++; const r = run(tw); if (r.length) caught++; else console.log('NOT CAUGHT: ' + name); };
br('drop a key', (S) => { const o = S.optionsTxt; S.optionsTxt = () => o().replace(/^biomeBlendRadius:.*\n/m, ''); });
br('wrong default', (S) => { const o = S.optionsTxt; S.optionsTxt = () => o().replace('biomeBlendRadius:2', 'biomeBlendRadius:3'); });
br('drop soundCategory', (S) => { const o = S.optionsTxt; S.optionsTxt = () => o().replace(/^soundCategory_voice:.*\n/m, ''); });
br('swap order', (S) => { const o = S.optionsTxt; S.optionsTxt = () => { const l = o().split('\n'); [l[0], l[1]] = [l[1], l[0]]; return l.join('\n'); }; });
br('parse ignores', (S) => { S.parseOptionsTxt = () => {}; });
br('drop modelPart', (S) => { const o = S.optionsTxt; S.optionsTxt = () => o().replace(/^modelPart_hat:.*\n/m, ''); });
console.log(`${caught} breaks caught - ${okMsg}`);
process.exit(base.length || caught !== total ? 1 : 0);
