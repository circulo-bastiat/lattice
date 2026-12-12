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
const unmapped = (dec, src) => referenced(dec).filter(n => !src.includes(n));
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

// break proofs
caught(diff(got, LEDGER.slice(1)).fresh.length > 0, 'dropping a ledger entry is not caught');
caught(diff(got, LEDGER.concat(['block.chest.open'])).stale.length > 0, 'a stale ledger entry is not caught');
caught(unmapped(DEC, SRC.split('block.wooden_door.open').join('x')).length > got.length, 'removing an engine source is not noticed');
caught(unmapped(DEC + ' ' + EV.map(e => e[0]).join(' '), SRC).length >= got.length, 'adding vanilla references does not grow the list');
caught(!(wr[1006] === nameOf('field_14932')), 'WorldRenderer case 1006 is not the wooden door');
console.log(`soundcoveragecheck: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
if (fails.length) { for (const f of fails) console.log('  ✗ ' + f); process.exit(1); }
