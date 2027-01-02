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
    const BE = M.BlockEntities, f32 = Math.fround;
    const fresh = { age: 100, teleportCooldown: 0 }, old = { age: 500, teleportCooldown: 20 }, idle = { age: 500, teleportCooldown: 0 };
    ok(ER.gatewayBeam(idle, 0, 0, 256) === null, 'Idle gateway has no beam');
    const h = f32(Math.sin(f32(0.5 * Math.PI))), bf = ER.gatewayBeam(fresh, 0, 0, 256);
    ok(bf && near(bf.scale, h) && bf.height === 512 && bf.y0 === -256, 'Fresh beam spans world top');
    ok(bf.color === 13061821 && bf.innerR === 0.15 && bf.outerR === 0.175, 'Fresh beam magenta radii');
    const bo = ER.gatewayBeam(old, 0, 0, 256), ho = f32(Math.sin(f32(0.5 * Math.PI)));
    ok(bo && bo.height === Math.floor(ho * 50) * 2 && bo.y0 === -Math.floor(ho * 50) && bo.color === 8991416, 'Cooldown beam 50 purple');
    ok(ER.gatewayBeam(fresh, 0, 41, 256).time === 1 && ER.gatewayBeam(fresh, 0.5, 39, 256).time === 39.5 && ER.gatewayBeam(fresh, 0, -1, 256).time === 39, 'Beam time wraps 40');
    ok(ER.gatewayBeam({ age: 0, teleportCooldown: 0 }, 0, 0, 256).height === 0, 'Age 0 beam height 0');
    ok(ER.gatewayBeam({ age: 100, teleportCooldown: 0 }, 0, 0, 100).height === 200, 'Beam uses topY');
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['fresh limit', (t) => t.replace('fresh = BE.gatewayRecentlyGenerated(e)', 'fresh = e.age < 100')],
  ['top y', (t) => t.replace('(fresh ? topY : 50)', '(fresh ? 256 : 50)')],
  ['cooldown 50', (t) => t.replace('(fresh ? topY : 50)', '(fresh ? topY : 40)')],
  ['double height', (t) => t.replace('height: n * 2', 'height: n')],
  ['y0', (t) => t.replace('y0: -n,', 'y0: 0,')],
  ['colour', (t) => t.replace('color: fresh ? G.magenta[0] : G.purple[0]', 'color: G.purple[0]')],
  ['time wrap', (t) => t.replace('time: ((time % 40) + 40) % 40 + pt', 'time: time + pt')],
  ['off gate', (t) => t.replace('if (!fresh && !(e.teleportCooldown > 0)) return null;', '')],
  ['sin', (t) => t.replace('Math.fround(Math.sin(Math.fround(', 'Math.fround(Math.abs(Math.fround(')]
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
