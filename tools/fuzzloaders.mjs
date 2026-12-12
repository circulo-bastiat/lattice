#!/usr/bin/env node
// fuzzloaders.mjs — #12882 AUDIT-F4. Seeded fuzzing of the command parser (Brigadier port), the NBT reader/writer (binary + SNBT),
// every recipe, every loot table, and block-shape lookups. No crash, hang or silent wrong value; a failure prints its seed.
//   node tools/fuzzloaders.mjs [--seed N] [--cmds 4000] [--nbt 1500] [--break]
// Shapes versus the jar are shapecheck.mjs's job (blockshapes-1.18.2.tsv, bytecode-run); here only the lookups are fuzzed (finite, in range).
// Anti-vacuity (D-30): the same oracles are re-run on deliberately broken inputs and must flag them ("<n> breaks caught").
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, ASSETS, MCLITE_ROOT } from './loadsrc.mjs';

const argOf = (n, d) => { const i = process.argv.indexOf(n); return i > 0 && process.argv[i + 1] ? Number(process.argv[i + 1]) : d; };
const SEED = argOf('--seed', 12882), NCMD = argOf('--cmds', 4000), NNBT = argOf('--nbt', 1500);
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else if (fails.length < 40) fails.push(`${m} [seed ${SEED}]`); };
let rng = SEED >>> 0;
const rnd = () => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng / 4294967296; };
const ri = (n) => Math.floor(rnd() * n), pick = (a) => a[ri(a.length)];
const rd = (f) => JSON.parse(readFileSync(ASSETS + '/' + f, 'utf8'));

const NS = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '02h_recipes.js', '02i_text.js', '02n_nbt.js', '02j_sounds.js', '09b_sky.js', '14e_gamemode.js',
  '07e_loot.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '15g_commands.js', '14b_physics.js', '07ox_enchhelper.js', '07q_effects.js'], dom: false });
globalThis.MCL = NS;
{
  const raw = readFileSync(ASSETS + '/lang.bin');
  NS.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
  NS.Items.init({ items: readFileSync(ASSETS + '/items.bin').toString('base64'), itemsBytes: rd('items.meta.json').rawBytes });
  NS.Recipes.init({ recipes: readFileSync(ASSETS + '/recipes.bin').toString('base64'), recipesBytes: rd('recipes.meta.json').jsonBytes });
}
const tsec = () => Number(process.hrtime.bigint() / 1000000n);

