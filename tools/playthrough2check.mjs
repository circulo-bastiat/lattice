#!/usr/bin/env node
// playthrough2check.mjs — #14139 PLAYTHROUGH-2 (part of #14137): the nether trip, in a fresh seeded SURVIVAL world, driven in the built
// dist/mclite.html through REAL input events (CDP keys + mouse: movement, right button to place obsidian and to use flint and steel, hotbar digits).
//   node tools/suite.mjs --only playthrough2check
//
// WHAT THE CHECK HANDS THE PLAYER (the stage-2 start kit, put in the inventory slots by a probe before any input; nothing else is touched):
//   iron_pickaxe x1, flint_and_steel x1, obsidian x10, iron_sword x1, cooked_beef x16, gold_ingot x8 (for barter later), cobblestone x40 (scaffold towers, one beside each side column, to place the top of the frame from; the second round of a slow run ran out of cobblestone at x12, #14389).
//   Scene setup (not input): difficulty Peaceful (hostile mobs killed the player during the slow headless build); one piglin is spawned 3-6 blocks from the player on arrival in the Nether.
// LOOK is the one thing not synthesised (pointer-lock deltas): P.yaw/P.pitch are set to the block aimed at, as in playthrough1check.
// Part 1 (this file): build the 4x5 portal frame with the right button, light it, stand in it, arrive in the Nether, come back through the
// portal that was made there. Part 2 (this edit): a piglin placed in the Nether is handed a gold ingot with the right button and barters. Part 3: blazes are spawned near the player (scene setup, health 6, Easy briefly) and killed with real left clicks for a blaze rod. Part 4: the same for an enderman and an ender pearl. Part 5: the nearest fortress is located, the player dropped onto its bricks (scene setup), walks, and the fortress blaze spawn list is read; Part 6: a ~10-block walked approach to the bricks with W. OWED: the full ~300-block trek and a spawner blaze.
// The run fails on any page error or "[tick error]". Anti-vacuity (D-30): the success predicate is run on states that must NOT satisfy it.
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

