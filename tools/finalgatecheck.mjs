#!/usr/bin/env node
// finalgatecheck.mjs - the FINAL GATE (#10620): is every area of the 1.18.2 parity list proven by live stages?
// ANTI-VACUITY (D-30): the evaluator is run on a synthetic green fixture, then on broken copies; each must be caught.
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mergeShards } from './infra/fullshard.mjs';
import { fileURLToPath } from 'node:url';
import { evidence, printedSkip, publishEvidence, newestGpuRun, stampGpuRun, GPU_BRANCH, GPU_FILE } from './infra/gateevidence.mjs';
const T = (p) => fileURLToPath(new URL(p, import.meta.url));
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function evaluate(areas, stageIds, quarantine, signoffs) {
  const f = [], ids = new Set(stageIds);
  const seen = new Set();
  for (const a of areas) {
    if (seen.has(a.id)) f.push(`${a.id}: duplicate area id`);
    seen.add(a.id);
    if (!Array.isArray(a.stages) || a.stages.length === 0) { f.push(`${a.id}: no stages`); continue; }
    for (const s of a.stages) {
      if (!ids.has(s)) f.push(`${a.id}: stage '${s}' is not in tools/stages.d`);
      else if (Object.prototype.hasOwnProperty.call(quarantine, s)) f.push(`${a.id}: stage '${s}' is quarantined`);
    }
    if (/[CG]/.test(a.proof || '') && !(signoffs && signoffs[a.id] && signoffs[a.id].by && signoffs[a.id].date)) f.push(`${a.id}: ${a.proof} row has no sign-off`);
    if (!/^(R|V|C|G)([+](R|V|C|G))*$/.test(a.proof || '')) f.push(`${a.id}: bad proof type '${a.proof}'`);
  }
  return f;
}

// Evidence (#13566, #14796): the rule lives in tools/infra/gateevidence.mjs (full.mjs and go.mjs status use it too).
export { evidence };

const dir = T('./stages.d');
const stageIds = [];
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.json')) continue;
  try { for (const e of readJson(`${dir}/${file}`)) if (e && e.id) stageIds.push(e.id); } catch (e) { /* unreadable file: its ids are absent */ }
}
const quarantine = readJson(T('./quarantine.json'));
const signoffs = readJson(T('./finalgate-signoff.json'));
const areas = readJson(T('./finalgate.json')).areas;

