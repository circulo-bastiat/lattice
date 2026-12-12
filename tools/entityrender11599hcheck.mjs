#!/usr/bin/env node
// entityrender11599echeck.mjs — #11599 (AUDIT-MAP) part 7: EndGateway beam (ER.gatewayBeam), 
// then re-run against source mutants:
// every cut must be noticed.
import { readFileSync } from 'node:fs';
import { loadEngine, initRegistry } from './loadsrc.mjs';
const A = new URL('../assets/', import.meta.url).pathname;

const near = (a, b) => Math.abs(a - b) < 1e-9;
let N = 0;
function run(patch) {
  const M = loadEngine({ extra: ['02g_items.js', '07c_blockentity.js', '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '15h_bemodel.js', '07j_entityrender.js'], dom: false,
    ...(patch ? { patch: (f, t) => (f === '07j_entityrender.js' ? patch(t) : t) } : {}) });
  initRegistry(M);
  const ER = M.EntityRender, f = [];
  const ok = (c, m) => { N++; if (!c) f.push(m); };
  try {
    ER.init();
  M.Items.init({ items: readFileSync(A + 'items.bin').toString('base64'), itemsBytes: JSON.parse(readFileSync(A + 'items.meta.json', 'utf8')).rawBytes });
    M.BEModel.init({ models: readFileSync(A + 'models.bin').toString('base64'), modelsBytes: JSON.parse(readFileSync(A + 'models.meta.json', 'utf8')).rawBytes });
    ER.renderDistanceMultiplier = 1;
    ok(ER.shouldRender({ width: 0.6, height: 1.8 }, 63 * 63 * 1.0) === true, 'in range renders');
    const d = (0.6 + 1.8 + 0.6) / 3 * 64;
    ok(ER.shouldRender({ width: 0.6, height: 1.8 }, d * d - 1) && !ER.shouldRender({ width: 0.6, height: 1.8 }, d * d), 'Mob cull distance 64*avg side');
    ER.renderDistanceMultiplier = 2;
    ok(ER.shouldRender({ width: 0.6, height: 1.8 }, d * d * 3), 'Distance multiplier widens cull');
    ER.renderDistanceMultiplier = 1;
    ok(ER.shouldRender({}, 1e12) === true, 'Sizeless never culled');
    ok(ER.renderAmount(1) === 1 && ER.renderAmount(2) === 2 && ER.renderAmount(17) === 3 && ER.renderAmount(33) === 4 && ER.renderAmount(49) === 5 && ER.renderAmount(16) === 2, 'renderAmount steps');
    ok(near(ER.itemSpin(10, 0.5, 1), 10.5 / 20 + 1), 'itemSpin period 20');
    ok(near(ER.itemLift(10, 0.5, 0, null), Math.sin(1.05) * 0.1 + 0.1 + 0.0625 + 3 / 16), 'itemLift bob period 10');
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['cull scale', (t) => t.replace('d *= 64 * ER.renderDistanceMultiplier', 'd *= 32 * ER.renderDistanceMultiplier')],
  ['cull mult', (t) => t.replace('d *= 64 * ER.renderDistanceMultiplier', 'd *= 64')],
  ['sizeless', (t) => t.replace('if (w === undefined || h === undefined) return true;', '')],
  ['amount 48', (t) => t.replace('[48, 32, 16, 1]', '[64, 32, 16, 1]')],
  ['amount tail', (t) => t.replace('if (n > st[3]) return 2;', '')],
  ['spin period', (t) => t.replace('ER.SPIN_PERIOD = 20', 'ER.SPIN_PERIOD = 10')],
  ['bob amp', (t) => t.replace('ER.BOB_AMP = 0.1', 'ER.BOB_AMP = 0.2')]
];
let caught = 0; const missed = [];
for (const [name, fn] of muts) {
  const probe = (t) => { const o = fn(t); if (o === t) throw new Error('mutant did not change source: ' + name); return o; };
  let f; try { f = run(probe); } catch (e) { if (/did not change/.test(e.message)) { console.log('FAIL ' + e.message); process.exit(1); } f = ['threw']; }
  if (f.length) { caught++; console.log('   ✓ cutting ' + name + ' fails: ' + f[0].slice(0, 70)); } else { missed.push(name); console.log('  FAIL cutting ' + name + ' went unnoticed'); }
}
console.log(` assertions passed .. ${N / (muts.length + 1) | 0}`);
console.log(` failures ........... ${missed.length}`);
console.log(` breaks caught ...... ${caught}`);
process.exit(missed.length ? 1 : 0);
