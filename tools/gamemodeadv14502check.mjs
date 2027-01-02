#!/usr/bin/env node
// gamemodeadv14502check.mjs — #14502: adventure CanDestroy/CanPlaceOn and spectator non-interaction, through the built html.
// Vanilla (.decomp): PlayerEntity.isBlockBreakingRestricted / canPlaceOn, ClientPlayerInteractionManager.attackBlock,
// ItemStack.useOnBlock, BucketItem.use, PlayerEntity.tickMovement (spectator collides with no entity), ExperienceOrbEntity.expensiveUpdate.
// Anti-vacuity: copies of the built html with each rule edited out must fail.
import { open, sleep, startWorld } from './cdp.mjs';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILE = args[0] ? (args[0].startsWith('/') ? args[0] : ROOT + args[0]) : ROOT + 'dist/mclite.html';
const mk = (body) => ({ toString: () => 'function(){' + body + '}' });

// every lane returns a list of failures; vanilla expectations are literal.
const PX = 4700, PZ = 4700, PY = 90;
const SETUP = 'var W = MCL.World, id = MCL.States.stateOf("stone");' +
  'for (var cx = -3; cx <= 3; cx++) for (var cz = -3; cz <= 3; cz++) { var k = W.key((' + PX + ' >> 4) + cx, (' + PZ + ' >> 4) + cz); var c = W.makeChunk((' + PX + ' >> 4) + cx, (' + PZ + ' >> 4) + cz); c.state = MCL.CH.GENERATED; W.chunks.set(k, c); }' +
  'for (var x = ' + PX + ' - 20; x <= ' + PX + ' + 20; x++) for (var z = ' + PZ + ' - 20; z <= ' + PZ + ' + 20; z++) W.setBlock(x, ' + (PY - 1) + ', z, id);' +
  'return 1;';
// shared prelude of every lane: player on the floor, empty inventory, mode `m`, held stack with optional NBT
const PRE = 'var P = MCL.Player, W = MCL.World, Iv = MCL.Inventory, IT = MCL.Items, EL = MCL.EntityList, S = MCL.States, PX = ' + PX + ', PY = ' + PY + ', PZ = ' + PZ + ';' +
  'function reset(m) { for (var i = 0; i < 41; i++) Iv.setItem(P.inventory, i, Iv.EMPTY); EL.list.length = 0; P.x = PX + 0.5; P.y = PY; P.z = PZ + 0.5; P.ex = P.x; P.ey = P.y; P.ez = P.z; P.onGround = true; P.vx = P.vy = P.vz = 0; MCL.Gamemode.set(P, m); P.onGround = true; P.syncHotbar(); }' +
  'function hold(n, t) { Iv.setItem(P.inventory, P.slot, { i: IT.of(n), n: 1, d: 0, t: t }); P.syncHotbar(); }' +
  'function aim(x, y, z, face) { P.hasTarget = true; P.tx = x; P.ty = y; P.tz = z; P.tid = W.getBlock(x, y, z); P.tface = face; P.targetEntity = null; }';
