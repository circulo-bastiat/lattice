// #9186: breaks the mobproof hitbox producer's own data and requires each break to be caught.
import { prove } from './mobproofhitbox.mjs';
const E = { dimensions: (n) => ({ width: 0.6, height: 1.95 }), boxAt: (n, x, y, z) => [x - 0.3, y, z - 0.3, x + 0.3, y + 1.95, z + 0.3] };
const jar = { zombie: [0.6, 1.95] };
let bad = 0, caught = 0;
const ok = prove(['zombie'], jar, E).zombie; if (ok.failed.length || ok.pass !== false) { bad++; console.log('baseline wrong ' + JSON.stringify(ok)); }
const brk = (n, j, e) => { if (prove(['zombie'], j, e).zombie.failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
brk('width', { zombie: [0.7, 1.95] }, E); brk('height', { zombie: [0.6, 1.8] }, E);
brk('no jar row', {}, E); brk('no engine dims', jar, { dimensions: () => null, boxAt: () => null });
brk('box off by feet', jar, { dimensions: E.dimensions, boxAt: (n, x, y, z) => [x - 0.3, y - 0.975, z - 0.3, x + 0.3, y + 0.975, z + 0.3] });
// #9196: eye height / baby scale / pose boxes
const X = { zombie: { living: true, eye: 1.74, eyeBaby: 0.93, scale: 0.5, sleep: [0.2, 0.2], swim: [0.6, 1.95], crouch: [0.6, 1.95], sit: [0.6, 1.95], longJump: null, eyeSleep: 0.2 } };
const eng = { ...E, eyeHeight: (n, baby) => (baby ? 0.93 : 1.74), babyScale: () => 0.5 };
const okx = prove(['zombie'], jar, eng, X).zombie; if (okx.failed.length) { bad++; console.log('extras baseline wrong ' + JSON.stringify(okx)); }
const brx = (n, patch, e = eng) => { if (prove(['zombie'], jar, e, { zombie: { ...X.zombie, ...patch } }).zombie.failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
brx('eye', { eye: 1.62 }); brx('baby eye', { eyeBaby: 0.8 }); brx('baby scale', { scale: 0.3 }); brx('sleep box', { sleep: [0.6, 0.6] });
brx('swim box', { swim: [0.6, 0.6] }); brx('crouch box', { crouch: [0.6, 1.5] }); brx('sit box', { sit: [0.6, 1.5] }); brx('sleep eye', { eyeSleep: 1 });
brx('engine eye', {}, { ...eng, eyeHeight: () => 1.5 }); brx('engine baby scale', {}, { ...eng, babyScale: () => 1 });
if (prove(['zombie'], jar, eng, {}).zombie.failed.length) caught++; else { bad++; console.log('NOT CAUGHT no extras row'); }
// #9197: real-server AABB probe walk
import { probes, origin, MOVE } from './referee/hitboxscen.mjs';
const ox = origin(0), at = (mv) => ({ x: ox.x + 0.5 + mv.x, y: ox.y + mv.y, z: ox.z + 0.5 + mv.z });
const inside = (e, c) => probes(c.x, c.y, c.z, 0.6, 1.95).map((p) => [0, 1, 2].every((a) => e[a + 3] > p.at[a] && e[a] < p.at[a] + 1));
const boxFor = (dx) => (n, x, y, z) => [x - 0.3 + dx, y, z - 0.3, x + 0.3 + dx, y + 1.95, z + 0.3];
const sv = { spawn: inside(boxFor(0)('z', at({x:0,y:0,z:0}).x, at({x:0,y:0,z:0}).y, at({x:0,y:0,z:0}).z), at({x:0,y:0,z:0})), moved: null };
const m1 = at(MOVE); sv.moved = inside(boxFor(0)('z', m1.x, m1.y, m1.z), m1);
const okS = prove(['zombie'], jar, E, undefined, { zombie: sv }).zombie; if (okS.failed.length) { bad++; console.log('server baseline wrong ' + JSON.stringify(okS)); }
{ const nc = okS.notCovered.join('|'), nn = prove(['zombie'], jar, E).zombie.notCovered.join('|'); if (/Probe walk/.test(nc) || !/Probe walk/.test(nn) || !/pose boxes/.test(nc)) { bad++; console.log('notCovered wrong: server-proven ' + nc + ' / no server ' + nn); } }   // #12326: a mob proven against the real server must stop listing the Probe walk (and keep pose boxes)
const brs = (n, e, s) => { if (prove(['zombie'], jar, e, undefined, { zombie: s }).zombie.failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
brs('engine box shifted', { ...E, boxAt: boxFor(0.05) }, sv); brs('engine box wide', { ...E, boxAt: (n, x, y, z) => [x - 0.4, y, z - 0.4, x + 0.4, y + 1.95, z + 0.4] }, sv);
brs('server moved differs', E, { ...sv, moved: sv.moved.map((v, i) => (i === 0 ? !v : v)) }); brs('no server row', E, undefined);
// #12326: baby pose vs the real server
import { proveBaby } from './mobproofhitbox.mjs';
const bbox = (w, h, c) => probes(c.x, c.y, c.z, 0.3, 0.975).map((p) => { const b = [c.x - w / 2, c.y, c.z - w / 2, c.x + w / 2, c.y + h, c.z + w / 2]; return [0, 1, 2].every((a) => b[a + 3] > p.at[a] && b[a] < p.at[a] + 1); });
const bsv = { zombie: { spawn: bbox(0.3, 0.975, at({ x: 0, y: 0, z: 0 })), moved: bbox(0.3, 0.975, at(MOVE)) } };
const bE = { ...E, babyScaleOf: () => 0.5 };
const runB = (e, b) => { const o = { zombie: { checked: 0, failed: [] } }; const d = proveBaby(['zombie'], e, b, o); return { o: o.zombie, d }; };
{ const r = runB(bE, bsv); if (r.o.failed.length || r.d.length !== 1) { bad++; console.log('baby baseline wrong ' + JSON.stringify(r)); } }
const brb = (n, e, b) => { if (runB(e, b).o.failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
brb('baby scale 1', { ...E, babyScaleOf: () => 1 }, bsv); brb('baby scale 0.3', { ...E, babyScaleOf: () => 0.3 }, bsv);
brb('baby moved differs', bE, { zombie: { ...bsv.zombie, moved: bsv.zombie.moved.map((v, i) => (i === 3 ? !v : v)) } });
brb('server adult box', bE, { zombie: { spawn: bbox(0.6, 1.95, at({ x: 0, y: 0, z: 0 })), moved: bsv.zombie.moved } }); brb('no engine scale', E, bsv);

// #12326: sleeping pose vs the real server
import { proveSleepPose } from './mobproofhitbox.mjs';
const SD = { width: 0.2, height: 0.2 }, BO = { x: 0.5, y: 0.5625, z: 0.5 }, HEAD = { x: 8, y: -60, z: 105 };
const sp = { x: 8.5, y: -59.4375, z: 105.5 }, sbox = probes(sp.x, sp.y, sp.z, 0.2, 0.2).map((q) => { const b = [sp.x - 0.1, sp.y, sp.z - 0.1, sp.x + 0.1, sp.y + 0.2, sp.z + 0.1]; return [0, 1, 2].every((a) => b[a + 3] > q.at[a] && b[a] < q.at[a] + 1); });
const SC = { pos: sp, sleepBox: sbox };
if (proveSleepPose(SD, BO, HEAD, SC).length) { bad++; console.log('sleep baseline wrong ' + proveSleepPose(SD, BO, HEAD, SC)); }
const brp = (n, a, b, h, c) => { if (proveSleepPose(a, b, h, c).length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
brp('standing box while asleep', { width: 0.6, height: 1.95 }, BO, HEAD, SC); brp('wrong bed offset', SD, { ...BO, y: 0.6875 }, HEAD, SC);
brp('wrong bed cell', SD, BO, { ...HEAD, z: 104 }, SC); brp('no server row', SD, BO, HEAD, undefined); brp('no engine box', undefined, BO, HEAD, SC);
brp('server box differs', SD, BO, HEAD, { ...SC, sleepBox: sbox.map((v, i) => (i === 2 ? !v : v)) });
// #12380: goat long-jump pose vs the real server (golden values from runhitboxpose.mjs on the real 1.18.2 server)
import { proveLongJumpPose } from './mobproofhitbox.mjs';
const LJ = { jumpBox: '101010101010'.split('').map((c) => c === '1'), standBox: '000000101010'.split('').map((c) => c === '1') }, LD = () => ({ width: 0.9 * 0.7, height: 1.3 * 0.7 });
if (proveLongJumpPose(LD, LJ).length) { bad++; console.log('long-jump baseline wrong ' + proveLongJumpPose(LD, LJ)); }
const blj = (n, d, c) => { if (proveLongJumpPose(d, c).length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
blj('standing box in the pose', () => ({ width: 0.9, height: 1.3 }), LJ); blj('wrong height', () => ({ width: 0.63, height: 0.8 }), LJ); blj('no server row', LD, undefined); blj('no engine box', undefined, LJ);
blj('server cannot tell pose', LD, { jumpBox: LJ.jumpBox, standBox: LJ.jumpBox });
// #12832: F3+B render per mob + pass rule
import { proveRender, passOf, NOT_COVERED } from './mobproofhitbox.mjs';
import { readFileSync } from 'node:fs';
const HB = new Function('MCL', readFileSync(new URL('../src/07zzu_hitbox.js', import.meta.url), 'utf8') + '; return MCL.Hitbox;')({});
const cz = { x: 10.5, y: 70.25, z: -3.75 }, bz = E.boxAt('zombie', cz.x, cz.y, cz.z);
const rr = (n, H, b, eye, living) => { if (proveRender(H, 'zombie', b, cz, eye, living).length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
if (proveRender(HB, 'zombie', bz, cz, 1.74, true).length || proveRender(HB, 'boat', bz, cz, 0.5, false).length) { bad++; console.log('render baseline wrong'); }
rr('render: box differs', { lines: (e) => HB.lines({ ...e, box: e.box.map((v, i) => (i === 3 ? v + 0.1 : v)) }) }, bz, 1.74, true);
rr('render: eye slab on non-living', { lines: (e) => HB.lines({ ...e, living: true }) }, bz, 1.74, false);
rr('render: no eye slab', { lines: (e) => HB.lines({ ...e, living: false }) }, bz, 1.74, true);
rr('render: wrong colour', { lines: (e) => HB.lines(e).map((v) => ({ ...v, c: [1, 1, 0, 1] })) }, bz, 1.74, true);
// pass only when the sole gap is the ruled-out player pose
const only = NOT_COVERED.filter((x) => /^player swim/.test(x));
if (!passOf({ failed: [], notCovered: only })) { bad++; console.log('pass should be true with only the ruled-out gap'); }
const bp = (n, r) => { if (!passOf(r)) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
bp('failure ignored', { failed: ['x'], notCovered: only });
for (const g of NOT_COVERED.filter((x) => !/^player swim/.test(x))) bp('gap ignored: ' + g.slice(0, 20), { failed: [], notCovered: [...only, g] });
bp('unknown gap ignored', { failed: [], notCovered: ['something else'] });
// #13077: player rows rule the Probe walk out; a non-player must not get that ruling; llama_decor rides the llama probe
{ const P = prove(['player'], { player: [0.6, 1.8] }, { dimensions: () => ({ width: 0.6, height: 1.8 }), boxAt: (n, x, y, z) => [x - 0.3, y, z - 0.3, x + 0.3, y + 1.8, z + 0.3] }).player;
  if (!/player real-server AABB ruled out/.test(P.notCovered.join('|'))) { bad++; console.log('NOT CAUGHT player ruling absent'); } else caught++;
  if (passOf({ failed: [], notCovered: [...only, 'real-server AABB (Probe walk)'] })) { bad++; console.log('NOT CAUGHT zombie Probe walk accepted'); } else caught++; }
{ const Z = prove(['llama', 'llama_decor'], { llama: [0.9, 1.87] }, { dimensions: () => ({ width: 0.9, height: 1.87 }), boxAt: (n, x, y, z) => [x - 0.45, y, z - 0.45, x + 0.45, y + 1.87, z + 0.45] }, undefined, { llama: { spawn: [], moved: [] } }).llama_decor;
  if (/Probe walk/.test(Z.notCovered.join('|'))) { bad++; console.log('NOT CAUGHT llama_decor not via llama'); } else caught++; }
console.log(bad ? 'FAIL' : `mobproofhitboxcheck ok: ${caught} breaks caught`); process.exit(bad ? 1 : 0);
