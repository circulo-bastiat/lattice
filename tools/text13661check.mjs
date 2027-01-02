#!/usr/bin/env node
// #13661 AUDIT-B-1 02i_text: TextColor.parse "#fff" is valid (colorOf), JsonPrimitive.getAsBoolean on strings.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
let breaks = 0, bad = 0;
function load(patch) {
  const NS = {}; globalThis.MCL = NS;
  for (const f of ['00_ns.js', '01_util.js', '01b_inflate.js', '02i_text.js']) {
    let s = readFileSync(join(SRC, f), 'utf8'); if (f === '02i_text.js' && patch) s = patch(s);
    new Function('MCL', s)(NS);
  }
  return NS.Text;
}
function run(T) {
  const r = [];
  r.push(T.colorOf('#fff') === 0xFFF);
  r.push(T.colorOf('#12345678') === 0x345678);
  r.push(T.colorOf('#zz') === -1 && T.colorOf('#') === -1 && T.colorOf('red') === 0xFF5555);
  const st = T.fromJson({ text: 'a', bold: 'false', italic: 'TRUE', underlined: 1, obfuscated: true }).style;
  r.push(st.bold === false && st.italic === true && st.underlined === false && st.obfuscated === true);
  r.push(!T.fromJson({ text: 'a', clickEvent: { action: 'open_file', value: 'x' } }).style.clickEvent && T.fromJson({ text: 'a', clickEvent: { action: 'open_url', value: 'x' } }).style.clickEvent.action === 'open_url');
  return r.every(Boolean);
}
if (!run(load())) { console.log('FAIL'); bad++; }
for (const p of [s => s.replace('(c.rgb & 0xFFFFFF)', '(name.length === 7 ? c.rgb : -1)'), s => s.replace("if (c.action === 'open_file') return null;", ''), s => s.replace('jsonBool(node[key])', '!!node[key]')]) {
  breaks++; if (run(load(p))) { console.log('anti-vacuity: mutation not caught'); bad++; }
}
console.log(` assertions passed .. ${5 + breaks}`);
console.log(` failures ........... ${bad}`);
console.log(` breaks caught ...... ${breaks}`);
process.exit(bad ? 1 : 0);
