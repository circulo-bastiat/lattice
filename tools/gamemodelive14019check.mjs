#!/usr/bin/env node
// gamemodelive14019check.mjs — #14019 (reopened by the reviewer): the creative/spectator rules, measured THROUGH THE BUILT HTML
// (MCL.Player.breakBlock, MCL.EntityList.tickMob, MCL.Use.rightClick in dist/mclite.html), not a source regex.
// Vanilla (.decomp): SwordItem.canMine / TridentItem.canMine = !player.isCreative(); TargetPredicate.test -> LivingEntity.canTarget ->
// PlayerEntity.canTakeDamage = !abilities.invulnerable && isPartOfGame (creative + spectator are never targeted);
// ServerPlayerInteractionManager.interactBlock: a SPECTATOR may open any block that has a screen-handler factory (chest...), view-only, and nothing else.
// Anti-vacuity: the same scenario runs against copies of the built html with each rule edited out; every copy must fail.
//   MCLITE_PRESET=medium node tools/gamemodelive14019check.mjs [dist/mclite.html]
import { open, sleep, startWorld } from './cdp.mjs';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FILE = args[0] ? (args[0].startsWith('/') ? args[0] : ROOT + args[0]) : ROOT + 'dist/mclite.html';
const mk = (body) => ({ toString: () => 'function(){' + body + '}' });

// every row is [mode, held item, expect the block broken?]. Vanilla: creative refuses sword+trident, allows the rest; survival allows all; spectator none.
const BREAK = [[1, 'diamond_pickaxe', true], [1, 'diamond_sword', false], [1, 'wooden_sword', false], [1, 'trident', false], [0, 'diamond_sword', true], [0, 'trident', true], [3, 'diamond_pickaxe', false], [2, 'diamond_pickaxe', false]];
// mode, expect a zombie 5 blocks away to HOLD the player as its target after 80 ticks
const TARGET = [[0, true], [1, false], [3, false]];
// [mode, block, expect Use.rightClick accepted, expected screen]. A SPECTATOR opens screen-handler factories (SUCCESS) and nothing else.
const CHEST = [[0, 'chest', true, 'chest'], [3, 'chest', true, 'chest'], [3, 'barrel', true, 'chest'], [3, 'furnace', true, 'furnace'],
  [3, 'ender_chest', false], [3, 'lever', false], [3, 'oak_door', false]];
// mode, expect the chest content to change after a pickup, a shift-click and a drop on slot 0 (the survival row proves the clicks do work)
const SLOT = [[0, true], [3, false]];