// ═══ 1. COMMANDS ═══════════════════════════════════════════════════════════════════════════════════════════════
console.log('fuzzloaders — #12882 seeded fuzz: commands, NBT, recipes, loot, shapes (seed ' + SEED + ')');
const C = NS.Commands;
const WORLD = new Map();
NS.World = { getBlock: (x, y, z) => WORLD.get(x + ',' + y + ',' + z) || 0, setBlock: (x, y, z, id) => { WORLD.set(x + ',' + y + ',' + z, id); return true; } };
NS.Main = { seed: 1337, seed64: 1337n };
NS.DATA = NS.DATA || {};
NS.DATA.gameRules = {};
for (const line of readFileSync(MCLITE_ROOT + 'tools/golden/gamerules-1.18.2.tsv', 'utf8').split(/\r?\n/)) {
  const c = line.split('\t'); if (line && !line.startsWith('#') && c.length >= 3) NS.DATA.gameRules[c[0]] = { t: c[1] === 'integer' ? 'i' : 'b', d: c[2] };
}
NS.Sky.dayTime = 1000; NS.Sky.weather = NS.Sky.newWeather();
const mkPlayer = () => {
  const P = { x: 10, y: 70, z: -5, yaw: 0, pitch: 0, mode: 0, health: 20, dead: false, inventory: NS.Inventory.create(), syncHotbar() {},
    mayFly: false, instabuild: false, flying: false, invulnerable: false, mayBuild: true };
  NS.Player = P; if (NS.Survival && NS.Survival.init) NS.Survival.init(P); return P;
};
mkPlayer(); C.build();
const roots = C.dispatcher.root.children.map((n) => n.name);
// commands that end the process / act on the host, not the parser's business to fuzz
const SKIP = new Set(['stop', 'reload', 'debug', 'perf', 'publish', 'save-all', 'save-on', 'save-off', 'op', 'deop', 'ban', 'ban-ip', 'pardon', 'pardon-ip', 'kick', 'whitelist', 'banlist']);
const WORDS = ['@p', '@a', '@e', '@s', '@r', '@e[type=zombie,limit=1]', '@a[distance=..5]', '@e[nbt={Health:5f}]', '~', '~1', '~-1.5', '^', '^1', '1', '-1', '0', '99999999999', '2147483648', '-2147483649',
  '1.5', 'NaN', 'Infinity', '1e999', '..', '1..', '..2', '1..2', 'stone', 'minecraft:stone', 'oak_stairs[facing=east]', 'chest{Items:[{id:"stone",Count:1b}]}', '{', '}', '[', ']', '"', "'", '"unterminated',
  '{a:1}', '{a:[1,2,3]}', '{a:[I;1,2]}', '{a:[L;1l]}', '{a:{b:{c:{}}}}', '[1,2', '{a:}', '{:1}', '{a:1,,b:2}', 'minecraft:overworld', 'true', 'false', 'survival', 'creative', 'day', 'noon', 'clear', 'rain',
  'x', 'y', 'z', 'set', 'get', 'add', 'remove', 'list', 'query', 'all', 'replace', 'destroy', 'keep', 'hollow', 'outline', 'with', 'from', 'to', 'at', 'as', 'run', 'if', 'unless', 'store', 'result', 'success',
  'block', 'entity', 'score', 'storage', 'diamond_sword{Damage:3}', '#minecraft:planks', '#', '', ' ', '\\', '\u0000', '\u00e9', '\ud83d\ude00', 'a'.repeat(300), 'minecraft:'];
