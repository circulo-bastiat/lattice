#!/usr/bin/env node
// #13574 (slice 2): chunk-section block_states/biomes NBT. NS.ChunkSerializer must write what PalettedContainer.write writes
// (palette first-appearance order, bits per PaletteProvider.getBits, PackedIntegerArray layout, data omitted for 1 entry) with
// Name/Properties for real states. Decoded here by an independent reader of the decomp formulas; breaks its own source.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bc_chunkser.js'], dom: false, ...(patch ? { patch } : {}) });
  const f = [];
  try { run(M, f); } catch (e) { f.push('threw ' + e.message); }
  return f;
}
function decode(N, c, size) {   // reader: ceilLog2(palette) bits (blocks min 4), PackedIntegerArray.get
  const pal = N.get(c, 'palette').value, d = N.get(c, 'data');
  if (pal.length === 1) { if (d) return null; return new Array(size).fill(0); }
  const bits = Math.max(Math.ceil(Math.log2(pal.length)), size === 4096 ? 4 : 1), per = Math.floor(64 / bits), mask = (1n << BigInt(bits)) - 1n;
  if (d.value.length !== Math.ceil(size / per)) return null;
  return Array.from({ length: size }, (_, i) => Number((BigInt.asUintN(64, d.value[Math.floor(i / per)]) >> BigInt((i % per) * bits)) & mask));
}
function run(M, f) {
  const N = M.Nbt, S = M.ChunkSerializer, SR = M.States;
  const st = (n) => SR.stateOf(n);
  const stairs = SR.stateOf('oak_stairs') + 5, dirt = st('dirt'), stone = st('stone');
  const name = (t) => N.get(t, 'Name').value, props = (t) => { const p = N.get(t, 'Properties'); return p ? [...p.value].map(([k, v]) => k + '=' + v.value).sort().join(',') : null; };
  // 1) single entry -> no data; air Name; no Properties
  let c = S.blockStates(new Array(4096).fill(0));
  if (N.get(c, 'data') || N.get(c, 'palette').value.length !== 1 || name(N.get(c, 'palette').value[0]) !== 'minecraft:air' || props(N.get(c, 'palette').value[0]) !== null) f.push('uniform air');
  // 2) mixed section, 3 entries -> bits 4, first-appearance order, decodes back
  const cells = Array.from({ length: 4096 }, (_, i) => (i % 7 === 0 ? stone : i % 5 === 0 ? dirt : 0));
  cells[0] = dirt; cells[1] = stone;
  c = S.blockStates(cells);
  let pal = N.get(c, 'palette').value, back = decode(N, c, 4096);
  if (!back || pal.length !== 3 || name(pal[0]) !== 'minecraft:dirt' || name(pal[1]) !== 'minecraft:stone' || name(pal[2]) !== 'minecraft:air') f.push('palette order ' + pal.map(name));
  else if (back.some((v, i) => cells[i] !== [dirt, stone, 0][v])) f.push('block data roundtrip');
  if (N.get(c, 'data') && N.get(c, 'data').value.length !== 256) f.push('4-bit data should be 256 longs');
  // 3) >16 entries -> 5 bits, 12 per long, 342 longs
  const many = Array.from({ length: 4096 }, (_, i) => (i % 20) + 1);
  c = S.blockStates(many); back = decode(N, c, 4096);
  if (!back || N.get(c, 'data').value.length !== 342 || back.some((v, i) => v !== i % 20)) f.push('5-bit packing');
  // 4) properties of real states
  const sp = N.get(N.get(S.blockStates([stairs, ...new Array(4095).fill(0)]), 'palette').value[0], 'Properties');
  if (!sp || ['facing', 'half', 'shape', 'waterlogged'].some((k) => !sp.value.has(k))) f.push('stairs properties ' + (sp && [...sp.value.keys()]));
  // 5) biomes: 64 cells, 2 entries -> 1 bit, 64 per long -> 1 long; 5 entries -> 3 bits, 21 per long -> 4 longs
  const bn = ['minecraft:plains', 'minecraft:desert', 'minecraft:river', 'minecraft:ocean', 'minecraft:forest'];
  c = S.biomes(Array.from({ length: 64 }, (_, i) => i & 1), bn); back = decode(N, c, 64);
  if (!back || N.get(c, 'data').value.length !== 1 || back.some((v, i) => v !== (i & 1))) f.push('biome 1-bit');
  c = S.biomes(Array.from({ length: 64 }, (_, i) => i % 5), bn); back = decode(N, c, 64);
  if (!back || N.get(c, 'data').value.length !== 4 || back.some((v, i) => v !== i % 5) || N.get(c, 'palette').value[3].value !== 'minecraft:ocean') f.push('biome 3-bit');
  // 6) section entry
  const s = S.section(-4, new Array(4096).fill(0), new Array(64).fill(0), bn);
  if (N.get(s, 'Y').type !== 1 || N.byteValue(N.get(s, 'Y')) !== -4 || !N.get(s, 'biomes') || N.get(N.get(s, 'biomes'), 'data')) f.push('section entry');
}
const base = trial();
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const src = readFileSync(new URL('../src/16bc_chunkser.js', import.meta.url), 'utf8');
const muts = [["Math.max(minBits, bits)", "Math.max(1, bits)"], ["if (bits !== 0) N.put", "if (bits > 0 && false) N.put"], ["<< BigInt(j * bits)", "<< BigInt(j * bits + 1)"],
  ["Math.floor(64 / bits)", "Math.ceil(64 / bits)"], ["'minecraft:' + R.names[b]", "R.names[b]"], ["if (R.propFirst[b + 1] > R.propFirst[b])", "if (false)"],
  ["order.push(v)", "order.unshift(v)"], ["N.put(s, 'Y', N.byte(y))", "N.put(s, 'Y', N.int(y))"]];
let caught = 0;
for (const [a, b] of muts) { if (!src.includes(a)) { console.log('FAIL: mutation target gone: ' + a); process.exit(1); } const r = trial((n, s2) => n === '16bc_chunkser.js' ? s2.replace(a, b) : s2); if (r.length) caught++; else console.log('uncaught', a); }
if (caught !== muts.length) { console.log('FAIL: only ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log('chunk section block_states/biomes: 0 failures, ' + caught + ' breaks caught');
