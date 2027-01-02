// fluidscen.mjs — the FLUID FLOW TIMING scenarios, shared by runfluid.mjs (the real 1.18.2 server) and
// fluidrefcheck.mjs (the engine). Infra I6, 24 Sept 2026.
//
// A scenario is built in LOCAL coordinates on a stone floor at y=-1 (the static `blocks`, placed before the run and
// settled), then EVENTS setblock fluids/air at given ticks. Same clock as redstonescen.mjs: for k = 1..T: events
// for tick k -> sample every probe (log[k-1]) -> one world tick. A probe is
//   [label, x, y, z, 'water'|'lava']  -> the fluid's `level` (0 source, 1-7 flowing, 8+ falling), or -1 if that
//                                       cell is not that fluid, or
//   [label, x, y, z, 'bit', name]     -> 1 if the block is `name`.
//   [label, x, y, z, 'items', item]   -> how many `item` entities are in the scene box (x-1..x+10, y-1..y+2, z-1..z+1).
// Every number the check compares is the SERVER's (D-329); this file only builds the scenes.

const stone = (x, y, z) => [x, y, z, 'stone'];
/** a 1-wide channel along +x from x=-1 to x=len: stone walls at z=+-1 and a stone end cap at x=-1 */
function channel(len, y = 0) {
  const b = [];
  for (let x = -1; x <= len; x++) { b.push(stone(x, y, -1), stone(x, y, 1)); }
  b.push(stone(-1, y, 0));
  return b;
}
const line = (kind, n, y = 0, z = 0) => Array.from({ length: n }, (_, i) => [`${kind[0]}${i}`, i, y, z, kind]);

