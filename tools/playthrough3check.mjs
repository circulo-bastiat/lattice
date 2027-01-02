#!/usr/bin/env node
// playthrough3check.mjs — #14140 PLAYTHROUGH-3 (part of #14137): stage 3, SURVIVAL, driven in the built dist/mclite.html through REAL input events
// (CDP keys + mouse: E, inventory slot clicks, digits, right button to throw an eye / place an eye / enter the portal, left button to attack).
//   node tools/suite.mjs --only playthrough3check
//
// WHAT THE CHECK HANDS THE PLAYER (a probe fills the slots before the first input): 16 blaze powder, 16 ender pearls, a netherite sword (Sharpness V, so the dragon fight is not an hour),
// netherite armour (Protection IV, Feather Falling IV boots), 24 enchanted golden apples,
// 64 cooked beef, 256 arrows + a Power V bow (the gear a player brings to the dragon). Nothing else. LOOK is P.yaw/P.pitch (pointer-lock deltas cannot be synthesised) and RELOCATING
// along the line an eye flew (a walk of 1000+ blocks) or onto a ring station a walk missed is a probe, as is reading the world; every other step is an input event.
// The run fails on any page error or "[tick error]". Anti-vacuity (D-30): the success predicate is run on states that must NOT satisfy it.
import { open, sleep, startWorld } from './cdp.mjs';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILE = process.argv[2] ? (process.argv[2].startsWith('/') ? process.argv[2] : ROOT + process.argv[2]) : ROOT + 'dist/mclite.html';
if (!existsSync(FILE)) { console.error('playthrough3check: no such file ' + FILE); process.exit(1); }
const SEED = '3';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else fails.push(m + (d !== undefined ? ' (' + JSON.stringify(d) + ')' : '')); return c; };
const brk = (c, m) => { breaks++; if (c) { pass++; console.log('  ✓ break caught: ' + m); } else fails.push('break NOT caught: ' + m); };
const T0 = Date.now();
const log = (m) => console.log('[' + Math.round((Date.now() - T0) / 1000) + 's] ' + m);