async function scenario(file, label) {
  const out = [], page = await open(file, { width: 900, height: 600 });
  if (!page) return { skip: true, out };
  try {
    if (!(await startWorld(page, { ms: 120000 }))) { out.push('world never came up'); return { out }; }
    await sleep(800);
    await page.evaluate(mk('MCL.Jobs.mode = "none"; return 1;'));
    const PX = 4700, PZ = 4700, PY = 90;
    await page.evaluate(mk(
      'var W = MCL.World, id = MCL.States.stateOf("stone");' +
      'for (var cx = -3; cx <= 3; cx++) for (var cz = -3; cz <= 3; cz++) { var k = W.key((' + PX + ' >> 4) + cx, (' + PZ + ' >> 4) + cz); var c = W.makeChunk((' + PX + ' >> 4) + cx, (' + PZ + ' >> 4) + cz); c.state = MCL.CH.GENERATED; W.chunks.set(k, c); }' +
      'for (var x = ' + PX + ' - 40; x <= ' + PX + ' + 40; x++) for (var z = ' + PZ + ' - 40; z <= ' + PZ + ' + 40; z++) W.setBlock(x, ' + (PY - 1) + ', z, id);' +
      'var P = MCL.Player; P.x = ' + PX + ' + 0.5; P.y = ' + PY + '; P.z = ' + PZ + ' + 0.5; P.vx = P.vy = P.vz = 0; return 1;'));
    const hold = (name) => 'var IT = MCL.Items, Iv = MCL.Inventory, P = MCL.Player; Iv.setItem(P.inventory, P.slot, { i: IT.of("' + name + '"), n: 1, d: 0 });';
    for (const [mode, item, want] of BREAK) {
      const got = await page.evaluate(mk(
        hold(item) + 'MCL.Gamemode.set(P, ' + mode + '); var W = MCL.World, x = ' + (PX + 3) + ', y = ' + PY + ', z = ' + PZ + ';' +
        'W.setBlock(x, y, z, MCL.States.stateOf("stone")); P.hasTarget = true; P.tx = x; P.ty = y; P.tz = z; P.tid = W.getBlock(x, y, z);' +
        'var r = P.breakBlock(); var left = W.getBlock(x, y, z); W.setBlock(x, y, z, 0); return { r: !!r, broken: left === 0 };'));
      const line = `break  mode ${mode} holding ${item}: broken=${got && got.broken} want ${want}`;
      if (!got || got.broken !== want || got.r !== want) out.push(line); else if (label === 'real') console.log('  ok  ' + line);
    }
    for (const [mode, want] of TARGET) {
      const got = await page.evaluate(mk(
        'var P = MCL.Player, EL = MCL.EntityList; MCL.Gamemode.set(P, ' + mode + '); if (MCL.Diff && MCL.Diff.set) try { MCL.Diff.set("normal"); } catch (e) {}' +
        'P.health = 20; P.x = ' + PX + ' + 0.5; P.y = ' + PY + '; P.z = ' + PZ + ' + 0.5;' +
        'var z = EL.spawn("zombie", ' + (PX + 5.5) + ', ' + PY + ', ' + (PZ + 0.5) + '); if (!z) return { err: "no spawn" };' +
        'z.target = P; var held = 0, everTargeted = 0; for (var t = 0; t < 80; t++) { EL.tickMob(z); if (z.target === P) held++; P.health = 20; }' +
        'z.removed = true; z.dead = true; return { held: held, final: z.target === P };'));
      const line = `target mode ${mode}: zombie held the player ${got && got.held}/80 ticks, want ${want ? '>0' : '0'}`;
      if (!got || got.err || (want ? !(got.held > 0) : got.held !== 0)) out.push(line + (got && got.err ? ' ' + got.err : '')); else if (label === 'real') console.log('  ok  ' + line);
    }
    for (const [mode, block, want, screen] of CHEST) {
      const got = await page.evaluate(mk(
        'var P = MCL.Player, W = MCL.World, x = ' + (PX + 2) + ', y = ' + PY + ', z = ' + PZ + '; MCL.Gamemode.set(P, ' + mode + '); MCL.Hud.close(); MCL.Inventory.setItem(P.inventory, P.slot, MCL.Inventory.EMPTY);' +
        'W.setBlock(x, y, z, MCL.States.stateOf("' + block + '")); P.targetEntity = null; P.hasTarget = true; P.tx = x; P.ty = y; P.tz = z; P.tid = W.getBlock(x, y, z); P.tface = 1;' +
        'var before = W.getBlock(x, y, z), r = false; try { r = MCL.Use.rightClick(P, 0); } catch (e) { r = "threw " + e.message; }' +
        'var scr = MCL.Hud.screen, same = W.getBlock(x, y, z) === before; MCL.Hud.close(); W.setBlock(x, y, z, 0); return { r: r, screen: scr, same: same };'));
      const line = `open   mode ${mode} ${block}: rightClick -> ${JSON.stringify(got && got.r)} screen ${got && got.screen} unchanged ${got && got.same} (want ${want})`;
      if (!got || String(got.r).startsWith('threw') || !!got.r !== want || (want ? got.screen !== screen : !got.same)) out.push(line); else if (label === 'real') console.log('  ok  ' + line);
    }
    for (const [mode, want] of SLOT) {
      const got = await page.evaluate(mk(
        'var P = MCL.Player, W = MCL.World, M = MCL.Menu, Iv = MCL.Inventory, x = ' + (PX + 2) + ', y = ' + PY + ', z = ' + PZ + '; MCL.Gamemode.set(P, ' + mode + '); MCL.Hud.close(); Iv.setItem(P.inventory, P.slot, Iv.EMPTY);' +
        'W.setBlock(x, y, z, MCL.States.stateOf("chest")); P.targetEntity = null; P.hasTarget = true; P.tx = x; P.ty = y; P.tz = z; P.tface = 1;' +
        'var be = MCL.BlockEntities.get(x, y, z) || MCL.BlockEntities.create(x, y, z, "chest"); be.items[0] = { i: MCL.Items.of("dirt"), n: 5, d: 0 };' +
        'MCL.Use.rightClick(P, 0); var m = MCL.Hud.chestMenu; if (MCL.Hud.screen !== "chest") return { err: "not open" };' +
        'function n() { var s = be.items[0]; return s && !Iv.isEmpty(s) ? s.n : 0; }' +
        'var seen = []; [[0, M.PICKUP], [0, M.PICKUP], [0, M.THROW], [0, M.QUICK_MOVE]].forEach(function (c) { M.doClick(m, c[0] , 0, c[1], P); seen.push(n()); });' +
        'MCL.Hud.close(); W.setBlock(x, y, z, 0); return { seen: seen, open: be.open || 0 };'));
      const changed = !!(got && got.seen && got.seen.some((v) => v !== 5));
      const line = `slots  mode ${mode}: chest slot 0 after clicks ${JSON.stringify(got && got.seen)}, open count after close ${got && got.open} (want changed ${want})`;
      if (!got || got.err || changed !== want || got.open !== 0) out.push(line + (got && got.err ? ' ' + got.err : '')); else if (label === 'real') console.log('  ok  ' + line);
    }
    return { out };
  } finally { try { await page.close(); } catch {} }
}

