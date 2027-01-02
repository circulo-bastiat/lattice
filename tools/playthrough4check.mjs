#!/usr/bin/env node
// playthrough4check.mjs — #14141 PLAYTHROUGH-4 (part of #14137): stage 4, SURVIVAL, driven in the built dist/mclite.html through REAL input events
// (CDP keys + mouse: movement, right button to place a bed / obsidian / use flint and steel, left button to mine, Escape + a click on
// "Save and Quit to Title", then Singleplayer > the world > Play Selected World).
//   node tools/suite.mjs --only playthrough4check
//
// WHAT THE CHECK HANDS THE PLAYER (put in the inventory slots by a probe before any input; nothing else is touched):
//   iron_pickaxe x1, flint_and_steel x1, obsidian x14, iron_sword x1, cooked_beef x16, red_bed x1, cobblestone x12 (scaffold towers for the frame).
//   Scene setup (not input): difficulty Peaceful, so a slow headless build is not ended by mobs. LOOK is P.yaw/P.pitch (pointer-lock deltas cannot be synthesised).
// The run: place a bed and use it (spawn point), build + light a portal and enter the Nether, mine netherrack there; snapshot (inventory, dimension,
// position, advancements, spawn point, both portal blocks); Escape > Save and Quit to Title (the page reloads); Singleplayer > Play; the snapshot must be
// unchanged; then continue: walk back into the portal and arrive at the SAME overworld portal (the link), and mine again.
// The run fails on any page error or "[tick error]". Anti-vacuity (D-30): the comparison is run on snapshots that must NOT match.

import { open, sleep, startWorld } from './cdp.mjs';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILE = process.argv[2] ? (process.argv[2].startsWith('/') ? process.argv[2] : ROOT + process.argv[2]) : ROOT + 'dist/mclite.html';
if (!existsSync(FILE)) { console.error('playthrough2check: no such file ' + FILE); process.exit(1); }
const SEED = '3';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else fails.push(m + (d !== undefined ? ' (' + JSON.stringify(d) + ')' : '')); return c; };
const brk = (c, m) => { breaks++; if (c) { pass++; console.log('  ✓ break caught: ' + m); } else fails.push('break NOT caught: ' + m); };
const T0 = Date.now();
const log = (m) => console.log('[' + Math.round((Date.now() - T0) / 1000) + 's] ' + m);
/** Two snapshots are the same save when every field the player can see is equal. */
const sameSave = (a, b) => !!a && !!b && a.dim === b.dim && a.mode === b.mode && Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]) < 1.5
  && JSON.stringify(a.inv) === JSON.stringify(b.inv) && a.done.every((d) => b.done.indexOf(d) >= 0) && JSON.stringify(a.spawn) === JSON.stringify(b.spawn) && a.portals === b.portals && a.slot === b.slot;
// the player's feet are inside the portal opening of the frame whose lower west corner is (x0,y0,z0)
function inPortal(p, x0, y0, z0) { return p[0] > x0 + 1 && p[0] < x0 + 3 && p[2] > z0 && p[2] < z0 + 1 && p[1] >= y0 + 0.9 && p[1] < y0 + 4; }
brk(!inPortal([-0.48, 76, -0.34], -2, 76, -2), 'a player stopped short of the portal is not in it');
brk(!inPortal([-0.5, 76, -1.5], -2, 76, -2), 'a player below the portal opening is not in it');
const SN = { dim: 'the_nether', mode: 0, pos: [1, 70, 1], inv: { netherrack: 2 }, done: ['a'], spawn: [1, 2, 3], portals: 'x', slot: 0 };
brk(sameSave(SN, SN) && !sameSave(SN, { ...SN, dim: 'overworld' }), 'a different dimension is not the same save');
brk(!sameSave(SN, { ...SN, pos: [30, 70, 1] }), 'a moved player is not the same save');
brk(!sameSave(SN, { ...SN, inv: { netherrack: 1 } }), 'a different inventory is not the same save');
brk(!sameSave(SN, { ...SN, done: [] }), 'lost advancements are not the same save');
brk(!sameSave(SN, { ...SN, spawn: null }), 'a lost spawn point is not the same save');
brk(!sameSave(SN, { ...SN, portals: 'y' }), 'a changed portal is not the same save');
console.log('playthrough4check: ' + breaks + ' breaks caught');
const page = await open(FILE, { port: 9464, width: 960, height: 540 });
if (!page) { console.log('playthrough4check: no Chromium (skipped)'); process.exit(0); }
const send = page.send;
const ev = (src) => page.evaluate(new Function('return (' + src + ')'));
const evs = (body) => page.evaluate(new Function(body));
async function finish() {
  const probs = (page.problems || []).filter((p) => !/favicon/.test(p));
  ok(probs.length === 0, 'no page error / [tick error]', probs.slice(0, 5));
  await page.close();
  if (fails.length) { console.log('FAIL playthrough4check'); fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
  console.log('playthrough4check: ' + pass + ' ok, ' + breaks + ' breaks caught');
  process.exit(0);
}

// ---------------------------------------------------------------- input primitives (real events)
const CODES = { w: ['w', 'KeyW', 87], e: ['e', 'KeyE', 69], Space: [' ', 'Space', 32], Shift: ['Shift', 'ShiftLeft', 16], Ctrl: ['Control', 'ControlLeft', 17], Escape: ['Escape', 'Escape', 27] };
for (let i = 1; i <= 9; i++) CODES[String(i)] = [String(i), 'Digit' + i, 48 + i];
const kd = (k) => send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: CODES[k][0], code: CODES[k][1], windowsVirtualKeyCode: CODES[k][2] });
const ku = (k) => send('Input.dispatchKeyEvent', { type: 'keyUp', key: CODES[k][0], code: CODES[k][1], windowsVirtualKeyCode: CODES[k][2] });
const tap = async (k) => { await kd(k); await sleep(60); await ku(k); await sleep(120); };
const mdown = (b, x, y) => send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(x || 480), y: Math.round(y || 270), button: b, buttons: b === 'left' ? 1 : 2, clickCount: 1 });
const mup = (b, x, y) => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(x || 480), y: Math.round(y || 270), button: b, buttons: 0, clickCount: 1 });
const mmove = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x), y: Math.round(y), button: 'none', buttons: 0 });
const click = async (b, x, y) => { await mmove(x, y); await sleep(40); await mdown(b, x, y); await sleep(50); await mup(b, x, y); await sleep(120); };

