#!/usr/bin/env node
// foxambientcheck.mjs — #13648: FoxEntity.playAmbientSound rolls getAmbientSound twice (screech 2.0 on the first; else super re-rolls).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const R = (p) => fileURLToPath(new URL(p, import.meta.url));
const table = {};
for (const l of readFileSync(R('./golden/mob-sounds-1.18.2.tsv'), 'utf8').split(/\r?\n/)) { if (!l || l[0] === '#') continue; const c = l.split('\t'); table[c[0]] = c.slice(2); }
const src = readFileSync(R('../src/07zzp_mobvoice.js'), 'utf8');
function run(code) {
  // sequence of random numbers: tickAmbient gate (0 -> passes), then fox rolls
  let seq, i;
  const played = [], NS = { DATA: { mobSounds: table }, Sky: { isDay: () => false }, EntityList: { pushPlayer: () => null }, Sound: { play: (ev, o) => { played.push([ev, o.volume]); return true; } } };
  new Function('MCL', code)(NS);
  const MV = NS.MobVoice; MV.GATED = false;
  const origR = Math.random;
  const go = (s) => { seq = s; i = 0; played.length = 0; Math.random = () => seq[i++ % seq.length]; try { MV.tickAmbient({ type: 'fox', health: 10, x: 0, y: 0, z: 0, ambientSoundChance: 999 }); } finally { Math.random = origR; } return played.map((p) => p.join('@')).join(',') ; };
  return {
    first: go([0, 0.05]),                 // gate, first roll screech -> 2.0, no second roll
    second: go([0, 0.5, 0.05]),           // first roll no, super re-roll screech -> volume 1 (table volume)
    none: go([0, 0.5, 0.5]),
  };
}
const good = run(src);
const want = { first: 'entity.fox.screech@2', second: 'entity.fox.screech@1', none: 'entity.fox.ambient@1' };
let fail = 0; for (const k of Object.keys(want)) if (good[k] !== want[k]) { fail++; console.log('FAIL', k, good[k], '!=', want[k]); }
// breaks: revert the re-roll
const FROM = "if (e.type === 'fox' && ev !== 'entity.fox.screech') ev = MV.pick(e, 'ambient');";
if (!src.includes(FROM)) { console.log('FAIL: break target not found'); process.exit(1); }
const broken = [src.replace(FROM, "if (false) ev = MV.pick(e, 'ambient');")];
let caught = 0;
for (const b of broken) { if (b === src) { console.log('break did not apply'); fail++; continue; } const r = run(b); if (Object.keys(want).some((k) => r[k] !== want[k])) caught++; }
if (caught !== broken.length) fail++;
console.log(fail ? 'FAIL' : 'ok', '-', caught + ' breaks caught');
console.log(' assertions passed .. ' + (3 + caught));
process.exit(fail ? 1 : 0);
