#!/usr/bin/env node
// Regenerates tools/golden/jungle-temple-ops-1.18.2.json (#14494) by transliterating .decomp JungleTempleGenerator.generate to JS and
// running it: an ordered list [x, y, z, spec] in piece-local coords, independent of 04w2. spec '?' = CobblestoneRandomizer draw.
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../.decomp/net/minecraft/structure/JungleTempleGenerator.java', import.meta.url), 'utf8');
let j = src.slice(src.indexOf('if (this.adjustToAverageHeight'), src.indexOf('static class CobblestoneRandomizer'));
j = j.slice(j.indexOf('{') + 1, j.lastIndexOf('}', j.lastIndexOf('}') - 1)).replace(/\s+/g, ' ');
const BLOCK = { 10124: 'air', 10596: 'cobblestone_stairs', 10348: 'tripwire_hook', 10589: 'tripwire', 10091: 'redstone_wire', 9989: 'cobblestone', 10597: 'vine', 10552: 'chiseled_stone_bricks', 10363: 'lever', 10615: 'sticky_piston', 10450: 'repeater' };
const VAL = { 'Direction.field_11043': 'north', 'Direction.field_11035': 'south', 'Direction.field_11034': 'east', 'Direction.field_11039': 'west', 'Direction.field_11036': 'up', 'WireConnection.field_12689': 'side', 'WireConnection.field_12686': 'none', 'WallMountLocation.field_12471': 'wall' };
j = j.replace(/Blocks\.field_(\d+)( )?\.getDefaultState\(\)/g, (m, n) => { if (!BLOCK[n]) throw new Error('block ' + n); return `S('${BLOCK[n]}')`; })
  .replace(/\b(Direction|WireConnection|WallMountLocation)\.field_\d+/g, (m) => { if (!VAL[m]) throw new Error(m); return `'${VAL[m]}'`; })
  .replace(/\.with\( ?\w+\.(?:WIRE_CONNECTION_)?(\w+), (?:Boolean\.valueOf\()?('\w+'|true)\)?\)/g, (m, k, v) => `.with('${k.toLowerCase()}',${v})`)
  .replace(/LootTables\.field_751/g, "'chests/jungle_temple_dispenser'").replace(/LootTables\.field_803/g, "'chests/jungle_temple'")
  .replace(/\bBlockState |\bint /g, 'var ').replace(/this\.placed\w+ = /g, '').replace(/!this\.placed\w+/g, 'true');
const out = [];
const S = (name) => { const p = []; return { with(k, v) { const s = S(name); s.p.push(...this.p, k + '=' + v); return s; }, p, toString() { return name + (this.p.length ? '[' + this.p.join(',') + ']' : ''); } }; };
const self = {
  width: 12, depth: 15,
  fillWithOutline(w, c, x0, y0, z0, x1, y1, z1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) out.push([x, y, z, '?']); },
  fill(w, c, x0, y0, z0, x1, y1, z1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) out.push([x, y, z, 'air']); },
  addBlock(w, s, x, y, z) { out.push([x, y, z, String(s)]); },
  addDispenser(w, c, r, x, y, z, dir, table) { out.push([x, y, z, `dispenser[facing=${dir}]`, table]); },
  addChest(w, c, r, x, y, z, table) { out.push([x, y, z, 'chest', table]); },
};
new Function('S', '$$0', '$$3', '$$4', 'COBBLESTONE_RANDOMIZER', j.replace(/this\.(fillWithOutline|fill|addBlock|addDispenser|addChest)\(/g, 'this.$1(')).call(self, S);
fs.writeFileSync(new URL('./golden/jungle-temple-ops-1.18.2.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(out.length + ' ops');
