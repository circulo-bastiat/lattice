// selectionmiss.mjs - #12875 AUDIT-C3: which stages does the lander's selection (core.json + tia.mjs select) never pick, and what does each class cost?
//   node tools/selectionmiss.mjs            prints the per-class table (stages, recorded seconds, untimed) and the stale-timing ids
// Classes, in the order tia.select applies them: core (always) | quarantined | browser (tia picks kind 'check' only) | pilot (lockstep-<x> without a
// trailing "check": tia.select never picks them) | selectable (picked when a read file changes, or by the branch sample).
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const T = fileURLToPath(new URL('.', import.meta.url));
const J = (f) => JSON.parse(readFileSync(join(T, f), 'utf8'));
const mean = (a) => { a = [].concat(a); return a.reduce((x, y) => x + y, 0) / (a.length || 1); };
export const isPilot = (id) => /^lockstep[-_]/.test(id) && !/check$/.test(id);   // the same rule as tools/infra/tia.mjs select
export function classify(stages, core = [], quarantine = {}, times = {}) {
  const C = new Set(core), out = {}, ids = new Set(stages.map((s) => s.id));
  for (const s of stages) {
    if (s.kind === 'build') continue;
    const c = C.has(s.id) ? 'core' : quarantine[s.id] ? 'quarantined' : s.kind === 'browser' ? 'browser' : isPilot(s.id) ? 'pilot' : 'selectable';
    const r = out[c] || (out[c] = { n: 0, sec: 0, untimed: 0 });
    r.n++; if (times[s.id]) r.sec += mean(times[s.id]); else r.untimed++;
  }
  return { out, stale: Object.keys(times).filter((i) => !ids.has(i)) };
}
/** #13017: share of selectable stages with no recorded seconds (0..1); a full run must leave it under 10 percent. */
export const untimedShare = (r) => (r.out.selectable ? r.out.selectable.untimed / r.out.selectable.n : 0);
export const MAX_UNTIMED = 0.1;
export const load = () => {
  const stages = readdirSync(join(T, 'stages.d')).filter((f) => f.endsWith('.json')).flatMap((f) => [].concat(J('stages.d/' + f)));
  return { stages, core: J('core.json').checks, quarantine: J('quarantine.json'), times: J('stage-times.json') };
};
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { stages, core, quarantine, times } = load(), r = classify(stages, core, quarantine, times);
  console.log('| class | stages | recorded s | untimed |\n|---|---|---|---|');
  for (const [c, v] of Object.entries(r.out)) console.log(`| ${c} | ${v.n} | ${v.sec.toFixed(0)} | ${v.untimed} |`);
  if (process.argv.includes('--slowest')) { const c = new Set(core); console.log('slowest core stages (s):'); for (const [id, v] of Object.entries(times).filter(([i]) => c.has(i)).map(([i, v]) => [i, mean(v)]).sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`  ${id} ${v.toFixed(1)}`); }
  console.log(`stage-times.json ids with no stage: ${r.stale.length}`);
}
