// #13060: bench-run.yml must push store.json to bench-data BEFORE any `gh issue` call, and a failed alert must still end the job red.
import fs from 'fs';
const P = 'tools/infra/mirror/bench-run.yml';
function verdict(t) {
  const push = t.indexOf('bench-data-new:bench-data');
  const first = t.search(/gh issue (create|comment|list)/);
  const errs = [];
  if (push < 0 || first < 0) errs.push('missing push or alert');
  else if (push > first) errs.push('issue filed before push');
  if (!/ALERTFAIL/.test(t) || !/\[ "\$ALERTFAIL" = 0 \] \|\| \{[^}]*exit 1/.test(t)) errs.push('failed alert does not end red');
  if (!/gh issue create[^\n]*\|\| exit 1/.test(t)) errs.push('create failure swallowed');
  return errs;
}
const src = fs.readFileSync(P, 'utf8');
const base = verdict(src);
if (base.length) { console.log('FAIL', base.join('; ')); process.exit(1); }
const pushLine = src.split('\n').filter(l => l.includes('bench-data-new:bench-data'))[0];
const alertStart = src.indexOf('          ALERTFAIL=0');
const mut = [
  src.replace(pushLine + '\n', '').replace('          ALERTFAIL=0', pushLine + '\n          ALERTFAIL=0').replace(/^/, '') && (() => { // push moved after alert
    const noPush = src.replace(pushLine + '\n', ''); return noPush.trimEnd() + '\n' + pushLine + '\n'; })(),
  src.replace('exit 1; }', 'true; }'),
  src.replace(/ \|\| exit 1/g, ''),
  src.replace(/ALERTFAIL/g, 'X'),
];
let caught = 0;
for (const m of mut) if (verdict(m).length) caught++;
if (caught !== mut.length) { console.log('FAIL only', caught, 'of', mut.length, 'caught'); process.exit(1); }
console.log('ok: push precedes alert; ' + caught + ' breaks caught');
