#!/usr/bin/env node
// raydeadcheck.mjs - #12868: Ray.castFromCamera had no caller in src/ (Player.retarget inlines the forward vector); it is deleted and must not return unused.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const files = readdirSync(ROOT + 'src').filter(f => f.endsWith('.js') && !f.includes('.gen.')).map(f => [f, readFileSync(ROOT + 'src/' + f, 'utf8')]);
let bad = 0, n = 0; let quiet = false; const t = (ok, m) => { n++; if (!ok) { bad++; if (!quiet) console.log('FAIL ' + m); } };
const defined = (fs) => fs.some(([, s]) => /R\.castFromCamera\s*=/.test(s));
const called = (fs) => fs.some(([, s]) => /castFromCamera\s*\(/.test(s));
const check = (fs) => t(!defined(fs) || called(fs), 'castFromCamera is not defined-but-uncalled');
check(files);
let caught = 0;
for (const extra of [
  [['x.js', 'R.castFromCamera = function (cam) {};']],
  [['x.js', 'R.castFromCamera = function () {}; // castFromCamera in a comment only']]
]) { const before = bad; quiet = true; check(files.concat(extra)); quiet = false; if (bad > before) caught++; bad = before; }
t(caught === 2, `breaks caught ${caught}/2`);
console.log(bad ? 'FAILED' : `${n} assertions, 0 failures, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
