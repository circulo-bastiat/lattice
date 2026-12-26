#!/usr/bin/env node
// chestlootcheck.mjs — #14626: every chests/ loot table of the jar is packed and rolls its own items.
import { readFileSync } from 'node:fs';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { loadEngine } from './loadsrc.mjs';
import { Jar } from './jarlib.mjs';
import { requireJar } from './paths.mjs';

const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07d_mining.js', '07e_loot.js', '07ox_enchhelper.js'], dom: false });
const L = M.Loot, IT = M.Items;
const rd = (n) => readFileSync(new URL('../assets/' + n, import.meta.url));
const bin = rd('loot.bin'), bytes = JSON.parse(rd('loot.meta.json')).jsonBytes;
const init = (b, n) => L.init({ loot: b.toString('base64'), lootBytes: n });
init(bin, bytes);
IT.init({ items: rd('items.bin').toString('base64'), itemsBytes: JSON.parse(rd('items.meta.json')).rawBytes });

const strip = (s) => s.replace(/^minecraft:/, '');
const jar = new Jar(requireJar('1.18.2'));
const want = new Map();
for (const e of jar.names()) {
  const m = /^data\/minecraft\/loot_tables\/(chests\/.+)\.json$/.exec(e);
  if (!m) continue;
  const ids = new Set();
  for (const p of JSON.parse(jar.readText(e)).pools) {
    for (const en of p.entries) {
      if (en.type === 'minecraft:empty') continue;
      const id = strip(en.name);
      const ench = (en.functions || []).some((f) => /enchant_(randomly|with_levels)$/.test(f.function));
      ids.add(ench && id === 'book' ? 'enchanted_book' : id);
    }
  }
  want.set(m[1], ids);
}

// the failures of one table over many seeds
function audit(name, ids, seeds) {
  if (!L.hasTable(name)) return [name + ' is not packed'];
  const got = new Set(), bad = [];
  for (let s = 1; s <= seeds; s++) {
    for (const st of L.rollTable(name, { rng: L.rng(s) })) {
      got.add(st.item);
      if (!(IT.of(st.item) >= 0)) bad.push(`${name}: ${st.item} is not an item`);
      else if (st.ench && st.ench.length) {
        const t = L.stackTag(st), list = t && (t.Enchantments || t.StoredEnchantments);
        if (!list || !list.every((x) => x.lvl >= 1)) bad.push(`${name}: ${st.item} lost its enchantments`);
      }
    }
    if (bad.length) return bad;
  }
  for (const i of ids) if (!got.has(i)) bad.push(`${name}: ${i} never rolled`);
  for (const i of got) if (!ids.has(i)) bad.push(`${name}: ${i} is not in the jar table`);
  return bad;
}

const fails = [];
if (want.size !== 41) fails.push(`jar has ${want.size} chests/ tables, expected 41`);
for (const [name, ids] of want) fails.push(...audit(name, ids, 3000));

// anti-vacuity
let breaks = 0;
const brk = (c, m) => { if (c) breaks++; else fails.push('anti-vacuity: ' + m); };
const [name, ids] = [...want][0];
brk(audit(name, new Set([...ids, 'bedrock']), 300).length > 0, 'a missing item passed');
brk(audit(name, new Set([...ids].slice(1)), 3000).length > 0, 'an extra item passed');
const blob = JSON.parse(inflateRawSync(bin));
for (const k of Object.keys(blob.t)) if (blob.s[k] === name) delete blob.t[k];
const cut = Buffer.from(JSON.stringify(blob));
init(deflateRawSync(cut), cut.length);
brk(audit(name, ids, 10).length > 0, 'a dropped table passed');