// ---------------------------------------------------------------- probes (reads only) + the aim
const PROBES = `
  var P = MCL.Player, W = MCL.World, S = MCL.States, IT = MCL.Items;
  var B = MCL.__b = {};
  B.name = function (x, y, z) { return S.name(W.getBlock(x, y, z)); };
  B.inv = function () { var o = {}; P.menu.inventory.slots.forEach(function (s) { if (s && s.n > 0) { var n = IT.names[s.i]; o[n] = (o[n] || 0) + s.n; } }); return o; };
  B.slotOf = function (n) { var sl = P.menu.inventory.slots; for (var i = 0; i < sl.length; i++) if (sl[i] && sl[i].n > 0 && IT.names[sl[i].i] === n) return i; return -1; };
  B.eye = function () { return [P.x, P.y + 1.62, P.z]; };
  B.aim = function (x, y, z) { var e = B.eye(), dx = x - e[0], dy = y - e[1], dz = z - e[2], h = Math.sqrt(dx * dx + dz * dz);
    P.yaw = Math.atan2(dx, -dz); P.pitch = Math.atan2(dy, h); return Math.sqrt(dx * dx + dy * dy + dz * dz); };
  B.yawTo = function (x, z) { P.yaw = Math.atan2(x - P.x, -(z - P.z)); P.pitch = 0.0; };
  B.find = function (re, r, ymin, ymax, ex) { var px = Math.floor(P.x), pz = Math.floor(P.z), py = Math.floor(P.y), best = null, bd = 1e9;
    for (var dx = -r; dx <= r; dx++) for (var dz = -r; dz <= r; dz++) for (var y = Math.max(ymin, -63); y <= ymax; y++) {
      var n = S.name(W.getBlock(px + dx, y, pz + dz)); if (!re.test(n)) continue; if (ex && ex.indexOf((px + dx) + ',' + y + ',' + (pz + dz)) >= 0) continue;
      var d = Math.abs(dx) + Math.abs(dz) + Math.abs(y - py) * 0.5; if (d < bd) { bd = d; best = [px + dx, y, pz + dz, n]; } }
    return best; };
  B.tgt = function () { return P.hasTarget ? [P.tx, P.ty, P.tz, S.name(W.getBlock(P.tx, P.ty, P.tz))] : null; };
  B.into = function () { var DX=[1,-1,0,0,0,0],DY=[0,0,1,-1,0,0],DZ=[0,0,0,0,1,-1]; return P.hasTarget ? [P.tx+DX[P.tface],P.ty+DY[P.tface],P.tz+DZ[P.tface]] : null; };
  B.pos = function () { return [P.x, P.y, P.z]; };
  B.dist = function (x, y, z) { var e = B.eye(); return Math.sqrt(Math.pow(x + .5 - e[0], 2) + Math.pow(y + .5 - e[1], 2) + Math.pow(z + .5 - e[2], 2)); };
  return true;`;
const B = (call) => ev('MCL.__b.' + call);
const invOf = () => B('inv()');
const has = async (n, c) => ((await invOf())[n] | 0) >= (c || 1);

