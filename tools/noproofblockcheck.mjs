// #13059: a stage recorded FAIL for NO PROOF (exit 0, no assertion count, no "<n> breaks caught") must print its
// `──── <id> FAILED ────` block through the real suite path, saying NO PROOF and showing the output's last lines.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
if (process.argv.includes('--silent')) { console.log('fixture-last-line-marker'); }
else if (process.argv.includes('--proof')) { console.log('assertions passed ...... 3'); }
else {
  const dir = mkdtempSync(tmpdir() + '/npb-');
  writeFileSync(dir + '/f.json', JSON.stringify([
    { id: 'proofless', kind: 'check', file: 'tools/noproofblockcheck.mjs', args: ['--silent'] },
    { id: 'proofful', kind: 'check', file: 'tools/noproofblockcheck.mjs', args: ['--proof'] }]));
  const run = (id) => { const r = spawnSync('node', ['tools/suite.mjs', '--only', id], { encoding: 'utf8', timeout: 120000, env: { ...process.env, MCLITE_STAGES_DIR: dir } }); return r.stdout + r.stderr; };
  let fails = 0, n = 0;
  const o = run('proofless');
  const good = /──── proofless FAILED ────/.test(o) && /NO PROOF/.test(o.split('FAILED ────')[1] || '') && /fixture-last-line-marker/.test(o.split('FAILED ────')[1] || '');
  n++; if (!good) { fails++; console.log('FAIL: no FAILED block for a NO PROOF stage\n' + o.slice(-600)); }
  // breaks: a stage WITH proof must print no FAILED block (so the matcher is not vacuously true)
  const p = run('proofful');
  let caught = 0;
  if (!/proofful FAILED/.test(p)) { caught++; console.log('✓ break caught: a stage with proof prints no FAILED block'); } else { fails++; console.log('FAIL: proofful printed a block'); }
  if (!/NO PROOF/.test(p)) { caught++; console.log('✓ break caught: a stage with proof is not called NO PROOF'); } else { fails++; console.log('FAIL: proofful called NO PROOF'); }
  console.log(`${fails ? "FAIL" : "PASS"} ${n + 2} checks, ${fails} failures, ${caught} breaks caught`);
  process.exit(fails ? 1 : 0);
}
