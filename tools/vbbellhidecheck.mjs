// vbbellhidecheck.mjs — #13622: ForgetBellRingTask uses BlockPos.isWithinDistance(Vec3i) (integer, strict <);
// HideInHomeTask uses isWithinDistance(Position) (centre +0.5 on y too, strict <).
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['07zv7_vbbell.js', '07zv8_vbhidehome.js'], dom: false });
const B = M.VBBell, H = M.VBHideHome;
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
// ForgetBellRing: hp(0,64,0); entity block (3,64,0) -> d²=9, NOT < 9
brk(!B.blockWithin({ x: 0, y: 64, z: 0 }, { x: 3.1, y: 64, z: 0.2 }, 3), 'dist exactly 3 is not within');
brk(B.blockWithin({ x: 0, y: 64, z: 0 }, { x: 2.9, y: 64.9, z: 0.5 }, 3), 'dist 2 within');
brk(B.blockWithin({ x: 0, y: 64, z: 0 }, { x: -0.2, y: 64, z: 2.99 }, 3), 'floor(-0.2) = -1 -> d²=1+4=5 within');
// HideInHome: home(0,64,0) centre (0.5,64.5,0.5); entity at (0.5,65.5,0.5) -> d=1.0, strict: not within 1
brk(!H._within({ x: 0.5, y: 65.5, z: 0.5 }, { x: 0, y: 64, z: 0 }, 1), 'centre distance exactly 1 is not within');
brk(H._within({ x: 0.5, y: 64, z: 0.5 }, { x: 0, y: 64, z: 0 }, 1), 'feet at y=64 is 0.5 below centre: within');
console.log(` assertions passed .. ${pass}`); console.log(` failures ........... ${fails.length}`);
console.log(fails.length ? 'FAIL vbbellhidecheck\n' + fails.join('\n') : `PASS vbbellhidecheck\n${pass} ok, ${breaks} anti-vacuity breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
