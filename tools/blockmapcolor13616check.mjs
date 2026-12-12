#!/usr/bin/env node
// blockmapcolor13616check.mjs — #13616: block -> MapColor id table parsed from the decompiled game (tools/blockmapcolor.mjs).
// Facts are checked against MapColor ids in MapColor.java itself; each break of the inputs must change a row.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve } from './blockmapcolor.mjs';
const D = join(dirname(fileURLToPath(import.meta.url)), '..', '.decomp/net/minecraft/block');
const S = readFileSync(join(D, 'Blocks.java'), 'utf8'), M = readFileSync(join(D, 'Material.java'), 'utf8'), C = readFileSync(join(D, 'MapColor.java'), 'utf8'), Y = readFileSync(join(D, '../util/DyeColor.java'), 'utf8');
let pass = 0, breaks = 0; const fails = [];
const rows = (r) => ({
  stone: r.colors.stone === 11, grass: r.colors.grass_block === 1, water: r.colors.water === 12,
  matdefault: r.colors.air === 0 && r.colors.cobweb === 3 && r.colors.sand === 2,
  override: r.colors.deepslate_gold_ore === 59,
  copy: r.colors.oak_stairs === 13 && r.colors.cobblestone_stairs === 11,
  log: r.colors.oak_log === 13 && r.colors.crimson_stem !== undefined,
  woodref: r.colors.oak_door === 13 && r.colors.crimson_slab === r.colors.crimson_planks,
  dye: r.colors.white_concrete === 8 && r.colors.red_stained_glass === 28 && r.colors.white_bed === 8,
  helper: r.colors.oak_leaves === 7 && r.colors.piston === 11,
  coverage: r.unresolved.length === 0 && Object.keys(r.colors).length === r.total && r.total === 898,
});
const A = rows(resolve(S, M, C, Y));
for (const k in A) { if (A[k]) pass++; else fails.push('row ' + k); }
const BR = {
  stone: [S, 'MapColor.STONE_GRAY', 'MapColor.GRAY', 0], grass: [C, 'PALE_GREEN = new MapColor(1,', 'PALE_GREEN = new MapColor(9,', 2],
  matdefault: [M, 'COBWEB = new Material.Builder(MapColor.WHITE_GRAY)', 'COBWEB = new Material.Builder(MapColor.RED)', 2],
  override: [S, '.mapColor(MapColor.DEEPSLATE_GRAY)', '.mapColor(MapColor.RED)', 0],
  copy: [S, 'Settings.copy(', 'Settings.cop(', 0], log: [S, 'createLogBlock(MapColor.OAK_TAN', 'createLogBlock(MapColor.RED', 0],
  coverage: [S, 'Settings.copy(', 'Settings.cop(', 0],
  woodref: [S, 'field_10161.getDefaultMapColor()', 'MapColor.RED', 0], dye: [Y, 'MapColor.WHITE, 15790320', 'MapColor.RED, 15790320', 3],
  helper: [M, 'LEAVES = new Material.Builder(MapColor.DARK_GREEN)', 'LEAVES = new Material.Builder(MapColor.RED)', 2],
};
for (const k in BR) {
  const [src, a, b, which] = BR[k]; breaks++;
  const t = src.includes(a) ? src.split(a).join(b) : null;
  if (t === null) { fails.push('no-op break ' + k); continue; }
  const r = resolve(src === S ? t : S, src === M ? t : M, src === C ? t : C, src === Y ? t : Y);
  const X = rows(r);
  if (X[k]) fails.push('break not caught ' + k); else console.log('  ✓ break caught: ' + k);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `blockmapcolor13616check: ${pass} assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