// #14893: a browser can drop the pointer lock on its own (headless runners do): the game then opens the pause menu and every
// later key and click goes nowhere. Say so, close the menu and click to lock again, as a player does.
let lockLosses = 0;
async function ensureInput() {
  const st = await evs('return {locked:MCL.Input.locked,ui:!!MCL.Input.uiOpen,screen:MCL.Hud.screen||null,dead:!!MCL.Player.dead,ticks:MCL.Main.ticks}');
  if (st.locked && !st.screen) return;
  if (st.screen && st.screen !== 'pause') return;   // another screen is the game's own answer to an action
  lockLosses++; log('input lost, relocking: ' + JSON.stringify(st));
  await sleep(1500);   // the browser refuses a new lock for ~1.25 s after an unlock
  await evs("if (MCL.Hud.screen === 'pause') MCL.Hud.close(); return 1"); await sleep(100);
  if (!(await ev('MCL.Input.locked===true'))) await click('left', 480, 270);
  await sleep(500);
}
async function walkTo(x, z, near, ms) {
  await ensureInput();
  const end = Date.now() + (ms || 15000); let last = null, lastT = Date.now(), jumping = false;
  await kd('w');
  while (Date.now() < end) {
    await evs(`MCL.__b.yawTo(${x}, ${z}); return 1`);
    const p = await B('pos()');
    if (Math.hypot(p[0] - x, p[2] - z) <= near) break;
    if (last && Math.hypot(p[0] - last[0], p[2] - last[2]) < 0.15 && Date.now() - lastT > 500) { if (!jumping) { await kd('Space'); jumping = true; } } else if (jumping && Date.now() - lastT > 1500) { await ku('Space'); jumping = false; }
    if (!last || Math.hypot(p[0] - last[0], p[2] - last[2]) >= 0.15) { last = p; lastT = Date.now(); }
    await sleep(100);
  }
  if (jumping) await ku('Space');
  await ku('w'); await sleep(150);
}
async function selectItem(name) {
  await ensureInput();
  const i = await B(`slotOf(${JSON.stringify(name)})`);
  if (i < 0) return false;
  if (i < 9) { await tap(String(i + 1)); return true; }
  return false;
}
/** Place the held hotbar item `name` in air cell (x,y,z) against a solid neighbour; right button. */
let placeWhy = '';   // #14462: why the last placeAt failed (logged when the frame stays incomplete)
async function placeAt(name, x, y, z) {
  if (!(await selectItem(name))) { placeWhy = 'cannot select ' + name; return false; }
  placeWhy = 'no solid neighbour of ' + [x, y, z];
  const EMPTY = 'name==="air"||/^(short_grass|tall_grass|fern|dandelion|poppy|snow)$/.test(name)';
  const empty = async (a, b, c) => ev(`(function(){var name=MCL.__b.name(${a},${b},${c}); return ${EMPTY};})()`);
  const nb = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
  for (const d of nb) {
    const nx = x + d[0], ny = y + d[1], nz = z + d[2];
    if (await empty(nx, ny, nz)) continue;
    await evs(`MCL.__b.aim(${nx + .5 - d[0] * .45},${ny + .5 - d[1] * .45},${nz + .5 - d[2] * .45}); return 1`); await sleep(250);
    let t = await B('tgt()');
    for (let g = 0; g < 4 && t && /^(grass|short_grass|tall_grass|fern|dandelion|poppy)$/.test(t[3]) && !(t[0] === x && t[1] === y && t[2] === z); g++) {   // a plant in the line of sight is punched out first, as a player would
      await mdown('left'); await sleep(250); await mup('left'); await sleep(250); await evs(`MCL.__b.aim(${nx + .5 - d[0] * .45},${ny + .5 - d[1] * .45},${nz + .5 - d[2] * .45}); return 1`); await sleep(250); t = await B('tgt()');
    }
    const into = await B('into()');
    placeWhy = 'cell ' + [x, y, z] + ' aimed at ' + JSON.stringify(t) + ' into ' + JSON.stringify(into);
    if (!t || t[0] !== nx || t[1] !== ny || t[2] !== nz || !into || into[0] !== x || into[1] !== y || into[2] !== z) continue;
    await mdown('right'); await sleep(80); await mup('right'); await sleep(300);
    if ((await B(`name(${x},${y},${z})`)) === name) return true;
  }
  return false;
}
async function useBlock(x, y, z) {
  await evs(`MCL.__b.aim(${x + .5},${y + .5},${z + .5}); return 1`); await sleep(250);
  await mdown('right'); await sleep(80); await mup('right'); await sleep(500);
}

async function mine(x, y, z, ms, depth) {
  const was = await B(`name(${x},${y},${z})`);
  if (was === 'air') return true;
  const end = Date.now() + (ms || 25000);
  await evs(`MCL.__b.aim(${x + .5},${y + .5},${z + .5}); return 1`); await sleep(250);
  const t = await B('tgt()');
  if (t && !(t[0] === x && t[1] === y && t[2] === z) && /leaves|vine|grass|fern|flower|bush/.test(t[3]) && (depth | 0) < 4 && (await B(`dist(${t[0]},${t[1]},${t[2]})`)) < 4.5) {
    if (await mine(t[0], t[1], t[2], 8000, (depth | 0) + 1)) return mine(x, y, z, ms, (depth | 0) + 1);   // a leaf in the line of sight is mined first, as a player would
  }
  if (!t || t[0] !== x || t[1] !== y || t[2] !== z) { if (process.env.DBG) log('mine miss want ' + [x, y, z] + ' got ' + JSON.stringify(t) + ' pos ' + JSON.stringify(await B('pos()')) + ' yp ' + JSON.stringify(await ev('[MCL.Player.yaw,MCL.Player.pitch,MCL.Player.hasTarget,MCL.Input.locked,MCL.Input.uiOpen]'))); return false; }
  await mdown('left');
  while (Date.now() < end) { await sleep(150); if ((await B(`name(${x},${y},${z})`)) !== was) break; await evs(`MCL.__b.aim(${x + .5},${y + .5},${z + .5}); return 1`); }
  await mup('left'); await sleep(200);
  return (await B(`name(${x},${y},${z})`)) !== was;
}

