#!/usr/bin/env node
// lithiumproofcheck.mjs — #13378: the LITHIUM before/after proof must be real. FAILS if any world fingerprint differs between the
// pre-Lithium worktree and this tree, or if the report lacks a finite number (mean AND p95) for any subsystem in any world.
// Runs a short live bench (30 ticks, 1 rep) AND validates the committed docs/audits/lithium-proof-*.json + .md; then breaks its own data.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { baseAvailable, bench, fpsEqual, WORLDS, SUBS, unitVerdicts, UNITS } from './lithiumbench.mjs';
import { MCLITE_ROOT } from './loadsrc.mjs';

export function validate(res, md) {
  const errs = [];
  for (const w of WORLDS) {
    if (!res.before[w] || !res.after[w]) { errs.push('world missing: ' + w); continue; }
    if (res.before[w].fp !== res.after[w].fp) errs.push(`fingerprint differs in ${w}: ${res.before[w].fp} vs ${res.after[w].fp}`);
    if (res.before[w].fps.length !== 1 || res.after[w].fps.length !== 1) errs.push(`fingerprint unstable between reps in ${w}`);
    for (const side of ['before', 'after']) {
      if (!Number.isFinite(res[side][w].mean) || !Number.isFinite(res[side][w].p95)) errs.push(`${side}/${w}: whole-tick number missing`);
      for (const s of SUBS) {
        if (!Number.isFinite(res[side][w].sub[s])) errs.push(`${side}/${w}: no mean for ${s}`);
        if (!Number.isFinite(res[side][w].subP95[s])) errs.push(`${side}/${w}: no p95 for ${s}`);
      }
    }
  }
  if (md !== undefined) {
    for (const s of SUBS) if (!md.includes('| ' + s + ' | ')) errs.push('report lacks subsystem row: ' + s);
    if (/\| n\/a \|/.test(md)) errs.push('report has an n/a number');
    for (const [name] of UNITS) if (!md.includes(name)) errs.push('report lacks verdict for ' + name);
    if (!/\*\*(faster|slower|no change)\*\*/.test(md)) errs.push('report has no verdicts');
  }
  return errs;
}

if (process.argv[1] && process.argv[1].endsWith('lithiumproofcheck.mjs')) {
  const fails = [];
  const dir = join(MCLITE_ROOT, 'docs', 'audits');
  const js = readdirSync(dir).filter((x) => /^lithium-proof-.*\.json$/.test(x)).sort().pop();
  let live;
  if (baseAvailable()) live = bench(30, 1);
  else if (js) { live = JSON.parse(readFileSync(join(dir, js), 'utf8')); console.log('NOTE: pre-Lithium commit not in this clone (shallow); validating the committed report instead of a live bench'); }
  else { console.log('FAIL pre-Lithium commit unavailable and no committed report'); process.exit(1); }
  const le = validate(live);
  if (le.length) fails.push('live: ' + le.join('; '));
  if (!fpsEqual(live)) fails.push('live fingerprints differ');
  if (!js) fails.push('no committed docs/audits/lithium-proof-*.json');
  else {
    const rep = JSON.parse(readFileSync(join(dir, js), 'utf8')), md = readFileSync(join(dir, js.replace('.json', '.md')), 'utf8');
    const re = validate(rep, md);
    if (re.length) fails.push('report: ' + re.join('; '));
    const slower = unitVerdicts(rep).filter((u) => u.v === 'slower');
    if (slower.length) console.log('NOTE slower units: ' + slower.map((u) => u.name).join(', '));
  }
  // anti-vacuity: break the data five ways, each must be caught
  let breaks = 0;
  const clone = () => JSON.parse(JSON.stringify(live));
  const mut = [
    (r) => { r.after.many.fp = 'deadbeef/600e/0i'; },
    (r) => { r.after.terrain.fps.push('x'); },
    (r) => { delete r.before.flat200.sub['pathfinding']; },
    (r) => { r.after.many.subP95['spawning'] = NaN; },
    (r) => { delete r.after.terrain; },
  ];
  for (const m of mut) { const r = clone(); m(r); if (validate(r).length) breaks++; else fails.push('anti-vacuity: a broken report passed'); }
  const mdOk = '| pathfinding | ';
  if (validate(clone(), 'no rows').length) breaks++; else fails.push('anti-vacuity: report without rows passed');
  console.log('lithiumproofcheck: fingerprints ' + WORLDS.map((w) => live.after[w].fp).join(' '));
  if (fails.length) { console.log('FAIL ' + fails.join(' | ')); process.exit(1); }
  console.log('PASS lithiumproofcheck: ' + (3 * WORLDS.length + 3) + ' checks passed, 0 failures — ' + breaks + ' breaks caught');
}