// #14640: shipwreck, ocean ruin and mansion chests — generate each structure's pieces, write every chunk they touch,
// and require each logged row to sit on a chest that World.stockChests gives that table.
function structRows(patch) {
  const S = loadEngine({ initReg: true, patch, extra: ['07_world.js', '07c_blockentity.js'] });
  const G = S.Gen, ST = S.Structures, R = S.Reg, W = S.World;
  G.init(1337, Object.assign(G.defaults(), { climate: 'vanilla' }));
  const b = R.id.chest, isChest = (st) => st >= R.realFirst[b] && st < R.realFirst[b + 1];
  const out = {};
  const kinds = [['shipwreck', {}], ['shipwreck', { is_beached: true }], ['ocean_ruin', { biome_temp: 'cold', large_probability: 1 }],
    ['ocean_ruin', { biome_temp: 'warm', large_probability: 0 }], ['mansion', {}]];
  for (const [kind, cfg] of kinds) {
    const d = ST.makers[kind](cfg);
    const o = out[kind] || (out[kind] = { rows: 0, bad: [], tables: new Set() });
    for (let n = 0, hits = 0; n < 400 && hits < 6; n++) {
      const cx = (n % 20) * 40, cz = ((n / 20) | 0) * 40;
      const start = { cx, cz, y0: 64, __surfaceY: undefined };
      const pieces = d.expand(start, ST.carverRandom(1337, cx, cz));
      if (!pieces) continue;
      hits++;
      const x0 = Math.min(...pieces.map((p) => p.x0)) >> 4, x1 = Math.max(...pieces.map((p) => p.x1)) >> 4;
      const z0 = Math.min(...pieces.map((p) => p.z0)) >> 4, z1 = Math.max(...pieces.map((p) => p.z1)) >> 4;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const cells = new Map(), key = (i, j, k) => i + ',' + j + ',' + k;
        ST.api.set = (SB, a, c, i, j, k, st) => { cells.set(key(i, j, k), st); return 1; };
        ST.api.get = (SB, a, c, i, j, k) => cells.get(key(i, j, k)) || 0;
        G.chestLog = []; G.entityLog = []; G.spawnerLog = [];
        for (const p of pieces) if (p.kind === 'template') d.write(null, x, z, p);
        const made = new Map();
        W.getBlock = (i, j, k) => cells.get(key(i, j, k)) || 0;
        S.BlockEntities.get = (i, j, k) => made.get(key(i, j, k));
        S.BlockEntities.create = (i, j, k, t) => { const e = { type: t }; made.set(key(i, j, k), e); return e; };
        W.stockChests(G.chestLog);
        for (const row of G.chestLog) {
          o.rows++; o.tables.add(row[3].replace('minecraft:chests/', ''));
          const e = made.get(key(row[0], row[1], row[2]));
          // the rectangular mansion stamps its entrance over a room after the room is written; stockChests skips that row
          const buried = kind === 'mansion' && !isChest(W.getBlock(row[0], row[1], row[2])) && pieces.some((p) => p.kind === 'template' &&
            S.Templates.get(p.tpl).id.endsWith('woodland_mansion/entrance') && row[0] >= p.x0 && row[0] <= p.x1 && row[2] >= p.z0 && row[2] <= p.z1);
          if (buried) { o.rows--; continue; }
          if (!isChest(W.getBlock(row[0], row[1], row[2]))) o.bad.push('no chest at ' + row);
          else if (!e || e.lootTable !== row[3]) o.bad.push('no loot table at ' + row);
          else if (!L.hasTable(row[3].replace('minecraft:', ''))) o.bad.push('unpacked ' + row[3]);
        }
      }
    }
  }
  return out;
}
const WANT = { shipwreck: ['shipwreck_map', 'shipwreck_supply', 'shipwreck_treasure'], ocean_ruin: ['underwater_ruin_big', 'underwater_ruin_small'], mansion: ['woodland_mansion'] };
function structFails(out) {
  const bad = [];
  for (const [k, w] of Object.entries(WANT)) {
    bad.push(...out[k].bad.slice(0, 5));
    const got = [...out[k].tables].sort();
    if (got.join() !== w.join()) bad.push(`${k}: tables ${got} (rows ${out[k].rows}), want ${w}`);
  }
  return bad;
}
init(bin, bytes);
const real = structRows();
fails.push(...structFails(real));
for (const [from, to, why] of [
  ["if (G && G.chestLog) G.chestLog.push([wx, wy, wz, 'minecraft:chests/' + table]);", '', 'a dropped marker log passed'],
  ["map_chest: 'shipwreck_map'", "map_chest: 'shipwreck_supply'", 'a wrong table name passed'],
]) {
  brk(structFails(structRows((f, s) => {
    if (f !== '04t_jigsaw.js') return s;
    if (!s.includes(from)) throw new Error('break did not match: ' + why);
    return s.replace(from, to);
  })).length > 0, why);
}
// #14639: a generated village and pillager outpost: each logged chest sits on a chest block and World.stockChests gives it its table.
function structures(patch) {
  const E = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07c_blockentity.js'], dom: false, ...(patch ? { patch } : {}) });
  E.Gen.init(1337, Object.assign(E.Gen.defaults(), { climate: 'vanilla' }));
  const JG = E.Jigsaw, names = E.Templates.names(), bad = [], R = E.Reg, chest = R.id.chest;
  let n = 0;
  E.BlockEntities.init();
  // seed 1337 start chunks (ST.startsNear finds them)
  for (const [want, sx, sz] of [['village_plains', 0, -135], ['pillager_outpost', 264, -288]]) {
    const st = E.Structures.startsNear(sx, sz).find((s) => s.def.name === want && s.cx === sx && s.cz === sz);
    if (!st) { bad.push(want + ': no start at ' + sx + ',' + sz); continue; }
    const chunks = new Map();
    for (const p of st.pieces) {
      if (p.tpl === undefined || !JG.CHEST_LOOT[names[p.tpl]]) continue;
      const b = JG.pieceBox(p);
      for (let cx = b.x0 >> 4; cx <= b.x1 >> 4; cx++) for (let cz = b.z0 >> 4; cz <= b.z1 >> 4; cz++) chunks.set(cx + ',' + cz, [cx, cz]);
    }
    let here = 0;
    for (const [cx, cz] of chunks.values()) {
      const res = E.Gen.genColumn(cx, cz), rows = res.chests.filter((r) => r[3] !== 'minecraft:chests/simple_dungeon');   // dungeons below the village are checked separately
      E.World.installChunk(cx, cz, res);
      for (const [x, y, z, table] of rows) {
        const s = E.World.getBlock(x, y, z);
        if (!(s >= R.realFirst[chest] && s < R.realFirst[chest + 1])) { bad.push(want + ': logged chest ' + [x, y, z] + ' is not a chest block'); continue; }
        const be = E.BlockEntities.get(x, y, z);
        if (!be || be.lootTable !== table) bad.push(want + ': block entity at ' + [x, y, z] + ' has ' + (be && be.lootTable) + ', logged ' + table);
        else if (!L.hasTable(table.replace('minecraft:', ''))) bad.push(want + ': ' + table + ' is not packed');
        else if (want === 'pillager_outpost' ? table === 'minecraft:chests/pillager_outpost' : /chests\/village\//.test(table)) here++;
        else bad.push(want + ': wrong table ' + table);
      }
    }
    if (!here) bad.push(want + ': no chest was stocked');
    n += here;
  }
  return { bad, n };
}
const gen = structures();
fails.push(...gen.bad);
// #14642: monster_room dungeons. Generate chunks until a few have logged dungeon chests.
function dungeons(patch) {
  const E = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07c_blockentity.js'], dom: false, ...(patch ? { patch } : {}) });
  E.Gen.init(1337, Object.assign(E.Gen.defaults(), { climate: 'vanilla' }));
  E.BlockEntities.init();
  const R = E.Reg, chest = R.id.chest, bad = [];
  let n = 0, spawners = 0;
  for (let i = 0; i < 1600 && n < 3 && spawners < 12 && !bad.length; i++) {
    const cx = i % 40, cz = Math.floor(i / 40);
    const res = E.Gen.genColumn(cx, cz), rows = res.chests.filter((r) => r[3] === 'minecraft:chests/simple_dungeon' || /nope/.test(r[3]));
    spawners += res.spawners.length;
    if (!rows.length && !res.spawners.length) continue;
    E.World.installChunk(cx, cz, res);
    for (const [x, y, z, table] of rows) {
      const s = E.World.getBlock(x, y, z);
      if (!(s >= R.realFirst[chest] && s < R.realFirst[chest + 1])) { bad.push('dungeon: logged chest ' + [x, y, z] + ' is not a chest block'); continue; }
      const be = E.BlockEntities.get(x, y, z);
      if (!be || be.lootTable !== table || !L.hasTable(table.replace('minecraft:', ''))) bad.push('dungeon: block entity at ' + [x, y, z] + ' has ' + (be && be.lootTable));
      else n++;
    }
  }
  if (!n) bad.push('dungeon: no chest was stocked (' + spawners + ' spawners seen)');
  return { bad, n };
}
const dun = dungeons();
fails.push(...dun.bad);
const dmutant = (from, to, msg) => {
  let hit = false;
  const r = dungeons((f, t) => { if (f === '04n_feat_terrain.js' && t.includes(from)) { hit = true; return t.replace(from, to); } return t; });
  brk(hit && r.bad.length > 0, msg);
};
dmutant('NS.Gen.chestLog.push([px', '0 && NS.Gen.chestLog.push([px', 'a dropped dungeon chest log passed');
dmutant("'minecraft:chests/simple_dungeon'", "'minecraft:chests/nope'", 'a wrong dungeon table passed');

// #14643: mineshaft corridor chest minecarts: each logged cart carries the table, rides a rail, and a world spawns it with it.
function mineshafts(patch) {
  const E = loadEngine({ initReg: true, extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07c_blockentity.js', '19_data.gen.js', '07h_entities.js', '07i_entitylist.js', '07zzr_minecart.js', '14b_physics.js'], dom: false, ...(patch ? { patch } : {}) });
  E.Gen.init(1337, Object.assign(E.Gen.defaults(), { climate: 'vanilla' }));
  E.BlockEntities.init();
  E.Entities.init(); E.EntityList.init();
  if (!E.EntityList.ready) throw new Error('chestlootcheck: EntityList not ready');
  const R = E.Reg, rail = R.id.rail, TABLE = 'minecraft:chests/abandoned_mineshaft', bad = [], seen = new Set(), done = new Set();
  let n = 0;
  for (let i = 0; i < 4000 && n < 3 && !bad.length && done.size < 500; i++) {
    for (const st of E.Structures.startsNear((i % 40) * 16, Math.floor(i / 40) * 16)) {
      if (!/^mineshaft/.test(st.def.name) || seen.has(st.cx + ',' + st.cz)) continue;
      seen.add(st.cx + ',' + st.cz);
      for (const p of st.pieces) {
        if (p.kind !== 'corridor' || p.edgesLiquid) continue;
        for (let cx = p.x0 >> 4; cx <= p.x1 >> 4; cx++) for (let cz = p.z0 >> 4; cz <= p.z1 >> 4; cz++) {
          if (n >= 3 || done.has(cx + ',' + cz) || done.size >= 500) continue;
          done.add(cx + ',' + cz);
          const res = E.Gen.genColumn(cx, cz), rows = res.entities.filter((r) => r[0] === 'chest_minecart');
          if (!rows.length) continue;
          E.World.installChunk(cx, cz, res);
          for (const r of rows) {
            const at = [Math.floor(r[1]), Math.floor(r[2]), Math.floor(r[3])], s = E.World.getBlock(...at);
            if (!(s >= R.realFirst[rail] && s < R.realFirst[rail + 1])) bad.push('mineshaft: cart at ' + at + ' is not on a rail');
            if (!r[6] || r[6].LootTable !== TABLE) bad.push('mineshaft: cart at ' + at + ' logs ' + (r[6] && r[6].LootTable));
            const e = E.EntityList.list.find((q) => q.type === 'chest_minecart' && q.x === r[1] && q.z === r[3]);
            if (!e || e.lootTable !== TABLE || !e.lootTableSeed) bad.push('mineshaft: spawned cart at ' + at + ' has ' + (e && e.lootTable));
            else if (!L.hasTable(TABLE.replace('minecraft:', ''))) bad.push('mineshaft: table not packed');
            else n++;
          }
        }
      }
    }
  }
  if (!n) bad.push('mineshaft: no chest minecart (' + seen.size + ' starts, ' + done.size + ' chunks)');
  return { bad, n };
}
const shaft = mineshafts();
fails.push(...shaft.bad);
for (const [file, from, to, msg] of [
  ['04s_struct_mineshaft.js', "if (log) log.push(['chest_minecart'", "if (0) log.push(['chest_minecart'", 'a dropped mineshaft cart passed'],
  ['04s_struct_mineshaft.js', "'minecraft:chests/abandoned_mineshaft'", "'minecraft:chests/nope'", 'a wrong mineshaft table passed'],
  ['07_world.js', 'if (d[6]) for', 'if (0) for', 'a cart spawned without its table passed'],
]) {
  let hit = false;
  const r = mineshafts((f, t) => { if (f === file && t.includes(from)) { hit = true; return t.replace(from, to); } return t; });
  brk(hit && r.bad.length > 0, msg);
}

const mutant = (from, to, msg) => {
  let hit = false;
  const r = structures((f, t) => { if (f === '04t_jigsaw.js' && t.includes(from)) { hit = true; return t.replace(from, to); } return t; });
  brk(hit && r.bad.length > 0, msg);
};
mutant('G.chestLog.push([wx, wy, wz', '0 && G.chestLog.push([wx, wy, wz', 'a dropped chest log passed');
mutant("'minecraft:chests/' + t]", "'minecraft:chests/nope']", 'a wrong table name passed');

// #14641: stronghold, nether fortress and buried treasure through genColumn, the same assertions.
let ringCache = null;   // the snapped ring table is the slow part and no mutant below touches it
function deep(patch, only) {
  const E = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07c_blockentity.js', '07l_spawn.js'], dom: false, ...(patch ? { patch } : {}) });
  E.Gen.init(1337, Object.assign(E.Gen.defaults(), { climate: 'vanilla' }));
  E.BlockEntities.init();
  const ST = E.Structures, R = E.Reg, chest = R.id.chest, bad = [], got = {};
  // up to `max` starts of `name` near the chunks of `at`
  const starts = (name, at, max) => {
    const out = new Map();
    for (const [x, z] of at) {
      for (const s of ST.startsNear(x, z)) if (s.def.name === name) out.set(s.cx + ',' + s.cz, s);
      if (out.size >= max) break;
    }
    return [...out.values()].slice(0, max);
  };
  const grid = function* (step) { for (let x = 0; x < 3000; x += step) for (let z = -600; z <= 600; z += step) yield [x, z]; };
  const run = (dim, name, list, holds, tables) => {
    if (only && only !== name) return;
    E.Dim.cur = dim;
    const chunks = new Map(), seen = new Set();
    for (const st of list()) for (const p of st.pieces) {
      if (!holds(p)) continue;
      for (let cx = p.x0 >> 4; cx <= p.x1 >> 4; cx++) for (let cz = p.z0 >> 4; cz <= p.z1 >> 4; cz++) chunks.set(cx + ',' + cz, [cx, cz]);
    }
    for (const [cx, cz] of chunks.values()) {
      const res = E.Gen.genColumn(cx, cz), rows = res.chests.filter((r) => r[3] !== 'minecraft:chests/simple_dungeon');   // checked above
      E.World.installChunk(cx, cz, res);
      for (const [x, y, z, table] of rows) {
        const t = table.replace('minecraft:chests/', ''), s = E.World.getBlock(x, y, z);
        if (!tables.includes(t)) { if (name !== 'stronghold') bad.push(name + ': wrong table ' + table); continue; }
        if (!(s >= R.realFirst[chest] && s < R.realFirst[chest + 1])) { bad.push(name + ': logged chest ' + [x, y, z] + ' is not a chest block'); continue; }
        const be = E.BlockEntities.get(x, y, z);
        if (!be || be.lootTable !== table) bad.push(name + ': block entity at ' + [x, y, z] + ' has ' + (be && be.lootTable) + ', logged ' + table);
        else if (!L.hasTable('chests/' + t)) bad.push(name + ': ' + table + ' is not packed');
        else { seen.add(x + ',' + y + ',' + z); got[t] = (got[t] || 0) + 1; }
      }
    }
    for (const t of tables) if (!got[t]) bad.push(name + ': no chest with ' + t);
    E.Dim.cur = 'overworld';
  };
  const rings = () => ringCache || (ringCache = (() => { const p = ST.ringPositions(ST.sets.find((s) => s.placement.kind === 'concentric_rings').placement), out = []; for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]); return out; })());
  run('overworld', 'stronghold', () => starts('stronghold', rings(), 8), (p) => !!p.chests, ['stronghold_corridor', 'stronghold_crossing', 'stronghold_library']);
  run('the_nether', 'fortress', () => starts('fortress', grid(8), 3), (p) => !!p.chest, ['nether_bridge']);
  run('overworld', 'buried_treasure', () => starts('buried_treasure', grid(2), 2), (p) => !!p.loot, ['buried_treasure']);
  return { bad, n: Object.values(got).reduce((a, b) => a + b, 0) };
}
const far = deep();
fails.push(...far.bad);
for (const [only, file, from, to, msg] of [
  ['stronghold', '04u_struct_surface.js', 'NS.Gen.chestLog.push([wx, p.oy + p.chests', '0 && NS.Gen.chestLog.push([wx, p.oy + p.chests', 'a dropped stronghold log passed'],
  ['stronghold', '04x_struct_stronghold.js', "library: 'stronghold_library'", "library: 'nope'", 'a wrong stronghold table passed'],
  ['fortress', '04y_struct_nether_fortress.js', 'NSP.Gen.chestLog.push([x, y, z', '0 && NSP.Gen.chestLog.push([x, y, z', 'a dropped fortress log passed'],
  ['buried_treasure', '04w_struct_rest.js', "'minecraft:chests/buried_treasure'", "'minecraft:chests/nope'", 'a wrong buried treasure table passed'],
]) {
  let hit = false;
  const r = deep((f, t) => { if (f === file && t.includes(from)) { hit = true; return t.replace(from, to); } return t; }, only);
  brk(hit && r.bad.length > 0, msg);
}

// orientateChest: one opaque side faces away; two or more fall through north, south, west, east
const face = (E, op) => E.StructSurface.FACINGS[E.StructSurface.chestFacing(op)];
const EF = loadEngine({ dom: false });
for (const [op, want2] of [[[0, 1, 0, 0], 'west'], [[0, 0, 0, 0], 'north'], [[1, 0, 1, 0], 'west'], [[1, 1, 1, 1], 'east']]) {
  if (face(EF, op) !== want2) fails.push(`chestFacing ${op}: ${face(EF, op)}, want ${want2}`);
}

if (fails.length) { console.error(fails.slice(0, 40).join('\n')); console.error(`chestlootcheck: FAIL (${fails.length})`); process.exit(1); }
console.log(`chestlootcheck: ok, ${want.size} chest tables, ${gen.n + far.n} village/outpost/stronghold/fortress/treasure chests, ${dun.n} dungeon chests, ${shaft.n} mineshaft carts, ${breaks} breaks caught; struct chest rows ${Object.entries(real).map(([k, o]) => k + ' ' + o.rows).join(', ')}`);
