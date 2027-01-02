#!/usr/bin/env node
// optionsparsecheck.mjs — #13660. GameOptions.write prints "version:<worldVersion>" first, and GameOptions.load's visitors
// (.decomp GameOptions.java): boolean = "true".equals, double/float accept true/false as 1/0 and keep the old value on a
// parse error, int needs Integer.parseInt. Evaluates Settings from the BUILT dist/mclite.html, then breaks its own data.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const dec = readFileSync(ROOT + '.decomp/net/minecraft/client/option/GameOptions.java', 'utf8');
const html = readFileSync(ROOT + 'dist/mclite.html', 'utf8');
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
  ok(/println\("version:" \+ SharedConstants\.getGameVersion\(\)\.getWorldVersion\(\)\)/.test(dec) && /return \$\$2 != null \? GameOptions\.isTrue\(\$\$2\)/.test(dec), 'decomp sample');
  const S = load(tweak);
  ok(S.optionsTxt().split('\n')[0] === 'version:2975', 'first line must be version:2975, got ' + S.optionsTxt().split('\n')[0]);
  S.parseOptionsTxt('version:2975\nautoJump:yes\ntoggleCrouch:1\nchatScale:true\nchatWidth:false\nchatOpacity:abc\nguiScale:2.5\nmaxFps:60\nbiomeBlendRadius:5');
  ok(S.autoJump === false, 'autoJump:yes must be false (isTrue)');
  ok(S.toggleSneak === false, 'toggleCrouch:1 must be false');
  ok(S.chatScale === 1, 'double "true" = 1');
  ok(S.chatWidth === 0, 'double "false" = 0');
  ok(S.chatOpacity === 1, 'double garbage keeps old');
  ok(S.guiScale === 0, 'int "2.5" keeps old');
  ok(S.maxFps === 60 && S.biomeBlendRadius === 5, 'plain ints apply');
  return f;
}
const base = run(null);
let caught = 0, total = 0;
const br = (n, tw) => { total++; if (run(tw).length) caught++; else console.log('NOT CAUGHT: ' + n); };
br('no version line', S => { const o = S.optionsTxt; S.optionsTxt = () => o().replace(/^version:.*\n/, ''); });
br('lenient bool', S => { const o = S.parseOptionsTxt; S.parseOptionsTxt = t => o(t.replace('autoJump:yes', 'autoJump:true')); });
br('lenient int', S => { const o = S.parseOptionsTxt; S.parseOptionsTxt = t => o(t.replace('guiScale:2.5', 'guiScale:2')); });
br('no true/false double', S => { const o = S.parseOptionsTxt; S.parseOptionsTxt = t => o(t.replace('chatScale:true', 'chatScale:0.5')); });
console.log(`${caught} breaks caught - ${base.length ? 'FAIL\n ' + base.join('\n ') : 'ok: options.txt version line + load visitor semantics match GameOptions'}`);
process.exit(base.length || caught !== total ? 1 : 0);