/** The portal-trip predicate on a snapshot {mode, went:[dims visited], dim, frame:obsidian count, lit}. */
const tripDone = (s) => s && s.mode === 0 && s.lit === true && s.went.indexOf('the_nether') >= 0 && s.dim === 'overworld' && s.back === true;
brk(!tripDone({ mode: 0, lit: true, went: ['overworld'], dim: 'overworld', back: false }), 'never entering the Nether is not the trip');
brk(!tripDone({ mode: 0, lit: true, went: ['overworld', 'the_nether'], dim: 'the_nether', back: false }), 'still in the Nether is not the trip');
brk(!tripDone({ mode: 1, lit: true, went: ['the_nether'], dim: 'overworld', back: true }), 'creative is not the trip');
brk(!tripDone({ mode: 0, lit: false, went: ['the_nether'], dim: 'overworld', back: true }), 'an unlit portal is not the trip');
console.log('playthrough2check: ' + breaks + ' breaks caught');
const page = await open(FILE, { port: 9462, width: 960, height: 540 });
if (!page) { console.log('playthrough2check: no Chromium (skipped)'); process.exit(0); }
const send = page.send;
const ev = (src) => page.evaluate(new Function('return (' + src + ')'));
const evs = (body) => page.evaluate(new Function(body));
async function finish() {
  const probs = (page.problems || []).filter((p) => !/favicon/.test(p));
  ok(probs.length === 0, 'no page error / [tick error]', probs.slice(0, 5));
  await page.close();
  if (fails.length) { console.log('FAIL playthrough2check'); fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
  console.log('playthrough2check: ' + pass + ' ok, ' + breaks + ' breaks caught');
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

// #14389: `sneak` for stopping INSIDE a portal - on a slow runner one frame runs up to 5 ticks, so a walking player overshoots, leaves the pane, and the portal time drains
async function walkTo(x, z, near, ms, sneak) {
  const end = Date.now() + (ms || 15000); let last = null, lastT = Date.now(), jumping = false;
  if (sneak) await kd('Shift');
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
  await ku('w'); if (sneak) await ku('Shift'); await sleep(150);
}
async function selectItem(name) {
  const i = await B(`slotOf(${JSON.stringify(name)})`);
  if (i < 0) return false;
  if (i < 9) { await tap(String(i + 1)); return true; }
  return false;
}
/** Place the held hotbar item `name` in air cell (x,y,z) against a solid neighbour; right button. */
async function placeAt(name, x, y, z) {
  if (!(await selectItem(name))) return false;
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

// ================================================================ START
if (!(await startWorld(page, { survival: true, seed: SEED }))) { console.log('FAIL no world'); await page.close(); process.exit(1); }
await evs(PROBES);
await page.settleWorld(); await sleep(2500);
await click('left', 480, 270); await sleep(500);   // the click that locks the pointer (the real way in)
ok(await ev('MCL.Player.mode === 0'), 'a new Survival world starts in survival');
ok(await ev('(function(){return MCL.Input.locked===true})()'), 'pointer locked after the click');
// ---- the start kit (listed in the header), the only thing not done through input
const KIT = [['iron_pickaxe', 1], ['flint_and_steel', 1], ['obsidian', 14], ['iron_sword', 1], ['cooked_beef', 16], ['gold_ingot', 8], ['cobblestone', 40]];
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
  for (let round = 0; round < 2 && (await count()) < 14; round++)   // a second round only when cells are still missing (a slow machine misses the odd aim)
  for (const tx of [x0 + 0.5, x0 + 3.5]) {
    await walkTo(tx, z0 + 2.5, 0.25, 12000);
    log('tower walk to ' + tx + ' now ' + JSON.stringify(await B('pos()')));
    await selectItem('cobblestone');
    await evs('MCL.Player.pitch = -(Math.PI / 2 - 0.01); return 1');
    const fy0 = Math.floor((await B('pos()'))[1]);
    await mdown('right');   // the right button is HELD: use repeats while it is down, so each jump drops a block under the feet
    for (let t = 0; t < 40 && Math.floor((await B('pos()'))[1]) < fy0 + 3; t++) { await kd('Space'); await sleep(350); await ku('Space'); await sleep(250); }
    await mup('right');
    log('tower pos ' + JSON.stringify(await B('pos()')) + ' cobble ' + (await invOf()).cobblestone);
    await fill(false, 4); await fill(false, 4);   // from the tower
  }
  let placed = 0;
  for (const c of cells) if ((await B(`name(${c[0]},${c[1]},${c[2]})`)) === 'obsidian') placed++;
  { const miss = []; for (const c of cells) if ((await B(`name(${c[0]},${c[1]},${c[2]})`)) !== 'obsidian') miss.push(c.join(',')); log('missing ' + miss.join(' ')); }
  log('frame cells placed ' + placed + '/14');
  ok(placed === 14, 'the obsidian frame was placed block by block', placed);
  if (placed !== 14) await finish();
  ok(((await invOf()).obsidian | 0) === 0, 'placing used up the 14 obsidian');
  // ---------------------------------------------------------------- 3. light it with flint and steel (right button on the floor of the frame)
  // the scaffold tower stands between the south edge and the floor: step off it and aim along the x0+2 column (the tower is in the x0+1 column)
  await walkTo(x0 + 2.5, z0 + 5.5, 0.5, 8000);   // off the tower first, then up the free x0+2 column
  await walkTo(x0 + 2.5, z0 + 3.5, 0.3, 8000);
  log('lighting from ' + JSON.stringify(await B('pos()')));
  let lit = false;
  for (let k = 0; k < 4 && !lit; k++) {
    // a leftover scaffold cobblestone in the line of sight is mined away with real left clicks first
    for (let m = 0; m < 6; m++) {
      const t = await B('tgt()');
      if (!t || t[3] !== 'cobblestone') break;
      await evs(`MCL.__b.aim(${t[0] + .5},${t[1] + .5},${t[2] + .5}); return 1`); await sleep(200);
      await selectItem('iron_pickaxe'); await mdown('left'); await sleep(2500); await mup('left'); await sleep(300);
    }
    await selectItem('flint_and_steel');
    await evs(`MCL.__b.aim(${x0 + 2.5},${y0 + 1 - 0.02},${z0 + 0.5}); return 1`); await sleep(300);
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
  // leftover scaffold cobblestone between the player and the portal is mined away with real left clicks (a player would too)
  await selectItem('iron_pickaxe');
  for (let k = 0; k < 8; k++) {
    const left = await evs(`var B=MCL.__b,r=null; for (var z=${z0 + 1};z<=${z0 + 5}&&!r;z++) for (var y=${y0};y<=${y0 + 2}&&!r;y++) if (B.name(${x0 + 2},y,z)==='cobblestone') r=[${x0 + 2},y,z]; return r;`);
    if (!left) break;
    const pp = await B('pos()');
    if (Math.hypot(pp[0] - (left[0] + .5), pp[2] - (left[2] + .5)) > 3.5) await walkTo(left[0] + .5, left[2] + 2.5, 0.5, 4000);
    await evs(`MCL.__b.aim(${left[0] + .5},${left[1] + .5},${left[2] + .5}); return 1`); await sleep(250);
    await mdown('left'); await sleep(1500); await mup('left'); await sleep(300);
  }
  await walkTo(x0 + 2.5, z0 + 1.5, 0.35, 8000);
  await walkTo(x0 + 2.5, z0 + .5, 0.3, 60000, true);   // #14389: sneak the last block, so a slow runner does not overshoot the pane
  // #14707: a slow runner overshoots the pane (W stays down between polls), and 0.88 past the middle already leaves the portal cell: ask the
  // engine whether the player's box is in a portal, not how far away the player is; correct with short taps of W, which cannot overshoot far
  const inPortal = () => ev('!!MCL.PortalWire.overlap(MCL.Player)');
  const nudge = async () => { for (let i = 0; i < 20 && !(await inPortal()); i++) { await evs(`MCL.__b.yawTo(${x0 + 2.5}, ${z0 + .5}); return 1`); await kd('w'); await sleep(60); await ku('w'); await sleep(250); } };
  await nudge();
  // #14389: the portal takes 80 GAME ticks; a slow hosted runner runs under 2 ticks a second (at most 5 per frame), so 40 s of wall clock was not enough
  const t0 = await ev('MCL.Main.ticks'), tEnd = Date.now() + 240000;
  while (Date.now() < tEnd && (await ev('MCL.Main.ticks')) - t0 < 400 && (await dim()) === 'overworld') { await sleep(500); log('portal wait pos ' + JSON.stringify(await B('pos()')) + ' tick ' + ((await ev('MCL.Main.ticks')) - t0) + ' time ' + await ev('MCL.Player.netherPortalTime+"/cd"+MCL.Player.netherPortalCooldown')); if (!(await inPortal())) {
    await walkTo(x0 + 2.5, z0 + .5, 0.3, 15000, true);
    await nudge();
    const q = await B('pos()');
    if (!(await inPortal()) && Math.hypot(q[0] - (x0 + 2.5), q[2] - (z0 + .5)) > 0.9) {   // still short of the portal: whatever solid block is in the way is mined (real left clicks) and the blocker logged
      const bl = await evs(`var B=MCL.__b,P=MCL.Player,x=Math.floor(P.x),y=Math.floor(P.y),z=Math.floor(P.z)+(P.z>${z0 + .5}?-1:1),r=[]; for (var dy=0;dy<=1;dy++) for (var dx=-1;dx<=1;dx++) { var n=B.name(x+dx,y+dy,z); if (!/^(air|nether_portal|short_grass|tall_grass)$/.test(n)) r.push([x+dx,y+dy,z,n]); } return r;`);
      log('portal walk blocked at ' + JSON.stringify(q) + ' by ' + JSON.stringify(bl));
      await selectItem('iron_pickaxe');
      for (const c of bl) { if (c[3] === 'obsidian') continue; await evs(`MCL.__b.aim(${c[0] + .5},${c[1] + .5},${c[2] + .5}); return 1`); await sleep(250); await mdown('left'); await sleep(1800); await mup('left'); await sleep(300); }
    }
  } }
  const d1 = await dim(); went.push(d1);
  log('portal wait ended: dim ' + d1 + ' pos ' + JSON.stringify(await B('pos()')) + ' feet block ' + await B('name(' + (x0 + 1) + ',' + (y0 + 1) + ',' + z0 + ')'));
  ok(d1 === 'the_nether', 'standing in the portal moves the player to the Nether', d1);
  if (d1 !== 'the_nether') await finish();
  for (let w = 0; w < 240 && (await ev('!!MCL.Player.portalPending')); w++) await sleep(500);   // #14389: the arrival portal is placed only once the Nether chunks exist
  await sleep(2500);
  const np = await B('pos()'); log('arrived in the Nether at ' + np.map((v) => v.toFixed(1)));
  ok(np[1] > 0 && np[1] < 128, 'arrival height is inside the nether range', np);
  ok(await ev('MCL.Player.health > 0'), 'player alive on arrival');
  log('nether terrain near arrival: netherrack ' + JSON.stringify(await B('find(/^netherrack$/, 10, 0, 127)')) + ' stone ' + JSON.stringify(await B('find(/^stone$/, 10, 0, 127)')) + ' jobs ' + await evs('var J=MCL.Jobs; return JSON.stringify([J.ready,J.workers&&J.workers.length,J.failReason])'));
  const NP = await B('find(/^nether_portal$/, 6, 0, 127)');
  ok(!!NP, 'a nether_portal exists at the arrival point (the portal forcer built one)', NP);
  // #14389: the fights walk the player around the arrival portal, and 80 game ticks in the pane sent them home mid-hunt (the fortress search and
  // the return then ran in the Overworld). Scene setup: the portal timer is zeroed on every try of parts 2-4, so only the return step travels.
  const holdPortal = () => evs('MCL.Player.netherPortalTime=0; return 1');
  // ---------------------------------------------------------------- 4b. piglin barter: a piglin is placed 3 blocks away (scene setup, listed in the header); the ingot is handed over with the right button
  if (NP) {
    const before = await invOf();
    // #14389: the player arrives INSIDE the portal, whose pane the click's ray hits before anything behind it. Step out, and put the piglin on the same side of the pane.
    const axX = /nether_portal/.test(await B(`name(${NP[0] + 1},${NP[1]},${NP[2]})`)) || /nether_portal/.test(await B(`name(${NP[0] - 1},${NP[1]},${NP[2]})`));
    const at = await B('pos()'), pane = axX ? NP[2] + .5 : NP[0] + .5, side = (axX ? at[2] : at[0]) < pane ? -1 : 1;
    await walkTo(axX ? at[0] : pane + side * 1.5, axX ? pane + side * 1.5 : at[2], 0.4, 6000);
    const sp = await evs(`var P=MCL.Player, W=MCL.World, S=MCL.States, EL=MCL.EntityList, best=null;
      for (var r=3;r<=6&&!best;r++) for (var a=0;a<8&&!best;a++) { var x=Math.floor(P.x+Math.cos(a*0.785)*r), z=Math.floor(P.z+Math.sin(a*0.785)*r);
        for (var y=Math.floor(P.y)+2;y>=Math.floor(P.y)-3;y--) { var f=S.name(W.getBlock(x,y-1,z)), n1=S.name(W.getBlock(x,y,z)), n2=S.name(W.getBlock(x,y+1,z));
          if (((${axX ? 'z' : 'x'}+.5)-(${pane}))*(${side})>0&&n1==='air'&&n2==='air'&&!/air|lava|portal|fire|magma/.test(f)) { best=[x+.5,y,z+.5]; break; } } }
      if (!best) return null; var e=EL.spawn('piglin',best[0],best[1],best[2],{}); if(e) MCL.Piglin.setBaby(e,true); if(e) MCL.Piglin.setBaby(e,false); MCL.__pig=e; return e?best:null;`);   // a natural spawn is a baby 20% of the time (BABY_CHANCE) and a baby never barters: this step needs an adult
    ok(!!sp, 'a piglin stands in the Nether in front of the player', sp);
    if (sp) {
      await selectItem('gold_ingot');
      let given = false, seen = null;   // #14389: what the last click saw; it goes into the failure line (the hosted log keeps only the tail)
      for (let k = 0; k < 12 && !given; k++) {
        await holdPortal();
        if (k >= 3 && k % 3 === 0) { const pl = await evs(`var P=MCL.Player,e=MCL.__pig; if(!e||e.dead||e.removed) return 'gone'; var yw=P.yaw!=null?P.yaw:0,dx=-Math.sin(yw)*1.6,dz=Math.cos(yw)*1.6; e.x=P.x+dx; e.z=P.z+dz; e.y=P.y; e.vx=0;e.vy=0;e.vz=0; return [e.x,e.y,e.z,e.health,P.yaw]`); log('piglin attempt ' + k + ' pulled to the player ' + JSON.stringify(pl)); }
        if (k > 0) { await selectItem('gold_ingot'); await walkTo(await evs('return MCL.__pig.x'), await evs('return MCL.__pig.z'), 1.8, 1500); }
        await evs(`var e=MCL.__pig; MCL.__b.aim(e.x, e.y+(e.height||1.9)*0.5, e.z); return 1`); await sleep(300);
        seen = await evs(`var P=MCL.Player,e=MCL.__pig,I=MCL.Input,h=P.heldItem&&P.heldItem(); return { k:${k}, tick:MCL.Main.ticks, target:P.targetEntity?P.targetEntity.type:null, blockDist:P.hasTarget?P.blockDist:null, dist:Math.hypot(e.x-P.x,e.y-P.y,e.z-P.z), gone:!!(e.dead||e.removed), held:h?MCL.Items.nameOf(h.i):null, usingItem:!!P.usingItem, ui:!!I.uiOpen, locked:!!I.locked };`);
        await mdown('right'); await sleep(80); await mup('right'); await sleep(500);
        given = ((await invOf()).gold_ingot | 0) === 7;
      }
      ok(given, 'right-clicking the piglin with a gold ingot hands it over (8 -> 7)', { seen, inv: await invOf() });
      const adm = await ev('MCL.Piglin.isAdmiring(MCL.__pig)');
      ok(adm === true, 'the piglin admires the ingot', adm);
      // the barter lands after 119 ticks of admiring (game time): wait on a changed world, not the wall clock
      let got = null;
      for (let w = 0; w < 80 && !got; w++) {
        await sleep(500);
        got = await evs(`var e=MCL.__pig, o=MCL.EntityList.list, n=0; for (var i=0;i<o.length;i++) if (o[i].type==='item'&&Math.hypot(o[i].x-e.x,o[i].z-e.z)<12) n++; return (n>0||!MCL.Piglin.isAdmiring(e))?{items:n}:null;`);
      }
      ok(given && !!got, 'after admiring the piglin pays out a bartered item', got);
      await evs('MCL.EntityList.remove(MCL.__pig); return 1');   // the piglin has done its part; its AI would slow the headless tick rate for the return
    }
  }
  // ---------------------------------------------------------------- 4c. blaze rods: blazes are placed near the player (scene setup: the fortress trip is owed), killed with the sword by real left clicks (its health is set to 6 = one iron-sword hit, because the headless tick rate is slow); a rod drops 0-1 (killed by a player), so up to 8 blazes
  if (NP) for (const [MOB, DROP] of [['blaze','blaze_rod'],['enderman','ender_pearl']]) {
    await evs("MCL.Diff.set('easy'); return 1");
    await selectItem('iron_sword');
    let rods = 0, kills = 0; 
    for (let n = 0; n < 14 && !rods; n++) {
      await holdPortal();
      const sp = await evs(`var P=MCL.Player, W=MCL.World, S=MCL.States, best=null;
        for (var r=2;r<=5&&!best;r++) for (var a=0;a<8&&!best;a++) { var x=Math.floor(P.x+Math.cos(a*0.785)*r), z=Math.floor(P.z+Math.sin(a*0.785)*r);
          for (var y=Math.floor(P.y)+2;y>=Math.floor(P.y)-2;y--) { var f=S.name(W.getBlock(x,y-1,z));
            if (S.name(W.getBlock(x,y,z))==='air'&&S.name(W.getBlock(x,y+1,z))==='air'&&!/air|lava|portal|fire|magma/.test(f)) { best=[x+.5,y,z+.5]; break; } } }
        if (!best) return null; var e=MCL.EntityList.spawn('${MOB}',best[0],best[1],best[2],{}); if (e) e.health=6; MCL.__bz=e; return e?best:null;`);
      log(MOB + ' spawn ' + JSON.stringify(sp) + ' hp ' + await evs('var e=MCL.__bz; return e&&[e.health,e.dead,e.type]'));
      if (!sp) continue;
      for (let k = 0; k < 12; k++) {
        await holdPortal();
        const alive = await evs('var e=MCL.__bz; return !!e && !e.dead && e.health>0 && MCL.EntityList.list.indexOf(e)>=0');
        if (!alive) { kills++; break; }
        await evs('var e=MCL.__bz, P=MCL.Player; if (Math.hypot(e.x-P.x,e.z-P.z)>2.5) MCL.__b.aim(e.x,e.y+0.9,e.z); MCL.__b.aim(e.x, e.y+(e.height||1.8)*0.5, e.z); return 1');
        await walkTo(await evs('return MCL.__bz.x'), await evs('return MCL.__bz.z'), 1.6, 1500);
        await evs('var e=MCL.__bz; MCL.__b.aim(e.x, e.y+(e.height||1.8)*0.5, e.z); return 1');
        await mdown('left'); await sleep(80); await mup('left'); await sleep(550);
      }
      log('blaze after ' + await evs('var e=MCL.__bz; return e&&[e.health,e.dead,e.x,e.y,e.z,MCL.Player.x,MCL.Player.y,MCL.Player.z]'));
      await sleep(600);
      rods = (await invOf())[DROP] | 0;
    }
    ok(kills > 0, `a ${MOB} is killed with the sword by real left clicks`, { kills });
    ok(rods > 0, `the ${MOB} drops ${DROP} and the player picks it up`, await invOf());
    await evs(`MCL.Diff.set('peaceful'); var o=MCL.EntityList.list; for (var i=o.length-1;i>=0;i--) if (o[i].type==='${MOB}') MCL.EntityList.remove(o[i]); return 1`);
  }
  // ---------------------------------------------------------------- 4d. fortress: the nearest nether fortress is located from the structure table (as a /locate would), the player is put on its edge (scene setup: a ~300-block bridge trek is too slow headless), walks onto it with the W key, and the fortress monster list (blaze) is read there
  if (NP) {
    ok((await dim()) === 'the_nether', 'the player is still in the Nether after the barter and the fights', await dim());
    await holdPortal();
    const fort = await evs(`var ST=MCL.Structures, P=MCL.Player, best=null, bd=1e18, cx0=Math.floor(P.x)>>4, cz0=Math.floor(P.z)>>4;
      for (var cz=cz0-40; cz<=cz0+40; cz+=8) for (var cx=cx0-40; cx<=cx0+40; cx+=8) { var l=ST.startsNear(cx,cz);
        for (var i=0;i<l.length;i++) { var s=l[i]; if (s.def.name!=='fortress') continue; var p=s.pieces[0], x=(p.x0+p.x1)>>1, z=(p.z0+p.z1)>>1, d=(x-P.x)*(x-P.x)+(z-P.z)*(z-P.z); if (d<bd) { bd=d; best=[x,p.y1,z,Math.round(Math.sqrt(d))]; } } }
      return best;`);
    log('nearest fortress ' + JSON.stringify(fort));
    ok(!!fort, 'a nether fortress start is found near the portal', fort);
    if (fort) {
      const NPpos = await B('pos()');
      await evs(`var P=MCL.Player; P.x=${fort[0] + .5}; P.y=${fort[1] + 6}; P.z=${fort[2] + .5}; P.vx=P.vy=P.vz=0; return 1`);
      // the bricks are found by scanning the loaded fortress area for a nether_bricks block with 2 air cells above, and the player is set down on it
      await sleep(1000); await page.settleWorld({ tries: 120 });
      const brick = await evs(`var B=MCL.__b,P=MCL.Player,fx=${fort[0]},fz=${fort[2]},best=null,bd=1e9; for (var dx=-48;dx<=48;dx++) for (var dz=-48;dz<=48;dz++) for (var y=100;y>=32;y--) { var n=B.name(fx+dx,y,fz+dz); if (n!=='nether_bricks') continue; if (B.name(fx+dx,y+1,fz+dz)==='air'&&B.name(fx+dx,y+2,fz+dz)==='air') { var d=Math.abs(dx)+Math.abs(dz); if (d<bd) { bd=d; best=[fx+dx,y,fz+dz]; } } break; } return best;`);
      log('fortress brick ' + JSON.stringify(brick));
      ok(!!brick, 'nether_bricks of the fortress are generated in the Nether chunks at the fortress start', brick);
      if (brick) {
        // part 6: a short walked approach. A standable floor cell 6-14 blocks from the brick (same level +-2, 2 air above, no lava within 2) is found; the player is set there (scene setup) and walks to the brick with real keys.
        const start = await evs(`var B=MCL.__b,bx=${brick[0]},by=${brick[1]},bz=${brick[2]},best=null,bd=1e9; for (var dx=-14;dx<=14;dx++) for (var dz=-14;dz<=14;dz++) { var d=Math.hypot(dx,dz); if (d<6||d>14) continue; for (var y=by+2;y>=by-2;y--) { var n=B.name(bx+dx,y,bz+dz); if (n==='air') continue; if (n!=='netherrack'&&n!=='nether_bricks') break; if (B.name(bx+dx,y+1,bz+dz)!=='air'||B.name(bx+dx,y+2,bz+dz)!=='air') break; var lava=false; for (var ax=-2;ax<=2&&!lava;ax++) for (var az=-2;az<=2&&!lava;az++) for (var ay=-1;ay<=2;ay++) if (B.name(bx+dx+ax,y+ay,bz+dz+az)==='lava') lava=true; if (!lava&&d<bd) { bd=d; best=[bx+dx,y,bz+dz]; } break; } } return best;`);
        log('fortress approach start ' + JSON.stringify(start));
        if (start) {
          await evs(`var P=MCL.Player; P.x=${start[0] + .5}; P.y=${start[1] + 1.2}; P.z=${start[2] + .5}; P.vx=P.vy=P.vz=0; return 1`);
          await sleep(1500); await page.settleWorld({ tries: 60 });
          await walkTo(brick[0] + .5, brick[2] + .5, 1.2, 20000);
          const q = await B('pos()');
          log('after approach walk ' + JSON.stringify(q));
          ok(Math.hypot(q[0] - brick[0] - .5, q[2] - brick[2] - .5) <= 2.5, 'walked to the fortress bricks with real keys from ~10 blocks away', q);
        } else await evs(`var P=MCL.Player; P.x=${brick[0] + .5}; P.y=${brick[1] + 1.2}; P.z=${brick[2] + .5}; P.vx=P.vy=P.vz=0; return 1`);
      }
      let ground = null;
      log('chunks after tp ' + await page.settleWorld({ tries: 120 }));
      for (let w = 0; w < 120 && !ground; w++) {
        await sleep(500);
        ground = await evs(`var P=MCL.Player, x=Math.floor(P.x), z=Math.floor(P.z), y=Math.floor(P.y-0.05)-1, n=MCL.__b.name(x,y,z); return (P.onGround&&/^(nether_bricks|nether_brick_fence|nether_brick_stairs|nether_brick_slab|red_nether_bricks?)$/.test(n))?[x,y,z,n]:null;`);
        if (!ground && w % 20 === 19) log(await evs("var P=MCL.Player,W=MCL.World,c=[];for(var y=Math.floor(P.y);y>=40;y--)c.push(y+':'+MCL.__b.name(Math.floor(P.x),y,Math.floor(P.z)));return JSON.stringify([P.vy,P.onGround,W.dimension,MCL.Dim.cur,c.filter(function(q){return !/:air$/.test(q)}).slice(0,6)])")+' '+('fortress wait pos ' + JSON.stringify(await B('pos()')) + ' chunks ' + await ev('MCL.World.chunks.size') + ' below ' + await evs('var P=MCL.Player; return MCL.__b.name(Math.floor(P.x),Math.floor(P.y-0.05)-1,Math.floor(P.z))')));
      }
      ok(!!ground, 'the player stands on fortress bricks after dropping onto the fortress', ground);
      if (ground) {
        const a = await B('pos()'); await evs('MCL.Player.pitch=0; return 1'); await kd('w'); await sleep(1500); await ku('w'); await sleep(300);
        const b = await B('pos()');
        ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.5 , "walked on the fortress with W");
        const mons = await evs(`var l=MCL.Structures.spawnOverride(Math.floor(MCL.Player.x),Math.floor(MCL.Player.y),Math.floor(MCL.Player.z),'monster'); return l&&l.map(function(e){return e.type});`);
        ok(mons && mons.indexOf('blaze') >= 0, 'the fortress monster list at the player holds blaze', mons);
        // part 7: a generated blaze spawner. The loaded fortress area is scanned for a spawner block; its block entity must hold blaze, and with the player beside it the spawner's own tick must produce a blaze (no scene-placed mob)
        const spw = await evs(`var B=MCL.__b,fx=${fort[0]},fz=${fort[2]},r=[]; for (var dx=-64;dx<=64;dx++) for (var dz=-64;dz<=64;dz++) for (var y=120;y>=32;y--) if (B.name(fx+dx,y,fz+dz)==='spawner') { var be=MCL.BlockEntities.get(fx+dx,y,fz+dz); r.push([fx+dx,y,fz+dz,be&&be.entity,!!be,be&&be.type,MCL.Jobs&&MCL.Jobs.mode,!!MCL.Spawner]); } return r;`);
        log('fortress spawners ' + JSON.stringify(spw));
        ok(spw && spw.length > 0 && spw.some(s => s[3] && /blaze/.test(s[3])), 'the fortress holds a generated spawner whose entity is blaze', spw);
        // part 8: stand on the generated spawner; its own tick (requiredPlayerRange 16) must produce a blaze nearby, no scene-placed mob
        const sp0 = spw && spw.find(s => s[3] && /blaze/.test(s[3]));
        if (sp0) {
          await evs("MCL.Diff.set('easy'); return 1");
          const cnt = `var n=0,L=MCL.EntityList.list; for (var i=0;i<L.length;i++){var e=L[i]; if(e.type==='blaze'&&!e.dead&&Math.hypot(e.x-(${sp0[0]}),e.z-(${sp0[2]}))<12&&Math.abs(e.y-(${sp0[1]}))<8) n++;} return n;`;
          const n0 = await evs(cnt);
          await evs(`var P=MCL.Player; P.x=${sp0[0] + .5}; P.y=${sp0[1] + 1.2}; P.z=${sp0[2] + .5}; P.vx=P.vy=P.vz=0; return 1`);
          let n1 = n0;
          for (let w = 0; w < 120 && n1 <= n0; w++) { await sleep(1000); n1 = await evs(cnt); if (w % 10 === 9) log('spawner wait ' + w + 's blazes ' + n1 + ' delay ' + await evs(`var be=MCL.BlockEntities.get(${sp0[0]},${sp0[1]},${sp0[2]}); return be&&be.delay`)); }
          ok(n1 > n0, "the generated spawner's own tick produced a blaze beside the player", { n0, n1, sp0 });
        }
      }
      // back to the portal (scene setup) for the return trip. #14389: peaceful again first — the spawner's blazes followed and killed the
      // player on the way back (a dead player does not tick, so the portal never fired)
      await evs("MCL.Diff.set('peaceful'); var o=MCL.EntityList.list; for (var i=o.length-1;i>=0;i--) if (o[i].type==='blaze') MCL.EntityList.remove(o[i]); return 1");
      await evs(`var P=MCL.Player; P.x=${NPpos[0]}; P.y=${NPpos[1] + 0.5}; P.z=${NPpos[2]}; P.vx=P.vy=P.vz=0; return 1`);
      await sleep(3000);
    }
  }
  // ---------------------------------------------------------------- 5. come back through the same portal: step out, wait for the cooldown, step in
  if (NP) {
    // the portal axis: find which neighbours are portal
    const nx = (await B(`name(${NP[0] + 1},${NP[1]},${NP[2]})`)) === 'nether_portal' || (await B(`name(${NP[0] - 1},${NP[1]},${NP[2]})`)) === 'nether_portal';
    const ox = nx ? 0 : 3, oz = nx ? 3 : 0;
    await walkTo(NP[0] + .5 + ox, NP[2] + .5 + oz, 0.5, 6000);
    await sleep(3000);
    // PortalCooldown 300 ticks = 15 s of GAME time: a slow machine ticks fewer than 20/s, so wait on the counter, not on the wall clock
    for (let w = 0; w < 400 && (await ev("MCL.Player.netherPortalCooldown > 0")); w++) await sleep(500);
    log('cooldown over: ' + await ev('MCL.Player.netherPortalCooldown'));
    const e0 = await ev('MCL.Main.ticks'), tE2 = Date.now() + 240000;   // #14389: game ticks, as on the way out
    log('return: NP ' + JSON.stringify(NP) + ' axisX ' + nx + ' standing ' + JSON.stringify(await B('pos()')));
    while (Date.now() < tE2 && (await ev('MCL.Main.ticks')) - e0 < 800 && (await dim()) === 'the_nether') { await walkTo(NP[0] + .5, NP[2] + .5, 0.3, 15000, true); await sleep(1500); log('return try pos ' + JSON.stringify(await B('pos()')) + ' feet ' + await B('name(' + Math.floor((await B('pos()'))[0]) + ',' + Math.floor((await B('pos()'))[1]) + ',' + Math.floor((await B('pos()'))[2]) + ')') + ' portalCd ' + await ev('MCL.Player.netherPortalCooldown+"/"+MCL.Player.netherPortalTime') + ' hp ' + await ev('MCL.Player.health+(MCL.Player.dead?" DEAD":"")')); }
  }
  const d2 = await dim(); went.push(d2);
  ok(d2 === 'overworld', 'the same portal brings the player back to the Overworld', d2);
  for (let w = 0; w < 240 && (await ev('!!MCL.Player.portalPending')); w++) await sleep(500);
  await sleep(1500);
  const back = await B('pos()');
  ok(Math.hypot(back[0] - (x0 + 1.5), back[2] - (z0 + .5)) < 12, 'back beside the portal that was built', { back, x0, z0 });
  const snap = { mode: await ev('MCL.Player.mode'), lit, went, dim: d2, back: d2 === 'overworld' && Math.hypot(back[0] - (x0 + 1.5), back[2] - (z0 + .5)) < 12 };
  ok(tripDone(snap), 'PART 1 reached: built, lit, entered, travelled and returned through the portal in survival, through real input', snap);
} catch (e) { fails.push('threw: ' + (e && e.stack || e)); }
await finish();
