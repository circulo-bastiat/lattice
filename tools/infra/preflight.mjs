// tools/infra/preflight.mjs - #14869: the two commonest lander bounces of 19-26 Dec (33 conflicts, 16 of 23 red core suites from a
// sub-second registration check) are found by `done --finished` BEFORE the push, while the session that can fix them is still alive.
import { spawnSync } from 'node:child_process';
import { MERGEABLE } from './jsonmerge.mjs';
export const GATES = ['corestagecheck', 'vacuitycheck', 'lockstep-rowcheck'];
/** `git merge-tree --write-tree --name-only` output of a conflicted merge -> the files the lander cannot merge by itself */
export const hardConflicts = (out) => { const l = String(out).split('\n').slice(1), end = l.indexOf(''); return (end < 0 ? l : l.slice(0, end)).filter((f) => f && !MERGEABLE.test(f)); };
export function preflight(dir, changed, run = (cmd, args) => spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 26 })) {
  const bad = [];
  const m = run('git', ['merge-tree', '--write-tree', '--name-only', 'HEAD', 'FETCH_HEAD']);   // exit 1 = conflicts; >1 = cannot tell (old git, shallow): the lander decides
  if (m.status === 1) { const f = hardConflicts(m.stdout); if (f.length) bad.push(`conflicts with master in ${f.join(', ')}: run \`git merge origin/master\`, resolve, commit, test`); }
  if (changed.some((f) => f.startsWith('tools/'))) for (const g of GATES) {
    const r = run('node', [`tools/${g}.mjs`]);
    if (r.status !== 0) bad.push(`${g} is red (the lander's --core would bounce this PR): ${`${r.stdout || ''}${r.stderr || ''}`.split('\n').filter((x) => /✗|FAIL|MISSING|VACUOUS/.test(x)).slice(0, 4).join(' | ').slice(0, 400)}`);
  }
  return bad;
}
