#!/usr/bin/env node
// survborderguardcheck.mjs - #12868: Sv.tick's border test must guard `B` for BOTH contains() calls (`B && a || b` threw with no border).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const src = readFileSync(ROOT + 'src/14d_survival.js', 'utf8');
let bad = 0, n = 0; const t = (ok, m) => { n++; if (!ok) { bad++; console.log('FAIL ' + m); } };
const ok = (s) => /if \(B && \(!B\.contains\([^)]*\) \|\| !B\.contains\([^)]*\)\)\) \{/.test(s);
const check = (s) => t(ok(s), 'border test parenthesised under the B guard');
check(src);
let caught = 0;
for (const b of [
  src.replace('if (B && (!B.contains(e.x - 0.3, e.z - 0.3) || !B.contains(e.x + 0.3, e.z + 0.3))) {', 'if (B && !B.contains(e.x - 0.3, e.z - 0.3) || !B.contains(e.x + 0.3, e.z + 0.3)) {'),
  src.replace('if (B && (', 'if ((')
]) { const before = bad; check(b); if (bad > before) caught++; bad = before; }
t(caught === 2, `breaks caught ${caught}/2`);
console.log(bad ? 'FAILED' : `${n} assertions, 0 failures, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
