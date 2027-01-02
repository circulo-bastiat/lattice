#!/usr/bin/env node
// nocodehandoffcheck.mjs - #9173: `go.mjs done` on a branch with no commits used to die for every case but --already-fixed, so a worker that
// investigated and changed nothing lost its findings (classed gave-up, 2x = blocked + needs-commander, re-discovered next run). Now findings (>=80 chars,
// no --finished) are recorded as a hand-off. Reads go.mjs; anti-vacuity: each broken copy must be caught.
import { readFileSync } from 'node:fs';
let asserts = 0, fails = 0, breaks = 0;
const ok = (c, m) => { asserts++; if (!c) { fails++; console.log(`  FAIL ${m}`); } };
const go = readFileSync(new URL('./go.mjs', import.meta.url), 'utf8');
function verdicts(src) {
  const bad = [], i = src.indexOf("if (nothingToHandIn(git(['rev-list', '--count', `origin/master..HEAD`], dir), git(['diff', '--name-only', 'origin/master...HEAD'], dir))) {"), j = src.indexOf("if (flag('--finished')) {", i);
  if (i < 0 || j < 0) return ['the no-commits block moved: update this check'];
  const blk = src.slice(i, j);
  if (!/if \(flag\('--finished'\) \|\| msg\.length < 80\) die\(/.test(blk)) bad.push('a no-commit hand-off is not limited to findings (>=80 chars) without --finished');
  if (!/--finished/.test((blk.match(/die\(`nothing to hand in[^\n]*/) || [''])[0]) && !/flag\('--finished'\) \|\|/.test(blk)) bad.push('--finished with no commits no longer dies');
  if (!/done --already-fixed --msg/.test(blk)) bad.push('the already-fixed way out was removed');
  if (!/recording your findings as a hand-off/.test(blk)) bad.push('the findings path does not say it records them');
  if (/^\s*die\('nothing to hand in/m.test(blk)) bad.push('the unconditional die is back: findings are lost again');
  return bad;
}
ok(verdicts(go).length === 0, `go.mjs: ${verdicts(go).join(' | ')}`);
for (const [n, f] of [
  ['unconditional die back', (s) => s.replace("if (flag('--finished') || msg.length < 80) die(`nothing to hand in", "die(`nothing to hand in")],
  ['no length gate', (s) => s.replace(" || msg.length < 80) die(", ") die(")],
  ['--finished no longer dies', (s) => s.replace("if (flag('--finished') || msg.length < 80)", "if (msg.length < 80)")],
  ['already-fixed hint dropped', (s) => s.replace('done --already-fixed --msg "<which commit/landing fixed it and what you ran>". If you', 'If you')],
]) { const m = f(go), b = m !== go && verdicts(m).length > 0; ok(b, `break "${n}" must be caught`); if (b) { breaks++; console.log(`  ✓ break "${n}" caught`); } }
// empty PRs (9 Dec): commits that change no file are nothing to hand in
const { nothingToHandIn } = await import('./infra/alreadyfixed.mjs');
const empties = (f) => f('0', '') && f('2', '') && f('2', '\n') && !f('1', 'src/a.js') && !f(3, 'src/a.js\ntools/b.mjs');
ok(empties(nothingToHandIn), 'a branch whose commits change no file is nothing to hand in; one with a changed file is not');
for (const [n, f] of [['commit count only (the empty-PR hole)', (c) => String(c) === '0'], ['everything is empty', () => true]]) { const b = !empties(f); ok(b, `break "${n}" must be caught`); if (b) { breaks++; console.log(`  ✓ break "${n}" caught`); } }
{ const m = go.replace("git(['diff', '--name-only', 'origin/master...HEAD'], dir)", "'x'"), b = m !== go && verdicts(m).length > 0; ok(b, 'break "diff not consulted" must be caught'); if (b) { breaks++; console.log('  ✓ break "diff not consulted" caught'); } }
console.log(`nocodehandoffcheck: ${asserts} assertions, ${fails} failures, ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