export const SCENARIOS = [
  { id: 'water_channel', T: 60, blocks: channel(10),
    events: [[1, 0, 0, 0, 'water']], probes: line('water', 10) },
  { id: 'water_open_floor', T: 60, blocks: [],
    events: [[1, 0, 0, 0, 'water']],
    probes: [...line('water', 9), ['d1', 1, 0, 1, 'water'], ['d2', 2, 0, 2, 'water'], ['d3', 3, 0, 3, 'water'], ['k', 2, 0, 1, 'water']] },
  { id: 'water_removed', T: 80, blocks: channel(10),
    events: [[1, 0, 0, 0, 'water'], [30, 0, 0, 0, 'air']], probes: line('water', 9) },
  { id: 'water_ledge', T: 60, blocks: [...[0, 1, 2].flatMap((y) => [stone(0, y, 0)]), stone(-1, 3, 0), stone(0, 3, -1), stone(0, 3, 1)],
    events: [[1, 0, 3, 0, 'water']],
    probes: [['src', 0, 3, 0, 'water'], ['lip', 1, 3, 0, 'water'], ['f2', 1, 2, 0, 'water'], ['f1', 1, 1, 0, 'water'],
             ['f0', 1, 0, 0, 'water'], ['b2', 2, 0, 0, 'water'], ['b4', 4, 0, 0, 'water'], ['side', 1, 0, 2, 'water']] },
  { id: 'water_seeks_hole', T: 60,
    // open floor with a hole 3 east of the source (y=-1 air, y=-2 stone under it): vanilla getSpread sends the
    // flow only toward the shortest way down (within 4 blocks), not in all four directions
    blocks: [[3, -1, 0, 'air'], stone(3, -2, 0)],
    events: [[1, 0, 0, 0, 'water']],
    probes: [['e1', 1, 0, 0, 'water'], ['e2', 2, 0, 0, 'water'], ['hole', 3, -1, 0, 'water'], ['w1', -1, 0, 0, 'water'],
             ['n1', 0, 0, -1, 'water'], ['s1', 0, 0, 1, 'water']] },
  { id: 'water_infinite', T: 40, blocks: channel(4),
    events: [[1, 0, 0, 0, 'water'], [1, 2, 0, 0, 'water']],
    probes: [['a', 0, 0, 0, 'water'], ['mid', 1, 0, 0, 'water'], ['b', 2, 0, 0, 'water'], ['c', 3, 0, 0, 'water']] },
  { id: 'lava_channel', T: 200, blocks: channel(6),
    events: [[1, 0, 0, 0, 'lava']], probes: line('lava', 5) },
  { id: 'lava_meets_water', T: 120, blocks: channel(8),
    events: [[1, 0, 0, 0, 'lava'], [1, 5, 0, 0, 'water']],
    probes: [['l1', 1, 0, 0, 'lava'], ['l2', 2, 0, 0, 'lava'], ['w4', 4, 0, 0, 'water'], ['w3', 3, 0, 0, 'water'],
             ['cob2', 2, 0, 0, 'bit', 'cobblestone'], ['cob3', 3, 0, 0, 'bit', 'cobblestone'], ['cob1', 1, 0, 0, 'bit', 'cobblestone'], ['obs0', 0, 0, 0, 'bit', 'obsidian'], ['w1', 1, 0, 0, 'water']] },
  { id: 'water_on_lava_source', T: 40, blocks: channel(3),
    events: [[1, 0, 0, 0, 'lava'], [5, 0, 1, 0, 'water']],
    probes: [['obs', 0, 0, 0, 'bit', 'obsidian'], ['lava', 0, 0, 0, 'lava'], ['fall', 0, 1, 0, 'water']] },
  // #13590: the interaction scenes (cells are probed through the same level/bit machinery)
  { id: 'lava_falls_on_water', T: 60, blocks: channel(3),
    events: [[1, 0, 0, 0, 'water'], [10, 0, 1, 0, 'lava']],
    probes: [['stone', 0, 0, 0, 'bit', 'stone'], ['wsrc', 0, 0, 0, 'water'], ['lava', 0, 1, 0, 'lava'], ['cob1', 1, 0, 0, 'bit', 'cobblestone'], ['w1', 1, 0, 0, 'water']] },
  { id: 'lava_basalt', T: 80, blocks: [[0, -1, 0, 'soul_soil'], [1, 0, 0, 'blue_ice'], ...channel(3)],
    events: [[5, 0, 0, 0, 'lava']],
    probes: [['bas', 0, 0, 0, 'bit', 'basalt'], ['lava', 0, 0, 0, 'lava'], ['l2', 0, 0, 1, 'lava']] },
  { id: 'lava_no_basalt_on_stone', T: 80, blocks: [[1, 0, 0, 'blue_ice'], ...channel(3)],
    events: [[5, 0, 0, 0, 'lava']],
    probes: [['bas', 0, 0, 0, 'bit', 'basalt'], ['lava', 0, 0, 0, 'lava']] },
  { id: 'water_breaks_blocks', T: 80, blocks: [...channel(8), [2, 0, 0, 'torch'], [4, 0, 0, 'redstone_wire'], [6, -1, 0, 'dirt'], [6, 0, 0, 'poppy']],
    events: [[1, 0, 0, 0, 'water']],
    probes: [['torch', 2, 0, 0, 'bit', 'torch'], ['t_w', 2, 0, 0, 'water'], ['wire', 4, 0, 0, 'bit', 'redstone_wire'], ['wi_w', 4, 0, 0, 'water'],
             ['poppy', 6, 0, 0, 'bit', 'poppy'], ['po_w', 6, 0, 0, 'water'], ['w1', 1, 0, 0, 'water'], ['w3', 3, 0, 0, 'water'],
             // #13838: flowing water runs Block.dropStacks on what it breaks -> one item entity each (lava does not, below)
             ['i_torch', 0, 0, 0, 'items', 'torch'], ['i_dust', 0, 0, 0, 'items', 'redstone'], ['i_poppy', 0, 0, 0, 'items', 'poppy']] },
  { id: 'lava_breaks_blocks', T: 200, blocks: [...channel(8), [2, 0, 0, 'torch'], [4, 0, 0, 'redstone_wire'], [6, -1, 0, 'dirt'], [6, 0, 0, 'poppy']],
    events: [[1, 0, 0, 0, 'lava']],
    probes: [['torch', 2, 0, 0, 'bit', 'torch'], ['t_l', 2, 0, 0, 'lava'], ['wire', 4, 0, 0, 'bit', 'redstone_wire'], ['wi_l', 4, 0, 0, 'lava'],
             ['poppy', 6, 0, 0, 'bit', 'poppy'], ['po_l', 6, 0, 0, 'lava'],
             ['i_torch', 0, 0, 0, 'items', 'torch'], ['i_dust', 0, 0, 0, 'items', 'redstone'], ['i_poppy', 0, 0, 0, 'items', 'poppy']] },
  // ULTRAWARM (#13876): the same channel in the_nether (lava delay 10, drop 1, slope 4 -- LavaFluid ultrawarm branch)
  { id: 'lava_channel_nether', dim: 'the_nether', T: 200, blocks: channel(9),
    events: [[1, 0, 0, 0, 'lava']], probes: line('lava', 9) },
  { id: 'lava_no_infinite', T: 120, blocks: channel(4),
    events: [[1, 0, 0, 0, 'lava'], [1, 2, 0, 0, 'lava'], [60, 1, 0, 0, 'air']],
    probes: [['a', 0, 0, 0, 'lava'], ['mid', 1, 0, 0, 'lava'], ['b', 2, 0, 0, 'lava'], ['c', 3, 0, 0, 'lava']] },
  // #13590 round 3: ultrawarm water, water above flowing lava, infinite rule over a void, lava flowing into water sideways
  { id: 'water_nether', dim: 'the_nether', T: 40, blocks: channel(3),
    events: [[1, 0, 0, 0, 'water']], probes: [['w0', 0, 0, 0, 'water'], ['w1', 1, 0, 0, 'water']] },
  { id: 'water_above_lava_flow', T: 80, blocks: channel(5),
    events: [[1, 0, 0, 0, 'lava'], [40, 2, 1, 0, 'water']],
    probes: [['l1', 1, 0, 0, 'lava'], ['l2', 2, 0, 0, 'lava'], ['cob2', 2, 0, 0, 'bit', 'cobblestone'], ['obs2', 2, 0, 0, 'bit', 'obsidian'], ['w', 2, 1, 0, 'water']] },
  { id: 'water_infinite_over_air', T: 40, blocks: [[0, -1, 0, 'air'], [1, -1, 0, 'air'], [2, -1, 0, 'air'], stone(0, -2, 0), stone(1, -2, 0), stone(2, -2, 0), ...channel(3)],
    events: [[1, 0, 0, 0, 'water'], [1, 2, 0, 0, 'water']],
    probes: [['a', 0, 0, 0, 'water'], ['mid', 1, 0, 0, 'water'], ['b', 2, 0, 0, 'water'], ['d1', 1, -1, 0, 'water']] },
  { id: 'lava_source_beside_water_src', T: 60, blocks: channel(4),
    events: [[1, 0, 0, 0, 'lava'], [20, 1, 0, 0, 'water']],
    probes: [['obs', 0, 0, 0, 'bit', 'obsidian'], ['cob', 0, 0, 0, 'bit', 'cobblestone'], ['wat', 1, 0, 0, 'water'], ['l', 0, 0, 0, 'lava']] },
  { id: 'water_into_waterloggable', T: 60, blocks: [...channel(6), [2, 0, 0, 'oak_slab[type=bottom]'], [4, 0, 0, 'oak_stairs[facing=east,half=bottom]'], [5, 0, 0, 'stone_slab[type=top]']],
    events: [[1, 0, 0, 0, 'water']],
    probes: [['slab', 2, 0, 0, 'bit', 'oak_slab[waterlogged=true,type=bottom]'], ['slab_dry', 2, 0, 0, 'bit', 'oak_slab[waterlogged=false,type=bottom]'],
             ['stair', 4, 0, 0, 'bit', 'oak_stairs[facing=east,half=bottom,waterlogged=true]'], ['w1', 1, 0, 0, 'water'], ['w3', 3, 0, 0, 'water'], ['top', 5, 0, 0, 'bit', 'stone_slab[type=top,waterlogged=true]']] },
];

