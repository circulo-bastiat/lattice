// gitnopopupcheck (#7856): no automated git call may reach Git Credential Manager (the "Select an account" window on Dan's PC).
const XT = 'x-access-' + 'token';
// Static: every remote-touching git call in tools/ and .github/ goes through tools/infra/gitenv.mjs (or carries -c credential.helper=).
// Behavioural: a fake `git` on PATH records args+env; every call made through gitenv carries the three settings.
// Anti-vacuity: each break is fed to the same detectors and must be caught.
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REMOTE = /['"`](push|fetch|pull|clone|ls-remote)['"`]/;
const RAW = /(spawnSync|execFileSync|spawn|execFile)\(\s*['"`]git['"`]/;
const walk = (d, out = []) => { for (const n of readdirSync(d)) { if (n === 'node_modules' || n === '.git' || n === 'stages.d') continue; const p = join(d, n); statSync(p).isDirectory() ? walk(p, out) : /\.(mjs|yml|sh)$/.test(n) && out.push(p); } return out; };
/** problems in one file's text */
export function scanText(name, t) {
  const bad = [];
  if (/\.mjs$/.test(name)) {
    if (/gitenv\.mjs$|gitnopopupcheck\.mjs$/.test(name)) return bad;
    t.split('\n').forEach((l, i) => {
      if (RAW.test(l) && (REMOTE.test(l) || /credential|x-access/.test(l)) && !/credential\.helper=/.test(l)) bad.push(`${name}:${i + 1} raw git call that touches a remote`);
      if (/x-access-token:\$\{[^}]*\}@|x-access-token:\$\{?token/.test(l) && /gitExec|gitSync|'git'|\bgit\s/.test(l) && !/replace\(/.test(l)) bad.push(`${name}:${i + 1} token inside a URL`);
    });
    if (RAW.test(t) && REMOTE.test(t) && !/gitenv\.mjs|credential\.helper=/.test(t)) bad.push(`${name} spawns git for a remote without gitenv`);
  } else if (/\.yml$/.test(name)) {
    t.split('\n').forEach((l, i) => { if (/\bgit\s+(-\S+\s+)*(push|fetch|pull|clone)\b/.test(l) && !/credential\.helper=/.test(l)) bad.push(`${name}:${i + 1} workflow git remote call without -c credential.helper=`); });
  }
  return bad;
}
/** problems in one recorded fake-git call */
export function scanCall(c) {
  const bad = [];
  if (!c.args.includes('credential.helper=')) bad.push('call without -c credential.helper=');
  if (c.env.GIT_TERMINAL_PROMPT !== '0') bad.push('call without GIT_TERMINAL_PROMPT=0');
  if (c.env.GCM_INTERACTIVE !== 'never') bad.push('call without GCM_INTERACTIVE=never');
  if (c.env.GIT_ASKPASS !== 'echo') bad.push('call without GIT_ASKPASS=echo');
  if (/x-access-token:[^*@\s]+@/.test(c.log || '')) bad.push('URL with credentials printed to a log');
  return bad;
}
let fail = 0, breaks = 0;
const say = (m) => { console.log(m); fail++; };
for (const f of [...walk(join(ROOT, 'tools')), ...walk(join(ROOT, '.github'))]) for (const b of scanText(f.slice(ROOT.length + 1).replace(/\\/g, '/'), readFileSync(f, 'utf8'))) say('FAIL  ' + b);

// behavioural: fake git
const dir = mkdtempSync(join(tmpdir(), 'gnp-')), rec = join(dir, 'rec.jsonl');
writeFileSync(join(dir, 'git'), `#!/usr/bin/env node\nrequire('fs').appendFileSync(${JSON.stringify(rec)}, JSON.stringify({args:process.argv.slice(2),env:process.env})+'\\n');process.stderr.write('fatal: could not read Username for https://${XT}:SECRET@github.com\\n');process.exit(128);\n`);
chmodSync(join(dir, 'git'), 0o755);
process.env.PATH = dir + ':' + process.env.PATH;
process.env.MCLITE_FAULT_MAIL = '0';
const { gitExec, gitSync, gitFault } = await import(pathToFileURL(join(ROOT, 'tools/infra/gitenv.mjs')).href);
gitSync(['push', 'x', 'HEAD']);
let line = ''; const oe = console.error; console.error = (s) => { line = s; };
try { gitExec(['fetch', '-q', 'origin']); } catch {}
console.error = oe;
const calls = readFileSync(rec, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
if (calls.length !== 2) say(`FAIL  expected 2 recorded calls, got ${calls.length}`);
for (const c of calls) for (const b of scanCall(c)) say('FAIL  ' + b);
if (!/GIT-FAULT\s+fetch:.*no usable credentials/.test(line) || /SECRET/.test(line)) say('FAIL  fault line is not one loud token-free line: ' + line);

// a failed call's thrown error must not carry the auth header (go.mjs prints it)
const HDR = 'AUTHORIZATION: basic ' + 'SECRETB64';
const leaks = (t) => (t.includes('SECRETB64') ? ['auth header in a thrown git error'] : []);
let thrown = '';
console.error = () => {};
try { gitExec(['-c', 'http.x.extraheader=' + HDR, 'fetch', '-q', 'origin'], { stdio: 'pipe' }); } catch (e) { thrown = e.message + ' ' + (e.spawnargs || []).join(' '); }
console.error = oe;
if (!thrown) say('FAIL  the failing git call did not throw');
for (const b of leaks(thrown)) say('FAIL  ' + b);

// #14914: routing. A hosted gitExec fault reaches a local fake GitHub API as one mail to fixer; the repeat is deduplicated.
const posted = [];
const api = createServer((q, r) => {
  let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
    r.setHeader('content-type', 'application/json');
    if (q.method === 'POST') { posted.push({ body: JSON.parse(b).body, created_at: new Date().toISOString() }); r.statusCode = 201; return r.end('{}'); }
    r.end(JSON.stringify(q.url.includes('labels=bus') ? [{ number: 53 }] : posted));
  });
});
await new Promise((res) => api.listen(0, '127.0.0.1', res));
const drive = join(dir, 'drive.mjs');
writeFileSync(drive, `const { gitExec } = await import(process.argv[2]);\ntry { gitExec(['fetch', 'origin'], { stdio: 'pipe' }); } catch {}\n`);
// async spawn: the fake API lives in this process
const run = (gitenv, env = {}) => new Promise((res) => {
  const e = { ...process.env, GITHUB_ACTIONS: 'true', MCLITE_FAULT_MAIL: '1', GH_TOKEN: 'fake', MCLITE_API_BASE: `http://127.0.0.1:${api.address().port}`,
    MCLITE_GHCACHE: 'off', MCLITE_GHLEDGER: 'off', HTTPS_PROXY: '', https_proxy: '', ...env };
  let out = ''; const p = spawn(process.execPath, [drive, pathToFileURL(gitenv).href], { env: e });
  p.stderr.on('data', (d) => { out += d; }); p.on('close', () => res(out));
});
const mailed = (got) => (got.length === 1 && /^to: fixer\n/.test(got[0].body) && /GIT-FAULT\s+fetch:/.test(got[0].body) && !/SECRET/.test(got[0].body) ? [] : [`expected one token-free mail to fixer, got ${got.length}`]);
const GITENV = join(ROOT, 'tools/infra/gitenv.mjs');
const log = await run(GITENV);
for (const b of mailed(posted)) say(`FAIL  ${b}: ${log}`);
await run(GITENV);
if (posted.length !== 1) say(`FAIL  the same fault was mailed again (${posted.length} mails)`);
posted.length = 0;
await run(GITENV, { GITHUB_ACTIONS: '', MCLITE_HOSTED: '' });
if (posted.length) say('FAIL  a session that is not hosted mailed fixer');
// break: a gitenv that never starts the mailer must be caught
const mute = join(dir, 'gitenv.mjs'), src = readFileSync(GITENV, 'utf8'), cut = src.replace(/^\s*spawnSync\(process\.execPath,.*$/m, '');
if (cut === src) say('FAIL  the mail-not-sent break found nothing to remove');
writeFileSync(mute, cut); posted.length = 0;
await run(mute);
const muteCaught = mailed(posted);
api.close();
const { sendFault } = await import(pathToFileURL(join(ROOT, 'tools/infra/gitfaultmail.mjs')).href);
const other = await sendFault('GIT-FAULT  push: rejected (non-fast-forward)', {});
if (other !== 'not a credential fault') say('FAIL  an ordinary git failure would be mailed: ' + other);

// breaks
const expect = (what, got) => { if (got.length) breaks++; else say(`FAIL  break not caught: ${what}`); };
const c0 = calls[0];
expect('no credential.helper', scanCall({ ...c0, args: ['push'] }));
expect('no GIT_TERMINAL_PROMPT', scanCall({ ...c0, env: { ...c0.env, GIT_TERMINAL_PROMPT: undefined } }));
expect('no GCM_INTERACTIVE', scanCall({ ...c0, env: { ...c0.env, GCM_INTERACTIVE: 'true' } }));
expect('credential URL in log', scanCall({ ...c0, log: 'pushing https://'+XT+':abc@github.com/r.git' }));
expect('raw spawn push', scanText('t.mjs', "spawnSync('git', ['push', url])"));
expect('raw execFile fetch', scanText('t.mjs', "execFileSync('git', ['fetch', 'origin'])"));
expect('token in git URL', scanText('t.mjs', "gitExec([`https://" + XT + ":${tok}@github.com/r.git`])"));
expect('header in error', leaks('Command failed: git -c ' + HDR));
expect('mail not sent', muteCaught);
expect('workflow push', scanText('w.yml', '        run: git push origin main'));
console.log(fail ? `gitnopopupcheck: ${fail} FAIL` : `gitnopopupcheck: ok - ${calls.length} fake-git calls clean, ${breaks} breaks caught`);
process.exit(fail ? 1 : 0);
