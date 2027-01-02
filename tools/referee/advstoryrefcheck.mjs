#!/usr/bin/env node
// advstoryrefcheck.mjs - #13578: the engine's story/nether/end advancements against the REAL 1.18.2 server.
//   node tools/referee/runadvstory.mjs        # regenerates tools/referee/golden/advstory.json (~40 s, the real server + a growbot player)
//   node tools/referee/advstoryrefcheck.mjs
// Every scenario of advstoryscen.mjs (a /give, a dimension change) is replayed through the engine's PlayerAdvancementTracker.trigger
// with the same inventory / dimension context; the set of PROBES the engine reports done must equal the server's EXACTLY
// (parent-less grants, OR groups, the AND netherite set, stick = nothing). Anti-vacuity: matchers cut to false/true, OR groups
// merged as AND, the changed_dimension target ignored and a golden row shifted must each be caught; every row must grant something
// except the stick and one-netherite-piece controls.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROBES, SCENARIOS } from './advstoryscen.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = readFileSync(join(ROOT, 'src/02l_advancements.js'), 'utf8');
const golden = JSON.parse(readFileSync(join(ROOT, 'tools/referee/golden/advstory.json'), 'utf8'));
const meta = JSON.parse(readFileSync(join(ROOT, 'assets/advancements.meta.json'), 'utf8'));
const data = readFileSync(join(ROOT, 'assets/advancements.bin')).toString('base64');
const names = ['air'];
const idx = (n) => { let i = names.indexOf(n); if (i < 0) { names.push(n); i = names.length - 1; } return i; };
function engine(src) {
  const NS = {};
  for (const f of ['00_ns', '01_util', '01b_inflate']) new Function('MCL', readFileSync(join(ROOT, 'src', f + '.js'), 'utf8'))(NS);
  NS.Items = { nameOf: (i) => names[i], maxStack: () => 64, durability: {} };
  NS.Chat = { add() {} };
  NS.Text = { translatable: (k, a) => ({ k, a }) };
  new Function('MCL', src)(NS);
  NS.Adv.init({ advancements: data, advancementsBytes: meta.rawBytes });
  return NS.Adv;
}
const pl = { x: 0, y: 64, z: 0 };
const TAG = /^(cobblestone|blackstone|cobbled_deepslate)$/;
function replay(A, sc) {
  const t = new A.Tracker({ addExperience() {}, onGrant() {} }), held = [];
  for (const e of sc.events) {
    if (e.give) {
      held.push(e.give);   // /give adds to the inventory, which fires inventory_changed with every slot and the changed stack
      const slots = held.map((n) => ({ i: idx(n), n: 1 }));
      t.trigger('minecraft:inventory_changed', { player: pl, slots, stack: slots[slots.length - 1],
        inTag: (k, tag, id) => tag === 'minecraft:stone_tool_materials' && TAG.test(id.replace('minecraft:', '')) });
    }
    if (e.dim) t.trigger('minecraft:changed_dimension', { player: pl, from: 'overworld', to: e.dim });
  }
  return PROBES.filter((p) => t.getProgress(A.manager.get('minecraft:' + p)).isDone());
}
let N = 0;
function verify(A, gold) {
  const f = [];
  for (const sc of SCENARIOS) {
    N++;
    const got = replay(A, sc).join(' '), want = (gold[sc.id] || []).join(' ');
    if (got !== want) f.push(`${sc.id}: engine [${got}] vs server [${want}]`);
  }
  return f;
}
const base = verify(engine(SRC), golden.cases), ASSERTS = N;
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const moves = SCENARIOS.filter((s) => (golden.cases[s.id] || []).length);
const NONE = ['give_stick_nothing', 'netherite_one_piece_and'];   // the near-miss controls: nothing granted
if (moves.length !== SCENARIOS.length - NONE.length || NONE.some((id) => (golden.cases[id] || []).length)) { console.log('FAIL: golden has a vacuous row (only the controls may grant nothing)'); process.exit(1); }
let caught = 0, total = 0;
const run = (n, bad) => { total++; if (bad) caught++; else console.log('NOT CAUGHT: ' + n); };
for (const tr of ['inventory_changed', 'changed_dimension']) for (const v of [false, true]) {
  const A = engine(SRC); A.matchers['minecraft:' + tr] = () => v; run(tr + ' cut to ' + v, verify(A, golden.cases).length > 0);
}
{ const from = "if (!this._req(this.requirements[i])) return false;", to = "if (this._req(this.requirements[i])) return true;";
  if (!SRC.includes(from)) { console.log('anchor gone: ' + from); process.exit(1); }
  run('requirement groups OR-ed', verify(engine(SRC.replace(from, to)), golden.cases).length > 0); }
{ const from = "return c.to == null || dimId(c.to) === dimId(ctx.to);", to = "return true;";
  if (!SRC.includes(from)) { console.log('anchor gone: ' + from); process.exit(1); }
  run('changed_dimension target ignored', verify(engine(SRC.replace(from, to)), golden.cases).length > 0); }
{ const g = JSON.parse(JSON.stringify(golden.cases)); g.give_iron_chestplate_or = ['story/smelt_iron'];
  run('golden row altered', verify(engine(SRC), g).length > 0); }
{ const g = JSON.parse(JSON.stringify(golden.cases)); g.give_stick_nothing = ['story/root'];
  run('golden stick row grants', verify(engine(SRC), g).length > 0); }
console.log(`advstoryrefcheck: ${ASSERTS} assertions, 0 failures, ${caught} breaks caught (${SCENARIOS.length} scenarios x ${PROBES.length} probes, divergences 0)`);
process.exit(caught === total ? 0 : 1);