export const Tmax = Math.max(...SCENARIOS.map((s) => s.T));

/** World placement of scenario i on the server: 24 blocks apart along x, floor at y=-61, scenes at y=-60. */
export const origin = (i) => ({ x: 8 + 24 * i, y: SCENARIOS[i].dim ? 64 : -60, z: 72 });
/** the `execute in <dim> run ` prefix of a scenario's server commands ('' for the overworld) */
const ex = (sc) => (sc.dim ? `execute in minecraft:${sc.dim} run ` : '');

export function serverPlan() {
  const setup = [], step = [], probes = [];
  const maxX = origin(SCENARIOS.length - 1).x + 16;
  setup.push(`forceload add 0 60 ${maxX} 84`);
  for (let x0 = 0; x0 <= maxX; x0 += 16) {
    setup.push(`fill ${x0} -63 60 ${x0 + 15} -52 84 minecraft:air`);
    setup.push(`fill ${x0} -61 60 ${x0 + 15} -61 84 minecraft:stone`);
    setup.push(`fill ${x0} -62 60 ${x0 + 15} -62 84 minecraft:stone`);
  }
  if (SCENARIOS.some((s) => s.dim)) {
    const N = 'execute in minecraft:the_nether run ';
    setup.push(`${N}forceload add 0 60 ${maxX} 84`);
    for (let x0 = 0; x0 <= maxX; x0 += 16) {
      setup.push(`${N}fill ${x0} 62 60 ${x0 + 15} 76 84 minecraft:air`);
      setup.push(`${N}fill ${x0} 62 60 ${x0 + 15} 63 84 minecraft:stone`);
    }
  }
  SCENARIOS.forEach((sc, i) => {
    const o = origin(i);
    for (const [x, y, z, name] of sc.blocks) setup.push(`${ex(sc)}setblock ${o.x + x} ${o.y + y} ${o.z + z} minecraft:${name}`);
    for (const [t, x, y, z, name] of sc.events) step.push(`execute if score #t mclr matches ${t} run ${ex(sc)}setblock ${o.x + x} ${o.y + y} ${o.z + z} minecraft:${name}`);
  });
  SCENARIOS.forEach((sc, i) => {
    const o = origin(i);
    for (const p of sc.probes) {
      const [label, x, y, z, kind] = p;
      probes.push({ key: `${sc.id}.${label}`, T: sc.T });
      const j = probes.length - 1;
      const P = `${o.x + x} ${o.y + y} ${o.z + z}`;
      const G = `execute if score #t mclr matches ..${sc.T}`;
      if (kind === 'items') {
        step.push(`${G} run data modify storage mcliteref:fl p${j} append value 0`);
        step.push(`${G} ${sc.dim ? 'in minecraft:' + sc.dim + ' ' : ''}store result storage mcliteref:fl p${j}[-1] int 1 if entity @e[type=item,nbt={Item:{id:"minecraft:${p[5]}"}},x=${o.x + x - 1},y=${o.y + y - 1},z=${o.z + z - 1},dx=11,dy=3,dz=2]`);
      } else if (kind === 'bit') {
        step.push(`${G} run data modify storage mcliteref:fl p${j} append value 0`);
        step.push(`${G} ${sc.dim ? 'in minecraft:' + sc.dim + ' ' : ''}if block ${P} minecraft:${p[5]} run data modify storage mcliteref:fl p${j}[-1] set value 1`);
      } else {
        step.push(`${G} run data modify storage mcliteref:fl p${j} append value -1`);
        for (let L = 0; L < 16; L++) step.push(`${G} ${sc.dim ? 'in minecraft:' + sc.dim + ' ' : ''}if block ${P} minecraft:${kind}[level=${L}] run data modify storage mcliteref:fl p${j}[-1] set value ${L}`);
      }
    }
  });
  return { setup, step, probes };
}
