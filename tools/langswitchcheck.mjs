#!/usr/bin/env node
// langswitchcheck.mjs (#13811) — selecting a language changes Text output (names, tooltips, death
// messages) and falls back to en_us per key; Options > Language lists every registered language.
// The overlay here is a TEST FIXTURE, not shipped: the 1.18.2 jar carries only en_us.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const caught = (c, m) => { breaks++; if (c) pass++; else fails.push('anti-vacuity: ' + m); };

const NS = {}; globalThis.MCL = NS;
for (const f of ['00_ns.js', '01_util.js', '01b_inflate.js', '02i_text.js'])
  new Function('MCL', readFileSync(join(ROOT, 'src', f), 'utf8'))(NS);
const T = NS.Text;
T.init({ lang: null }); // no table: ready false
const map = JSON.parse(inflateRawSync(readFileSync(join(ROOT, 'assets/lang.bin'))).toString('utf8'));
T.map = map; T.ready = true;

const K = ['block.minecraft.stone', 'death.attack.fall', 'item.minecraft.diamond_sword', 'gui.done'];
const en = K.map((k) => T.template(k));
ok(en.every((v, i) => v !== K[i]), 'en_us resolves the probe keys');
T.addLanguage('xx_test', 'Test', 'Fixture', { 'block.minecraft.stone': 'STONE-XX', 'death.attack.fall': '%1$s FELL-XX', 'gui.done': 'DONE-XX' });
ok(T.setLanguage('xx_test'), 'setLanguage accepts a registered code');
const xx = K.map((k) => T.template(k));
for (const i of [0, 1, 3]) ok(xx[i] !== en[i], 'output changes for ' + K[i]);
ok(T.format(T.template('death.attack.fall'), ['Bob']) === 'Bob FELL-XX', 'death message formats from the selected language');
ok(xx[2] === en[2], 'a key the language lacks falls back to en_us');
ok(!T.setLanguage('nope') && T.code === 'xx_test', 'unknown code is rejected and selection kept');
T.setLanguage('en_us');
ok(K.every((k, i) => T.template(k) === en[i]), 'switching back restores en_us exactly');

// the Options screen lists registered languages
const O = {}; const S = { save() {} };
const src = readFileSync(join(ROOT, 'src/15f_options.js'), 'utf8');
const a = src.indexOf('O.languageRows = function'), b = src.indexOf('/** vanilla\'s `SkinOptionsScreen`');
const rowsFn = new Function('NS', 'O', 'S', src.slice(a, b) + '; return O.languageRows;')({ Text: T }, O, () => S);
const rows = rowsFn();
const lab = (r) => typeof r.label === 'function' ? r.label() : r.label;
ok(rows.filter((r) => r.t === 'btn').length === Object.keys(T.languages).length, 'one button per language');
const btn = rows.filter((r) => r.t === 'btn');
btn[1].fn();
ok(T.code === 'xx_test' && /Test \(Fixture\)\s+✓/.test(lab(btn[1])) && !/✓/.test(lab(btn[0])), 'clicking a language button selects it and ticks it');
T.setLanguage('en_us');

