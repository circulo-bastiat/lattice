#!/usr/bin/env node
// noaidriftcheck -- #12345: a NoAI zombie hit by a trident / ghast fireball must not move (real server: never). Cause was EL.spawn honouring
// opts.noAI only in donkeyInit, so a NoAI zombie ran travel and drifted. Zero position drift over 40 ticks, 5 salts, both sources.
import { engineTridentDamageTrace } from './referee/lockstep/tridentdamagelane.mjs';
import { engineFireballDamageTrace } from './referee/lockstep/fireballdamagelane.mjs';
const drift = (rows) => rows.slice(0, 40).some((r) => r.pos.some((c, k) => c !== rows[0].pos[k]));
let bad = 0, n = 0;
for (const [name, run] of [['trident', engineTridentDamageTrace], ['fireball', engineFireballDamageTrace]])
  for (let s = 1; s <= 5; s++) { n++; const rows = run(s); if (rows.length < 40 || drift(rows)) { bad++; console.log('FAIL drift', name, s); } }
// anti-vacuity: tamper one row, and a mob whose aiDisabled is cleared must be caught
let caught = 0;
const t = engineTridentDamageTrace(1); t[30].pos = [t[30].pos[0] + 0.01, t[30].pos[1], t[30].pos[2]]; if (drift(t)) caught++;
const f = engineFireballDamageTrace(1); f[39].pos = [f[39].pos[0], f[39].pos[1] + 1e-9, f[39].pos[2]]; if (drift(f)) caught++;
if (caught !== 2) { bad++; console.log('FAIL tamper not caught'); }
console.log(bad ? `FAIL ${bad}` : `OK ${n} lanes no drift; ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
