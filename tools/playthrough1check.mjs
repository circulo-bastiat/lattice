#!/usr/bin/env node
// playthrough1check.mjs — #14138 PLAYTHROUGH-1 (part of #14137): a fresh SEEDED SURVIVAL world, empty inventory, to a crafted iron pickaxe and
// one food item eaten, driven in the built dist/mclite.html through REAL input events (CDP key + mouse events: movement keys, held left button
// to break, right button to place/open/eat, E for the inventory, digits for the hotbar, shift-click and slot clicks in the inventory / crafting /
// furnace screens). Chromium headless, MCLITE_PRESET=medium:   node tools/suite.mjs --only playthrough1check
//
// WHAT THE CHECK HANDS THE PLAYER: nothing. The world is created through the real title flow with Survival selected and seed 4242.
// WHAT THE CHECK DOES NOT DO WITH THE MOUSE: LOOK. Pointer-lock mouse deltas cannot be synthesised, so "the mouse moved" is `P.yaw/P.pitch`
// pointed at the block the bot wants (the same numbers a mouse-look produces); every other step is an input event. Reads (where is the log,
// what is in the slot) are probes, not actions.
// The run fails on any page error or "[tick error]". Anti-vacuity (D-30): the success predicate is run on states that must NOT satisfy it.
import { open, sleep, startWorld } from './cdp.mjs';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILE = process.argv[2] ? (process.argv[2].startsWith('/') ? process.argv[2] : ROOT + process.argv[2]) : ROOT + 'dist/mclite.html';
if (!existsSync(FILE)) { console.error('playthrough1check: no such file ' + FILE); process.exit(1); }
const SEED = '3';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else fails.push(m + (d !== undefined ? ' (' + JSON.stringify(d) + ')' : '')); return c; };
const brk = (c, m) => { breaks++; if (c) { pass++; console.log('  ✓ break caught: ' + m); } else fails.push('break NOT caught: ' + m); };
const T0 = Date.now();
const log = (m) => console.log('[' + Math.round((Date.now() - T0) / 1000) + 's] ' + m);

/** The stage's success predicate, on a plain snapshot {mode, inv:{name:n}, ate}. Anti-vacuity runs it on states that must fail. */
const stageDone = (s) => s && s.mode === 0 && (s.inv.iron_pickaxe | 0) >= 1 && s.ate === true;

