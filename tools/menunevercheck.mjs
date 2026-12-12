#!/usr/bin/env node
// menunevercheck.mjs - #12868: 14g_menu.js had six local `var never = function () { return false; }` copies; one Menu.never now serves them all.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const src = readFileSync(ROOT + 'src/14g_menu.js', 'utf8');
let bad = 0, n = 0, quiet = false; const t = (ok, m) => { n++; if (!ok) { bad++; if (!quiet) console.log('FAIL ' + m); } };
const check = (s) => {
  t((s.match(/Menu\.never\s*=\s*function/g) || []).length === 1, 'exactly one Menu.never definition');
  t(!/var never\s*=\s*function/.test(s), 'no local never copies');
  t(!/mayPlace:\s*never\b/.test(s), 'no slot uses a bare local never');
};
check(src);
t((src.match(/mayPlace:\s*Menu\.never/g) || []).length >= 6, 'result slots use Menu.never');
let caught = 0;
for (const bs of [src + '\n var never = function () { return false; };', src + '\n Menu.never = function () { return 1; };', src.replace('mayPlace: Menu.never', 'mayPlace: never')]) {
  const before = bad; quiet = true; check(bs); quiet = false; if (bad > before) caught++; bad = before;
}
t(caught === 3, `breaks caught ${caught}/3`);
console.log(bad ? 'FAILED' : `${n} assertions, 0 failures, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