// mine one nearby natural block of the Nether with the pickaxe in hand (left button held): walk to within 2.5 of it first, as a player does
// #14462: the floor (below the feet) is taken only when nothing else is in range: digging it left the player in a pit under the portal.
// (any ground block the pickaxe can take; the terrain around the arrival point is whatever the engine generated there)
const MINABLE = '/^(netherrack|basalt|blackstone|soul_sand|soul_soil|nether_quartz_ore|nether_gold_ore|glowstone|gravel|nether_bricks|magma_block|dirt|grass_block|stone|sand|coal_ore)$/';
const triedBlocks = [];
async function mineSome() {
  await selectItem('iron_pickaxe');
  for (let k = 0; k < 5; k++) {
    const tgt = await evs(`var B=MCL.__b, P=MCL.Player, ex=${JSON.stringify(triedBlocks)}, best=null, bd=1e9, re=${MINABLE};
      var px=Math.floor(P.x), pz=Math.floor(P.z), py=Math.floor(P.y);
      for (var dx=-9;dx<=9;dx++) for (var dz=-9;dz<=9;dz++) for (var y=py-1;y<=py+2;y++) { var x=px+dx, z=pz+dz;
        if (!re.test(B.name(x,y,z)) || ex.indexOf(x+','+y+','+z)>=0) continue; var d=Math.hypot(x+.5-P.x,z+.5-P.z)+Math.abs(y-py)*.5+(y<py?100:0); if (d<bd && d>1.2) { bd=d; best=[x,y,z]; } }
      return best;`);
    if (!tgt) return false;
    triedBlocks.push(tgt.join(','));
    const was = await B(`name(${tgt[0]},${tgt[1]},${tgt[2]})`);
    const n0 = (await invOf())[was] | 0;
    await walkTo(tgt[0] + .5, tgt[2] + .5, 2.5, 6000);
    if (await mine(tgt[0], tgt[1], tgt[2], 20000)) {
      await sleep(1200);
      // the drop lies where the block was: walk onto it (a player picks it up by touching it)
      for (let t = 0; t < 4 && ((await invOf())[was] | 0) <= n0; t++) { await walkTo(tgt[0] + .5, tgt[2] + .5, 0.5, 3000); await sleep(1000); }
      if (((await invOf())[was] | 0) > n0 || k === 4) return { was, n0 };   // a drop that was lost (fell away): try another block
    }
  }
  return false;
}
// ================================================================ START
if (!(await startWorld(page, { survival: true, seed: SEED }))) { console.log('FAIL no world'); await page.close(); process.exit(1); }
await evs(PROBES);
await page.settleWorld(); await sleep(2500);
await click('left', 480, 270); await sleep(500);   // the click that locks the pointer (the real way in)
ok(await ev('MCL.Player.mode === 0'), 'a new Survival world starts in survival');
ok(await ev('(function(){return MCL.Input.locked===true})()'), 'pointer locked after the click');
// ---- the start kit (listed in the header), the only thing not done through input
const KIT = [['iron_pickaxe', 1], ['flint_and_steel', 1], ['obsidian', 14], ['iron_sword', 1], ['cooked_beef', 16], ['red_bed', 1], ['cobblestone', 12]];
await evs(`var K=${JSON.stringify(KIT)}; K.forEach(function(k,j){var i=MCL.Items.names.indexOf(k[0]); if(i<0) throw new Error('no item '+k[0]); MCL.Player.menu.inventory.slots[j]={i:i,n:k[1]};}); MCL.Player.syncHotbar(); return 1`);
await evs("MCL.Diff.set('peaceful'); return 1");   // scene setup (the options-menu difficulty): a 2-minute build at night must not be ended by overworld mobs; piglins stay neutral
const kit = await invOf();
ok(kit.obsidian === 14 && kit.flint_and_steel === 1, 'start kit in the hotbar', kit);
const dim = () => ev('MCL.World.dimension');
const went = ['overworld'];
try {
  // ---------------------------------------------------------------- 1. find a spot: 4 wide x 5 tall air box on solid ground
  const p0 = await B('pos()');
  const free = (n) => /^(air|short_grass|tall_grass|fern|dandelion|poppy|snow)$/.test(n);
  const SPOT = await evs(`var B=MCL.__b, P=MCL.Player, fr=function(n){return /^(air|short_grass|tall_grass|fern|dandelion|poppy|snow|grass)$/.test(n);};
    var px=Math.floor(P.x), pz=Math.floor(P.z), py=Math.floor(P.y);
    for (var r=2;r<=16;r++) for (var dx=-r;dx<=r;dx++) for (var dz=-r;dz<=r;dz++) { if (Math.max(Math.abs(dx),Math.abs(dz))!==r) continue;
      for (var dy=-3;dy<=3;dy++) { var x0=px+dx,z0=pz+dz,y0=py+dy,good=true;
        for (var x=x0;x<=x0+3&&good;x++) { if (fr(B.name(x,y0-1,z0))||/water|lava|leaves|log/.test(B.name(x,y0-1,z0))) { good=false; break; }
          for (var y=y0;y<=y0+4;y++) if (!fr(B.name(x,y,z0))) { good=false; break; }
          for (var q=1;q<=3&&good;q++) if (!fr(B.name(x,y0,z0+q))||fr(B.name(x,y0-1,z0+q))) good=false; }
        if (good) return [x0,y0,z0]; } }
    return null;`);
  if (!SPOT) log('spawn ' + p0 + ' below ' + await B(`name(${Math.floor(p0[0])},${Math.floor(p0[1]) - 1},${Math.floor(p0[2])})`) + ' at ' + await B(`name(${Math.floor(p0[0])},${Math.floor(p0[1])},${Math.floor(p0[2])})`));
  ok(!!SPOT, 'found flat ground for a 4x5 portal frame', SPOT);
  if (!SPOT) await finish();
  const [x0, y0, z0] = SPOT;
  // ---------------------------------------------------------------- 1b. the spawn point: place a bed beside the build spot and use it (right button)
  await walkTo(x0 - 3.5, z0 + 3.5, 0.5, 8000);
  let bedAt = null;
  for (const [bx, bz] of [[x0 - 3, z0 + 1], [x0 - 4, z0 + 1], [x0 - 3, z0 + 2], [x0 - 5, z0 + 3], [x0 - 3, z0 + 4]]) {
    const by = await evs(`for (var y=${y0 + 4};y>=${y0 - 4};y--) if (MCL.__b.name(${bx},y,${bz})==='air' && !/^(air|short_grass|tall_grass|fern)$/.test(MCL.__b.name(${bx},y-1,${bz}))) return y; return null;`);
    if (by === null) continue;
    await walkTo(bx + .5, bz + 2.5, 0.8, 5000);
    if (await placeAt('red_bed', bx, by, bz)) { bedAt = [bx, by, bz]; break; }
  }
  if (!bedAt) log('bed fail: pos ' + JSON.stringify(await B('pos()')) + ' slot ' + await B("slotOf('red_bed')") + ' tgt ' + JSON.stringify(await B('tgt()')) + ' ground ' + await B(`name(${x0 - 3},${y0 - 1},${z0 + 1})`) + '/' + await B(`name(${x0 - 3},${y0},${z0 + 1})`));
  ok(!!bedAt, 'the bed is placed with the right button', bedAt);
  if (bedAt) {
    await useBlock(bedAt[0], bedAt[1], bedAt[2]); await sleep(500);
    ok(!!(await ev('MCL.Player.spawnPoint')), 'using the bed sets the spawn point', await ev('MCL.Player.spawnPoint'));
    await tap('Space'); await sleep(300);
    if (await ev('MCL.Player.sleeping||MCL.Player.pose==="sleeping"')) { await tap('Shift'); await sleep(500); }
  }

  // ---------------------------------------------------------------- 2. place the frame with the right button, from the south side
  await walkTo(x0 + 1.5, z0 + 3.0, 0.5, 15000);
  const cells = [];
  for (let y = 0; y <= 4; y++) { cells.push([x0, y0 + y, z0]); cells.push([x0 + 3, y0 + y, z0]); }
  cells.push([x0 + 1, y0, z0], [x0 + 2, y0, z0], [x0 + 1, y0 + 4, z0], [x0 + 2, y0 + 4, z0]);
  // columns first (each rests on the one below), then the bottom and top pairs between them
  const fill = async (walk, maxDy) => {
    for (const c of cells) {
      if (c[1] - y0 > maxDy) continue;
      for (let tries = 0; tries < 3; tries++) {
        if ((await B(`name(${c[0]},${c[1]},${c[2]})`)) === 'obsidian') break;
        if (walk) { const p = await B('pos()'); if (tries > 0 || Math.abs(p[0] - (c[0] + .5)) > 1.2 || Math.abs(p[2] - (z0 + 2.5)) > 1.2) await walkTo(c[0] + .5, z0 + 2.5, 0.3, 5000); }   // survival reach is 4.5: stand beside the column being built
        if (await placeAt('obsidian', c[0], c[1], c[2])) break;
      }
    }
  };
  const count = async () => { let n = 0; for (const c of cells) if ((await B(`name(${c[0]},${c[1]},${c[2]})`)) === 'obsidian') n++; return n; };
  await fill(true, 2); await fill(true, 2);   // from the ground (twice: a slow machine misses the odd aim), standing beside each column: the cells whose supporting top face is below eye level
  log('after ground pass ' + await count() + ' at ' + JSON.stringify(await B('pos()')));
  // pillar-jump 3 cobblestone high (look down, jump, place under the feet) so the upper cells can be reached; a player does exactly this.
  // One tower beside each side column (x0+0.5 and x0+3.5): from one tower in the middle the far column is past the 4.5 reach.
  const dismantle = async () => {
  // take the scaffold down (real mining, top first): a leftover cobblestone column stands in the line of aim to the frame floor
  for (let pass = 0; pass < 3; pass++) {
    const scaf = await evs(`var B=MCL.__b,o=[];for(var x=${x0 - 1};x<=${x0 + 4};x++)for(var z=${z0 + 1};z<=${z0 + 4};z++)for(var y=${y0 + 6};y>=${y0};y--){if(B.name(x,y,z)==='cobblestone'&&B.name(x,y-1,z)!=='obsidian')o.push([x,y,z]);}return o;`);
    if (!scaf.length) break;
    for (const c of scaf) {
      const p = await B('pos()');
      if (Math.hypot(p[0] - c[0] - .5, p[2] - c[2] - .5) > 3) await walkTo(c[0] + .5, c[2] + 2.5, 1.0, 6000);
      await selectItem('iron_pickaxe'); await mine(c[0], c[1], c[2], 8000);
    }
  }
  };
  for (let attempt = 0; attempt < 3 && (await count()) < 14; attempt++) {   // a slow machine misses a tower step: take the scaffold down (the cobblestone comes back) and build again
    if (attempt > 0) { log('frame incomplete (' + await count() + '/14): attempt ' + (attempt + 1)); await dismantle(); }
  for (const tx of [x0 + 0.5, x0 + 3.5]) {
    await walkTo(tx, z0 + 2.5, 0.25, 12000);
    log('tower walk to ' + tx + ' now ' + JSON.stringify(await B('pos()')));
    await selectItem('cobblestone');
    await evs('MCL.Player.pitch = -(Math.PI / 2 - 0.01); return 1');
    const fy0 = Math.floor((await B('pos()'))[1]);
    await mdown('right');   // the right button is HELD: use repeats while it is down, so each jump drops a block under the feet
    for (let t = 0; t < 40 && Math.floor((await B('pos()'))[1]) < fy0 + 3; t++) { await kd('Space'); await sleep(350); await ku('Space'); await sleep(250); }
    await mup('right');
    if (process.env.DROPLOCK && lockLosses === 0) { await evs('document.exitPointerLock(); return 1'); await sleep(500); }   // to try the recovery by hand
    log('tower pos ' + JSON.stringify(await B('pos()')) + ' cobble ' + (await invOf()).cobblestone);
    await fill(false, 4); await fill(false, 4);   // from the tower
  }
  }
  await dismantle();
  let placed = 0;
  for (const c of cells) if ((await B(`name(${c[0]},${c[1]},${c[2]})`)) === 'obsidian') placed++;
  { const miss = []; for (const c of cells) if ((await B(`name(${c[0]},${c[1]},${c[2]})`)) !== 'obsidian') miss.push(c.join(',')); log('missing ' + miss.join(' ')); }
  log('frame cells placed ' + placed + '/14');
  if (placed !== 14) log('last place failure: ' + placeWhy + '; ' + await evs(`var P=MCL.Player; return JSON.stringify({locked:MCL.Input.locked,hud:MCL.Hud.mode,hp:P.health,mode:P.mode,pos:[P.x,P.y,P.z],dim:MCL.World.dimension,ticks:MCL.Main.ticks,inv:MCL.__b.inv(),frame:[${x0},${y0},${z0}]})`));
  ok(placed === 14, 'the obsidian frame was placed block by block', placed);
  if (placed !== 14) await finish();
  ok(((await invOf()).obsidian | 0) === 0, 'placing used up the 14 obsidian');
  // ---------------------------------------------------------------- 3. light it with flint and steel (right button on the floor of the frame)
  // the scaffold tower stands between the south edge and the floor: step off it and aim along the x0+2 column (the tower is in the x0+1 column)
  await walkTo(x0 + 1.5, z0 + 5.5, 0.5, 8000);   // off the tower first, then up the free x0+2 column
  await walkTo(x0 + 1.5, z0 + 3.5, 0.3, 8000);
  log('lighting from ' + JSON.stringify(await B('pos()')));
  let lit = false;
  for (let k = 0; k < 4 && !lit; k++) {
    await selectItem('flint_and_steel');
    await evs(`MCL.__b.aim(${x0 + 1.5},${y0 + 1 - 0.02},${z0 + 0.5}); return 1`); await sleep(300);
    await mdown('right'); await sleep(80); await mup('right'); await sleep(700);
    lit = (await B(`name(${x0 + 1},${y0 + 1},${z0})`)) === 'nether_portal';
    if (!lit) log('light try ' + k + ' tgt ' + JSON.stringify(await B('tgt()')) + ' pos ' + JSON.stringify(await B('pos()')) + ' inv ' + JSON.stringify(await B('inv()')) + ' frame ' + x0 + ',' + y0 + ',' + z0);
  }
  ok(lit, 'flint and steel lights the frame: the interior fills with nether_portal', await B(`name(${x0 + 1},${y0 + 1},${z0})`));
  if (!lit) await finish();
  const interior = [];
  for (const x of [x0 + 1, x0 + 2]) for (let y = 1; y <= 3; y++) interior.push(await B(`name(${x},${y0 + y},${z0})`));
  ok(interior.every((n) => n === 'nether_portal'), 'all 6 interior blocks are nether_portal', interior);
  // ---------------------------------------------------------------- 4. walk in, wait (80 ticks in survival), arrive in the Nether
  // A loaded runner walks and ticks slowly: go on until the game shows progress (feet really in the portal, then the 80 portal ticks),
  // not for a fixed short wall time. The bottom obsidian is a 1-block step, so jump while walking up to it.
  const tEnd = Date.now() + 180000;
  while (Date.now() < tEnd && (await dim()) === 'overworld') {
    const p = await B('pos()');
    if (inPortal(p, x0, y0, z0)) { await sleep(500); continue; }
    if (p[1] < y0 + 0.9 && Math.abs(p[2] - (z0 + .5)) < 1.6) await kd('Space');
    await walkTo(x0 + 1.5, z0 + .5, 0.2, 3000);
    await ku('Space');
  }
  const d1 = await dim(); went.push(d1);
  log('portal wait ended: dim ' + d1 + ' pos ' + JSON.stringify(await B('pos()')) + ' feet block ' + await ev('(function(){var P=MCL.Player;return MCL.__b.name(Math.floor(P.x),Math.floor(P.y),Math.floor(P.z))})()') + ' portal ticks ' + await ev('MCL.Player.netherPortalTime') + ' frame ' + [x0, y0, z0]);
  ok(d1 === 'the_nether', 'standing in the portal moves the player to the Nether', d1);
  if (d1 !== 'the_nether') await finish();
  for (let w = 0; w < 240 && (await ev('!!MCL.Player.portalPending')); w++) await sleep(500);   // #14389: the arrival portal is placed only once the Nether chunks exist
  await sleep(2500);
  const np = await B('pos()'); log('arrived in the Nether at ' + np.map((v) => v.toFixed(1)));
  ok(np[1] > 0 && np[1] < 128, 'arrival height is inside the nether range', np);
  ok(await ev('MCL.Player.health > 0'), 'player alive on arrival');
  const NP = await B('find(/^nether_portal$/, 6, 0, 127)');
  ok(!!NP, 'a nether_portal exists at the arrival point (the portal forcer built one)', NP);

  // ---------------------------------------------------------------- 4b. progress in the Nether: mine netherrack with the pickaxe
  // Vanilla: standing in a portal for 80 ticks (after the 300-tick cooldown) sends the player back. Step out first (real walking), or the
  // save is quit at the portal and the reload puts the player home again.
  for (let k = 0; k < 4 && Math.hypot((await B('pos()'))[0] - NP[0], (await B('pos()'))[2] - NP[2]) < 3.5; k++) {
    const away = await evs(`var B=MCL.__b,P=MCL.Player,py=Math.floor(P.y),best=null,bd=1e9,skip=${k};
      for(var dx=-7;dx<=7;dx++)for(var dz=-7;dz<=7;dz++){var x=Math.floor(P.x)+dx,z=Math.floor(P.z)+dz,d=Math.hypot(x+.5-(${NP[0]}),z+.5-(${NP[2]}));
        if(d<4||d>7)continue; if(B.name(x,py,z)!=='air'||B.name(x,py+1,z)!=='air'||B.name(x,py-1,z)==='air'||B.name(x,py-1,z)==='lava')continue;
        var e=Math.hypot(x+.5-P.x,z+.5-P.z)+skip*Math.random()*3; if(e<bd){bd=e;best=[x+.5,z+.5];}} return best;`);
    if (away) await walkTo(away[0], away[1], 0.6, 7000);
  }
  log('stepped out of the portal to ' + (await B('pos()')).map((v) => v.toFixed(1)) + ' dim ' + await dim());
  await selectItem('iron_pickaxe');
  log('nether around: ' + await evs(`var B=MCL.__b,P=MCL.Player,o={};for(var dx=-6;dx<=6;dx++)for(var dz=-6;dz<=6;dz++)for(var y=-3;y<=2;y++){var n=B.name(Math.floor(P.x)+dx,Math.floor(P.y)+y,Math.floor(P.z)+dz);o[n]=(o[n]||0)+1;}return JSON.stringify(o);`));
  const mined = await mineSome();
  ok(!!mined && ((await invOf())[mined.was] | 0) > mined.n0, 'mining a block of the Nether with the pickaxe puts it in the inventory', [mined, await invOf()]);
  await sleep(1500);
  // ---------------------------------------------------------------- 5. snapshot, Escape > Save and Quit to Title (real input), reload, Singleplayer > Play
  const portalsSig = async (sx, sy, sz) => await B(`name(${NP[0]},${NP[1]},${NP[2]})`);
  const snap = async () => { const s = await evs(`var P=MCL.Player, A=P.advancements, done=[];
    try { var j=A.toJson(); Object.keys(j).forEach(function(k){ if (j[k].done) done.push(k); }); } catch (e) {}
    return {dim:MCL.World.dimension, mode:P.mode, pos:[P.x,P.y,P.z], inv:MCL.__b.inv(), done:done.sort(), spawn:P.spawnPoint?[P.spawnPoint.x,P.spawnPoint.y,P.spawnPoint.z]:null, slot:P.slot, health:P.health};`);
    s.portals = await portalsSig(); return s; };
  const S1 = await snap();
  log('snapshot before quitting: ' + JSON.stringify(S1).slice(0, 400));
  ok(S1.dim === 'the_nether', 'about to quit from the Nether', S1.dim);
  ok(S1.done.indexOf('minecraft:story/enter_the_nether') >= 0, 'the enter_the_nether advancement is done', S1.done);
  ok(!!S1.spawn, 'a spawn point is set', S1.spawn);
  await tap('Escape'); await sleep(700);
  const quitBtn = await ev("(function(){var h=(MCL.Options&&MCL.Options.hit||[]).find(function(q){return q.label==='Save and Quit to Title';}); return h?{x:h.x+h.w/2,y:h.y+h.h/2}:null;})()");
  ok(!!quitBtn, 'Escape opens the pause menu with Save and Quit to Title', quitBtn);
  if (!quitBtn) await finish();
  await click('left', quitBtn.x, quitBtn.y);
  await sleep(2500);
  const titleUp = await page.waitFor(() => window.MCL && MCL.Hud && MCL.Hud.mode === 'title' && MCL.Hud.hit && MCL.Hud.hit.length > 0, 90000);
  ok(!!titleUp, 'the game came back to the title screen');
  if (!titleUp) await finish();
  const hitClick = async (id) => { const r = await ev(`(function(){var h=MCL.Hud.hit.find(function(q){return q.id===${JSON.stringify(id)};}); return h?{x:h.x+h.w/2,y:h.y+h.h/2}:null;})()`); if (r) { await click('left', r.x, r.y); await sleep(400); } return !!r; };
  ok(await hitClick('singleplayer'), 'Singleplayer is clicked');
  await sleep(1500);
  ok(await hitClick('world'), 'the saved world is in the list and is selected');
  ok(await hitClick('play'), 'Play Selected World is clicked');
  const back = await page.waitFor(() => window.MCL && MCL.Main && MCL.Main.ready === true, 120000);
  ok(!!back, 'the world loads again');
  if (!back) await finish();
  await evs(PROBES);
  await page.settleWorld(); await sleep(2500);
  await click('left', 480, 270); await sleep(500);
  // ---------------------------------------------------------------- 6. everything is as it was
  const S2 = await snap();
  log('snapshot after reload: ' + JSON.stringify(S2).slice(0, 400));
  ok(S2.dim === S1.dim, 'dimension is unchanged', [S1.dim, S2.dim]);
  ok(Math.hypot(S2.pos[0] - S1.pos[0], S2.pos[1] - S1.pos[1], S2.pos[2] - S1.pos[2]) < 1.5, 'position is unchanged', [S1.pos, S2.pos]);
  ok(JSON.stringify(S2.inv) === JSON.stringify(S1.inv), 'inventory is unchanged', [S1.inv, S2.inv]);
  ok(S1.done.every((d) => S2.done.indexOf(d) >= 0), 'every advancement done before quitting is still done', [S1.done, S2.done]);
  ok(JSON.stringify(S2.spawn) === JSON.stringify(S1.spawn), 'spawn point is unchanged', [S1.spawn, S2.spawn]);
  ok(S2.portals === S1.portals, 'the Nether portal block is still there', [S1.portals, S2.portals]);
  ok(sameSave(S1, S2) && S2.mode === 0, 'PART reached: the reloaded save equals the one that was quit (survival)');
  // ---------------------------------------------------------------- 7. continue playing: mine again, then go home through the portal that was linked
  await selectItem('iron_pickaxe');
  const mined2 = await mineSome();
  if (mined2) for (let t = 0; t < 12 && ((await invOf())[mined2.was] | 0) <= mined2.n0; t++) { if (t === 4) await walkTo(triedBlocks[triedBlocks.length - 1].split(',').map(Number)[0] + .5, triedBlocks[triedBlocks.length - 1].split(',').map(Number)[2] + .5, 0.4, 3000); await sleep(500); }   // the drop is picked up by walking over it
  ok(!!mined2 && ((await invOf())[mined2.was] | 0) > mined2.n0, 'after the reload the player can still mine (the count rises)', [mined2, await invOf()]);
  const nx = (await B(`name(${NP[0] + 1},${NP[1]},${NP[2]})`)) === 'nether_portal' || (await B(`name(${NP[0] - 1},${NP[1]},${NP[2]})`)) === 'nether_portal';
  const ox = nx ? 0 : 3, oz = nx ? 3 : 0;
  await walkTo(NP[0] + .5 + ox, NP[2] + .5 + oz, 0.5, 6000);
  await sleep(2000);
  for (let w = 0; w < 400 && (await ev('MCL.Player.netherPortalCooldown > 0')); w++) await sleep(500);
  const e0 = await ev('MCL.Main.ticks'), tE2 = Date.now() + 240000;   // #14389: game ticks, as on the way out
  while (Date.now() < tE2 && (await ev('MCL.Main.ticks')) - e0 < 800 && (await dim()) === 'the_nether') { await walkTo(NP[0] + .5, NP[2] + .5, 0.3, 4000); await sleep(1500); }
  log('after walking to the portal: pos ' + JSON.stringify(await B('pos()')) + ' cooldown ' + await ev('MCL.Player.netherPortalCooldown') + ' hp ' + await ev('MCL.Player.health') + ' dim ' + await dim() + ' portal ' + NP + ' dug ' + triedBlocks.join(' '));
  const d2 = await dim();
  ok(d2 === 'overworld', 'the reloaded nether portal still leads to the Overworld', d2);
  for (let w = 0; w < 240 && (await ev('!!MCL.Player.portalPending')); w++) await sleep(500);
  await sleep(1500);
  const home = await B('pos()');
  ok(Math.hypot(home[0] - (x0 + 1.5), home[2] - (z0 + .5)) < 12, 'and arrives at the portal that was built before the reload (the link survived)', { home, x0, z0 });
  ok(await ev('MCL.Player.health > 0'), 'player alive');
} catch (e) { fails.push('threw: ' + (e && e.stack || e)); }
await finish();