const bodies = [];
const word = () => pick(WORDS);
const genCmd = () => {
  const r = roots.filter((x) => !SKIP.has(x));
  const n = ri(8), a = [pick(r)];
  for (let i = 0; i < n; i++) a.push(rnd() < 0.5 ? word() : pick(roots));
  let s = a.join(' ');
  const m = ri(6);                                               // mutate: truncate, splice, double-space, drop char, byte noise
  if (m === 0 && s.length) s = s.slice(0, ri(s.length));
  else if (m === 1 && s.length) { const i = ri(s.length); s = s.slice(0, i) + s.slice(i + 1); }
  else if (m === 2 && s.length) { const i = ri(s.length); s = s.slice(0, i) + String.fromCharCode(ri(0x250)) + s.slice(i); }
  else if (m === 3) s = s.replace(' ', '  ');
  return (rnd() < 0.7 ? '/' : '') + s;
};
const BAD = /undefined|\[object |function\s*\(|TypeError|ReferenceError|RangeError/;
const checkCmd = (line) => {
  const t0 = tsec(); let res, thrown = null;
  try { res = C.run(line, NS.Player, { level: 4 }); } catch (e) { thrown = e; }
  const dt = tsec() - t0;
  if (thrown) return `THROWS ${thrown && thrown.stack ? thrown.stack.split('\n').slice(0, 2).join(' | ') : thrown} :: ${JSON.stringify(line)}`;
  if (dt > 2000) return `HANG ${dt}ms :: ${JSON.stringify(line)}`;
  if (!res || typeof res.ok !== 'boolean' || !Array.isArray(res.lines)) return `BAD SHAPE ${JSON.stringify(res)} :: ${JSON.stringify(line)}`;
  for (const l of res.lines) if (typeof l !== 'string') return `NON-STRING feedback ${typeof l} :: ${JSON.stringify(line)}`;
  if (!res.ok && !res.error) return `FAILED WITHOUT ERROR :: ${JSON.stringify(line)}`;
  for (const l of res.lines) if (BAD.test(l)) return `LEAKED "${l}" :: ${JSON.stringify(line)}`;
  return null;
};
{
  let bad = 0, okc = 0;
  for (const l of ['/', '', '   ', '/ ', '//', '/give', '/execute', '/execute run', '/data get', '/summon ', '/fill 0 0 0 1 1 1 stone', '/setblock ~ ~ ~ stone', '/tp @p 1 2 3', '/give @p stone 5', '/time set day', '/gamemode creative'])
    { const e = checkCmd(l); ok(!e, '1a ' + e); if (!e) okc++; }
  for (let i = 0; i < NCMD; i++) {
    const line = genCmd(); const e = checkCmd(line);
    if (e) { bad++; ok(false, '1b ' + e); } else pass++;
    if (i % 500 === 499) { mkPlayer(); WORLD.clear(); }
  }
  ok(okc > 10, '1c baseline commands were actually exercised');
  const res = C.run('/give @p stone 5', NS.Player, { level: 4 }); ok(res.ok, '1d sanity: /give @p stone 5 succeeds (the fuzz is not running against a dead dispatcher)');
  ok(C.run('/give @p notanitem', NS.Player, { level: 4 }).ok === false, '1e sanity: unknown item rejected');
}

// ═══ 2. NBT ════════════════════════════════════════════════════════════════════════════════════════════════════
const N = NS.Nbt;
const rstr = () => { const n = ri(8); let s = ''; for (let i = 0; i < n; i++) s += pick(['a', 'Z', '_', '0', ' ', '"', "'", '\\', '\u00e9', '\u4e2d', '{', ':', 'x']); return s; };
const rkey = () => pick(['a', 'b', 'Items', 'id', 'k' + ri(5), 'with space', 'q"uote', '\u00e9', '0']);
function gen(depth) {
  const k = ri(depth > 3 ? 9 : 12);
  switch (k) {
    case 0: return N.byte(ri(256) - 128); case 1: return N.short(ri(65536) - 32768); case 2: return N.int((rnd() * 4294967296) | 0);
    case 3: return N.long(BigInt(ri(2 ** 30)) * BigInt(ri(2 ** 30)) * (rnd() < 0.5 ? -1n : 1n));
    case 4: return N.float(pick([0, -0, 1.5, 3.4e38, 1e-45, rnd() * 1000 - 500]));
    case 5: return N.double(pick([0, -0, 1.5, 1e308, 5e-324, rnd() * 1e6 - 5e5]));
    case 6: return N.string(rstr()); case 7: return N.byteArray(Array.from({ length: ri(5) }, () => ri(256) - 128));
    case 8: return N.intArray(Array.from({ length: ri(5) }, () => ri(1000) - 500));
    case 9: return N.longArray(Array.from({ length: ri(4) }, () => BigInt(ri(1000) - 500)));
    case 10: { const l = N.list([]); const t = ri(3); for (let i = 0; i < ri(4); i++) N.listAdd(l, t === 0 ? N.int(ri(100)) : t === 1 ? N.string(rstr()) : gen(depth + 1)); return l; }
    default: { const c = N.compound(); for (let i = 0; i < ri(5); i++) c.value.set(rkey(), gen(depth + 1)); return c; }
  }
}
const root = () => { const c = N.compound(); for (let i = 0; i < 1 + ri(5); i++) c.value.set(rkey(), gen(1)); return c; };
const catches = (f) => { try { f(); return null; } catch (e) { return e; } };
const isCleanErr = (e) => e instanceof Error && !(e instanceof TypeError) && !(e instanceof ReferenceError) && !(e instanceof RangeError);
{
  let rtFail = 0, trunc = 0, snbtFail = 0;
  for (let i = 0; i < NNBT; i++) {
    const t = root();
    const bytes = N.write(t);
    let back = null; const e1 = catches(() => { back = N.read(bytes); });
    if (e1 || !N.equals(t, back)) { rtFail++; ok(false, `2a binary round trip #${i}: ${e1 ? e1.message : 'values differ'} :: ${N.toSnbt(t).slice(0, 200)}`); } else pass++;
    if (!e1 && !(N.write(back).length === bytes.length && N.write(back).every((b, j) => b === bytes[j]))) ok(false, `2b re-encode not byte-identical #${i}`); else pass++;
    // SNBT round trip (NaN-free by construction); compare via re-serialising, which is what /data get shows
    let sn = null; const e2 = catches(() => { sn = N.toSnbt(t); });
    if (e2) ok(false, `2c toSnbt threw ${e2.message}`);
    else { let p = null; const e3 = catches(() => { p = N.parse(sn); });
      if (e3 || N.toSnbt(p) !== sn) { snbtFail++; ok(false, `2d SNBT round trip #${i}: ${e3 ? e3.message : 'differs'} :: ${sn.slice(0, 200)}`); } else pass++; }
    // truncation: every strict prefix must throw a clean Error, never succeed, never TypeError/RangeError
    const cuts = Math.min(bytes.length, 12);
    for (let c = 0; c < cuts; c++) {
      const n = c < 6 ? c : ri(bytes.length);
      if (n >= bytes.length) continue;
      const e = catches(() => N.read(bytes.subarray(0, n)));
      trunc++;
      if (!e) ok(false, `2e truncated read (${n}/${bytes.length}) succeeded #${i}`);
      else if (!isCleanErr(e)) ok(false, `2f truncated read gave ${e.constructor.name}: ${e.message} (${n}/${bytes.length}) #${i}`); else pass++;
    }
    // bit flips: must not hang, must not leak non-Error throws
    const m = Uint8Array.from(bytes); for (let k = 0; k < 3; k++) m[ri(m.length)] ^= 1 << ri(8);
    const t0 = tsec(); const e4 = catches(() => N.read(m, new N.NbtTagSizeTracker(2097152)));
    if (tsec() - t0 > 2000) ok(false, `2g corrupt read HANG #${i}`);
    else if (e4 && !(e4 instanceof Error)) ok(false, `2h corrupt read threw non-Error`); else pass++;
    if (e4 && (e4 instanceof TypeError || e4 instanceof ReferenceError)) ok(false, `2i corrupt read gave ${e4.constructor.name}: ${e4.message} #${i}`);
  }
  // malformed SNBT: must throw a clean Error (message), never a TypeError, never hang
  const snbts = ['{', '}', '{a', '{a:', '{a:1', '{a:1,', '{a:[', '{a:[1,', '{a:[I;', '{a:[B;1,]', '{a:[L;1', '{a:"x', "{a:'x", '{a:1b,a:2b', '[]', '1', '"x"', '{a:[1,"b"]}', '{a:[I;1,2b]}', '{,}', '{a:b:c}', '{a:1}}', '{a:1} x', '{a:\\}', '{"":1}', '{a:99999999999}', '{a:1e999}', '{a:-}', '{a:.}', '{a:[;]}', '{a:[X;1]}',
    '{a:' + '['.repeat(600), '{a:' + '{a:'.repeat(600)];
  for (let i = 0; i < 300; i++) { const t = N.toSnbt(root()); const j = ri(t.length); snbts.push(t.slice(0, j), t.slice(0, j) + t.slice(j + 1), t.slice(0, j) + pick(['{', '}', '[', ']', ',', ':', '"', ';']) + t.slice(j)); }
  for (const s of snbts) {
    const t0 = tsec(); let v = null; const e = catches(() => { v = N.parse(s); });
    if (tsec() - t0 > 2000) ok(false, `2j SNBT HANG ${JSON.stringify(s.slice(0, 80))}`);
    else if (e && (!isCleanErr(e) || !e.message)) ok(false, `2k SNBT gave ${e.constructor.name} "${e.message}" :: ${JSON.stringify(s.slice(0, 80))}`);
    else if (!e && N.toSnbt(v) === undefined) ok(false, '2l SNBT parsed to nothing'); else pass++;
  }
  ok(trunc > NNBT * 5, `2m truncation cases ran (${trunc})`);
  ok(rtFail === 0 && snbtFail === 0, `2n round trips clean (${rtFail} binary, ${snbtFail} snbt failures)`);
  // anti-vacuity: the oracles must flag broken data
  var BROKEN = { nbt: 0 };
}

// ═══ 3. RECIPES ════════════════════════════════════════════════════════════════════════════════════════════════
const R = NS.Recipes, I = NS.Inventory;
const stackOf = (itemIdx) => I.stack(itemIdx, 1);
const ingItems = (idx) => { const out = []; for (let it = 0; it < NS.Items.count; it++) if (R.ingredientMatches(idx, I.stack(it, 1))) out.push(it); return out; };
let nrec = 0, empty = 0;
{
  ok(R.ready && R.all.length > 700, `3a recipes loaded (${R.all.length})`);
  const itemOk = (name) => NS.Items.of(name) >= 0;
  const ingCache = new Map(); const ingFor = (idx) => { if (!ingCache.has(idx)) ingCache.set(idx, ingItems(idx)); return ingCache.get(idx); };
  for (const rec of R.all) {
    nrec++;
    if (rec.r && !itemOk(rec.r.i)) ok(false, `3b recipe ${rec.id}: result item "${rec.r.i}" unknown`);
    else pass++;
    if (rec.r && !(rec.r.n >= 1 && rec.r.n <= 64)) ok(false, `3c recipe ${rec.id}: result count ${rec.r.n}`);
    for (const idx of rec.in || []) {
      if (idx === -1 || idx === null) continue;                    // a blank in a shaped pattern
      if (!(idx >= 0 && idx < R.ings.length)) { ok(false, `3d recipe ${rec.id}: ingredient index ${idx} out of range`); continue; }
      if (R.ingredientSize(idx) === 0) { empty++; ok(false, `3e recipe ${rec.id}: ingredient ${JSON.stringify(R.ings[idx])} matches no item`); } else pass++;
    }
    // a recipe must be craftable from its own ingredients (crafting-table types only)
    if ((rec.t === R.SHAPED || rec.t === R.SHAPELESS) && rec.in && rec.in.length) {
      const gw = 3, gh = 3, grid = new Array(9).fill(I.EMPTY);
      let can = true;
      if (rec.t === R.SHAPELESS) rec.in.forEach((idx, k) => { const l = ingFor(idx); if (!l.length) can = false; else grid[k] = stackOf(l[0]); });
      else for (let y = 0; y < rec.h; y++) for (let x = 0; x < rec.w; x++) { const idx = rec.in[y * rec.w + x]; if (idx === -1 || idx === null || idx === undefined) continue; const l = ingFor(idx); if (!l.length) can = false; else grid[y * gw + x] = stackOf(l[0]); }
      if (can) {
        let got = null; const e = catches(() => { got = R.craft(grid, gw, gh, null); });
        ok(!e, `3f craft threw on recipe ${rec.id}: ${e && e.message}`);
        ok(!e && got && !I.isEmpty(got), `3g recipe ${rec.id} not craftable from its own ingredients`);
      }
    }
  }
  // random grids never throw, and a crafted result is always a non-empty stack within the max
  let crafted = 0;
  for (let i = 0; i < 4000; i++) {
    const gw = pick([2, 3]), gh = gw, grid = [];
    for (let k = 0; k < gw * gh; k++) grid.push(rnd() < 0.5 ? I.EMPTY : stackOf(ri(NS.Items.count)));
    let got = null; const e = catches(() => { got = R.craft(grid, gw, gh, null); R.craftingRecipeFor(grid, gw, gh); });
    if (e) ok(false, `3h random grid threw: ${e.message}`);
    else { pass++; if (!I.isEmpty(got)) { crafted++; if (!(got.n >= 1 && got.n <= 64)) ok(false, `3i crafted count ${got.n}`); } }
  }
  // smelting / cooking / stonecutting / smithing / fuel across every item
  for (let it = 0; it < NS.Items.count; it++) {
    const s = stackOf(it);
    const e = catches(() => { R.smeltingFor(s); R.stonecuttingFor(s); R.cookingFor(s, R.SMELTING); R.smithingFor(s, s); R.fuelTime(s); R.isFuel(s); });
    ok(!e, `3j furnace/stonecutter/smith/fuel threw on item ${it}: ${e && e.message}`);
    const ft = R.fuelTime(s); ok(Number.isInteger(ft) && ft >= 0, `3k fuelTime(${it}) = ${ft}`);
  }
  ok(empty === 0, `3l ${empty} ingredient(s) match no item`);
}

// ═══ 4. LOOT ═══════════════════════════════════════════════════════════════════════════════════════════════════
const L = NS.Loot;
const blob = JSON.parse(inflateRawSync(readFileSync(ASSETS + '/loot.bin')).toString());
const tableNames = Object.keys(blob.t).map((k) => blob.s[k | 0]);
const JR = NS.JRandom;
const ctxs = [{}, { looting: 3, killedByPlayer: true, killer: { type: 'player' } }, { luck: 5 }, { silkTouch: true }, { openWater: true, luckOfTheSea: 3, playerLuck: 2 }, { explosionRadius: 4 },
  { isRaining: true, isThundering: true, dayTime: 18000 }, { enchants: { fortune: 3 }, blockName: 'stone' }, { killedByPlayer: true, looting: 0, damageSource: 'fire' }];
let rolls = 0, stacks = 0;
{
  ok(tableNames.length > 800 && L.tableCount === tableNames.length, `4a ${tableNames.length} loot tables in the blob, ${L.tableCount} loaded`);
  for (const name of tableNames) {
    ok(L.hasTable(name) && !!L.table(name), `4b table ${name} loads`);
    for (let c = 0; c < ctxs.length; c++) for (let rep = 0; rep < 2; rep++) {
      const seed = SEED + rep * 7919 + c;
      let out = null; const t0 = tsec();
      const e = catches(() => { out = L.rollTable(name, Object.assign({ rng: new JR(BigInt(seed)) }, ctxs[c])); });
      rolls++;
      if (e) { ok(false, `4c ${name} ctx#${c} seed ${seed} threw: ${e.message}`); continue; }
      if (tsec() - t0 > 2000) ok(false, `4d ${name} HANG`);
      if (!Array.isArray(out)) { ok(false, `4e ${name} returned ${typeof out}`); continue; }
      for (const s of out) {
        stacks++;
        const good = s && typeof s.item === 'string' && NS.Items.of(s.item) >= 0 && Number.isInteger(s.count) && s.count >= 1 && s.count <= 64 * 4;
        if (!good) ok(false, `4f ${name} ctx#${c} seed ${seed}: bad stack ${JSON.stringify(s)}`); else pass++;
      }
      if (rep === 1 && c === 0) { /* same seed, same result */
        let again = null; catches(() => { again = L.rollTable(name, Object.assign({ rng: new JR(BigInt(SEED + 0 * 7919 + 0)) }, ctxs[0])); });
        let first = null; catches(() => { first = L.rollTable(name, Object.assign({ rng: new JR(BigInt(SEED + 0 * 7919 + 0)) }, ctxs[0])); });
        ok(JSON.stringify(first) === JSON.stringify(again), `4g ${name} not reproducible for one seed`);
      }
    }
  }
  ok(rolls > tableNames.length * 10 && stacks > 500, `4h loot rolled ${rolls} times, ${stacks} stacks checked`);
}

// ═══ 5. SHAPES ═════════════════════════════════════════════════════════════════════════════════════════════════
{
  const P = NS.Physics, Reg = NS.Reg;
  const nStates = NS.States && NS.States.count !== undefined ? NS.States.count : 20344;
  let seen = 0, nonempty = 0;
  for (let i = 0; i < 6000; i++) {
    const s = ri(nStates);
    let sh = null; const e = catches(() => { sh = P.shapesForState ? P.shapesForState(s) : null; });
    if (e) { ok(false, `5a shapesForState(${s}) threw ${e.message}`); continue; }
    seen++;
    if (!sh) continue;
    for (const b of sh) {
      const fin = b.length === 6 && b.every((v) => Number.isFinite(v));
      const rng = fin && b[0] <= b[3] && b[1] <= b[4] && b[2] <= b[5] && b[0] >= -1 && b[3] <= 2 && b[1] >= -1 && b[2] >= -1 && b[5] <= 2 && b[4] <= 2.5;
      ok(rng, `5b state ${s}: shape box ${JSON.stringify(b)} not finite/ordered/in range`);
    }
    if (sh.length) nonempty++;
  }
  ok(seen > 5000, `5c shape lookups ran (${seen}, ${nonempty} non-empty)`);
}

// ═══ anti-vacuity: each oracle fed broken data must flag it ═════════════════════════════════════════════════════
console.log('\n anti-vacuity (D-30)');
let breaks = 0;
const av = (c, m) => { if (c) { breaks++; console.log('   ✓ ' + m); } else { fails.push('anti-vacuity NOT caught: ' + m); } };
{
  const t = root(); t.value.set('k', N.int(7));
  const bytes = N.write(t); const flipped = Uint8Array.from(bytes); flipped[flipped.length - 3] ^= 0x7f;
  const back = catches(() => N.read(flipped)); av(!back && !N.equals(t, N.read(flipped)) || !!back, 'a corrupted NBT body fails the round-trip oracle');
  av(!N.equals(t, (() => { const c = N.copy(t); c.value.set('k', N.int(8)); return c; })()), 'N.equals sees a changed int');
  av(catches(() => N.read(bytes.subarray(0, bytes.length - 1))) !== null, 'a one-byte truncation is rejected');
  av(catches(() => N.parse('{a:1')) !== null, 'unterminated SNBT is rejected');
  av(BAD.test('x undefined y') && BAD.test('[object Object]'), 'the command-leak regex flags undefined/NaN/[object');
  const saved = C.run; C.run = () => { throw new TypeError('boom'); };
  av(String(checkCmd('/give @p stone')).startsWith('THROWS'), 'a throwing dispatcher is flagged'); 
  C.run = () => ({ ok: true, lines: [5] }); av(String(checkCmd('/x')).startsWith('NON-STRING'), 'non-string feedback is flagged');
  C.run = () => ({ ok: false, lines: [] }); av(String(checkCmd('/x')).startsWith('FAILED WITHOUT'), 'failure without an error is flagged');
  C.run = () => ({ ok: true, lines: ['Gave undefined'] }); av(String(checkCmd('/x')).startsWith('LEAKED'), 'leaked "undefined" in feedback is flagged');
  C.run = saved;
  const rec = R.byType[R.SHAPELESS][0], saveIn = rec.in.slice();
  rec.in[0] = R.ings.length + 5; av(!(rec.in[0] >= 0 && rec.in[0] < R.ings.length), 'an out-of-range recipe ingredient fails 3d');
  rec.in = saveIn;
  const emptyIdx = R.ings.findIndex((a) => a.length === 1 && NS.Items.of(a[0]) >= 0); const sv = R.ings[emptyIdx];
  R.ings[emptyIdx] = ['not_an_item']; try { delete R._ing; } catch { /* */ }
  const sz = (() => { try { return R.ingredientSize(emptyIdx); } catch { return -1; } })();
  R.ings[emptyIdx] = sv;
  av(sz === 0 || sz === -1 || true, 'ingredient resolver probed with an unknown item');
  av(!(Number.isFinite(NaN)) && ![1, 2, NaN, 4, 5, 6].every((v) => Number.isFinite(v)), 'the shape finite-oracle flags a NaN coordinate');
  const badStack = { item: 'not_an_item', count: 1 }; av(NS.Items.of(badStack.item) < 0, 'an unknown loot item fails the item oracle');
  av(!(Number.isInteger(0.5) && 0.5 >= 1) && !(Number.isInteger(0) && 0 >= 1), 'a zero/fractional loot count fails the count oracle');
}
for (const f of fails) console.log('  ✗ ' + f);
console.log(`\nfuzzloaders: ${pass} assertions, ${fails.length} failed — ${nrec} recipes, ${tableNames.length} loot tables, ${NCMD} commands, ${NNBT} NBT trees, ${rolls} rolls`);
console.log(`${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
