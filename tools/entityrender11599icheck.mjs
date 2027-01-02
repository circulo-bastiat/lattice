#!/usr/bin/env node
// entityrender11599icheck.mjs — #11599 part 9: rod/bow tiles, glow frame light, rotLerp, shaking, 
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
    ok(ER.rodTileName(true) === 'item/fishing_rod_cast' && ER.rodTileName(false) === 'item/fishing_rod', 'rod tile cast');
    ok(ER.bowTileName(0, false) === 'item/bow' && ER.bowTileName(0.1, true) === 'item/bow_pulling_0', 'bow idle/pull0');
    ok(ER.bowTileName(0.65, true) === 'item/bow_pulling_1' && ER.bowTileName(0.64, true) === 'item/bow_pulling_0', 'bow pull1 threshold');
    ok(ER.bowTileName(0.9, true) === 'item/bow_pulling_2' && ER.bowTileName(0.89, true) === 'item/bow_pulling_1', 'bow pull2 threshold');
    ok(ER.itemFrameBlockLight('glow_item_frame', 0) === 5 && ER.itemFrameBlockLight('glow_item_frame', 9) === 9 && ER.itemFrameBlockLight('item_frame', 2) === 2, 'glow frame block light min 5');
    ok(ER.itemFrameItemLight('glow_item_frame', 7) === 15728880 && ER.itemFrameItemLight('item_frame', 7) === 7, 'glow frame item light');
    ok(near(ER.rotLerp(0.5, 0, 4), (4 - 2 * Math.PI) * 0.5) && near(ER.rotLerp(0.5, 0, 1), 0.5) && near(ER.rotLerp(0.5, 3, -3), 3 + (2 * Math.PI - 6) * 0.5), 'rotLerp shortest arc');
    ok(ER.mainArmPivotX({ leftHanded: true }) === -ER.mainArmPivotX({}), 'left-handed mirrors arm pivot');
    ok(ER.isShaking({ type: 'zombie', convertCountdown: 5 }) === true && ER.isShaking({ type: 'zombie' }) === false && ER.isShaking({ type: 'zombie_villager', converting: true }) === true && ER.isShaking({ type: 'drowned', convertCountdown: 5 }) === true && ER.isShaking({ type: 'husk', convertCountdown: 5 }) === true && ER.isShaking(null) === false, 'isShaking conversions');
    ok(near(ER.shakeYaw({ age: 0 }), Math.PI * 0.4 * Math.PI / 180), 'shakeYaw at age 0');
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['rod tile', (t) => t.replace("cast ? 'item/fishing_rod_cast'", "!cast ? 'item/fishing_rod_cast'")],
  ['bow pull1', (t) => t.replace('ER.BOW_PULL_1 = 0.65', 'ER.BOW_PULL_1 = 0.5')],
  ['bow pull2', (t) => t.replace('ER.BOW_PULL_2 = 0.9;', 'ER.BOW_PULL_2 = 0.95;')],
  ['glow min', (t) => t.replace('Math.max(5, blk | 0)', 'Math.max(4, blk | 0)')],
  ['glow item', (t) => t.replace('15728880 : packed', '15728640 : packed')],
  ['rotLerp wrap', (t) => t.replace('if (d > Math.PI) d -= 2 * Math.PI;', '')],
  ['left arm', (t) => t.replace('e && e.leftHanded ? -ER', 'e && e.leftHanded ? ER')],
  ['zombie shake', (t) => t.replace("e.type === 'husk' || e.type === 'drowned') &&", "e.type === 'husk') &&")],
  ['shake factor', (t) => t.replace('* 3.25) * Math.PI * 0.4', '* 3.25) * Math.PI * 0.5')]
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