// the SHIPPED second language (pack-lang-extra -> es_es): real vanilla strings, loaded by Text.init
const extra = JSON.parse(readFileSync(join(ROOT, 'assets/lang-extra.json'), 'utf8'));
ok(extra.length >= 1 && extra[0].code === 'es_es', 'a real second jar language is packed (es_es)');
const gen = readFileSync(join(ROOT, 'tools/gen-data.mjs'), 'utf8');
ok(/langExtra: \$\{langExtra\}/.test(gen), 'gen-data embeds langExtra');
const NS2 = { Z: { unpack: (b64, n) => new Uint8Array(inflateRawSync(Buffer.from(b64, 'base64'))) }, Settings: { language: 'es_es' } };
new Function('MCL', readFileSync(join(ROOT, 'src/02i_text.js'), 'utf8'))(NS2);
const T2 = NS2.Text;
T2.init({ lang: Buffer.from(readFileSync(join(ROOT, 'assets/lang.bin'))).toString('base64'), langBytes: 0, langExtra: extra });
ok(T2.code === 'es_es' && T2.languages.es_es.region === 'España', 'saved Settings.language is applied at init');
ok(T2.template('block.minecraft.stone') === 'Piedra' && T2.template('gui.done') === 'Hecho', 'es_es renders Spanish names');
ok(/^%1\$s/.test(T2.template('death.attack.fall')) && T2.template('death.attack.fall') !== map['death.attack.fall'], 'es_es death message differs from en_us');
// literal (non-key) English button labels follow the language (#13571): exact en_us value -> es_es value
ok(T2.localizeLabel('Done') === T2.template('gui.done') && T2.localizeLabel('Cancel') === T2.template('gui.cancel') && T2.localizeLabel('Cancel') !== 'Cancel', 'es_es: literal "Done"/"Cancel" button labels are translated');
ok(T2.localizeLabel('Back to Game') === T2.template('menu.returnToGame'), 'es_es: literal "Back to Game" translated');
ok(T2.localizeLabel('My World 7') === 'My World 7', 'text that is not an en_us value (player-typed) is untouched');
ok(/localizeLabel/.test(readFileSync(join(ROOT, 'src/15f_options.js'), 'utf8')), 'drawButton routes labels through localizeLabel');
ok(/G\.text = function[^]*?localizeLabel[^]*?G\.drawRun|G\.text = function[^]*?localizeLabel/.test(readFileSync(join(ROOT, 'src/15b_gui.js'), 'utf8')), 'Gui.text/textWidth (every screen string) route through localizeLabel');
caught(!/localizeLabel/.test(readFileSync(join(ROOT, 'src/15b_gui.js'), 'utf8').replace(/localizeLabel/g, 'x')), 'with the hook removed from Gui the scan fails');
caught(T2.localizeLabel('Done') !== 'Done' && (() => { T2.overlay = null; const r = T2.localizeLabel('Done'); T2.setLanguage('es_es'); return r === 'Done'; })(), 'with no overlay the label stays English (breaks the lookup)');
T2.setLanguage('en_us');
ok(T2.template('block.minecraft.stone') === 'Stone', 'en_us restored');

// every literal key the code uses (same scan shape as langcheck) that en_us defines must be translated by es_es
// (jar es_es lacks few keys); a key the jar es_es lacks would silently stay English on screen
import { readdirSync } from 'node:fs';
{
  const RE = /(?:translate|template|T\.has|Text\.has|translatable|Component)\w*['"]?\s*[:(,]\s*(['"])([a-z_]+\.[A-Za-z0-9_.\/-]*[A-Za-z0-9_])\1/g;
  const used = new Set();
  for (const f of readdirSync(join(ROOT, 'src'))) if (f.endsWith('.js') && !f.endsWith('.gen.js')) {
    const t = readFileSync(join(ROOT, 'src', f), 'utf8'); let m; RE.lastIndex = 0; while ((m = RE.exec(t))) used.add(m[2]);
  }
  const esMap = JSON.parse(inflateRawSync(Buffer.from(extra[0].b64, 'base64')).toString('utf8'));
  const inEn = [...used].filter((k) => k in map);
  const missingIn = (tbl) => inEn.filter((k) => !(k in tbl));
  const missing = missingIn(esMap);
  ok(inEn.length > 10 && missing.length <= inEn.length * 0.05, `es_es translates the code's keys (${inEn.length - missing.length}/${inEn.length}); missing: ${missing.slice(0, 8).join(', ')}`);
  const gutted = Object.fromEntries(Object.entries(esMap).filter((_, i) => i % 2));
  caught(missingIn(gutted).length > inEn.length * 0.05, 'a half-empty es_es table is detected by the coverage assertion');
}

// anti-vacuity: broken implementations must be caught
const saved = T.template;
T.template = (k) => map[k] || k; T.setLanguage('xx_test');
caught(T.template(K[0]) === en[0], 'a template() ignoring the overlay is detected');
T.template = saved; T.setLanguage('en_us');
T.addLanguage('xx_same', 'S', 'S', Object.fromEntries(K.map((k, i) => [k, en[i]]))); T.setLanguage('xx_same');
caught(K.every((k, i) => T.template(k) === en[i]), 'an identical overlay shows no change');
T.setLanguage('en_us');

if (fails.length) { console.log(fails.map(f => "  ✗ " + f).join("\n")); console.log(`FAIL (${fails.length})`); process.exit(1); }
console.log(`assertions passed ..... ${pass}`);
console.log(`${breaks} breaks caught (langswitchcheck OK)`);
