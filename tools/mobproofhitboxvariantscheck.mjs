// #13549: breaks the variants producer's own inputs and requires every break to be caught.
import { proveVariants, proveVariantsServer } from './mobproofhitboxvariants.mjs';
const jar = { slime: [2.04, 2.04], magma_cube: [2.04, 2.04], phantom: [0.9, 0.5], pufferfish: [0.7, 0.7], armor_stand: [0.5, 1.975], shulker: [1, 1] };
const F = Math.fround;
// a faithful toy engine (vanilla formulas), then one broken copy per variant rule
const mk = (o = {}) => ({
  Slime: { setSize: (e, s) => { const k = o.slime || 0.255; e.width = F(2.04 * F(k * s)); e.height = F(2.04 * F(k * s)); } },
  Phantom: { applySize: (e) => { const f = F(F(0.9 + F(0.2 * e.phantomSize)) / 0.9); e.width = o.phantomNoScale ? 0.9 : F(0.9 * f); e.height = F(0.5 * f); } },
  Fish: { setPuffState: (e, s) => { const k = o.puff ? [0.5, 0.5, 1] [s] : [0.5, 0.7, 1][s]; e.width = F(0.7 * F(k)); e.height = F(0.7 * F(k)); } },
  ArmorStand: { refresh: (e) => { const s = e.marker && !o.markerFull ? 0 : e.small && !o.smallFull ? 0.5 : 1; e.width = F(0.5 * s); e.height = F(1.975 * s); } },
  Shulker: { boundingBox: (e) => { const t = (o.shulker || ((f, p, x, y, z) => null))(e); return t; } },
});
import { shulkerWant } from './mobproofhitboxvariants.mjs';
const good = (e) => shulkerWant(e.shulkerFace, Math.round(e.shulkerOpen * 100), e.x, e.y, e.z);
let bad = 0, caught = 0;
const base = proveVariants(mk({ shulker: good }), jar); if (Object.values(base).some((r) => r.failed.length || !r.checked)) { bad++; console.log('baseline wrong ' + JSON.stringify(base)); }
const brk = (n, o, which) => { const r = proveVariants(mk(o), jar); if (r[which].failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
brk('slime scale', { slime: 0.25, shulker: good }, 'slime'); brk('magma scale', { slime: 0.26, shulker: good }, 'magma_cube');
brk('phantom size ignored', { phantomNoScale: true, shulker: good }, 'phantom');
brk('puff semi = 0.5', { puff: true, shulker: good }, 'pufferfish');
brk('small stand full size', { smallFull: true, shulker: good }, 'armor_stand'); brk('marker stand full size', { markerFull: true, shulker: good }, 'armor_stand');
brk('shulker lid ignored', { shulker: (e) => shulkerWant(e.shulkerFace, 0, e.x, e.y, e.z) }, 'shulker');
brk('shulker opens toward the attached face', { shulker: (e) => shulkerWant(e.shulkerFace ^ 1, Math.round(e.shulkerOpen * 100), e.x, e.y, e.z) }, 'shulker');
brk('shulker no box', { shulker: () => null }, 'shulker');
// the formula itself: closed lid = unit cube; peek 100 opening up = 2 tall
{ const c = shulkerWant(0, 0, 0.5, 0, 0.5), o = shulkerWant(0, 100, 0.5, 0, 0.5); if (c.join() === '0,0,0,1,1,1' && Math.abs(o[4] - 2) < 1e-6) caught++; else { bad++; console.log('NOT CAUGHT shulkerWant formula ' + c + ' | ' + o); } }
// real-server comparison: a golden built from the TRUE boxes (probes of the decomp box) must pass a faithful engine and fail each broken one
{
  const { probes, origin, MOVE } = await import('./referee/hitboxscen.mjs');
  const truth = { a_size_2: ['slime', [F(2.04 * F(0.51)), F(2.04 * F(0.51))]], b_puff: ['pufferfish', [0.35, 0.35]], c_small: ['armor_stand', [0.25, 0.9875]] };
  const cases = {}; Object.entries(truth).forEach(([k, [mob, box]], i) => { const o = origin(i), mk2 = (mv) => { const c = { x: o.x + 0.5 + mv.x, y: o.y + mv.y, z: o.z + 0.5 + mv.z }; return probes(c.x, c.y, c.z, box[0], box[1]).map((p) => [0, 1, 2].every((a) => { const lo = [c.x - box[0] / 2, c.y, c.z - box[0] / 2][a], hi = [c.x + box[0] / 2, c.y + box[1], c.z + box[0] / 2][a]; return hi > p.at[a] && lo < p.at[a] + 1; })); }; cases[k] = { mob, nbt: '', box, spawn: mk2({ x: 0, y: 0, z: 0 }), moved: mk2(MOVE) }; });
  const run = (f) => { const out = { slime: { checked: 0, failed: [], notCovered: [] }, pufferfish: { checked: 0, failed: [], notCovered: [] }, armor_stand: { checked: 0, failed: [], notCovered: [] } }; proveVariantsServer((m) => f(m, truth), { cases }, out); return Object.values(out).reduce((n, r) => n + r.failed.length, 0); };
  const faithful = (m) => Object.values(truth).find((t) => t[0] === m)[1];
  if (run(faithful) === 0) caught++; else { bad++; console.log('server compare: faithful engine failed'); }
  const sc = (k) => (m) => faithful(m).map((v) => F(v * k));
  for (const [n, f] of [['too big', sc(1.2)], ['too small', sc(0.8)], ['baby-halved', sc(0.5)], ['no box', () => null], ['wrong height', (m) => [faithful(m)[0], faithful(m)[1] * 1.5]]]) { if (run(f) > 0) caught++; else { bad++; console.log('NOT CAUGHT server compare ' + n); } }
}
// #13683 shulker real-server compare: golden verdicts from the decomp box; the engine box must reproduce them, a lid-ignoring or wrong-side engine must not
{
  const { probesBox, origin } = await import('./referee/hitboxscen.mjs');
  const o = origin(0), mvs = { x: 3, y: 0, z: -3 }, sh = [1, 50];
  const v = (c, f, p) => { const w = shulkerWant(f, p, c.x, c.y, c.z); return probesBox(w.slice(0, 3), w.slice(3)).map((q) => [0, 1, 2].every((a) => w[a + 3] > q.at[a] && w[a] < q.at[a] + 1)); };
  const c0 = { x: o.x + 0.5, y: o.y, z: o.z + 0.5 }, c1 = { x: c0.x + 3, y: c0.y, z: c0.z - 3 };
  const golden = { cases: { s: { mob: 'shulker', nbt: 'AttachFace:1b,Peek:50b', box: null, shulker: sh, move: mvs, spawn: v(c0, ...sh), moved: v(c1, ...sh) } } };
  const run = (f) => { const out = { shulker: { checked: 0, failed: [], notCovered: [] } }; proveVariantsServer(f, golden, out); return out.shulker.failed.length; };
  if (run((m, n, c) => shulkerWant(1, 50, c.x, c.y, c.z)) === 0) caught++; else { bad++; console.log('shulker server compare: faithful engine failed'); }
  for (const [n, f] of [['lid ignored', (m, nb, c) => shulkerWant(1, 0, c.x, c.y, c.z)], ['opens wrong way', (m, nb, c) => shulkerWant(0, 50, c.x, c.y, c.z)], ['no box', () => null]]) { if (run(f) > 0) caught++; else { bad++; console.log('NOT CAUGHT shulker server compare ' + n); } }
}
console.log(bad ? `mobproofhitboxvariantscheck FAILED: ${bad} not caught` : `mobproofhitboxvariantscheck ok: ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
