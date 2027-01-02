#!/usr/bin/env node
// maprender14612check.mjs — #14612: the map quad in an item frame and in the first-person hand (14kl_maprender over
// 14k_hand3d). Geometry expectations come from ItemFrameEntityRenderer / HeldItemRenderer. Breaks its own source.
import { readFileSync } from 'node:fs';
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
let asserts = 0;
function run(edit) {
  const NS = { CFG: {} };
  for (const f of ['14k_hand3d.js', '14kl_maprender.js']) {
    let s = src(f);
    if (edit && f === edit[0]) { if (!s.includes(edit[1])) throw new Error('edit target missing: ' + edit[1]); s = s.replace(edit[1], edit[2]); }
    new Function('MCL', s)(NS);
  }
  const fails = [], ok = (c, m) => { asserts++; if (!c) fails.push(m); }, near = (a, b) => Math.abs(a - b) < 0.02;
  const H3 = NS.Hand3D, MR = NS.MapRender;
  NS.EntityRender = { FRAME_DX: [0, -1, 0, 1], FRAME_DZ: [1, 0, -1, 0] };
  NS.Items = { of: () => 7 };
  NS.MapState = { maps: { 3: { colors: new Uint8Array(16384) } }, of: () => ({ id: 3, state: NS.MapState.maps[3] }) };
  MR.image = () => ({ key: 'h3', ver: 1, cv: {} });
  // a frame facing south on the wall at z=0, in the block (0,0,0): the picture covers that block face
  const e = { x: 0.5, y: 0.5, z: 0.03125, facing: 0, rotation: 0, item: { t: { map: 3 } } };
  const corner = (q, k) => Array.from(q.verts.slice(k * 10, k * 10 + 5));
  const q = MR.quad(MR.framePose(e, 0, 0, 0), 0, 128, -0.01, 1, null);
  const tl = corner(q, 5), br = corner(q, 1);   // uv (0,0) and (1,1)
  ok(tl[3] === 0 && tl[4] === 0 && near(tl[0], 0) && near(tl[1], 1), 'map top-left at the west top corner, got ' + tl);
  ok(br[3] === 1 && br[4] === 1 && near(br[0], 1) && near(br[1], 0), 'map bottom-right at the east bottom corner, got ' + br);
  ok(tl[2] > 0.06 && tl[2] < 0.08, 'picture just in front of the frame, not inside the wall: z ' + tl[2]);
  const r1 = MR.quad(MR.framePose({ ...e, rotation: 1 }, 0, 0, 0), 0, 128, 0, 1, null);
  const r5 = MR.quad(MR.framePose({ ...e, rotation: 5 }, 0, 0, 0), 0, 128, 0, 1, null);
  ok(near(corner(r1, 5)[0], 1) && near(corner(r1, 5)[1], 1), 'rotation 1 turns a map a quarter clockwise, got ' + corner(r1, 5));
  ok(r1.verts.every((v, i) => near(v, r5.verts[i])), 'rotation is taken mod 4');
  ok(MR.frameState(e) === NS.MapState.maps[3] && MR.frameState({ item: { t: { map: 9 } } }) === null && MR.frameState({ item: { i: 7 } }) === null, 'frameState only for a stored map');
  // getMapAngle: flat in the hands looking ahead, raised to the face looking down
  ok(near(MR.mapAngle(0), 1) && near(MR.mapAngle(90), 0), 'mapAngle 0 -> 1, 90 -> 0');
  // the hand: two arms under a two-handed map, one beside a one-handed map
  H3.bobHurt = H3.bobView = () => {}; H3.swayYaw = () => 0; H3.viewXRot = () => 60;
  H3.buildArm = (m, light, left) => ({ verts: new Float32Array(10).fill(left ? -1 : 1), floats: 10, quads: 1 });
  NS.Hand = { swingArm: -1, mainHandHeight: 1, oMainHandHeight: 1, offHandHeight: 1, oOffHandHeight: 1, offHandItem: -1, swingProgress: () => 0 };
  NS.Settings = {};
  const P = { x: 0, z: 0, xBob: 60, xBobO: 60 }, stack = { i: 7, t: { map: 3 } };
  const two = MR.hand(P, 1, 0, stack, 1);
  ok(two.arm.floats === 20 && two.arm.verts[0] === 1 && two.arm.verts[10] === -1, 'both arms under a two-handed map');
  ok(two.maps.length === 1 && two.maps[0].floats === 60 && two.maps[0].texKey === 'h3', 'one textured quad');
  const xs = (h) => [0, 1, 2, 3, 4, 5].map((k) => h.maps[0].verts[k * 10]);
  const ys = (h) => [0, 1, 2, 3, 4, 5].map((k) => h.maps[0].verts[k * 10 + 1]);
  ok(near(Math.min(...xs(two)) + Math.max(...xs(two)), 0), 'two-handed map is centred');
  const v = two.maps[0].verts;
  ok(v[50] < v[10] && v[51] > v[11], 'held map reads upright: uv (0,0) is top left');
  ok(near(Math.max(...ys(two)), 0.04 + 71 / 128 * 0.76), 'two-handed map size and height: ' + Math.max(...ys(two)));
  NS.Hand.offHandItem = 2;
  const one = MR.hand(P, 1, 0, stack, 1);
  ok(one.arm.floats === 10 && one.arm.verts[0] === 1 && Math.min(...xs(one)) > -0.05, 'off hand occupied: one-handed on the right');
  const off = MR.hand(P, 1, 1, stack, 1);
  ok(off.arm.floats === 10 && off.arm.verts[0] === -1 && Math.max(...xs(off)) < 0.05, 'off-hand map on the left with the left arm');
  return fails;
}

const fails = run();
for (const f of fails) console.log('FAIL  ' + f);
let breaks = 0;
const BREAKS = [
  ['14kl_maprender.js', 'M.rotZ(m, (e.rotation | 0) % 4 * 90 + 180);', 'M.rotZ(m, (e.rotation | 0) * 45 + 180);'],
  ['14kl_maprender.js', 'M.translate(m, 0, 0, e.invisible ? 0.5 : 0.4375);', 'M.translate(m, 0, 0, -0.4375);'],
  ['14kl_maprender.js', 'M.rotY(m, 180); M.rotZ(m, 180);', 'M.rotY(m, 180);'],
  ['14kl_maprender.js', '!hand && !(offIdx >= 0)', '!hand'],
  ['14kl_maprender.js', 'MR.twoArm(arms, -1), -1', 'MR.twoArm(arms, -1), 1'],
  ['14kl_maprender.js', '(hand ? -1 : 1)', '1'],
  ['14kl_maprender.js', '1 - pitch / 45 + 0.1', 'pitch / 45'],
];
for (const b of BREAKS) {
  let f;
  try { f = run(b); } catch (x) { f = [String(x)]; }
  if (f.length) breaks++; else { fails.push('break'); console.log('FAIL  break not caught: ' + b[2]); }
}
console.log(`maprender14612check: ${fails.length ? 'FAIL' : 'ok'}\n assertions passed .. ${asserts}\n failures ........... ${fails.length}\n breaks caught ...... ${breaks}\n ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
