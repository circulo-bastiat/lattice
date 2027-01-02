#!/usr/bin/env node
// advlanding13664check.mjs — #13664 (AUDIT-B1-R4): EntityPredicate stepping_on uses Entity.getLandingPos (floor(y - 0.2F);
// the block below when that is air over a fence / wall / fence gate), not a bare floor(y - 0.2).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => readFileSync(join(ROOT, 'src', f + '.js'), 'utf8');
const aj = (f) => JSON.parse(readFileSync(join(ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(ROOT, 'assets', f)).toString('base64');
const meta = aj('advancements.meta.json');
const mut = (s, a, b) => { if (!s.includes(a)) throw new Error('anchor gone: ' + a); return s.replace(a, b); };
function engine(adv) {
  const NS = {};
  for (const f of ['00_ns', '01_util', '01b_inflate', '02_blocks', '02b_registry', '02c_states', '02f_tags', '02g_items']) new Function('MCL', rd(f))(NS);
  new Function('MCL', adv)(NS);
  NS.Reg.init({ runtime: b64('block-runtime.bin'), runtimeBytes: aj('block-runtime.meta.json').rawBytes,
    geometry: b64('block-geometry.bin'), geometryBytes: aj('block-geometry.meta.json').rawBytes,
    tileAlpha: aj('block-tiles.meta.json').alpha, tags: b64('tags.bin'), tagsBytes: aj('tags.meta.json').blobBytes });
  NS.Items.init({ items: b64('items.bin'), itemsBytes: aj('items.meta.json').rawBytes });
  NS.Adv.init({ advancements: b64('advancements.bin'), advancementsBytes: meta.rawBytes });
  return NS;
}
let asserted = 0;
function verify(NS) {
  const f = [], no = (c, m) => { asserted++; if (!c) f.push(m); };
  const S = NS.States, st = (n) => S.stateOf(n);
  const world = (m) => ({ origin: [0, 64, 0], dimension: 'overworld', blockAt: (x, y, z) => NS.Adv.blockSubject(m[y] === undefined ? 0 : m[y]) });
  const pred = (b) => ({ stepping_on: { block: { blocks: [b] } } });
  const at = (y) => ({ type: 'minecraft:player', x: 0.5, y, z: 0.5 });
  const t = (b, m, y) => NS.Adv.pred.entity(pred(b), world(m), at(y));
  // fence below an air landing block: the fence is the block stepped on
  no(t('minecraft:oak_fence', { 62: st('oak_fence') }, 63.3), 'air over a fence did not step on the fence');
  no(t('minecraft:cobblestone_wall', { 62: st('cobblestone_wall') }, 63.3), 'air over a wall did not step on the wall');
  no(t('minecraft:oak_fence_gate', { 62: st('oak_fence_gate') }, 63.3), 'air over a fence gate did not step on the gate');
  no(!t('minecraft:stone', { 62: st('stone') }, 63.3), 'air over stone stepped on stone');
  no(t('minecraft:stone', { 63: st('stone') }, 63.3), 'a solid landing block was skipped');
  no(!t('minecraft:oak_fence', { 62: st('oak_fence'), 63: st('stone') }, 63.3), 'a solid landing block was replaced by the fence below');
  return f;
}
const SRC = rd('02l_advancements');
const fails = verify(engine(SRC));
const mutants = [
  ['no fence fallback', mut(SRC, 'ly--;', ';')],
  ['no wall tag', mut(SRC, "NS.Tags.stateIn('walls', bb.st)", 'false')],
  ['no gate', mut(SRC, '/_fence_gate$/.test(bb.id)', 'false')],
  ['always below', mut(SRC, "if (lb && /^(minecraft:)?(air|cave_air|void_air)$/.test(lb.id))", 'if (lb)')],
];
let caught = 0;
for (const [name, s] of mutants) {
  let bad; try { bad = verify(engine(s)); } catch (e) { bad = [e.message]; }
  if (bad.length) { caught++; console.log('   ✓ broken (' + name + ') → ' + bad[0]); } else fails.push('mutant NOT caught: ' + name);
}
if (fails.length) { console.log('advlanding13664check: FAIL'); fails.forEach((x) => console.log('   x ' + x)); process.exit(1); }
console.log(`assertions passed ..... ${asserted}`);
console.log(`advlanding13664check: OK — ${caught} breaks caught`);
