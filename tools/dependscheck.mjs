// tools/dependscheck.mjs - #12872: the depends guard refuses self and duplicate lines; go.mjs uses it. Anti-vacuity below.
import { readFileSync } from 'node:fs';
import { addDepends } from './dependsline.mjs';
const GO = readFileSync(new URL('./go.mjs', import.meta.url), 'utf8');
const verdict = (fn, go) => {
  const bad = [];
  if (!fn('x', 5, 6).body || !/Depends on: #6$/.test(fn('x', 5, 6).body)) bad.push('a fresh dependency must be appended');
  if (!fn('x', 5, '#5').skip) bad.push('self-dependency must be refused');
  if (!fn('x\n\nDepends on: #6', 5, 6).skip) bad.push('a duplicate line must be refused');
  if (fn('Depends on: #60', 5, 6).skip) bad.push('#60 must not count as #6');
  if (!fn('x', 5, 'abc').skip) bad.push('non-numeric target must be refused');
  if (!/addDepends\(/.test(go)) bad.push('go.mjs depends does not use addDepends');
  return bad;
};
const BREAKS = [
  ['self allowed', (b, n, m) => addDepends(b, n, m + (n == m ? 'x' : '')) && { body: b + 'Depends on: #' + m }, GO],
  ['duplicate allowed', (b, n, m) => (n == m ? addDepends(b, n, m) : { body: `${b}\n\nDepends on: #${m}` }), GO],
  ['prefix match', (b, n, m) => (/Depends on: #6/.test(b) ? { skip: true } : addDepends(b, n, m)), GO],
  ['go.mjs bypasses', addDepends, GO.replace(/addDepends\(/g, 'noop(')],
];
const real = verdict(addDepends, GO); let caught = 0;
for (const [name, fn, go] of BREAKS) { if (verdict(fn, go).length) caught++; else real.push('break not caught: ' + name); }
console.log(real.length ? 'FAIL\n' + real.join('\n') : `dependscheck: ok, ${caught} breaks caught`);
process.exit(real.length ? 1 : 0);
