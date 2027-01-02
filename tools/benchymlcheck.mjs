// #11462: bench.yml must have pull-requests: read and take the PR number only when gh exits 0 and it is digits.
import fs from 'fs';
const mir = fs.readFileSync(new URL('../tools/infra/mirror/bench-run.yml', import.meta.url), 'utf8');
const src = fs.readFileSync(new URL('../.github/workflows/bench.yml', import.meta.url), 'utf8');
function verdict(s) {
  const e = [];
  if (!/permissions:[\s\S]*?\n\s+pull-requests: read/.test(s)) e.push('no pull-requests: read');
  if (!/if OUT=\$\(gh api[^\n]*\) && printf[^\n]*grep -Eq '\^\[0-9\]\+\$'/.test(s)) e.push('no digits-only guard');
  if (/PR=\$\(gh api/.test(s)) e.push('PR taken raw from gh');
  if (/title "[^"]*\(PR #\$PR\)"/.test(s)) e.push('title embeds raw PR');
  if (/\n\s+push:/.test(s.split('jobs:')[0])) e.push('private push trigger still on (#12852)');
  if (!/benchbudget\.mjs plan/.test(s)) e.push('issues not planned one per bench (#12852)');
  if (/title "perf-regression: \$\{GITHUB_SHA/.test(s)) e.push('issue title per landing (#12852)');
  return e;
}
const mver = (m) => { const e = []; if (!/schedule:/.test(m)) e.push('mirror bench has no schedule'); if (!/benchbudget\.mjs plan/.test(m)) e.push('mirror bench not one-issue-per-bench'); if (!/inputs\.shas/.test(m)) e.push('no same-runner sha compare');
  // #14760: the alert path must re-measure the old sha here and hand the result to plan
  if (!/benchbudget\.mjs oldsha/.test(m)) e.push('mirror bench never asks for the old sha (#14760)');
  if (!/checkout[^\n]*"\$OLD" && [^\n]*benchmicro\.mjs --reps 10 --json "\$RUNNER_TEMP\/old\.json"/.test(m)) e.push('old sha not re-measured (#14760)');
  // #14904: an old sha does not build over the new sha's assets/, so neither re-measure may hang on build.mjs
  if (/checkout[^\n]*"\$(OLD|S)"[^\n]*build\.mjs/.test(m)) e.push('re-measure depends on build.mjs (#14904)');
  if (!/benchbudget\.mjs plan store\.json open\.json "\$RUNNER_TEMP\/old\.json"/.test(m)) e.push('plan does not get the re-measure (#14760)');
  return e; };
const base = [...verdict(src), ...mver(mir)];
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const muts = [
  s => s.replace('pull-requests: read', 'pull-requests: none'),
  s => s.replace("grep -Eq '^[0-9]+$'", 'true'),
  s => s.replace('PR=""', 'PR=$(gh api x)'),
  s => s.replace('on:\n  workflow_dispatch:', 'on:\n  push:\n    branches: [master]\n  workflow_dispatch:'),
  s => s.replace('benchbudget.mjs plan', 'benchbudget.mjs gate'),
];
const mmuts = [m => m.replace('schedule:', 'x:'), m => m.split('benchbudget.mjs plan').join('x'), m => m.split('inputs.shas').join('x'),
  m => m.replace('benchbudget.mjs oldsha', 'benchbudget.mjs x'), m => m.replace('--json "$RUNNER_TEMP/old.json"', ''), m => m.replace('open.json "$RUNNER_TEMP/old.json"', 'open.json'),
  m => m.replace('"$OLD" && ', '"$OLD" && node build.mjs && '), m => m.replace('"$S" && ', '"$S" && node build.mjs && ')];
let caught = 0;
for (const m of mmuts) if (mver(m(mir)).length) caught++;
for (const m of muts) if (verdict(m(src)).length) caught++;
if (caught !== muts.length + mmuts.length) { console.log('FAIL: only ' + caught + ' breaks caught'); process.exit(1); }
console.log('bench.yml ok; ' + caught + ' breaks caught');
