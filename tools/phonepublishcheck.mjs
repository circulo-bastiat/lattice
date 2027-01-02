#!/usr/bin/env node
// phonepublishcheck.mjs - #14769: a landing that touches tools/phone-web publishes the phone app, and a failed publish is loud.
// Node only, no network. ANTI-VACUITY: broken copies of phonepublish.mjs / land.mjs must be caught ("<n> breaks caught").
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
const T = fileURLToPath(new URL('.', import.meta.url)), rd = (p) => readFileSync(join(T, p), 'utf8');
const SRC = { pub: rd('infra/phonepublish.mjs'), land: rd('infra/land.mjs') };

async function run(S) {
  const f = [], ok = (c, m) => { if (!c) f.push(m); };
  const d = mkdtempSync(join(tmpdir(), 'pp-')), p = join(d, 'pp.mjs'); writeFileSync(p, S.pub);
  const M = await import(pathToFileURL(p).href); rmSync(d, { recursive: true, force: true });
  const go = async ({ files, status = 0, stderr = '', open = [], unreadable = false }) => {
    const calls = [], logs = []; let ran = 0;
    const r = await M.publishPhone({ prs: [7], log: (l) => logs.push(l),
      ghAll: async () => { if (unreadable) throw new Error('502'); return files; },
      gh: async (m, u, b) => { calls.push({ m, u, b }); return m === 'GET' ? open : {}; },
      run: () => { ran++; return { status, stdout: '', stderr }; } });
    return { r, ran, calls, text: logs.join('\n') + JSON.stringify(calls) };
  };
  const phone = [{ filename: 'tools/phone-web/app.js' }];
  let x = await go({ files: [{ filename: 'src/a.js' }] });
  ok(x.r === 'none' && x.ran === 0, 'a landing without phone files publishes nothing');
  x = await go({ files: phone });
  ok(x.r === 'published' && x.ran === 1 && !x.calls.length, 'a phone-web landing publishes once and files nothing');
  x = await go({ files: [{ filename: 'x.js', previous_filename: 'tools/phone-web/x.js' }] });
  ok(x.ran === 1, 'a file moved out of phone-web publishes');
  x = await go({ unreadable: true });
  ok(x.ran === 1, 'an unreadable file list publishes anyway');
  x = await go({ files: phone, status: 1, stderr: 'FAILED: 403 x-access-' + 'token:SECRET@github.com' });
  ok(x.r === 'failed' && /PHONE PUBLISH FAILED/.test(x.text) && x.calls.some((c) => c.m === 'POST' && c.u === '/repos/{repo}/issues' && c.b.labels.includes('phone-publish')), 'a failed push is logged and files an issue');
  ok(!/SECRET/.test(x.text), 'the token is not printed');
  x = await go({ files: phone, status: null, open: [{ number: 5 }] });
  ok(x.r === 'failed' && x.calls.some((c) => c.u === '/repos/{repo}/issues/5/comments'), 'a killed publish is a failure and comments on the open issue');
  ok(/landedPrs\.push\(n\)/.test(S.land) && /publishPhone\(\{ prs: landedPrs[^\n]*tools\/phone-web\/deploy\.mjs[^\n]*=== 'failed'\) process\.exitCode = 1;/.test(S.land), 'land.mjs publishes what it landed and goes red when that fails');
  return f;
}
const rep = (k, a, b) => (S) => { if (!S[k].includes(a)) throw new Error(`no such text in ${k}: ${a}`); return { ...S, [k]: S[k].split(a).join(b) }; };
const BREAKS = [
  ['failure reads as success', rep('pub', "return 'failed';", "return 'published';")],
  ['no issue on failure', rep('pub', "await gh('POST', '/repos/{repo}/issues',", "0 && gh('POST', '/repos/{repo}/issues',")],
  ['exit status ignored', rep('pub', 'r.status === 0', 'true')],
  ['token printed', rep('pub', "'$1***'", "'$&'")],
  ['never publishes', rep('pub', 'if (!hit) return', 'if (true) return')],
  ['renames missed', rep('pub', ', f.previous_filename', '')],
  ['unreadable list skipped', rep('pub', 'catch { hit = true; }', 'catch {}')],
  ['lander stays green', rep('land', "=== 'failed') process.exitCode = 1;", "=== 'failed') process.exitCode = 0;")],
  ['lander forgets what it landed', rep('land', 'landedPrs.push(n)', 'void n')],
];
const fails = await run(SRC); let caught = 0;
for (const [name, mut] of BREAKS) {
  let r; try { r = await run(mut(SRC)); } catch (e) { r = [e.message]; if (/no such text/.test(e.message)) { fails.push(`break "${name}": ${e.message}`); continue; } }
  if (r.length) caught++; else fails.push(`break NOT caught: ${name}`);
}
console.log(`phonepublishcheck: ${caught} breaks caught (of ${BREAKS.length})`);
for (const x of fails) console.log(`  ✗ ${x}`);
console.log(` assertions passed .... ${8 - fails.filter((x) => !/^break/.test(x)).length}`);
console.log(` failures ........... ${fails.length}`);
process.exit(fails.length ? 1 : 0);