const LANES = {
  flag: PRE + 'var out = []; [0, 1, 2, 3, 0].forEach(function (m) { reset(m); if (P.spectator !== (m === 3) || P.isSpectator !== (m === 3)) out.push("mode " + m + " spectator=" + P.spectator + " isSpectator=" + P.isSpectator); }); return out;',
  // PlayerEntity.tickMovement: a spectator collides with nothing
  pickup: PRE + 'var out = []; [0, 3].forEach(function (m) { var want = m === 0; reset(m);' +
    'EL.dropStack(P.x, P.y + 0.1, P.z, IT.of("dirt"), 1); EL.list.forEach(function (e) { if (e.type === "item") { e.x = P.x; e.y = P.y; e.z = P.z; e.pickupDelay = 0; } });' +
    'var items = P.pickupItems(); if ((items > 0) !== want) out.push("item pickup mode " + m + ": " + items);' +
    'EL.list.length = 0; var a = { type: "arrow", x: P.x, y: P.y + 0.5, z: P.z, shake: 0, pickupType: MCL.Combat.PICKUP_ALLOWED }; if (MCL.Combat.tryArrowPickup(a) !== want) out.push("arrow pickup mode " + m);' +
    'EL.list.length = 0; MCL.Xp.spawn(P.x, P.y, P.z, 3); var orbs = EL.list.filter(function (e) { return e.type === "experience_orb"; });' +
    'orbs.forEach(function (e) { e.x = P.x; e.y = P.y; e.z = P.z; e.xpTarget = false; MCL.Xp.expensiveUpdate(e); if (!!e.xpTarget !== want) out.push("orb follow mode " + m + ": " + e.xpTarget); });' +
    'P.xpPickupDelay = 0; var before = EL.list.length; MCL.Xp.pickupTick(); if (!orbs.length || (P.xpPickupDelay > 0) !== want) out.push("orb pickup mode " + m); }); return out;',
  // attackBlock / updateBlockBreakingProgress, held left button through P.act
  mine: PRE + 'var out = [], I = MCL.Input, keep = [I.uiOpen, I.locked, I.mouse[0]];' +
    '[[0, null, true], [2, null, false], [2, { CanDestroy: ["minecraft:dirt"] }, true], [2, { CanDestroy: ["minecraft:stone"] }, false], [3, null, false]].forEach(function (row) {' +
    'reset(row[0]); hold("stick", row[1]); var x = PX + 3; W.setBlock(x, PY, PZ, S.stateOf("dirt")); aim(x, PY, PZ, 4); P.breakTarget = -1; P.breakProgress = 0; P.breakCooldown = 0; P.missTime = 0;' +
    'I.uiOpen = false; I.locked = true; I.mouse[0] = true; var peak = 0; for (var t = 0; t < 60 && W.getBlock(x, PY, PZ) !== 0; t++) { P.tid = W.getBlock(x, PY, PZ); P.act(0.05); peak = Math.max(peak, P.breakProgress); } I.mouse[0] = false; P.act(0.05);' +
    'var broke = W.getBlock(x, PY, PZ) === 0; W.setBlock(x, PY, PZ, 0); if (broke !== row[2] || (!row[2] && peak > 0)) out.push("mine mode " + row[0] + " " + JSON.stringify(row[1]) + ": broken=" + broke + " peak=" + peak); });' +
    'I.uiOpen = keep[0]; I.locked = keep[1]; I.mouse[0] = keep[2]; return out;',
  // ItemStack.useOnBlock and BucketItem.use: adventure only against CanPlaceOn
  useon: PRE + 'var out = []; [[null, false], [{ CanPlaceOn: ["minecraft:dirt"] }, true], [{ CanPlaceOn: ["minecraft:sand"] }, false]].forEach(function (row) {' +
    'reset(2); var x = PX + 3; W.setBlock(x, PY, PZ, S.stateOf("dirt")); hold("iron_hoe", row[0]); aim(x, PY, PZ, 1);' +
    'MCL.Use.itemUseOn(P, x, PY, PZ, 1, W.getBlock(x, PY, PZ), P.heldItem()); var tilled = W.getBlock(x, PY, PZ) !== S.stateOf("dirt"); if (tilled !== row[1]) out.push("hoe " + JSON.stringify(row[0]) + ": tilled=" + tilled);' +
    'reset(2); EL.list.length = 0; hold("item_frame", row[0]); MCL.Use.itemUseOn(P, x, PY, PZ, 1, S.stateOf("dirt"), P.heldItem()); W.setBlock(x, PY, PZ, S.stateOf("dirt")); EL.list.length = 0; MCL.Use.itemUseOn(P, x, PY, PZ, 1, W.getBlock(x, PY, PZ), P.heldItem()); var hung = EL.list.some(function (e) { return e.type === "item_frame"; }); if (hung !== row[1]) out.push("item frame " + JSON.stringify(row[0]) + ": placed=" + hung); W.setBlock(x, PY, PZ, 0); EL.list.length = 0; });' +
    '[[null, false], [{ CanPlaceOn: ["minecraft:stone"] }, true]].forEach(function (row) { reset(2); hold("water_bucket", row[0]); P.yaw = 0; P.pitch = -1.5; var r = MCL.Use.bucketUse(P, P.heldItem()); if (!!r !== row[1]) out.push("bucket " + JSON.stringify(row[0]) + ": " + r + " hit=" + JSON.stringify(MCL.Use.bucketRaycast(P, false))); W.setBlock(PX, PY, PZ, 0); });' +
    'return out;',
};
async function scenario(file) {
  const out = [], page = await open(file, { width: 900, height: 600 });
  if (!page) return { skip: true, out };
  try {
    if (!(await startWorld(page, { ms: 120000 }))) { out.push('world never came up'); return { out }; }
    await sleep(800);
    await page.evaluate(mk('MCL.Jobs.mode = "none"; return 1;'));
    await page.evaluate(mk(SETUP));
    for (const [name, code] of Object.entries(LANES)) {
      const got = await page.evaluate(mk('try {' + code + '} catch (e) { return ["threw " + e.message]; }'));
      if (!Array.isArray(got)) out.push(name + ': no result'); else for (const g of got) out.push(name + ': ' + g);
    }
    return { out };
  } finally { try { await page.close(); } catch {} }
}

const html = readFileSync(FILE, 'utf8');
const MUT = [
  ['spectator flag never set', 'e.spectator = e.isSpectator = (mode === Gm.SPECTATOR);', ''],
  ['spectator picks up items', 'if (P.mode === 3) return 0;\n    var IN = P.PICKUP_INFLATE;', 'var IN = P.PICKUP_INFLATE;'],
  ['spectator picks up arrows', 'e.shake > 0 || P.mode === 3) return false;', 'e.shake > 0) return false;'],
  ['restricted player still mines', '&& !P.targetEntity && !P.breakRestricted()) {', '&& !P.targetEntity) {'],
  ['item useOn not gated', 'if (P && P.mayBuild === false && !P.dispenser &&', 'if (false &&'],
  ['bucket ignores CanPlaceOn', 'NS.BlockPred.canPlaceOn(stack, W.getBlock(hit.x, hit.y, hit.z))', 'false'],
];
const real = await scenario(FILE);
if (real.skip) { console.log('SKIP  gamemodeadv14502check: no Chromium found'); process.exit(0); }
for (const f of real.out) console.log('  FAIL ' + f);
let caught = 0, bad = 0;
const dir = mkdtempSync(join(tmpdir(), 'gm14502-'));
try {
  for (const [name, a, b] of MUT) {
    if (!html.includes(a)) { console.log('  FAIL stale mutation (text not in the built html): ' + name); bad++; continue; }
    const f = join(dir, 'mut.html'); writeFileSync(f, html.replace(a, () => b));
    const m = await scenario(f);
    if (m.out.length) { caught++; console.log('  ✓ break caught: ' + name + '  -> ' + m.out[0]); } else { console.log('  FAIL mutant survived: ' + name); bad++; }
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
const n = Object.keys(LANES).length;
console.log(`${n} assertions, ${real.out.length} failures, ${caught} breaks caught`);
process.exit(real.out.length + bad ? 1 : 0);
