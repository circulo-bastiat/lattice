// tools/docrefcheck.mjs - #12878: every repo path, decision file, *.cmd/*.mjs name and `go.mjs <command>` that RUN.md, FOR-DAN.md,
// CLAUDE.md and README.md name in backticks exists. Names that live only in Dan's PC "Projects" folder are listed in PC_ONLY.
import fs from 'fs';
const PC_ONLY = new Set(['USAGE.cmd', 'RUN-GPU-CHECKS.cmd', 'RUN-GPU-CHECKS.mjs', 'SETUP-GPU-RUNNER.cmd', 'SETUP-PC.cmd']);
const RUNTIME = /^tools\/(mobproof\/(out|signoff\.json)|panorama-custom\/|lockstep$|extract$|build$)/;   // run-time outputs / globs / prefixes written in decision prose
const GEN = /^(assets|dist|\.mcdata)\b/;                       // generated, absent in a fresh checkout
export function scan(docs, cmds, exists = (p) => fs.existsSync(p)) {
  const bad = [];
  for (const [f, t] of Object.entries(docs)) {
    for (const m of t.matchAll(/`([^`\n]+)`/g)) {
      const s = m[1];
      for (const p of s.match(/\b(?:tools|src|docs|\.github)\/[\w./-]*\w/g) || []) if (!RUNTIME.test(p) && !exists(p)) bad.push(`${f}: path ${p}`);
      for (const n of s.match(/\b[\w-]+\.cmd\b/g) || []) if (!PC_ONLY.has(n) && !exists(n)) bad.push(`${f}: ${n}`);
      for (const c of s.matchAll(/go\.mjs (?:(?:--\w+ \S+ )*)([a-z][\w-]*)(\()?/g)) if (!c[2] && !cmds.has(c[1])) bad.push(`${f}: go.mjs ${c[1]}`);
    }
    for (const p of t.match(/\bdocs\/decisions\/[\w.-]+\.md/g) || []) if (!exists(p)) bad.push(`${f}: ${p}`);
  }
  return [...new Set(bad)];
}
const docs = {};
for (const f of ['RUN.md', 'FOR-DAN.md', 'CLAUDE.md', 'README.md']) if (fs.existsSync(f)) docs[f] = fs.readFileSync(f, 'utf8');
for (const f of fs.readdirSync('docs/decisions')) if (f.endsWith('.md')) docs['docs/decisions/' + f] = fs.readFileSync('docs/decisions/' + f, 'utf8');
const help = (await import('node:child_process')).execFileSync('node', ['tools/go.mjs', 'help'], { encoding: 'utf8' });
const cmds = new Set(help.match(/commands: (.*)/)[1].split(', '));
const bad = scan(docs, cmds);
const fails = [];
if (bad.length) fails.push(...bad);
let caught = 0;
const probes = [['`tools/nope-xyz.mjs`', 'path'], ['`node tools/go.mjs nopecmd`', 'nopecmd'], ['`GONE-XYZ.cmd`', 'GONE-XYZ'], ['see docs/decisions/0-nope.md', 'decisions']];
for (const [t, w] of probes) { if (scan({ x: t }, cmds).length) caught++; else fails.push('probe not caught: ' + w); }
if (scan({ x: '`tools/go.mjs` `node tools/go.mjs start` `USAGE.cmd`' }, cmds).length) fails.push('false positive on good refs');
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `docrefcheck ok: ${Object.keys(docs).length} docs, ${caught} breaks caught`);
process.exit(fails.length ? 1 : 0);
