// #13457: Sv.movement charges exhaustion from whole centimetres like PlayerEntity.increaseTravelMotionStats (rate*cm*0.01; 0 cm = nothing).
import fs from 'node:fs';
const src = fs.readFileSync('src/14d_survival.js', 'utf8');
function build(code) {
  const NS = { Stats: null };
  const Sv = {EX_SPRINT: 0.1, EX_WALK: 0.01, addExhaustion(e, x) { e.exhaustion += x; }};
  const m = /Sv\.movement = function[\s\S]*?\n  \};/.exec(code);
  if (!m) throw new Error('Sv.movement not found');
  new Function('Sv', 'NS', m[0])(Sv, NS);
  return Sv;
}
function probe(code) {
  const Sv = build(code); let bad = 0;
  const ex = (d, o) => { const e = {exhaustion: 0, dead: false}; Sv.movement(e, d, o); return e.exhaustion; };
  if (ex(0.004, {sprinting: true}) !== 0) bad++;                          // 0.4 cm rounds to 0
  if (Math.abs(ex(0.2806, {sprinting: true}) - 0.1 * 28 * 0.01) > 1e-9) bad++;   // 28.06 cm -> 28
  if (Math.abs(ex(0.2849, {swimming: true}) - 0.01 * 28 * 0.01) > 1e-9) bad++;
  return bad;
}
let fail = 0, caught = 0;
if (probe(src) !== 0) { console.error('FAIL: real code'); fail++; }
const broken = [src.replace('var cm = Math.round(Math.fround(dist * 100));', 'var cm = dist * 100;'),
  src.replace('Sv.EX_WALK * cm', 'Sv.EX_WALK * cm * 2'), src.replace('Sv.EX_SPRINT * cm * 0.01', 'Sv.EX_SPRINT * dist')];
for (const b of broken) { if (b !== src && probe(b) > 0) caught++; else { console.error('FAIL: break not caught'); fail++; } }
if (fail) process.exit(1);
console.log(caught + ' breaks caught');
