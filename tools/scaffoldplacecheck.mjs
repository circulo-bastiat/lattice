#!/usr/bin/env node
// scaffoldplacecheck.mjs — #13280 ITEM-1. ScaffoldingItem.getPlacementContext (P.scaffoldingContext in 14_player.js):
// clicking scaffolding with scaffolding walks up the column / out sideways to the first replaceable cell,
// refuses at the 7-block horizontal limit and the world top (build.tooHigh), sneaking places by the clicked face.
// Anti-vacuity: each rule is broken in a copy of the source and must be caught.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const P0 = readFileSync(ROOT + 'src/14_player.js', 'utf8');

function grab(text) {
  const i = text.indexOf('P.scaffoldingContext = function');
  return text.slice(i, text.indexOf('\n  };', i) + 5);
}
function run(text) {
  const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
  const SC = 5, AIR = 0, STONE = 1, cells = new Map(); let bar = null;
  const key = (x, y, z) => x + ',' + y + ',' + z;
  const NS = {
    World: { getBlock: (x, y, z) => cells.get(key(x, y, z)) || AIR },
    States: { block: [0, 1, 0, 0, 0, 5], canBeReplacedBy: (st) => st === AIR },
    Reg: { id: { scaffolding: SC } },
    Behave: { scaffoldDist: (x, y, z) => (cells.get(key(x, y - 1, z)) === STONE ? 0 : 7) },
    Hud: { setActionBar: (m) => { bar = m; } }, Text: null,
  };
  const CFG = { WORLD_MIN_Y: -64, WORLD_MAX_Y: 256, FACE_DX: [1, -1, 0, 0, 0, 0], FACE_DY: [0, 0, 1, -1, 0, 0], FACE_DZ: [0, 0, 0, 0, 1, -1] };
  const P = { thy: 0.5 };
  new Function('NS', 'P', 'CFG', grab(text))(NS, P, CFG);
  const go = (x, y, z, c) => P.scaffoldingContext(x, y, z, SC, Object.assign({ face: 2, sneak: false, inside: false, yaw: 0 }, c));
  const eq = (r, x, y, z, m) => ok(r && r.x === x && r.y === y && r.z === z, m + ' got ' + JSON.stringify(r));
  cells.set(key(0, 9, 0), STONE);
  for (let y = 10; y < 13; y++) cells.set(key(0, y, 0), SC);
  eq(go(0, 12, 0, { face: 0 }), 0, 13, 0, 'side click walks up the column');
  eq(go(0, 10, 0, { face: 4 }), 0, 13, 0, 'side click low in the column reaches the top');
  eq(go(0, 12, 0, { face: 2, yaw: 0 }), 0, 12, -1, 'top click, looking -Z, goes out -Z');
  eq(go(0, 12, 0, { face: 2, yaw: Math.PI / 2 }), 1, 12, 0, 'top click, looking +X, goes out +X');
  eq(go(0, 12, 0, { face: 2, yaw: Math.PI }), 0, 12, 1, 'top click, looking +Z, goes out +Z');
  eq(go(0, 12, 0, { face: 2, yaw: -Math.PI / 2 }), -1, 12, 0, 'top click, looking -X, goes out -X');
  eq(go(0, 12, 0, { face: 0, sneak: true }), 1, 12, 0, 'sneak places on the clicked side');
  eq(go(0, 12, 0, { face: 0, sneak: true, inside: true }), -1, 12, 0, 'sneak inside the block uses the opposite side');
  cells.set(key(5, 19, 5), STONE);
  eq(go(5, 20, 5), 5, 20, 5, 'supported cell is placed as is');
  ok(go(30, 80, 30) === null, 'distance-7 cell (unsupported) is refused');
  for (let x = 1; x <= 7; x++) cells.set(key(x, 12, 0), SC);   // overhang of 7
  ok(go(0, 12, 0, { face: 2, yaw: Math.PI / 2 }) === null, 'seven sideways scaffoldings: refused at the horizontal limit');
  cells.delete(key(7, 12, 0));
  eq(go(0, 12, 0, { face: 2, yaw: Math.PI / 2 }), 7, 12, 0, 'six sideways: the seventh cell is found');
  for (let y = 13; y < 256; y++) cells.set(key(0, y, 0), SC);
  bar = null;
  ok(go(0, 12, 0, { face: 0 }) === null, 'column to the world top: refused');
  ok(bar !== null, 'build.tooHigh action bar is sent');
  cells.set(key(0, 255, 0), AIR); cells.delete(key(0, 255, 0));
  eq(go(0, 12, 0, { face: 0 }), 0, 255, 0, 'one below the top is still allowed');
  return fails;
}

const base = run(P0);
if (base.length) { console.log(' scaffoldplacecheck FAIL\n  ' + base.join('\n  ')); process.exit(1); }
const breaks = [
  ['top click not redirected to facing', P0.replace("else if (c.face === 2) {", "else if (c.face === 99) {")],
  ['sneak ignored', P0.replace("if (c.sneak) f = ", "if (false) f = ")],
  ['horizontal limit gone', P0.replace("if (f !== 2 && f !== 3) n++;", "")],
  ['no tooHigh message', P0.replace("if (py >= CFG.WORLD_MAX_Y && NS.Hud", "if (false && NS.Hud")],
  ['distance 7 not refused', P0.replace("B.scaffoldDist(x, y, z) === 7 ? null :", "")],
  ['no walk up (no skip over scaffolding)', P0.replace("      px += dx; py += dy; pz += dz;\n", "      break;\n")],
];
let caught = 0;
for (const [m, t] of breaks) {
  if (t === P0) { console.log(' scaffoldplacecheck: break did not apply: ' + m); process.exit(1); }
  if (run(t).length) caught++; else console.log(' NOT caught: ' + m);
}
if (caught !== breaks.length) process.exit(1);
console.log(' scaffoldplacecheck OK — ' + caught + ' breaks caught');
