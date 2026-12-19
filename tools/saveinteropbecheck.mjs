#!/usr/bin/env node
// #13574 (slice 4): NS.ChunkSerializer.blockEntity = BlockEntity.createNbtWithIdentifyingData for chests (Inventories.writeNbt), furnaces
// (AbstractFurnaceBlockEntity.writeNbt: BurnTime/CookTime/CookTimeTotal shorts, Items, RecipesUsed ints) and signs (Text1..4 JSON, Color, GlowingText).
// Breaks its own source.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bc_chunkser.js'], dom: false, ...(patch ? { patch } : {}) });
  const f = [];
  try { run(M, f); } catch (e) { f.push('threw ' + e.message); }
  return f;
}
function run(M, f) {
  const N = M.Nbt, S = M.ChunkSerializer, g = (c, k) => N.get(c, k);
  const ch = S.blockEntity({ x: 37, y: -60, z: -9, type: 'chest', items: [{ n: 'diamond', c: 3 }, null, { n: 'diamond_pickaxe', d: 137 }, { n: 'firework_rocket', c: 2, t: { Fireworks: { Flight: 1 } } }] });
  if ([...ch.value.keys()].join(',') !== 'Items,id,x,y,z') f.push('chest keys ' + [...ch.value.keys()]);
  if (g(ch, 'id').value !== 'minecraft:chest' || g(ch, 'x').value !== 37 || g(ch, 'y').value !== -60 || g(ch, 'z').value !== -9) f.push('chest id/pos');
  const it = g(ch, 'Items').value;
  if (it.length !== 3) f.push('item count');
  else {
    if (g(it[0], 'Slot').type !== 1 || g(it[0], 'Slot').value !== 0 || g(it[0], 'Count').type !== 1 || g(it[0], 'Count').value !== 3 || g(it[0], 'id').value !== 'minecraft:diamond') f.push('stack0');
    if (g(it[1], 'Slot').value !== 2 || g(it[1], 'Count').value !== 1 || g(g(it[1], 'tag'), 'Damage').type !== 3 || g(g(it[1], 'tag'), 'Damage').value !== 137) f.push('damage');
    if (!g(g(it[2], 'tag'), 'Fireworks') || g(g(g(it[2], 'tag'), 'Fireworks'), 'Flight').value !== 1) f.push('tag');
    if (g(it[0], 'tag')) f.push('spurious tag');
  }
  if (g(S.blockEntity({ x: 0, y: 0, z: 0, type: 'barrel', items: [null] }), 'Items').value.length !== 0) f.push('empty Items list');
  const fu = S.blockEntity({ x: 1, y: 2, z: 3, type: 'furnace', burnTime: 120, cookTime: 77, cookTimeTotal: 200, items: [{ n: 'iron_ore', c: 8 }, { n: 'coal', c: 4 }], recipesUsed: { 'minecraft:iron_ingot': { n: 2, xp: 0.7 }, gold_ingot: 1 } });
  if ([...fu.value.keys()].join(',') !== 'BurnTime,CookTime,CookTimeTotal,Items,RecipesUsed,id,x,y,z') f.push('furnace keys ' + [...fu.value.keys()]);
  if (g(fu, 'BurnTime').type !== 2 || g(fu, 'BurnTime').value !== 120 || g(fu, 'CookTime').value !== 77 || g(fu, 'CookTimeTotal').value !== 200) f.push('furnace shorts');
  const ru = g(fu, 'RecipesUsed');
  if (g(ru, 'minecraft:iron_ingot').type !== 3 || g(ru, 'minecraft:iron_ingot').value !== 2 || g(ru, 'minecraft:gold_ingot').value !== 1) f.push('recipesUsed');
  if (g(S.blockEntity({ x: 0, y: 0, z: 0, type: 'blast_furnace' }), 'id').value !== 'minecraft:blast_furnace') f.push('blast id');
  const sg = S.blockEntity({ x: 0, y: 70, z: 0, type: 'sign', lines: ['Hello', '', 'a"b', ''], color: 'red', glowing: true });
  if ([...sg.value.keys()].join(',') !== 'Text1,Text2,Text3,Text4,Color,GlowingText,id,x,y,z') f.push('sign keys');
  if (g(sg, 'Text1').value !== '{"text":"Hello"}' || g(sg, 'Text2').value !== '{"text":""}' || g(sg, 'Text3').value !== '{"text":"a\\"b"}') f.push('sign text');
  if (g(sg, 'Color').value !== 'red' || g(sg, 'GlowingText').type !== 1 || g(sg, 'GlowingText').value !== 1) f.push('sign color/glow');
}
const base = trial();
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const src = readFileSync(new URL('../src/16bc_chunkser.js', import.meta.url), 'utf8');
const muts = [["N.byte(slot)", "N.int(slot)"], ["N.byte(j.c === undefined ? 1 : j.c)", "N.int(j.c === undefined ? 1 : j.c)"], ["N.put(t, 'Damage', N.int(j.d))", "N.put(t, 'Damage', N.short(j.d))"],
  ["N.short(rec.burnTime | 0)", "N.int(rec.burnTime | 0)"], ["N.put(c, 'CookTimeTotal', N.short(rec.cookTimeTotal | 0))", "N.put(c, 'CookTimeTotal', N.short(0))"],
  ["N.put(ru, mc(k), N.int(typeof u[k] === 'object' ? u[k].n : u[k]))", "N.put(ru, k, N.int(typeof u[k] === 'object' ? u[k].n : u[k]))"],
  ["JSON.stringify({ text: (rec.lines && rec.lines[i]) || '' })", "((rec.lines && rec.lines[i]) || '')"], ["N.byte(rec.glowing ? 1 : 0)", "N.int(rec.glowing ? 1 : 0)"],
  ["N.put(c, 'x', N.int(rec.x))", "N.put(c, 'x', N.int(rec.x & 15))"], ["if (j) l.push", "if (j || 1) l.push"]];
let caught = 0;
for (const [a, b] of muts) { if (!src.includes(a)) { console.log('FAIL: mutation target gone: ' + a); process.exit(1); } const r = trial((n, s2) => n === '16bc_chunkser.js' ? s2.replace(a, b) : s2); if (r.length) caught++; else console.log('uncaught', a); }
if (caught !== muts.length) { console.log('FAIL: only ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log('block entity NBT: 0 failures, ' + caught + ' breaks caught');
