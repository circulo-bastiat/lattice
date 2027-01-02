#!/usr/bin/env node
// flytapcheck.mjs — #14019: creative double-tap-jump flight = ClientPlayerEntity.tickMovement (7-tick abilityResyncCountdown, reset on toggle, not while swimming).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = readFileSync(ROOT + 'src/14b_physics.js', 'utf8');
const a = SRC.indexOf('  Ph.updateFlyTap = function'), b = SRC.indexOf('  Ph.updateSwimming = ');
if (a < 0 || b < 0) { console.log('FAIL no Ph.updateFlyTap'); process.exit(1); }
const body = SRC.slice(a, b);
const make = mut => { const Ph = {}; new Function('Ph', mut ? body.replace(mut[0], mut[1]) : body)(Ph); return Ph.updateFlyTap; };
// one entry per tick: jump held?
const run = (f, seq, mayFly = true, swim = false) => {
  const e = { flying: false, swimming: swim }; const out = [];
  for (const j of seq) { f(e, { jump: !!j }, mayFly); out.push(e.flying); }
  return out;
};
const verify = mut => {
  const f = [], u = make(mut), s = x => x.map(Number).join('');
  let r = run(u, [1, 0, 1, 0]);               if (s(r) !== '0011') f.push('double tap toggles on: ' + s(r));
  r = run(u, [1, 0, 0, 0, 0, 0, 0, 1]);       if (r[7]) f.push('press at tick 7 (after 6 idle ticks) still inside window'); 
  r = run(u, [1, 0, 0, 0, 0, 0, 0, 0, 1]);    if (r[8]) f.push('press after the 7-tick window must only re-arm');
  r = run(u, [1, 0, 1, 0, 1, 0]);             if (s(r) !== '001111') f.push('third tap must re-arm, not toggle back: ' + s(r));
  r = run(u, [1, 0, 0, 0, 0, 1]);             if (!r[5]) f.push('press 5 ticks later is inside the 7-tick window');
  r = run(u, [1, 1, 1, 1]);                   if (r.some(Boolean)) f.push('holding jump is not a double tap');
  r = run(u, [1, 0, 1], false);               if (r.some(Boolean)) f.push('no mayFly, no flight');
  r = run(u, [1, 0, 1], true, true);          if (r.some(Boolean)) f.push('swimming blocks the toggle');
  return f;
};
const base = verify();
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  ['e.flyTapTicks = 0;\n    return true;', 'return true;'],
  ['if (e.swimming) return false;', ''],
  ['e.flyTapTicks = 7;', 'e.flyTapTicks = 3;'],
  ['if (!mayFly || !jump || was) return false;', 'if (!mayFly || !jump) return false;'],
  ['if (!mayFly ||', 'if ('],
];
let caught = 0;
for (const m of muts) { if (verify(m).length) caught++; else { console.log('FAIL mutant survived: ' + m[0]); process.exit(1); } }
console.log(`flytapcheck: 8 scenarios ok, ${caught} breaks caught`);