// --- anti-vacuity on a synthetic green fixture
const fx = () => ({
  areas: [{ id: 'a', proof: 'R', stages: ['s1', 's2'] }, { id: 'b', proof: 'C', stages: ['s3'] }, { id: 'c', proof: 'G', stages: ['s1'] }],
  ids: ['s1', 's2', 's3'], q: {}, so: { b: { by: 'x', date: '2026-01-01' }, c: { by: 'x', date: '2026-01-01' } },
});
const ev = (x) => evaluate(x.areas, x.ids, x.q, x.so);
const BREAKS = [
  ['drop a stage id', (x) => { x.ids = x.ids.filter((i) => i !== 's2'); }],
  ['rename a stage', (x) => { x.areas[0].stages[0] = 's1-renamed'; }],
  ['empty an area', (x) => { x.areas[0].stages = []; }],
  ['quarantine a stage', (x) => { x.q = { s3: 'red' }; }],
  ['remove a C sign-off', (x) => { delete x.so.b; }],
  ['remove a G sign-off', (x) => { delete x.so.c; }],
  ['bad proof type', (x) => { x.areas[0].proof = 'Q'; }],
];
const evFx = () => ({ areas: [{ id: 'a', proof: 'R', stages: ['s1', 's2', 'g'] }, { id: 'c', proof: 'C', stages: ['s9'] }], led: { stageSec: { s1: 1 }, credited: ['s2'], failedStages: [] }, gpu: { stageSec: { g: 1 } } });
const evx = (x) => evidence(x.areas, x.led, x.gpu, { g: 'needs a GPU' });
const EVBREAKS = [
  ['stage failed in suite', (x) => { x.led.failedStages = ['s1']; }],
  ['one of several stages did not run', (x) => { x.led.credited = []; }],
  ['stage skipped', (x) => { x.led.skipped = ['s1']; }],
  ['stage timed out', (x) => { x.led.timedOut = ['s1']; }],
  ['stage printed SKIP and exited 0', (x) => { x.led.printedSkip = ['s1']; }],
  ['no gpu-run result', (x) => { x.gpu = null; }],
  ['gpu stage red on the GPU', (x) => { x.gpu.failed = ['g']; }],
  ['gpu result gives a failure count, not names', (x) => { x.gpu.failed = 1; }],
];
let caught = 0, bad = 0;
const names = [];   // #14803: printed by name, after the count line (the suite shows the first line with a number)
const hit = (name) => { caught++; names.push(name); };
if (evx(evFx()).length) { console.log('finalgatecheck: evidence FIXTURE not green'); bad++; }
for (const [name, brk] of EVBREAKS) {
  const x = evFx(); brk(x);
  if (evx(x).length) hit(name); else { console.log(`finalgatecheck: break NOT caught: ${name}`); bad++; }
}
if (!printedSkip('vanillacheck: SKIP — no golden.') || !printedSkip('SKIP  x: no jar') || printedSkip('  ✓ a SKIP row is caught\nall green')) { console.log('finalgatecheck: printedSkip is wrong'); bad++; }
if (ev(fx()).length) { console.log('finalgatecheck: FIXTURE not green: ' + ev(fx()).join('; ')); bad++; }
for (const [name, brk] of BREAKS) {
  const x = fx(); brk(x);
  if (ev(x).length) hit(name); else { console.log(`finalgatecheck: break NOT caught: ${name}`); bad++; }
}
// #14796: the hosted path for real: shard files -> mergeShards -> evidence, and full.mjs calls the publisher
const WIRE = [['green shard', {}, 0], ['shard says a stage printed SKIP', { printedSkip: ['s1'] }, 1], ['shard did not run a stage', { stageSec: {} }, 1]];
for (const [name, over, red] of WIRE) {
  const d = mkdtempSync(join(tmpdir(), 'fg-'));
  writeFileSync(join(d, 'shard-0.json'), JSON.stringify({ ran: 1, failed: [], stageSec: { s1: 1 }, ...over }));
  const n = evidence([{ id: 'a', proof: 'R', stages: ['s1'] }], mergeShards(d, 1).ledger).length;
  rmSync(d, { recursive: true, force: true });
  if (n !== red) { console.log(`finalgatecheck: hosted wiring wrong: ${name}`); bad++; } else if (red) hit(name);
}
// #14803: the publisher reads GPU stages from the published gpu-run file (branch gpu-result), never from the hosted ledger
const ran = (days, over) => stampGpuRun(JSON.stringify({ stageSec: { g: 1 }, ...over }), 'gpu-run-abc.json', Date.now() - days * 864e5);
if (ran(0).sha !== 'abc') { console.log('finalgatecheck: stampGpuRun loses the commit'); bad++; }
const READ = [['published gpu-run is green', ran(13), 0], ['published gpu-run is older than 14 days', ran(15), 1], ['published gpu-run carries no date', { stageSec: { g: 1 } }, 1], ['no gpu-run published, though the hosted ledger ran the stage', null, 1], ['published gpu-run has the stage red', ran(0, { failed: ['g'] }), 1]];
for (const [name, gpu, red] of READ) {
  const d = mkdtempSync(join(tmpdir(), 'fg-'));
  mkdirSync(join(d, 'tools'));
  writeFileSync(join(d, 'tools', 'finalgate.json'), JSON.stringify({ areas: [{ id: 'a', proof: 'R', stages: ['g'] }] }));
  writeFileSync(join(d, 'tools', 'hosted-unfit.json'), JSON.stringify({ g: 'needs a GPU' }));
  const gh = async (m, p) => (gpu && p === `/repos/{repo}/contents/${GPU_FILE}?ref=${GPU_BRANCH}` ? { content: Buffer.from(JSON.stringify(gpu)).toString('base64') } : null);
  const n = (await publishEvidence({ root: d, dir: d, ledger: { stageSec: { g: 1 } }, gh, head: 'x' })).red.length;
  rmSync(d, { recursive: true, force: true });
  if (n !== red) { console.log(`finalgatecheck: gpu-result read wrong: ${name}`); bad++; } else if (red) hit(name);
}
// #14796: gpupublish picks by file time: the names are shas, so name order says nothing about age
const FILES = [{ name: 'gpu-run-fff.json', mtimeMs: 1 }, { name: 'gpu-run-aaa.json', mtimeMs: 3 }, { name: 'gpu-run-ccc.json', mtimeMs: 2 }, { name: 'other.json', mtimeMs: 9 }];
const picks = (pick) => pick(FILES) === 'gpu-run-aaa.json' && pick([FILES[3]]) === null;
if (!picks(newestGpuRun)) { console.log('finalgatecheck: gpupublish picks the wrong result file'); bad++; }
for (const [name, broken] of [['gpu result picked by name, not file time', (f) => newestGpuRun(f.map((x) => ({ ...x, mtimeMs: x.name > 'gpu-run-d' ? 1 : 0 })))], ['any json published as the gpu result', (f) => [...f].sort((a, b) => b.mtimeMs - a.mtimeMs)[0].name]]) {
  if (!picks(broken)) hit(name); else { console.log(`finalgatecheck: break NOT caught: ${name}`); bad++; }
}
if (!/stampGpuRun\(/.test(readFileSync(T('./infra/gpupublish.mjs'), 'utf8'))) { console.log('finalgatecheck: gpupublish does not date the result'); bad++; }
if (!/newestGpuRun\(/.test(readFileSync(T('./infra/gpupublish.mjs'), 'utf8'))) { console.log('finalgatecheck: gpupublish does not use newestGpuRun'); bad++; }
const wired = (src) => /await publishEvidence\(/.test(src);
const FULL = readFileSync(T('./infra/full.mjs'), 'utf8');
if (!wired(FULL)) { console.log('finalgatecheck: full.mjs does not run the evidence check'); bad++; }
if (!wired(FULL.replace('await publishEvidence(', 'void (')) ) hit('no evidence check in the hosted aggregate (full.mjs)'); else bad++;
console.log(`finalgatecheck: ${caught} breaks caught (of ${BREAKS.length + EVBREAKS.length + 9})`);
for (const n of names) console.log(`  caught: ${n}`);

// Sign-off gaps are the project's remaining work, not a broken gate: they are listed as PENDING and only fail with --strict.
const ledgerPath = T('../.ledger/suite-full.json');
let evFails = [];
if (existsSync(ledgerPath)) {
  const led = readJson(ledgerPath);
  evFails = evidence(areas, led, led, readJson(T('./hosted-unfit.json')));   // a local full run has its own GPU/CPU
  console.log(`finalgatecheck: full-suite result ${led.at} @${led.head}: ${evFails.length} R/V area(s) with a stage not green`);
  for (const m of evFails) console.log('  RED ' + m);
} else console.log('finalgatecheck: no .ledger/suite-full.json here (no full-suite result yet): evidence not checked');

const strict = process.argv.includes('--strict');
const all = evaluate(areas, stageIds, quarantine, signoffs);
const pending = all.filter((m) => /has no sign-off$/.test(m));
const fails = all.filter((m) => !pending.includes(m));
for (const m of pending) console.log('  PENDING ' + m);
for (const m of fails) console.log('  RED ' + m);
console.log(`finalgatecheck: ${areas.length} areas, ${pending.length} pending sign-off, ${fails.length} broken${strict ? ' (strict)' : ''}`);
process.exit(fails.length || evFails.length || bad || (strict && pending.length) ? 1 : 0);