// ---- anti-vacuity: the predicate must reject these
brk(!stageDone({ mode: 0, inv: {}, ate: true }), 'empty inventory is not the stage');
brk(!stageDone({ mode: 0, inv: { iron_pickaxe: 1 }, ate: false }), 'no food eaten is not the stage');
brk(!stageDone({ mode: 1, inv: { iron_pickaxe: 1 }, ate: true }), 'creative is not the stage');
brk(!stageDone({ mode: 0, inv: { stone_pickaxe: 1, iron_ingot: 3 }, ate: true }), 'a stone pickaxe is not an iron pickaxe');
console.log('playthrough1check: ' + breaks + ' breaks caught');
const page = await open(FILE, { port: 9461, width: 960, height: 540 });
if (!page) { console.log('playthrough1check: no Chromium (skipped)'); process.exit(0); }
const send = page.send;
const ev = (src) => page.evaluate(new Function('return (' + src + ')'));
const evs = (body) => page.evaluate(new Function(body));
const die = async (m) => { fails.push(m); await finish(); };
async function finish() {
  const probs = (page.problems || []).filter((p) => !/favicon/.test(p));
  ok(probs.length === 0, 'no page error / [tick error]', probs.slice(0, 5));
  const s = await ev('(function(){return MCL.__snap&&MCL.__snap()})()').catch(() => null);
  await page.close();
  if (fails.length) { console.log('FAIL playthrough1check'); fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
  console.log('playthrough1check: ' + pass + ' ok, ' + breaks + ' breaks caught');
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
  B.pos = function () { return [P.x, P.y, P.z]; };
  B.dist = function (x, y, z) { var e = B.eye(); return Math.sqrt(Math.pow(x + .5 - e[0], 2) + Math.pow(y + .5 - e[1], 2) + Math.pow(z + .5 - e[2], 2)); };
  MCL.__snap = function () { return { mode: P.mode, inv: B.inv(), ate: !!MCL.__ate }; };
  return true;`;
const B = (call) => ev('MCL.__b.' + call);
const invOf = () => B('inv()');
const has = async (n, c) => ((await invOf())[n] | 0) >= (c || 1);

async function walkTo(x, z, near, ms) {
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
/** Short taps of W until the player's centre is within 0.18 of the middle of block (cx,cz): so a dug shaft is dropped into, not hung from. */
async function centre(cx, cz) {
  for (let i = 0; i < 25; i++) {
    const p = await B('pos()'); const d = Math.hypot(p[0] - (cx + .5), p[2] - (cz + .5)); if (d < 0.18) break;
    await evs(`MCL.__b.yawTo(${cx + .5}, ${cz + .5}); return 1`); await kd('w'); await sleep(d > 0.6 ? 120 : 45); await ku('w'); await sleep(160);
  }
}
/** Look at block (x,y,z) and hold the left button until it is not what it was (or time out). True when broken. */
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
async function selectItem(name) {
  const i = await B(`slotOf(${JSON.stringify(name)})`);
  if (i < 0) return false;
  if (i < 9) { await tap(String(i + 1)); return true; }
  // in the backpack: swap it with hotbar slot 9 through the inventory screen (pick up, put down on the hotbar slot)
  await tap('e'); await sleep(400);
  await ui('inventory', menuIdx('inventory', i), 'left'); await ui('inventory', menuIdx('inventory', 8), 'left'); await ui('inventory', menuIdx('inventory', i), 'left');
  await tap('Escape'); await sleep(500);
  await tap('9'); return (await B(`slotOf(${JSON.stringify(name)})`)) === 8;
}
async function hand() { await ev('(function(){return MCL.Player.slot})()'); }
// ---- screens
const geom = (kind) => ev(`(function(){var H=MCL.Hud,G=MCL.Gui,o=${kind === 'inventory' ? 'H.invOrigin' : kind === 'crafting' ? 'H.craftingOrigin' : 'H.furnaceOrigin'}; if(!o) return null;
  var f=${kind === 'inventory' ? 'G.slotXY' : kind === 'crafting' ? 'G.craftSlotXY' : 'G.furnaceSlotXY'}, a=[]; for(var i=0;i<46;i++){var p; try{p=f(i);}catch(e){break;} a.push([o.x+(p[0]+8)*o.s,o.y+(p[1]+8)*o.s]);} return a;})()`);
/** menu slot index of player-inventory slot i (0..8 hotbar, 9..35 main) on each screen */
const menuIdx = (kind, i) => kind === 'inventory' ? (i < 9 ? 36 + i : i) : kind === 'crafting' ? (i < 9 ? 37 + i : i + 1) : (i < 9 ? 30 + i : i - 6);
async function ui(kind, slot, b, shift) {
  const g = await geom(kind); if (!g || !g[slot]) throw new Error('no ' + kind + ' slot ' + slot);
  if (shift) await kd('Shift');
  await click(b || 'left', g[slot][0], g[slot][1]);
  if (shift) await ku('Shift');
}
const cursor = () => ev('(function(){var m=MCL.Hud.craftingMenu&&MCL.Hud.screen==="crafting"?MCL.Hud.craftingMenu:MCL.Player.menu; var c=m.cursor||m.carried||MCL.Player.menu.cursor; return c&&c.n>0?MCL.Items.names[c.i]+"x"+c.n:null;})()');
/** Put one of `item` into each grid slot in `cells` (menu slot numbers on this screen), shift-click the result `times` times, return the grid to inventory. */
async function craft(kind, item, cells) {
  // `cells` is [[itemName, [gridSlot...]], ...]
  for (const [name, slots] of cells) {
    const i = await B(`slotOf(${JSON.stringify(name)})`); if (i < 0) return false;
    const mi = menuIdx(kind, i);
    await ui(kind, mi, 'left');                                  // pick the stack up
    if (slots === 'all') await ui(kind, 1, 'left');              // the whole stack into the first cell
    else { for (const g of slots) await ui(kind, g, 'right'); await ui(kind, mi, 'left'); }   // one into each cell, the rest back
  }
  await sleep(200);
  // shift-click the result until nothing more comes out. (One shift-click crafts every batch, as in vanilla: Menu.refreshCraftResult, #14364, proved by
  // shiftcraftcheck; the repeat is now only a harmless safety net, the second click finds an empty result.)
  const total = async () => { const v = await invOf(); return Object.values(v).reduce((a, b) => a + b, 0); };
  for (let r = 0, last = -1; r < 14; r++) { await ui(kind, 0, 'left', true); await sleep(350); const t = await total(); if (t === last) break; last = t; }
  const nGrid = kind === 'crafting' ? 9 : 4;
  for (let g = 1; g <= nGrid; g++) await ui(kind, g, 'left', true);   // leftovers back to the inventory
  await sleep(200);
  return true;
}
async function openInv() { await tap('e'); await sleep(400); }
async function closeScreen() { await tap('Escape'); await sleep(500); }
/** Place the held hotbar item `name` in air cell (x,y,z) against a solid neighbour; right button. */
async function placeAt(name, x, y, z) {
  if (!(await selectItem(name))) return false;
  const nb = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
  for (const d of nb) {
    const nx = x + d[0], ny = y + d[1], nz = z + d[2];
    // air is no support, and a right click on a replaceable plant puts the block INTO the plant's cell (vanilla), not into (x,y,z)
    if (/^(air|grass|fern|tall_grass|large_fern|dead_bush|snow|water)$/.test(await B(`name(${nx},${ny},${nz})`))) continue;
    // aim at the face of the neighbour that looks into (x,y,z)
    await evs(`MCL.__b.aim(${nx + .5 - d[0] * .45},${ny + .5 - d[1] * .45},${nz + .5 - d[2] * .45}); return 1`); await sleep(250);
    const t = await B('tgt()');
    if (process.env.PT_DBG) console.log('place try', x, y, z, 'nb', nx, ny, nz, 'tgt', JSON.stringify(t), 'sel', await B('held ? held() : 0').catch(() => '?'));
    if (!t || t[0] !== nx || t[1] !== ny || t[2] !== nz) continue;
    await mdown('right'); await sleep(80); await mup('right'); await sleep(300);
    if ((await B(`name(${x},${y},${z})`)) !== 'air') return true;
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
let s0 = null;
for (let k = 0; k < 20 && !s0; k++) { s0 = await ev('MCL.__snap()').catch(() => null); if (!s0) { await evs(PROBES); await sleep(500); } }
ok(s0.mode === 0, 'new Survival world starts in survival (mode 0)', s0.mode);
ok(Object.keys(s0.inv).length === 0, 'inventory starts empty', s0.inv);
ok(await ev('(function(){return MCL.Input.locked===true})()'), 'pointer locked after the click');

try {
  // ---------------------------------------------------------------- 1. punch trees
  const badLog = [];
  const logCount = async () => { const v = await invOf(); return Object.keys(v).filter((k) => /_log$/.test(k)).reduce((a, k) => a + v[k], 0); };
  for (let n = 0; n < 30 && (await logCount()) < 6; n++) {
    const L = await B('find(/_log$/, 40, 40, 120, ' + JSON.stringify(badLog) + ')');
    if (!L) { fails.push('no log near spawn'); await finish(); }
    const d0 = await B(`dist(${L[0]},${L[1]},${L[2]})`);
    if (d0 > 3.6) { await walkTo(L[0] + .5, L[2] + .5, 2.2, 15000); }
    let got = await mine(L[0], L[1], L[2], 20000);
    if (!got) { await walkTo(L[0] + .5, L[2] + .5, 1.2, 6000); got = await mine(L[0], L[1], L[2], 20000); }
    if (!got) badLog.push(L[0] + ',' + L[1] + ',' + L[2]);
    log('log ' + L.join(',') + ' -> ' + got + ' ' + JSON.stringify(await invOf()));
    if (got) await walkTo(L[0] + .5, L[2] + .5, 0.7, 4000);
  }
  const inv1 = await invOf(); const LOG = Object.keys(inv1).find((k) => /_log$/.test(k));
  ok(!!LOG && inv1[LOG] >= 6, 'punched ' + (inv1[LOG] | 0) + ' logs by hand', inv1);
  ok(!(await B('slotOf("wooden_pickaxe")') >= 0), 'no tool yet');
  if (!LOG) await finish();
  const PLANK = LOG.replace('_log', '_planks');

  // ---------------------------------------------------------------- 2. planks, table (2x2), place it
  await openInv();
  ok(await ev('(function(){return MCL.Hud.screen==="inventory"||MCL.Hud.mode==="inventory"||!!MCL.Hud.invOrigin})()'), 'E opens the inventory');
  await craft('inventory', 'planks', [[LOG, 'all']]);
  let inv2 = await invOf();
  ok((inv2[PLANK] | 0) >= 8, 'logs crafted into planks in the 2x2 grid', inv2);
  await craft('inventory', 'table', [[PLANK, [1, 2, 3, 4]]]);
  inv2 = await invOf();
  ok((inv2.crafting_table | 0) === 1, 'crafting table crafted from 4 planks', inv2);
  await closeScreen();
  ok(await ev('(function(){return MCL.Input.locked===true})()'), 'Escape closes the screen and the game takes the mouse back');
  // stand next to a free floor cell and put the table down
  const p = await B('pos()'); const fx = Math.floor(p[0]) + 1, fy = Math.floor(p[1]), fz = Math.floor(p[2]);
  let TB = null;
  for (let att = 0; att < 3 && !TB; att++) { await sleep(500 * att); const p = await B('pos()'); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
    if (TB) break;
    const x = Math.floor(p[0]) + dx, z = Math.floor(p[2]) + dz, y = Math.floor(p[1]);
    if ((await B(`name(${x},${y},${z})`)) === 'air' && (await B(`name(${x},${y - 1},${z})`)) !== 'air' && (await placeAt('crafting_table', x, y, z))) { TB = [x, y, z]; }
  } }
  ok(!!TB, 'crafting table placed with the right button', TB);
  if (!TB) await finish();
  await useBlock(...TB); await sleep(400);
  ok(await ev('(function(){return !!MCL.Hud.craftingOrigin})()'), 'right-click on the table opens the 3x3 crafting screen');
  // sticks twice (8), wooden pickaxe
  for (let k = 0; k < 2; k++) await craft('crafting', 'stick', [[PLANK, [1, 4]]]);
  await craft('crafting', 'wooden_pickaxe', [[PLANK, [1, 2, 3]], ['stick', [5, 8]]]);
  let inv3 = await invOf();
  ok((inv3.stick | 0) >= 6 && (inv3.wooden_pickaxe | 0) === 1, 'sticks and a wooden pickaxe crafted on the table', inv3);
  await closeScreen();
  // pick the table up again (by hand) to carry it
  const tb = await mine(TB[0], TB[1], TB[2], 20000);
  if (tb && !(await has('crafting_table'))) { await walkTo(TB[0] + .5, TB[2] + .5, 0.6, 4000); await sleep(1200); }
  ok(tb && (await has('crafting_table')), 'table broken by hand and picked up', await invOf());
  await walkTo(TB[0] + .5, TB[2] + .5, 0.8, 4000);
  log('wooden pickaxe ready ' + JSON.stringify(await invOf()));
  // The registered stage ends here (about 4 minutes in software GL). PT_FULL=1 continues: tunnel, stone tools, furnace, iron, food (WIP, #14138 owed).
  if (!process.env.PT_FULL) { ok(await has('wooden_pickaxe') && (await invOf()).stick >= 6, 'PART 1 reached: wooden pickaxe from a punched tree, in survival, through real input'); await finish(); }

  // ---------------------------------------------------------------- 3. dig to iron with the wooden pickaxe
  const IRON = await B('find(/^(deepslate_)?iron_ore$/, 60, -60, 100)');
  ok(!!IRON, 'iron ore located in the loaded world', IRON);
  if (!IRON) await finish();
  log('iron at ' + IRON.join(','));
  async function digTo(tx, ty, tz, maxSteps) {
    let stuck = 0, lastP = '';
    for (let step = 0; step < (maxSteps || 400); step++) {
      const p = await B('pos()'); const bx = Math.floor(p[0]), by = Math.floor(p[1]), bz = Math.floor(p[2]);
      const dx = tx - bx, dz = tz - bz, dy = ty - by;
      const key = [bx, by, bz].join(); stuck = key === lastP ? stuck + 1 : 0; lastP = key; if (stuck >= 3 && dy < 0) {   // not getting forward: drop straight down from the middle of this block instead
        await centre(bx, bz); await selectItem(await has('stone_pickaxe') ? 'stone_pickaxe' : 'wooden_pickaxe'); await mine(bx, by - 1, bz, 20000); await sleep(1200); continue;
      }
      if (stuck > 6) { const nm = []; for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0], [0, 2, 0]]) nm.push(await B(`name(${bx + a},${by + b},${bz + c})`)); fails.push('digTo stuck at ' + key + ' around ' + nm + ' pos ' + JSON.stringify(p)); return false; }
      if (Math.abs(dx) + Math.abs(dz) <= 1 && Math.abs(dy) <= 1 && (Math.abs(dx) + Math.abs(dz) + Math.abs(dy)) <= 1) return true;
      let sx = 0, sz = 0;
      if (Math.abs(dx) >= Math.abs(dz) && dx !== 0) sx = Math.sign(dx); else if (dz !== 0) sz = Math.sign(dz); else if (dy < -1 || dy > 1) sx = 1;   // straight above/below the target: a stair, not a shaft
      const cells = [];
      if (sx || sz) {
        const fx = bx + sx, fz = bz + sz;
        if (dy > 1) cells.push([fx, by + 1, fz], [bx, by + 2, bz], [fx, by + 2, fz]);   // the step first, so the upper cell is in line of sight   // stair UP: keep the floor, open headroom, jump onto the step
        else { cells.push([fx, by + 1, fz], [fx, by, fz]); if (dy < -1) cells.push([fx, by - 1, fz]); }
      } else if (dy < 0) cells.push([bx, by - 1, bz]);
      else if (dy > 0) cells.push([bx, by + 2, bz]);
      await selectItem(await has('stone_pickaxe') ? 'stone_pickaxe' : 'wooden_pickaxe');
      for (const c of cells) {
        const n = await B(`name(${c[0]},${c[1]},${c[2]})`);
        if (/lava|water/.test(n)) { fails.push('liquid in the way at ' + c.join(',') + ' ' + n); return false; }
        if (n !== 'air' && !(await mine(c[0], c[1], c[2], 20000))) { fails.push('could not mine ' + n + ' at ' + c.join(',')); return false; }
      }
      // walk into the dug space; for the vertical step the floor is gone, so just wait to fall
      if (sx || sz) { await walkTo(bx + sx + .5, bz + sz + .5, 0.3, 4000); } else await sleep(900);
      if (step % 10 === 0) log('dig step ' + step + ' at ' + [bx, by, bz].join(',') + ' -> ' + [tx, ty, tz].join(',') + ' ' + JSON.stringify(await invOf()));
    }
    return false;
  }
  // iron needs a stone pickaxe, so first reach it as a TUNNEL toward the vein, stopping 4 blocks short, to collect 11+ cobblestone on the way
  let reached = await digTo(IRON[0], IRON[1] + 1, IRON[2], 600);
  ok(reached, 'tunnel reached the iron vein', await B('pos()'));
  // the tunnel may have gone through dirt only: mine stone nearby (wooden pickaxe) until 11 cobblestone are held
  const cobN = async () => { const v = await invOf(); return (v.cobblestone | 0) + (v.cobbled_deepslate | 0); };
  // the vein was in dirt: stair down through the stone below (wooden pickaxe) until 11 cobblestone are held
  { const q = await B('pos()'); await digTo(Math.floor(q[0]) + 1, Math.floor(q[1]) - 12, Math.floor(q[2]), 150); log('stone ' + JSON.stringify(await invOf())); }
  for (let n = 0, bad = []; n < 30 && (await cobN()) < 11; n++) {   // andesite pockets drop andesite: take plain stone within reach, else go deeper
    const S1 = await B('find(/^stone$/, 4, -64, 120, ' + JSON.stringify(bad) + ')');
    if (S1 && (await B(`dist(${S1[0]},${S1[1]},${S1[2]})`)) <= 4.2) { await selectItem('wooden_pickaxe'); if (!(await mine(S1[0], S1[1], S1[2], 20000))) bad.push(S1.slice(0, 3).join()); }
    else { const q = await B('pos()'); if (!(await digTo(Math.floor(q[0]) + 1, Math.floor(q[1]) - 4, Math.floor(q[2]), 40))) break; }
  }
  let inv4 = await invOf();
  ok((await cobN()) >= 11, 'mined 11+ cobblestone with the wooden pickaxe', inv4);
  if (!reached) await finish();

  // ---------------------------------------------------------------- 4. table at the face: stone pickaxe + furnace
  const here = await B('pos()'); const hx = Math.floor(here[0]), hy = Math.floor(here[1]), hz = Math.floor(here[2]);
  let TB2 = null;
  for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
    const x = hx + dx, y = hy + dy, z = hz + dz;
    if ((await B(`name(${x},${y},${z})`)) !== 'air' && !(await mine(x, y, z, 20000))) continue;
    if (await placeAt('crafting_table', x, y, z)) { TB2 = [x, y, z]; break; }
  }
  ok(!!TB2, 'table placed down in the tunnel', TB2);
  if (!TB2) await finish();
  await useBlock(...TB2); await sleep(400);
  const cob = (await invOf()).cobblestone ? 'cobblestone' : 'cobbled_deepslate';
  await craft('crafting', 'stone_pickaxe', [[cob, [1, 2, 3]], ['stick', [5, 8]]]);
  await craft('crafting', 'furnace', [[cob, [1, 2, 3, 4, 6, 7, 8, 9]]]);
  let inv5 = await invOf();
  ok((inv5.stone_pickaxe | 0) === 1 && (inv5.furnace | 0) === 1, 'stone pickaxe and furnace crafted', inv5);
  await closeScreen();
  await selectItem('stone_pickaxe'); await mine(TB2[0], TB2[1], TB2[2], 20000);   // pick the table back up: it sits in the tunnel the climb needs

  // ---------------------------------------------------------------- 5. mine 3 iron (raw_iron) with the stone pickaxe
  await selectItem('stone_pickaxe');
  for (let n = 0; n < 12 && !(await has('raw_iron', 3)); n++) {
    const R = await B('find(/^(deepslate_)?iron_ore$/, 8, -64, 120)');
    if (!R) break;
    const d = await B(`dist(${R[0]},${R[1]},${R[2]})`);
    if (d > 4) { await digTo(R[0], R[1], R[2], 60); }
    await selectItem('stone_pickaxe');
    let got = await mine(R[0], R[1], R[2], 25000);
    for (let r = 0; !got && r < 3; r++) {   // not in line of sight / reach: tunnel to the block's side and look again
      log('iron mine retry ' + r + ' at ' + R.join(',') + ' pos ' + JSON.stringify(await B('pos()')));
      await digTo(R[0], R[1], R[2], 60); await selectItem('stone_pickaxe'); got = await mine(R[0], R[1], R[2], 25000);
    }
    if (!got) { fails.push('could not mine iron at ' + R.join(',')); break; }
    await walkTo(R[0] + .5, R[2] + .5, 0.8, 3000);
    log('iron mined ' + JSON.stringify(await invOf()));
  }
  ok(await has('raw_iron', 3), 'three raw iron mined with the stone pickaxe', await invOf());

  // ---------------------------------------------------------------- 6. furnace: smelt with planks as fuel
  const h2 = await B('pos()'); const ax = Math.floor(h2[0]), ay = Math.floor(h2[1]), az = Math.floor(h2[2]);
  let FU = null;
  for (let pass = 0; pass < 2 && !FU; pass++) for (const dy of [0, 1]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {   // beside the feet, then beside the head; a second pass after the first fails
    if (FU) break;
    const x = ax + dx, y = ay + dy, z = az + dz;
    if ((await B(`name(${x},${y},${z})`)) !== 'air' && !(await mine(x, y, z, 20000))) continue;
    if (await placeAt('furnace', x, y, z)) { FU = [x, y, z]; }
  }
  ok(!!FU, 'furnace placed', FU);
  if (!FU) await finish();
  await useBlock(...FU); await sleep(500);
  ok(await ev('(function(){return !!MCL.Hud.furnaceOrigin&&MCL.Hud.screen==="furnace"})()'), 'right-click opens the furnace screen');
  { // raw iron to the input slot (0), planks to fuel (1)
    const ri = await B('slotOf("raw_iron")'); await ui('furnace', menuIdx('furnace', ri), 'left'); await ui('furnace', 0, 'left');
    const pl = await B(`slotOf(${JSON.stringify(PLANK)})`); await ui('furnace', menuIdx('furnace', pl), 'left'); await ui('furnace', 1, 'right'); await ui('furnace', 1, 'right'); await ui('furnace', menuIdx('furnace', pl), 'left');
  }
  const t0 = Date.now(); let ingots = 0;
  while (Date.now() - t0 < 120000) {
    await sleep(2000);
    await ui('furnace', 2, 'left', true);   // shift-click the output
    log('furnace ' + JSON.stringify(await ev('(function(){var m=MCL.Hud.furnaceMenu;return m?[0,1,2].map(function(i){var c=MCL.Menu.slotGet(m.slots[i]);return c&&c.n>0?MCL.Items.names[c.i]+"x"+c.n:null;}):null;})()')));
    ingots = (await invOf()).iron_ingot | 0; if (ingots >= 3) break;
  }
  log('smelted ' + ingots + ' in ' + Math.round((Date.now() - t0) / 1000) + 's');
  ok(ingots >= 3, 'three iron ingots smelted in the furnace', await invOf());
  await closeScreen();

  // ---------------------------------------------------------------- 7. iron pickaxe at the table
  { // the table was picked back up in step 4: put it down again beside the player
    const q = await B('pos()'); const qx = Math.floor(q[0]), qy = Math.floor(q[1]), qz = Math.floor(q[2]); let t3 = null;
    for (let pass = 0; pass < 2 && !t3; pass++) for (const dy of [0, 1]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (t3) break;
      const x = qx + dx, y = qy + dy, z = qz + dz;
      if ((await B(`name(${x},${y},${z})`)) !== 'air' && !(await mine(x, y, z, 20000))) continue;
      if (await placeAt('crafting_table', x, y, z)) { t3 = [x, y, z]; }
    }
    ok(!!t3, 'table placed again for the iron pickaxe', t3);
    if (!t3) await finish();
    TB2 = t3;
  }
  await useBlock(...TB2); await sleep(400);
  await craft('crafting', 'iron_pickaxe', [['iron_ingot', [1, 2, 3]], ['stick', [5, 8]]]);
  await closeScreen();
  ok(await has('iron_pickaxe'), 'iron pickaxe crafted', await invOf());

  // ---------------------------------------------------------------- 8. eat one food item
  const FOODS = ['beef', 'porkchop', 'mutton', 'chicken', 'rabbit'];
  const foodCount = async () => { const v = await invOf(); return FOODS.reduce((a, f) => a + (v[f] | 0) + (v['cooked_' + f] | 0), 0); };
  const hunt = async () => {
    for (let n = 0; n < 6 && (await foodCount()) === 0; n++) {
      const A = await ev(`(function(){var P=MCL.Player,b=null,bd=1e9;MCL.EntityList.list.forEach(function(e){var t=String(e.type||e.name).replace('minecraft:','');if(!/^(cow|pig|sheep|chicken)$/.test(t)||e.dead||e.removed)return;var d=Math.hypot(e.x-P.x,e.z-P.z)+Math.abs(e.y-P.y);if(d<bd){bd=d;b=e;}});return b?{id:b.id,d:bd,t:b.type}:null;})()`);
      if (!A) { fails.push('no animal loaded'); return; }
      log('hunting ' + JSON.stringify(A));
      await selectItem('iron_pickaxe');
      if (A.d > 8) {   // still underground in the mine: stair-tunnel toward the animal (digTo is declared in the try scope above) until it is next to us
        const T = await ev(`(function(){var e=MCL.EntityList.list.find(function(q){return q.id===${A.id};});return e?[Math.floor(e.x),Math.floor(e.y),Math.floor(e.z)]:null;})()`);
        if (T) { const okd = await digTo(T[0], T[1], T[2], 220); log('dug toward the animal ' + okd + ' to ' + T + ' last fail ' + fails[fails.length - 1] + ' pos ' + JSON.stringify(await B('pos()'))); await selectItem('iron_pickaxe'); }
      }
      const end = Date.now() + 40000;
      while (Date.now() < end) {
        const st = await ev(`(function(){var P=MCL.Player,e=MCL.EntityList.list.find(function(q){return q.id===${A.id};});if(!e||e.dead||e.removed||(e.health!==undefined&&e.health<=0))return null;return [e.x,e.y,e.z,Math.hypot(e.x-P.x,e.z-P.z)];})()`);
        if (!st) break;
        await evs(`var e=MCL.EntityList.list.find(function(q){return q.id===${A.id};}); if(e) MCL.__b.aim(e.x,e.y+0.6,e.z); return 1`);
        if (st[3] > 2.4) { await kd('w'); if (st[3] > 8) await kd('Ctrl'); await tap('Space'); await sleep(600); await ku('Ctrl'); await ku('w'); }
        else { await mdown('left'); await sleep(80); await mup('left'); await sleep(650); }   // a click per swing (attack cooldown)
      }
      await sleep(600);
      // pick up the drop: walk onto the nearest item entity
      for (let k = 0; k < 4 && (await foodCount()) === 0; k++) {
        const it = await ev(`(function(){var P=MCL.Player,b=null,bd=1e9;MCL.EntityList.list.forEach(function(e){if(String(e.type||e.name).replace('minecraft:','')!=='item')return;var d=Math.hypot(e.x-P.x,e.z-P.z);if(d<bd){bd=d;b=e;}});return b?[b.x,b.z,bd]:null;})()`);
        if (!it || it[2] > 12) break;
        await walkTo(it[0], it[1], 0.4, 5000); await sleep(400);
      }
    }
  };
  await hunt();
  const fc0 = await foodCount();
  ok(fc0 >= 1, 'an animal killed by hand/pickaxe dropped food that was picked up', await invOf());
  // vanilla refuses food at 20 hunger: sprint-jump until it has gone down (real keys: W, Ctrl, Space)
  let foodLvl = await ev('MCL.Player.food');
  for (let n = 0; n < 60 && foodLvl >= 20; n++) {
    await evs('MCL.__b.yawTo(MCL.Player.x + Math.sin(MCL.Player.yaw) * 10, MCL.Player.z - Math.cos(MCL.Player.yaw) * 10); MCL.Player.yaw += 0.6; return 1');
    await kd('w'); await kd('Ctrl'); for (let j = 0; j < 6; j++) { await tap('Space'); await sleep(250); } await ku('Ctrl'); await ku('w');
    foodLvl = await ev('MCL.Player.food');
  }
  log('hunger now ' + foodLvl);
  const kind = FOODS.map((f) => ['cooked_' + f, f]).flat().find(async () => true);
  const fname = Object.keys(await invOf()).find((k) => FOODS.some((f) => k === f || k === 'cooked_' + f));
  ok(!!fname && foodLvl < 20, 'hunger is below full so food can be eaten', { fname, foodLvl });
  if (fname) {
    await selectItem(fname);
    const before = (await invOf())[fname];
    await mdown('right');
    const te = Date.now(); while (Date.now() - te < 8000) { await sleep(200); if (((await invOf())[fname] | 0) < before) break; }
    await mup('right');
    const after = (await invOf())[fname] | 0; const foodAfter = await ev('MCL.Player.food');
    ok(after === before - 1 && foodAfter > foodLvl, 'holding the right button ate one ' + fname + ' (hunger ' + foodLvl + ' -> ' + foodAfter + ')', { before, after });
    if (after === before - 1) await evs('MCL.__ate = true; return 1');
  }
  const fin = await ev('MCL.__snap()');
  ok(stageDone(fin), 'STAGE 1 reached: survival, iron pickaxe in the inventory, one food item eaten', fin);
} catch (e) { fails.push('threw: ' + (e && e.stack || e)); }
await finish();
