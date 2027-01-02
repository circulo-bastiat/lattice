#!/usr/bin/env node
// soundcoveragecheck.mjs — #13581 (part of #10620). Every sound event 1.18.2's SoundEvents registers AND some vanilla code
// references (a `field_N` use anywhere in .decomp outside SoundEvents.java) must have an engine source: its name appears in
// src/ as a literal, in the block-SoundType rows the engine ships (assets/sounds.bin) or in the golden mob/equip tables.
// Events with no such source are the LEDGER tools/soundcoverage-known.json (may only SHRINK; a stale entry fails too).
// Many ledger entries are built by name at run time (goat/parrot/note_block...) and need a literal table or their own check;
// they are the work list for the follow-up issue. Also pins the door/trapdoor/gate open+close events to WorldRenderer 1005-1037.
// Break proof (D-30): in-memory mutations of the ledger, the source text and the decomp reading must each be caught.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
console.log('soundcoveragecheck — every vanilla-referenced sound event has an engine source (ratchet)');
if (!fs.existsSync('.decomp/net/minecraft/sound/SoundEvents.java') || !fs.existsSync('assets/sounds.bin')) {
  console.log('soundcoveragecheck: SKIP — .decomp or assets missing'); process.exit(process.env.MCLITE_REQUIRE_REFEREE ? 1 : 0);
}
const cat = (cmd) => execSync(cmd, { maxBuffer: 1 << 29 }).toString();
const SE = fs.readFileSync('.decomp/net/minecraft/sound/SoundEvents.java', 'utf8');
const EV = [...SE.matchAll(/SoundEvent (field_\d+) = register\("([^"]+)"/g)].map(m => [m[1], m[2]]);
const DEC = cat("cat $(grep -rl field_ .decomp --include=*.java | grep -v SoundEvents.java)");
const WR = fs.readFileSync('.decomp/net/minecraft/client/render/WorldRenderer.java', 'utf8');
const NS = {}; globalThis.MCL = NS;
for (const f of ['00_ns.js', '01_util.js', '01b_inflate.js', '02j_sounds.js']) new Function('MCL', fs.readFileSync('src/' + f, 'utf8'))(NS);
const meta = JSON.parse(fs.readFileSync('assets/sounds.meta.json', 'utf8'));
NS.Sound.init({ sounds: fs.readFileSync('assets/sounds.bin').toString('base64'), soundsBytes: meta.rawBytes });
const SRC = cat("cat src/*.js; cat src/workers/*.js; cat tools/golden/*.tsv; true") + JSON.stringify(NS.Sound.types);
const LEDGER = JSON.parse(fs.readFileSync('tools/soundcoverage-known.json', 'utf8')).unmapped;

const referenced = (dec) => EV.filter(([f]) => new RegExp('\\b' + f + '\\b').test(dec)).map(e => e[1]);
// referenced by vanilla code but never audible in vanilla (proved below): the engine must NOT need a source
const SILENT = ['block.respawn_anchor.ambient', 'entity.zombie.attack_iron_door', 'entity.generic.hurt'];
const unmapped = (dec, src) => referenced(dec).filter(n => !src.includes(n) && !SILENT.includes(n));
const diff = (got, ledger) => {
  const L = new Set(ledger), G = new Set(got);
  return { fresh: got.filter(n => !L.has(n)), stale: ledger.filter(n => !G.has(n)) };
};
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const caught = (c, m) => { breaks++; if (c) pass++; else fails.push('anti-vacuity: ' + m); };

const got = unmapped(DEC, SRC);
const d = diff(got, LEDGER);
ok(d.fresh.length === 0, `${d.fresh.length} vanilla-referenced events have no engine source and are not in the ledger: ${d.fresh.slice(0, 12).join(', ')}`);
ok(d.stale.length === 0, `${d.stale.length} ledger entries are now mapped (shrink tools/soundcoverage-known.json): ${d.stale.slice(0, 12).join(', ')}`);
console.log(`  ${referenced(DEC).length} referenced events, ${got.length} unmapped (ledger ${LEDGER.length})`);

// door/trapdoor/gate click: the engine's openCloseEvent must return exactly WorldRenderer's event for 1005-1014, 1036, 1037
const nameOf = (f) => (SE.match(new RegExp(f + ' = register\\("([^"]+)"')) || [])[1];
const S = NS.Sound, wr = {};
for (const m of WR.matchAll(/case (10\d\d):\s*(?:if[^\n]*\n)?\s*this\.world\s*\.?playSound\(\$\$2, SoundEvents\.(field_\d+)/g)) wr[m[1]] = nameOf(m[2]);
const CASES = [[1005, 'iron_door', true], [1011, 'iron_door', false], [1006, 'oak_door', true], [1012, 'warped_door', false],
  [1007, 'spruce_trapdoor', true], [1013, 'crimson_trapdoor', false], [1008, 'birch_fence_gate', true], [1014, 'oak_fence_gate', false],
  [1037, 'iron_trapdoor', true], [1036, 'iron_trapdoor', false]];
for (const [c, b, open] of CASES) ok(wr[c] && S.openCloseEvent(b, open) === wr[c], `${b} open=${open}: engine ${S.openCloseEvent(b, open)} vs WorldRenderer ${c} ${wr[c]}`);
ok(S.openCloseEvent('stone', true) === null, 'a non-opener has no click');

// the two silent ones: ClientWorld.playSound(except) plays only when except == client.player (the anchor's display tick passes
// null), and nothing sends world event 1020 (the only caller of attack_iron_door)
const CW = fs.readFileSync('.decomp/net/minecraft/client/world/ClientWorld.java', 'utf8');
const RA = fs.readFileSync('.decomp/net/minecraft/block/RespawnAnchorBlock.java', 'utf8');
const sends1020 = (dec) => /(syncWorldEvent\([^;]*\b1020,|WorldEventS2CPacket\(1020\b)/.test(dec);
ok(/void playSound\(@Nullable PlayerEntity \$\$0, double[^{]*\{\s*if \(\$\$0 == this\.client\.player\)/.test(CW), 'ClientWorld.playSound gate changed');
ok(/randomDisplayTick[\s\S]*?playSound\(\s*null,[^;]*field_23115/.test(RA), 'respawn anchor ambient no longer passes a null player');
ok(!sends1020(DEC), 'something sends world event 1020');

// behaviour of the #13581 slice 28 sources, on the engine code with a recording Sound
{
  const got = [], M = { Sound: { entitySound: (e, x, y, z, v, p, s) => got.push([e, x, v, p, s]), play: (e, o) => got.push([e, 0, o.volume, o.pitch, o.source]) } };
  const props = {}; M.Behave = { propName: (st, n) => props[n] };
  M.States = { block: [0, 1], fluidCell: [0, 1], fluidKind: [0, 1], fluidFalling: [0, 0], fluidAmt: [0, 7] };
  M.Particle = { spawn: () => 1 };
  for (const f of ['07zzv2_leaks.js', '07zzs_portal.js']) new Function('MCL', fs.readFileSync('src/' + f, 'utf8'))(M);
  const zero = () => 0, last = () => got[got.length - 1] || [];
  M.Leaks.water(1, 0, 0, 0, zero); ok(last()[0] === 'block.water.ambient' && last()[2] === 0.75 && last()[3] === 0.5, 'water ambient ' + last());
  M.States.fluidAmt[1] = 8; let n = got.length; M.Leaks.water(1, 0, 0, 0, zero); ok(got.length === n, 'still water is silent');
  props.drag = 'true'; M.Leaks.bubbleColumn(1, 3, 0, 0, zero); ok(last()[0] === 'block.bubble_column.whirlpool_ambient' && last()[1] === 3 && last()[2] === 0.2, 'whirlpool ' + last());
  M.Leaks.portal(0, 0, 0, zero); ok(last()[0] === 'block.portal.ambient' && last()[2] === 0.5 && last()[3] === 0.8, 'portal ambient ' + last());
  props.lit = 'true'; props.candles = '1'; M.Leaks.candle(1, 0, 0, 0, zero, false); ok(last()[0] === 'block.candle.ambient' && last()[1] === 1 && last()[2] === 1, 'candle ' + last());
  M.Portal.sound('block.portal.trigger'); ok(last()[0] === 'block.portal.trigger' && last()[2] === 0.25 && last()[4] === 'ambient', 'portal sound ' + last());
}

// entity.generic.hurt is only LivingEntity.getHurtSound's default: every concrete living entity overrides it (#14603)
const CLASSES = {};
for (const f of cat('grep -rlE "class \\w+.* extends " .decomp/net/minecraft/entity').split('\n').filter(Boolean)) {
  const t = fs.readFileSync(f, 'utf8'), m = t.match(/public (abstract )?class (\w+)(?:<[^{]*?>)?\s+extends\s+(\w+)/);
  if (m) CLASSES[m[2]] = { base: m[3], abs: !!m[1], own: /SoundEvent getHurtSound\(/.test(t) };
}
const defaulted = (C) => Object.keys(C).filter(n => {
  if (C[n].abs) return false;
  let c = n; while (C[c] && c !== 'LivingEntity') { if (C[c].own) return false; c = C[c].base; }
  return c === 'LivingEntity';
});
ok(CLASSES.ZombieEntity && CLASSES.MobEntity && defaulted(CLASSES).length === 0, 'living entities on the generic hurt sound: ' + defaulted(CLASSES));

// #14603 behaviour: BundleItem (occupancy, insert, remove, drop) on the engine code
{
  const got = [], M = { Sound: { entitySound: (e) => got.push(e) }, Items: { nameOf: (i) => ['', 'bundle', 'stone', 'egg', 'white_shulker_box'][i] } };
  M.Inventory = { isEmpty: (s) => !s || !(s.n > 0), maxStackSize: (s) => [1, 1, 64, 16, 1][s.i],
    stack: (id, n, d, t) => ({ i: ['', 'bundle', 'stone', 'egg', 'white_shulker_box'].indexOf(id), n, d, t }), isSameItemSameTags: (a, b) => a.i === b.i };
  M.EntityList = { dropStack: (x, y, z, i, n) => got.push('drop ' + i + 'x' + n) };
  new Function('MCL', fs.readFileSync('src/14f2_bundle.js', 'utf8'))(M);
  const b = { i: 1, n: 1 };
  ok(M.Bundle.add(b, { i: 2, n: 40 }) === 40 && M.Bundle.add(b, { i: 3, n: 16 }) === 6 && M.Bundle.occupancy(b) === 64, 'bundle holds 64 occupancy: ' + M.Bundle.occupancy(b));
  ok(M.Bundle.add({ i: 1, n: 1 }, { i: 4, n: 1 }) === 0, 'a shulker box cannot be nested');
  const r = M.Bundle.removeFirst(b); ok(r.i === 3 && r.n === 6, 'newest entry comes out first');
  ok(M.Bundle.use({ x: 0, y: 0, z: 0 }, b) === true && got.join() === 'drop 2x40,item.bundle.drop_contents' && !b.t, 'use drops everything: ' + got);
  ok(M.Bundle.use({ x: 0, y: 0, z: 0 }, b) === false, 'an empty bundle fails');
}

// #14603 behaviour: ChorusFlowerBlock.randomTick on a mock world, and the locked-container gate
{
  const B = fs.readFileSync('src/07b_behaviour.js', 'utf8');
  const code = B.slice(B.indexOf('  var CHORUS_H'), B.indexOf('  function tickBambooSapling'));
  const world = new Map(), snd = [], R = { id: { chorus_flower: 1, chorus_plant: 2, end_stone: 3 }, realFirst: [0, 10, 20, 30], defaultState: [0, 0, 0, 0] };
  const S = { block: new Proxy({}, { get: (o, st) => (+st / 10) | 0 }), isAir: new Proxy({}, { get: (o, st) => +st === 0 }) };
  const w = { get: (x, y, z) => world.get(x + ',' + y + ',' + z) || 0, set: (x, y, z, v) => world.set(x + ',' + y + ',' + z, v) };
  const tick = new Function('S', 'R', 'w', 'B', 'NS', code + 'return tickChorusFlower;')(S, R, w, { setProp: (s) => s },
    { CFG: { WORLD_MAX_Y: 256 }, Sound: { entitySound: (e) => snd.push(e) } });
  w.set(0, 0, 0, 30); w.set(0, 1, 0, 10);
  tick(0, 1, 0, 10, () => 0); ok(w.get(0, 2, 0) === 10 && w.get(0, 1, 0) === 20 && snd.join() === 'block.chorus_flower.grow', 'flower on end stone grows up: ' + snd);
  w.set(5, 1, 5, 14); w.set(5, 0, 5, 30); snd.length = 0; w.set(5, 3, 5, 30);
  tick(5, 1, 5, 14, () => 0); ok(w.get(5, 1, 5) === 15 && snd.join() === 'block.chorus_flower.death', 'age 4 under a ceiling dies: ' + snd);
}
// break proofs
caught(defaulted({ ...CLASSES, ZombieEntity: { ...CLASSES.ZombieEntity, own: false }, HostileEntity: { ...CLASSES.HostileEntity, own: false } }).includes('ZombieEntity'), 'a mob without a hurt sound is not noticed');
caught(sends1020(DEC + ' w.syncWorldEvent(null, 1020, p, 0);'), 'an added 1020 sender is not noticed');
caught(diff(got.concat(['x.y']), LEDGER).fresh.length > 0, 'an unledgered event is not caught');
caught(diff(got, LEDGER.concat(['block.chest.open'])).stale.length > 0, 'a stale ledger entry is not caught');
caught(unmapped(DEC, SRC.split('block.wooden_door.open').join('x')).length > got.length, 'removing an engine source is not noticed');
caught(unmapped(DEC + ' ' + EV.map(e => e[0]).join(' '), SRC).length >= got.length, 'adding vanilla references does not grow the list');
caught(!(wr[1006] === nameOf('field_14932')), 'WorldRenderer case 1006 is not the wooden door');
console.log(`soundcoveragecheck: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
if (fails.length) { for (const f of fails) console.log('  ✗ ' + f); process.exit(1); }