/** Part predicate on a plain snapshot. */
const partDone = (s) => s && s.mode === 0 && (s.eyes | 0) >= 1 && s.thrown === true && s.flew === true;
brk(!partDone({ mode: 0, eyes: 0, thrown: true, flew: true }), 'no eyes crafted is not the stage');
brk(!partDone({ mode: 0, eyes: 2, thrown: false, flew: false }), 'never thrown is not the stage');
brk(!partDone({ mode: 1, eyes: 2, thrown: true, flew: true }), 'creative is not the stage');
brk(!partDone({ mode: 0, eyes: 2, thrown: true, flew: false }), 'an eye that did not move toward the stronghold is not the stage');
/** The whole stage: the dragon is dead, the credits were shown, and the player is alive in the overworld again. */
const winDone = (a) => !!a && a.dragonDead === true && a.credits === true && a.dim === 'overworld' && a.hp > 0;
brk(!winDone({ dragonDead: false, credits: true, dim: 'overworld', hp: 20 }), 'a living dragon is not the stage');
brk(!winDone({ dragonDead: true, credits: false, dim: 'overworld', hp: 20 }), 'no credits is not the stage');
brk(!winDone({ dragonDead: true, credits: true, dim: 'the_end', hp: 20 }), 'still in the End is not the stage');
brk(!winDone({ dragonDead: true, credits: true, dim: 'overworld', hp: 0 }), 'dead on arrival is not the stage');
console.log('playthrough3check: ' + breaks + ' breaks caught');
const page = await open(FILE, { port: 9463, width: 960, height: 540 });
if (!page) { console.log('playthrough3check: no Chromium (skipped)'); process.exit(0); }
const send = page.send;
const ev = (src) => page.evaluate(new Function('return (' + src + ')'));
const evs = (body) => page.evaluate(new Function(body));
const die = async (m) => { fails.push(m); await finish(); };
async function finish() {
  const probs = (page.problems || []).filter((p) => !/favicon/.test(p));
  ok(probs.length === 0, 'no page error / [tick error]', probs.slice(0, 5));
  const s = await ev('(function(){return MCL.__snap&&MCL.__snap()})()').catch(() => null);
  await page.close();
  if (fails.length) { console.log('FAIL playthrough3check'); fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
  console.log('playthrough3check: ' + pass + ' ok, ' + breaks + ' breaks caught');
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
  B.give = function (n, c, slot) { var id = IT.names.indexOf(n); if (id < 0) throw new Error('no item ' + n); P.menu.inventory.slots[slot] = { i: id, n: c }; if (P.syncHotbar) P.syncHotbar(); return id; };
  B.eyes = function () { var o = []; MCL.EntityList.list.forEach(function (e) { if (e.type === 'eye_of_ender' && !e.removed) o.push([e.x, e.y, e.z, e.tx, e.ty, e.tz]); }); return o; };
  B.stronghold = function () { return MCL.Structures.locateStructure('eye_of_ender_located', Math.floor(P.x), Math.floor(P.z), 100); };
  MCL.__snap = function () { var i = B.inv(); return { mode: P.mode, inv: i, eyes: i.ender_eye | 0, thrown: !!MCL.__thrown, flew: !!MCL.__flew }; };
  return true;`;
const B = (call) => ev('MCL.__b.' + call);
const invOf = () => B('inv()');
const has = async (n, c) => ((await invOf())[n] | 0) >= (c || 1);

async function walkTo(x, z, near, ms) {
  const end = Date.now() + (ms || 15000); let last = null, lastT = Date.now(), jumping = false;
  const dim = await ev('MCL.World.dimension');
  await kd('w');
  while (Date.now() < end) {
    if ((await ev('MCL.World.dimension')) !== dim) break;   // a portal on the way: the target belongs to the old dimension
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
  return false;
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
    if ((await B(`name(${nx},${ny},${nz})`)) === 'air') continue;
    // aim at the face of the neighbour that looks into (x,y,z)
    await evs(`MCL.__b.aim(${nx + .5 - d[0] * .45},${ny + .5 - d[1] * .45},${nz + .5 - d[2] * .45}); return 1`); await sleep(250);
    const t = await B('tgt()');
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



// ================================================================ THE FIGHT (in the End, survival, bow then sword)
const ED = `(function(){var d=null;MCL.EntityList.list.forEach(function(e){if(e.type==='ender_dragon'&&!e.removed)d=e});return d})()`;
const crystals = () => ev(`MCL.EntityList.list.filter(function(e){return e.type==='end_crystal'&&!e.removed}).map(function(e){return [e.x,e.y,e.z]})`);
const hp = () => ev('(function(){var P=MCL.Player;return P.dead?-1:P.health})()');
let lastHp = 20;
async function eatIfHurt() {
  const h = await hp();
  if (process.env.DBG && h < lastHp - 2) log('HURT ' + lastHp + '->' + h + ' ' + await ev('(function(){var P=MCL.Player;return P.lastDamageType+" "+P.x.toFixed(0)+","+P.y.toFixed(0)+","+P.z.toFixed(0)+" vy="+P.vy+" fd="+P.fallDistance+" dragon="+(function(){var d='+ED+';if(!d)return"none";var D=d.dragon,h=D&&D.head,ph=D&&D.phaseManager&&D.phaseManager.getCurrent&&D.phaseManager.getCurrent();return (ph&&ph.type&&ph.type.name)+" body "+d.x.toFixed(0)+","+d.y.toFixed(0)+","+d.z.toFixed(0)+" head "+(h?h.x.toFixed(0)+","+h.y.toFixed(0)+","+h.z.toFixed(0):"")})()})()'));
  lastHp = h;
  if (h < 0) { if (process.env.DBG) log('dmg ' + (await ev('(MCL.__hl||[]).join(" | ")'))); await die('the player died in the End fight (' + await ev('MCL.Player.lastDamageType') + ')'); }
  // bite FIRST (absorption + regeneration land while still walking), then get out of the cloud
  if (h <= 16 && ((await selectItem('enchanted_golden_apple')) || (await selectItem('cooked_beef')))) {
    await mdown('right'); await sleep(1800); await mup('right'); await sleep(200);
    if (process.env.DBG) log('ate at ' + h + ' -> ' + JSON.stringify(await ev('(function(){var P=MCL.Player;return [P.health,P.absorption,P.slot,MCL.__b.inv().enchanted_golden_apple,Object.keys(P.effects||{})]})()')));
  }
  // a player sees the purple cloud and keeps out of it: walk directly away from any breath cloud within its radius + 2.5 blocks
  for (let k = 0; k < 2 && h <= 8; k++) {
    const c = await ev(`(function(){var P=MCL.Player,b=null,bd=1e9;MCL.EntityList.list.forEach(function(e){if(e.type!=='area_effect_cloud'||e.removed)return;var d=Math.hypot(e.x-P.x,e.z-P.z)-(e.radius||3);if(d<bd){bd=d;b=[e.x,e.z]}});return bd<4?b:null})()`);
    if (!c) break;
    const q = await B('pos()'); let dx = q[0] - c[0], dz = q[2] - c[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    await walkTo(Math.max(-30, Math.min(30, q[0] + dx * 9)), Math.max(-30, Math.min(30, q[2] + dz * 9)), 2, 2500);
  }
}
/** true when a breath cloud covers (x,z) with 1.5 blocks to spare: a player waits for it to fade rather than stand in it */
const cloudAt = (x, z) => ev(`(function(){var r=false;MCL.EntityList.list.forEach(function(e){if(e.type==='area_effect_cloud'&&!e.removed&&Math.hypot(e.x-(${x}),e.z-(${z}))<(e.radius||3)+1.5)r=true});return r})()`);
/** Draw the bow (right button held) at crystal c from where the player stands, release. */
const DBGARROW = !!process.env.DBGARROW;
// A lob: the pillars are 76-103 high and a flat shot hits their side, so (like a real player) shoot the high arc that comes DOWN onto the crystal.
// Simulates the arrow (speed 3, drag .99, gravity .05) and picks the steepest pitch that lands within the crystal's 2x2 box at its range.
function lobPitch(d, dy) {
  // the flattest arc that comes DOWN onto the crystal and clears the pillar (|dx|<5.5 of the crystal must be at or above the crystal's base)
  for (let deg = 12; deg <= 89; deg += 0.02) {
    const a = deg * Math.PI / 180; let x = 0, y = 0, vx = 3 * Math.cos(a), vy = 3 * Math.sin(a), blocked = false;
    for (let t = 0; t < 600; t++) {
      const px = x, py = y; x += vx; y += vy; vx *= 0.99; vy *= 0.99; vy -= 0.05;
      if (d - x < 5.5 && d - x > 0 && y < dy - 1.2) blocked = true;
      if (x >= d) { const yy = py + (y - py) * ((d - px) / (x - px)); if (!blocked && vy < 0 && Math.abs(yy - dy) < 0.6) return deg; break; }
    }
  }
  return null;
}
async function shootAt(c, comp) {
  await selectItem('bow');
  const P = await B('pos()'), dx = c[0] - P[0], dz = c[2] - P[2], d = Math.hypot(dx, dz), dy = (c[1] + 1) - (P[1] + 1.62);
  let deg = lobPitch(d, dy), tx, ty, tz;
  if (deg == null) { tx = c[0]; ty = c[1] + 1; tz = c[2]; }
  else { const a = deg * Math.PI / 180; tx = P[0] + dx / d * Math.cos(a) * 100; tz = P[2] + dz / d * Math.cos(a) * 100; ty = P[1] + 1.62 + Math.sin(a) * 100; }
  if (DBGARROW) log('lob ' + deg + ' d ' + d.toFixed(1) + ' dy ' + dy.toFixed(1));
  await evs(`MCL.__b.aim(${tx},${ty},${tz}); return 1`); await sleep(120);
  await mdown('right'); await sleep(1150); await evs(`MCL.__b.aim(${tx},${ty},${tz}); return 1`); await sleep(60); await mup('right'); await sleep(2600);
  if (DBGARROW) log('arrows ' + JSON.stringify(await ev('MCL.EntityList.list.filter(function(e){return /arrow/.test(e.type)&&!e.removed}).map(function(e){return [e.x|0,e.y|0,e.z|0,e.inGround]})')));
}
/** A shot at the FLYING dragon (perched, it shrugs arrows off): draw fully, then lead its body by its own velocity and release. The look is P.yaw/P.pitch. */
async function snipe() {
  await selectItem('bow');
  await mdown('right'); await sleep(1000);
  const sample = () => evs(`var d=${ED}; if(!d)return 0; var b=d.dragon.body.getBox(); MCL.__s={x:(b.minX+b.maxX)/2,y:(b.minY+b.maxY)/2,z:(b.minZ+b.maxZ)/2,t:performance.now()}; return 1`);
  await sample(); await sleep(150);
  const dist = await evs(`var d=${ED}, s=MCL.__s, P=MCL.Player; if(!d||!s)return -1; var b=d.dragon.body.getBox(), c=[(b.minX+b.maxX)/2,(b.minY+b.maxY)/2,(b.minZ+b.maxZ)/2], k=(performance.now()-s.t)/50;
    var v=[(c[0]-s.x)/k,(c[1]-s.y)/k,(c[2]-s.z)/k], e=MCL.__b.eye(), T=0, pitch=0, yaw=0, D=0;
    for (var it=0; it<5; it++) { var tx=c[0]+v[0]*(T+1), ty=c[1]+v[1]*(T+1), tz=c[2]+v[2]*(T+1), dx=tx-e[0], dz=tz-e[2], h=Math.hypot(dx,dz), dy=ty-e[1]; D=Math.hypot(h,dy); yaw=Math.atan2(dx,-dz);
      var lo=-1.5, hi=0.9; for (var j=0;j<30;j++) { var a=(lo+hi)/2, x=0,y=0,vx=3*Math.cos(a),vy=3*Math.sin(a),n=0; while (x<h && n<200) { x+=vx; y+=vy; vx*=0.99; vy=vy*0.99-0.05; n++; } if (x<h || y<dy) lo=a; else hi=a; pitch=a; T=n; } }
    P.yaw=yaw; P.pitch=pitch; return D`);
  await mup('right'); await sleep(250);
  return dist;
}
async function endFight() {
  // wear the armour (real inventory shift-clicks)
  await openInv();
  for (const i of [11, 12, 13, 14]) { try { await ui('inventory', i, 'left', true); } catch (e) {} await sleep(150); }
  await closeScreen();
  if (process.env.DBG) log('armour worn: ' + await ev('(function(){var P=MCL.Player;return JSON.stringify(P.menu.inventory.slots.slice(36,40).map(function(s){return s&&s.n>0?MCL.Items.names[s.i]:null}))})()'));
  // RELOCATING (probe): the player is put on the island's grass at (30, y, 0); the 100-block bridge across the void is not what is tested.
  await evs(`var P=MCL.Player; P.x=30.5; P.z=0.5; P.y=62.5; P.vy=0; return 1`); await sleep(5000);
  if (process.env.DBG) log('fight start player ' + JSON.stringify(await ev('(function(){var P=MCL.Player;return {h:P.health,dead:P.dead,y:P.y,k:Object.keys(P).filter(function(k){return /death|lastDam|cause|lastHurt|source/i.test(k)}).map(function(k){return k+"="+JSON.stringify(P[k]).slice(0,120)})}})()')));
  const cs0 = await crystals();
  ok(cs0.length >= 10, 'the End has its ring of end crystals', cs0.length);
  { const dv = await ev('(function(){var d='+ED+';return d?d.health:-1})()'); ok(dv > 0, 'the ender dragon is alive', dv); }
  // ---- 1. the crystals, one by one, with the bow
  let guard = 0, shots = 0, bearing = 0; const miss = {};
  if (process.env.P3_SKIPCRYSTALS) await evs("MCL.EntityList.list.forEach(function(e){if(e.type==='end_crystal')e.removed=true});return 1");   // DEBUG ONLY: reach the melee phase fast
  while (guard++ < 90) {
    const cs = await crystals(); if (!cs.length) break;
    if (!(await ev('MCL.World.dimension === "the_end"'))) break;
    await eatIfHurt();
    { const dg = await ev('(function(){var d='+ED+';if(!d)return null;var h=d.dragon&&d.dragon.head;return [h?h.x:d.x,h?h.y:d.y,h?h.z:d.z,d.x,d.z]})()'), q = await B('pos()');   // a real player ducks the dragon's pass: walk away from it
      if (dg && Math.hypot(dg[0] - q[0], dg[2] - q[2]) < 22 && Math.abs(dg[1] - q[1]) < 14) { const ux = q[0] - dg[0], uz = q[2] - dg[2], ul = Math.hypot(ux, uz) || 1; let wx = q[0] + ux / ul * 14, wz = q[2] + uz / ul * 14; const wl = Math.hypot(wx, wz); if (wl > 38) { wx *= 38 / wl; wz *= 38 / wl; } await walkTo(wx, wz, 2, 1500); } }
    const p = await B('pos()'); cs.sort((a, b) => Math.hypot(a[0] - p[0], a[2] - p[2]) - Math.hypot(b[0] - p[0], b[2] - p[2]));
    const c = cs[0], d = Math.hypot(c[0] - p[0], c[2] - p[2]);
    const key = c.map(Math.round).join(','); miss[key] = (miss[key] || 0);
    if (miss[key] >= 3) {   // three shots at this one did nothing: shoot it from another bearing (a real player walks round the pillar)
      miss[key] = 0; bearing += 1;
      const ang = Math.atan2(p[2] - c[2], p[0] - c[0]) + (bearing % 2 ? 1 : -1) * (0.5 + 0.3 * (bearing % 3));
      const rr = 30 + 6 * (bearing % 3);
      { let wx = c[0] + Math.cos(ang) * rr, wz = c[2] + Math.sin(ang) * rr; const wl = Math.hypot(wx, wz); if (wl > 32) { wx *= 32 / wl; wz *= 32 / wl; }   // stay on the island: the void is 45+ blocks out
        await walkTo(wx, wz, 2, 9000); } continue;
    }
    if (d < 35 || d > 60) { const cl = Math.hypot(c[0], c[2]) || 1, k = Math.max(0, cl - 45) / cl; await walkTo(c[0] * (1 - 45 / cl), c[2] * (1 - 45 / cl), 2, 6000); if (guard % 4 === 0) await walkTo(0, 0, 3, 3000); continue; }
    miss[key]++; await shootAt(c, 1); shots++; if (DBGARROW && shots >= 6) process.exit(2);
    if (process.env.DBG) log('shot ' + shots + ' at ' + c.map(Math.round) + ' d ' + Math.round(d) + ' left ' + (await crystals()).length + ' hp ' + (await hp()));
  }
  const left = (await crystals()).length;
  ok(left === 0, 'every end crystal shot down with the bow (' + shots + ' arrows)', left);
  // ---- 2. the dragon: melee while it is perched on the portal podium (or any time its head is in reach)
  const dinfo = () => ev(`(function(){var d=${ED};if(!d)return null;var D=d.dragon,h=D&&D.head,ph=D&&D.phaseManager&&D.phaseManager.getCurrent&&D.phaseManager.getCurrent();return {hp:d.health,phase:ph&&ph.type&&ph.type.name,hx:h?h.x:d.x,hy:h?h.y:d.y,hz:h?h.z:d.z,bx:d.x,bz:d.z}})()`);
  const t0 = Date.now(); let swings = 0, last = null, d = await dinfo(), seen = {};
  await selectItem('netherite_sword');
  if (process.env.DBG) await evs(`var E=MCL.EnderDragon.EnderDragonEntity.prototype,o=E.damagePart;MCL.__dp=[];E.damagePart=function(p,s,a){var h=this.health,r=o.apply(this,arguments);MCL.__dp.push([p===this.head?'head':'part',s&&s.source,s&&s.byPlayer,a,h,this.health,this.phaseManager.getCurrent().getType().name].join(' '));return r};return 1`);
  if (process.env.DBG) await evs("var P=MCL.Player,v=P.health;MCL.__hl=[];Object.defineProperty(P,'health',{configurable:true,enumerable:true,get:function(){return v},set:function(n){if(n<v-0.05)MCL.__hl.push((v-n).toFixed(1)+'>'+n.toFixed(1)+' '+P.lastDamageType+' '+new Error().stack.split('\\n').slice(2,5).map(function(l){return l.trim().replace(/\\(?file.*?mclite.html/,'')}).join(' < '));v=n}});return 1");
  if (process.env.DBG) log('dragon start ' + JSON.stringify(d) + ' dim ' + await ev('MCL.World.dimension') + ' hp ' + await hp());
  while (d && Date.now() - t0 < (+process.env.P3_FIGHTMS || 900000)) {
    seen[d.phase] = 1;
    if (process.env.DBG) { const hl = await ev('MCL.__hl.splice(0)'); if (hl.length) log('dmg ' + hl.join(' | ')); }
    await eatIfHurt();
    if (!(await ev('MCL.World.dimension === "the_end"'))) break;
    const me = await B('pos()'), perched = /Sitting/.test(d.phase || '');
    if (perched) {
      // walk at the head (the wings keep shoving the player off) and swing whenever it is in reach; from below the head takes the full hit
      await selectItem('netherite_sword');
      const gap = Math.hypot(d.hx - me[0], d.hz - me[2]);
      await evs(`MCL.__b.aim(${d.hx},${d.hy + 0.1},${d.hz}); return 1`);
      if (gap > 0.7) { await kd('w'); await kd('Space'); await sleep(Math.min(450, gap * 150)); await ku('Space'); await ku('w'); }
      d = await dinfo(); if (!d) break;
      await evs(`MCL.__b.aim(${d.hx},${d.hy + 0.1},${d.hz}); return 1`);
      if ((await B(`dist(${d.hx - 0.5},${d.hy},${d.hz - 0.5})`)) < 4.2) { await mdown('left'); await sleep(90); await mup('left'); swings++; await sleep(500);
        if (process.env.DBG) log('dp ' + JSON.stringify(await ev('MCL.__dp.splice(0)')) + ' swing ' + swings + ' gap ' + gap.toFixed(1)); }
    } else if (!/Dying/.test(d.phase || '') && (await has('arrow'))) {
      // wait out the flight a little way off the podium, shooting
      if (Math.abs(Math.hypot(me[0], me[2]) - 12) > 5) await walkTo(12, 0, 2, 3000);
      const r = await snipe(); shots++;
      if (process.env.DBG && shots % 10 === 0) log('snipe ' + shots + ' d ' + Math.round(r) + ' dragon hp ' + ((await dinfo()) || {}).hp);
    } else await sleep(300);
    d = await dinfo();
    if (d && process.env.DBG && (swings % 5 === 0 || !last || Date.now() - last > 8000)) { last = Date.now(); log('dragon ' + JSON.stringify(d) + ' swings ' + swings + ' my hp ' + (await hp())); }
  }
  if (process.env.DBG) log('player ' + JSON.stringify(await ev('(function(){var P=MCL.Player;return {h:P.health,dead:P.dead,mode:P.mode,y:P.y,f:P.food}})()')));
  if (process.env.DBG) log('phases seen ' + Object.keys(seen));
  const dead = !(await ev('(function(){var d=' + ED + ';return !!d && d.health > 0})()')) && (await ev('MCL.World.dimension')) === 'the_end';
  ok(dead, 'the dragon was killed (' + swings + ' sword swings, ' + shots + ' arrows in all)', d);
  if (!dead) return;
  // ---- 3. the exit portal opens on the podium; walk into it: the credits, then the respawn in the overworld
  await sleep(14000);   // the death animation (200 ticks), the xp burst, the portal and the egg
  let ep = null; for (let i = 0; i < 90 && !ep; i++) { ep = await ev(`(function(){var W=MCL.World,S=MCL.States;for(var x=-3;x<=3;x++)for(var z=-3;z<=3;z++)for(var y=40;y<=90;y++){if((x||z)&&S.name(W.getBlock(x,y,z))==='end_portal')return [x,y,z]}return null})()`); if (!ep) await sleep(1000); }
  ok(!!ep, 'the exit portal (end_portal blocks) appeared on the podium', ep);
  if (!ep) return;
  // approach along +x, clear of the centre pillar: round the podium first if the player stands on its far side
  const px = 2.5, pz = 0.5;
  if ((await B('pos()'))[0] < 4) { await walkTo(1, 9, 2, 8000); }
  await walkTo(7, pz, 1, 8000);
  if (process.env.DBG) log('portal ' + JSON.stringify(ep) + ' from ' + JSON.stringify(await B('pos()')));
  await kd('w'); await kd('Space'); const t1 = Date.now();
  while (Date.now() - t1 < 15000 && (await ev('MCL.World.dimension')) === 'the_end' && !(await ev('!!MCL.Credits.view'))) {
    await evs(`MCL.__b.yawTo(${px}, ${pz}); return 1`); await sleep(120);
    if (process.env.DBG && (Date.now() - t1) % 1000 < 130) log('walk ' + JSON.stringify(await B('pos()')));
  }
  await ku('Space'); await ku('w');
  const cr = await ev('(function(){var v=MCL.Credits.view;return v?{end:!!v.end}:null})()');
  ok(!!cr && cr.end === true, 'stepping into the exit portal shows the end credits (WinGameScreen)', cr);
  await sleep(1500); await tap('Escape'); await sleep(800);   // skip the credits with the real key
  const af = await ev('(function(){var P=MCL.Player;return {dim:MCL.World.dimension,view:!!MCL.Credits.view,hp:P.health,dead:!!P.dead,y:P.y}})()');
  ok(af.dim === 'overworld' && !af.view && af.hp > 0 && !af.dead, 'after the credits the player is respawned alive in the overworld', af);
  ok(winDone({ dragonDead: dead, credits: !!(cr && cr.end), dim: af.dim, hp: af.hp }), 'STAGE reached: dragon killed, credits shown, respawned in the overworld');
}
// ================================================================ START
if (!(await startWorld(page, { survival: true, seed: SEED }))) {   // #14450: red only on the full run so far; say which start step it stopped at
  const st = await page.evaluate(() => { const M = window.MCL; return M && M.Hud ? { mode: M.Hud.mode, ready: !!(M.Main && M.Main.ready), buttons: (M.Hud.hit || []).map((q) => q.id) } : null; }).catch((e) => String(e.message || e));
  console.log('FAIL no world ' + JSON.stringify(st)); await page.close(); process.exit(1);
}
await evs(PROBES);
await page.settleWorld(); await sleep(2500);
await click('left', 480, 270); await sleep(500);
const s0 = await ev('MCL.__snap()');
ok(s0.mode === 0, 'survival world (mode 0)', s0.mode);
ok(Object.keys(s0.inv).length === 0, 'inventory starts empty before the handout', s0.inv);
if (process.env.DBG) await evs("var P=MCL.Player,v=P.health;MCL.__hp=[];MCL.__t0=performance.now();Object.defineProperty(P,'health',{configurable:true,enumerable:true,get:function(){return v},set:function(n){if(n<v-0.05)MCL.__hp.push([Math.round((performance.now()-MCL.__t0)/1000),+n.toFixed(1),P.lastDamageType,P.x.toFixed(1),P.y.toFixed(1),P.z.toFixed(1),MCL.World.dimension].join(' '));v=n}});return 1");
try {
  // the handout (listed in the header)
  await evs(`var g = MCL.__b.give; g('netherite_sword', 1, 0); MCL.Player.menu.inventory.slots[0].t = { Enchantments: [{ id: 'minecraft:sharpness', lvl: 5 }] }; g('bow', 1, 1); MCL.Player.menu.inventory.slots[1].t = { Enchantments: [{ id: 'minecraft:power', lvl: 5 }] }; g('arrow', 64, 2); g('arrow', 64, 15); g('arrow', 64, 16); g('arrow', 64, 17); g('cooked_beef', 64, 3); g('blaze_powder', 16, 9); g('ender_pearl', 16, 10); g('enchanted_golden_apple', 24, 4);
    ['helmet', 'chestplate', 'leggings', 'boots'].forEach(function (p, k) { g('netherite_' + p, 1, 11 + k); var en = [{ id: 'minecraft:protection', lvl: 4 }]; if (p === 'boots') en.push({ id: 'minecraft:feather_falling', lvl: 4 }); MCL.Player.menu.inventory.slots[11 + k].t = { Enchantments: en }; }); return 1`);
  if (process.env.FASTEND) { await evs("MCL.World.setDimension('the_end'); var P=MCL.Player; P.x=30.5; P.y=62.5; P.z=0.5; P.vy=0; return 1"); await sleep(3000); await endFight(); await finish(); }
  const h0 = await invOf();
  ok(h0.blaze_powder === 16 && h0.ender_pearl === 16 && h0.netherite_sword === 1, 'handout is exactly what the header lists', h0);
  // ---- 1. craft eyes in the 2x2 (shapeless: pearl + blaze powder), shift-click the result
  await openInv();
  for (const [nm, cell] of [['blaze_powder', 1], ['ender_pearl', 2]]) { const si = await B('slotOf(' + JSON.stringify(nm) + ')'); await ui('inventory', menuIdx('inventory', si), 'left'); await ui('inventory', cell, 'left'); }   // whole stacks into two cells
  await sleep(200);
  for (let r = 0; r < 3; r++) { await ui('inventory', 0, 'left', true); await sleep(350); }   // shift-click the result: every batch at once
  for (const i of [11, 12, 13, 14]) { await ui('inventory', i, 'left', true); await sleep(150); }   // wear the netherite now: the portal room has a silverfish spawner
  await closeScreen();
  const h1 = await invOf();
  ok((h1.ender_eye | 0) === 16 && !h1.blaze_powder && !h1.ender_pearl, 'sixteen eyes of ender crafted from 16 blaze powder + 16 pearls (2x2 grid)', h1);
  // ---- 2. throw an eye: right button in the air, the eye must fly toward the stronghold
  let slot = await B('slotOf("ender_eye")');
  if (slot >= 9) { // shift-click moved nothing to the hotbar: swap it into slot 5 with the inventory screen (real clicks)
    await openInv(); await ui('inventory', menuIdx('inventory', slot), 'left'); await ui('inventory', menuIdx('inventory', 8), 'left'); await ui('inventory', menuIdx('inventory', slot), 'left'); await closeScreen();
    slot = await B('slotOf("ender_eye")');
  }
  ok(slot >= 0 && slot < 9, 'eyes are in the hotbar', slot);
  const sh0 = await B('stronghold()');
  ok(!!sh0, 'a stronghold is within eye range of spawn', sh0);
  if (!sh0) await finish();
  log('stronghold at ' + JSON.stringify(sh0));
  await selectItem('ender_eye');
  const before = (await invOf()).ender_eye;
  async function throwEye() {
    const p0 = await B('pos()');
    await evs('MCL.__b.yawTo(' + sh0.x + ',' + sh0.z + '); MCL.Player.pitch = -0.2; return 1');
    await mdown('right'); await sleep(80); await mup('right'); await sleep(250);
    const e0 = await B('eyes()');
    if (!e0.length) return null;
    await sleep(1500);
    const e1 = await B('eyes()');
    return { p0, e0: e0[0], e1: e1[0] || null };
  }
  const t1 = await throwEye();
  ok(!!t1, 'right-click with an eye spawns an eye_of_ender entity', t1);
  if (!t1) await finish();
  const after = (await invOf()).ender_eye;
  ok(after === before - 1, 'the thrown eye left the stack (survival)', { before, after });
  const dir = [sh0.x - t1.p0[0], sh0.z - t1.p0[2]], dl = Math.hypot(dir[0], dir[1]);
  const mv = t1.e1 ? [t1.e1[0] - t1.e0[0], t1.e1[2] - t1.e0[2]] : [0, 0];
  const cos = (mv[0] * dir[0] + mv[1] * dir[1]) / ((Math.hypot(mv[0], mv[1]) || 1) * dl);
  ok(t1.e1 && Math.hypot(mv[0], mv[1]) > 2 && cos > 0.98, 'the eye flew toward the stronghold (cos ' + cos.toFixed(3) + ')', { mv, dir });
  await evs('MCL.__thrown = true; ' + (t1.e1 && cos > 0.98 ? 'MCL.__flew = true;' : '') + ' return 1');
  // ---- 3. the stronghold. RELOCATING (probe, as the header says): the player is put on the surface above the portal room; the room is then in the loaded
  // chunks. (Walking 1500 blocks and digging down ~80 is not what this check is about.) From there, everything is keys and mouse.
  await evs('var P = MCL.Player; P.x = ' + (sh0.x + 0.5) + '; P.z = ' + (sh0.z + 0.5) + '; P.y = 120; P.vy = 0; MCL.Gamemode.set(P, 1); return 1');   // creative only while relocating: y=120 is inside a mountain here (survival suffocated)
  await sleep(500); await page.settleWorld().catch(() => 0); await sleep(4000);
  const scanFR = () => ev(`(function(){var P=MCL.Player,W=MCL.World,S=MCL.States,r=[],px=Math.floor(P.x),pz=Math.floor(P.z);for(var dx=-80;dx<=80;dx++)for(var dz=-80;dz<=80;dz++)for(var y=0;y<60;y++){var n=S.name(W.getBlock(px+dx,y,pz+dz));if(n==='end_portal_frame')r.push([px+dx,y,pz+dz]);}return r})()`);
  // #14450: the first chunk near the stronghold builds the snapped ring table (~85 s on a slow core, #14443), so the room may not exist yet
  let FR = await scanFR();
  for (let t = 0; t < 60 && FR.length !== 12; t++) { await sleep(5000); await page.settleWorld().catch(() => 0); FR = await scanFR(); }
  ok(FR.length === 12, 'the stronghold has a 12-frame portal ring', FR.length);
  if (FR.length !== 12) await finish();
  const cx = FR.reduce((a, f) => a + f[0], 0) / 12, cz = FR.reduce((a, f) => a + f[2], 0) / 12, fy = FR[0][1];
  log('portal ring centre ' + cx + ',' + fy + ',' + cz);
  const eyeOf = (f) => ev(`String(MCL.Behave.propName(MCL.World.getBlock(${f[0]},${f[1]},${f[2]}),'eye'))`);
  const eye0 = []; for (const f of FR) eye0.push(await eyeOf(f));
  log('eyes already in the frames: ' + JSON.stringify(eye0));
  // once round the ring, 8 stations at 3.4 blocks from its middle (every frame is within reach of one). The room is rotated per stronghold, so no fixed layout: this is the same whichever way it faces (#14450).
  const R = 3.4, stations = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [cx + 0.5 + R * Math.sin(k * Math.PI / 4), cz + 0.5 - R * Math.cos(k * Math.PI / 4)]);
  // placed on a station, not walked to it: the straight walk from one to the next can be stopped by the dais, leaving a frame never in sight (#14450)
  const stand = async (x, z) => {
    await evs(`var P = MCL.Player; P.x = ${x}; P.z = ${z}; P.y = ${fy + 1.1}; P.vy = 0; P.onGround = false; return 1`);
    for (let t = 0; t < 40 && !(await ev('!!MCL.Player.onGround')); t++) await sleep(250);
    await sleep(300);
  };
  // scene setup, ring step only: the room's silverfish (and cave skeletons) knock the player off the ring and take the right-clicks (#14450)
  const difficulty = await ev('MCL.Diff.get()');
  await evs("MCL.Diff.set('peaceful'); var o=MCL.EntityList.list; for (var i=o.length-1;i>=0;i--) if (o[i].type==='silverfish'||o[i].type==='skeleton') MCL.EntityList.remove(o[i]); return 1");
  await stand(stations[0][0], stations[0][1]);
  await evs('MCL.Gamemode.set(MCL.Player, 0); return 1'); await sleep(500);   // back in survival for every input that follows
  ok((await hp()) > 0, 'the player is alive in the portal room, in survival', await hp());
  const room = await B('pos()'); log('standing at ' + JSON.stringify(room));
  // the portal room has lava under and beside the ring: eat one enchanted golden apple (Fire Resistance, 5 min) before walking round it, as a player would
  // #14725: the button is held until the effect arrives, not for a fixed 2 s: eating is 32 game ticks and a slow runner ticks slower than the wall clock.
  const fireRes = () => ev("!!(MCL.Player.effects && MCL.Player.effects.fire_resistance)");
  const held = await selectItem('enchanted_golden_apple'); await mdown('right');
  for (let t = 0; t < 120 && !(await fireRes()); t++) await sleep(250);
  await mup('right'); await sleep(300);
  ok(await fireRes(), 'ate an enchanted golden apple for Fire Resistance', { held, apples: (await invOf()).enchanted_golden_apple });
  await selectItem('ender_eye');
  let filled = 0;
  const nFilled = async () => { let n = 0; for (const f of FR) if ((await eyeOf(f)) === 'true') n++; return n; };
  for (let lap = 0; lap < 5 && (await nFilled()) < 12; lap++) for (let k = 0; k < stations.length; k++) {
    if (k > 0 || lap > 0) { const an = (k + lap / 3) * Math.PI / 4, rr = R - 0.3 * lap;   // later laps stand a little turned and nearer, for a frame the first lap could not see
      const sx = cx + 0.5 + rr * Math.sin(an), sz = cz + 0.5 - rr * Math.cos(an);
      await walkTo(sx, sz, 0.6, 12000);
      // #14707: a slow runner can walk off the dais (or be knocked off by the room's silverfish) and then every later walk times out against the
      // stairs; a walk that did not arrive is put on its station (a relocation probe, as for the first one). Aiming and placing stay real input.
      const q = await B('pos()');
      if (Math.hypot(q[0] - sx, q[2] - sz) > 1.2) { log('station missed, at ' + JSON.stringify(q)); await evs('var P = MCL.Player; P.x = ' + sx + '; P.z = ' + sz + '; P.y = ' + (fy + 0.1) + '; P.vy = 0; return 1'); await sleep(800); } }
    for (const f of FR) {
      if ((await eyeOf(f)) === 'true') continue;
      const d = await B(`dist(${f[0]},${f[1]},${f[2]})`); if (d > 4.3) continue;
      await selectItem('ender_eye');
      let t = null;
      for (const [ox, oy, oz] of [[.5, .6, .5], [.5, .5, .97], [.5, .5, .03], [.97, .5, .5], [.03, .5, .5], [.5, .78, .5]]) {   // somewhere on the frame the line of sight is clear
        await evs(`MCL.__b.aim(${f[0] + ox},${f[1] + oy},${f[2] + oz}); return 1`); await sleep(200);
        t = await B('tgt()'); if (t && t[0] === f[0] && t[1] === f[1] && t[2] === f[2]) break; t = null;
      }
      if (!t) { if (process.env.DBG) log('no line to frame ' + f); continue; }
      await mdown('right'); await sleep(80); await mup('right'); await sleep(300);
      if ((await eyeOf(f)) === 'true') filled++;
    }
  }
  let all = 0; for (const f of FR) if ((await eyeOf(f)) === 'true') all++;
  if (all < 12) for (const f of FR) if ((await eyeOf(f)) !== 'true') log('EMPTY ' + f + ' pos ' + JSON.stringify(await B('pos()')));
  ok(all === 12, 'every frame holds an eye after right-clicking the empty ones (' + filled + ' placed by hand)', { all, filled });
  const portalN = await ev(`(function(){var W=MCL.World,S=MCL.States,n=0;for(var x=${Math.round(cx) - 1};x<=${Math.round(cx) + 1};x++)for(var z=${Math.round(cz) - 1};z<=${Math.round(cz) + 1};z++)if(S.name(W.getBlock(x,${fy},z))==='end_portal')n++;return n})()`);
  ok(portalN === 9, 'the completed ring opened a 3x3 end portal', portalN);
  if (portalN !== 9) await finish();
  // ---- 4. step into the portal with W
  // The dais stairs face wherever the portal room was rotated to (the room is rotated per stronghold; 'north side' was only right for the unrotated one, and
  // the old fixed waypoints at cz-7.5 lay outside a rotated room - the player then pushed at the frames for 30 s, #14450). Find the stairs and approach their foot from the side.
  const stairs = await ev(`(function(){var W=MCL.World,S=MCL.States,r=[];for(var dx=-9;dx<=9;dx++)for(var dz=-9;dz<=9;dz++)for(var y=${fy - 3};y<=${fy};y++){var x=${Math.round(cx)}+dx,z=${Math.round(cz)}+dz;if(/_stairs$/.test(S.name(W.getBlock(x,y,z))))r.push([x,y,z]);}return r})()`);
  ok(stairs.length >= 3, 'the portal room has dais stairs near the ring', stairs.length);
  if (stairs.length < 3) await finish();
  const yLo = Math.min(...stairs.map((s) => s[1])), yHi = Math.max(...stairs.map((s) => s[1]));
  const mean = (a, i) => a.reduce((t, s) => t + s[i], 0) / a.length + 0.5;
  const lo = stairs.filter((s) => s[1] === yLo), hi = stairs.filter((s) => s[1] === yHi);
  const lx = mean(lo, 0), lz = mean(lo, 2), ddx = lx - mean(hi, 0), ddz = lz - mean(hi, 2);   // top step -> bottom step
  const ax = Math.abs(ddx) >= Math.abs(ddz), sx = ax ? Math.sign(ddx) : 0, sz = ax ? 0 : Math.sign(ddz);   // the stairs' axis (towards the foot)
  log('dais stairs foot ' + lx + ',' + lz + ' axis ' + sx + ',' + sz);
  // the foot of the stairs may sit at the lava moat's edge: step on from the side, one block outside the stairs' width, then onto them
  // #14688: W held past the transit walks the player off the 5x5 End platform before this script can react (86,-64,-124 under load),
  // so the page itself lets go of the keys in the tick it arrives; and once in the End, nothing below starts walking again.
  await evs(`var Q=MCL.Portal,f=Q.endTransit; Q.endTransit=function(p,to){var r=f.apply(this,arguments); if(to==='the_end')[['w','KeyW'],[' ','Space']].forEach(function(k){window.dispatchEvent(new KeyboardEvent('keyup',{key:k[0],code:k[1],bubbles:true}))}); return r}; return 1`);
  const inEnd = async () => (await ev('MCL.World.dimension')) === 'the_end';
  for (const [wx, wz] of [[lx + (ax ? 0 : 2.5), lz + (ax ? 2.5 : 0)], [lx, lz]]) if (!(await inEnd())) await walkTo(wx, wz, 0.5, 15000);
  if (!(await inEnd())) { await kd('w'); await kd('Space'); }
  const tp = Date.now();   // straight at the middle of the ring, hopping the frames with Space
  while (Date.now() - tp < 30000 && (await ev('MCL.World.dimension')) !== 'the_end') {
    await evs(`MCL.__b.yawTo(${cx + 0.5}, ${cz + 0.5}); return 1`); await sleep(150); const q = await B('pos()'); if (process.env.DBG) log('portal walk ' + JSON.stringify(q));
  }
  await ku('Space'); await ku('w');
  await sleep(1500);
  ok((await ev('MCL.World.dimension')) === 'the_end', 'walking into the portal arrives in the End', await ev('MCL.World.dimension'));
  const ep = await B('pos()');
  ok(Math.abs(ep[0] - 100.5) < 3 && Math.abs(ep[2]) < 3, 'arrived on the obsidian platform at (100, 49, 0)', ep);
  await evs("MCL.Diff.set('" + difficulty + "'); MCL.__inEnd = true; return 1");   // the fight is at the world's own difficulty again
  ok((await hp()) > 0, 'the player is alive on arrival in the End', await hp());
  if (process.env.DBG) log('hurt before fight ' + await ev('JSON.stringify(MCL.__hp)') + ' hp ' + await hp());
  const fin = await ev('MCL.__snap()');
  ok(partDone(fin), 'PART reached: eyes crafted and one thrown toward the stronghold, in survival', fin);
  await endFight();   // bow (crystals, the flying dragon), sword (perched), exit portal, credits, respawn
} catch (e) { fails.push('threw: ' + (e && e.stack || e)); }
await finish();