const html = readFileSync(FILE, 'utf8');
const MUT = [
  ['sword/trident no-mine in creative removed', "if (P.instabuild && ((NS.Hand && NS.Hand.isSword && NS.Hand.isSword(heldSt)) || heldName === 'trident')) return false;", ''],
  ['trident half of the rule removed', " || heldName === 'trident'", ''],
  ['sword half of the rule removed', 'NS.Hand.isSword(heldSt)) ||', 'false) ||'],
  ['spectator target gate + creative gate removed', "if (Gm && Gm.isSpectator && Gm.isSpectator(t)) return false;\n      if (t.invulnerableGamemode) return false;\n      if (Gm && Gm.isCreative && Gm.isCreative(t)) return false;", ''],
  ['spectator refused every click again', 'return hand === 1 ? false : Use.spectatorUse(P);', 'return false;'],
  ['spectator given the whole use pipeline (lever/door operate)', 'if (NS.Gamemode && P.mode === NS.Gamemode.SPECTATOR) return hand === 1 ? false : Use.spectatorUse(P);', ''],
  ['ender chest treated as a factory', "barrel: 'openChest', furnace:", "barrel: 'openChest', ender_chest: 'openChest', furnace:"],
  ['barrel dropped from the openers', "barrel: 'openChest', furnace:", 'furnace:'],
  ['furnace dropped from the openers', "furnace: 'openFurnace', blast_furnace:", 'blast_furnace:'],
  ['spectator slot clicks allowed', 'if (NS.Gamemode && player.mode === NS.Gamemode.SPECTATOR) return;', ''],
  ['dropUntargetable no-ops', 'if (e && e.target && !Ai.canTargetLiving(e.target, e)) e.target = null;', ''],
];
const real = await scenario(FILE, 'real');
if (real.skip) { console.log('SKIP  gamemodelive14019check: no Chromium found'); process.exit(0); }
for (const f of real.out) console.log('  FAIL ' + f);
let caught = 0, bad = 0;
const dir = mkdtempSync(join(tmpdir(), 'gm14019-'));
try {
  for (const [name, a, b] of MUT) {
    if (!html.includes(a)) { console.log('  FAIL stale mutation (text not in the built html): ' + name); bad++; continue; }
    const f = join(dir, 'mut.html'); writeFileSync(f, html.replace(a, b));
    const m = await scenario(f, 'mutant');
    if (m.out.length) { caught++; console.log('  ✓ break caught: ' + name + '  -> ' + m.out[0]); } else { console.log('  FAIL mutant survived: ' + name); bad++; }
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
const fails = real.out.length + bad;
// the suite row reads `<n> assertions, <m> failures` (suite.mjs asserts regex) and the lander's anti-vacuity gate needs the row to show "<n> breaks caught": without this line the row showed the first `ok` line and the PR bounced as 0 breaks (21 Dec)
console.log(`${BREAK.length + TARGET.length + CHEST.length + SLOT.length} assertions, ${real.out.length} failures, ${caught} breaks caught`);
console.log(`gamemodelive14019check: ${BREAK.length} break + ${TARGET.length} target + ${CHEST.length} open + ${SLOT.length} slot lanes, ${real.out.length} failures, ${caught} breaks caught`);
process.exit(fails ? 1 : 0);
