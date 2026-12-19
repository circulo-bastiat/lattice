// lockstep/mapcolorsscene.mjs -- #13616: the scripted terrain for the held-map (FilledMapItem.updateColors) lane. ONE op list drives both the real
// server (fill commands on a flat world) and the engine's env, so the two worlds are the same by construction. Flat default 1.18.2 layers:
// bedrock y-64, dirt -63/-62, grass_block -61, air above. A later op overwrites an earlier one.
export const BASE = (y) => (y === -64 ? 'bedrock' : y === -63 || y === -62 ? 'dirt' : y === -61 ? 'grass_block' : 'air');
const ops = [];
const fill = (x0, y0, z0, x1, y1, z1, b) => ops.push({ x0, y0, z0, x1, y1, z1, b });
fill(-64, -60, 6, -45, -54, 40, 'stone');                      // a 7-high step: brightness HIGH at its far edge
for (let z = 0; z < 60; z++) fill(-40, -60, z, -30, -60 + (z % 5), z, 'cobblestone');   // a sawtooth ridge: LOW/NORMAL/HIGH alternate
fill(30, -61, -34, 35, -61, -30, 'water');                     // depth-1 pool
fill(20, -64, -30, 24, -61, -26, 'water');                     // depth-4 pool (bedrock replaced)
fill(40, -63, -10, 44, -61, -6, 'water');                      // depth-3 pool
fill(0, -61, 0, 10, -61, 10, 'sand');
fill(12, -61, 0, 20, -61, 8, 'red_wool');
fill(0, -61, 14, 8, -61, 22, 'snow_block');
fill(0, -61, -20, 8, -61, -12, 'netherrack');
fill(14, -61, 14, 22, -61, 22, 'oak_planks');
fill(-20, -60, -20, -12, -60, -12, 'glass');                   // clear: the scan passes through it to the grass
fill(-20, -61, 30, -12, -61, 36, 'gold_block');
fill(24, -61, 14, 30, -60, 18, 'lapis_block');
let s = 13616; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
for (let i = 0; i < 60; i++) { const x = Math.floor(rnd() * 120 - 60), z = Math.floor(rnd() * 120 - 60), h = 1 + Math.floor(rnd() * 6); fill(x, -60, z, x, -60 + h - 1, z, ['stone', 'dirt', 'oak_planks', 'sand'][i & 3]); }
export const OPS = ops;
export const commands = () => ops.map((o) => `fill ${o.x0} ${o.y0} ${o.z0} ${o.x1} ${o.y1} ${o.z1} minecraft:${o.b}`);
export function makeWorld() {
  const m = new Map();
  for (const o of ops) for (let x = o.x0; x <= o.x1; x++) for (let z = o.z0; z <= o.z1; z++) for (let y = o.y0; y <= o.y1; y++) m.set(x + ',' + y + ',' + z, o.b);
  return (x, y, z) => m.get(x + ',' + y + ',' + z) ?? BASE(y);
}
// the engine's FilledMapItem.updateColors env over that world (heightmap WORLD_SURFACE = first free y above the highest non-air block)
export function makeEnv(MC) {
  const at = makeWorld(), water = (x, y, z) => at(x, y, z) === 'water';
  const topFree = (x, z) => { for (let y = -40; y >= -64; y--) if (at(x, y, z) !== 'air') return y + 1; return -64; };
  return { bottomY: -64, hasCeiling: false, chunkEmpty: () => false, topFree, colorAt: (x, y, z) => MC.blockColor(at(x, y, z)), fluidAt: water, visibleFluidColor: (x, y, z) => (water(x, y, z) ? 12 : -1) };
}
export const MAPS = [{ id: 0, scale: 0 }, { id: 1, scale: 1 }, { id: 2, scale: 2 }];
export const BOT = { x: 5.5, y: -60, z: 5.5 };
