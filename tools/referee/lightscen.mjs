// lightscen.mjs — the LIGHT-REFEREE scenes (#13585, row of #10620), shared by runlight.mjs (the real 1.18.2 server) and
// lightrefcheck.mjs (the engine's Light). Ops are `{set:[x,dy,z,block]}` / `{fill:[x1,dy1,z1,x2,dy2,z2,block,'hollow'?]}`, relative to
// the scene origin; dy 0 is the flat world's grass layer (GY).
//
// Block scenes: a sealed stone box (the sky adds nothing inside, so the reading IS the block light), seven lanes (z = 1,3,..13,
// stone dividers between), an emitter at x=1 and a blocker at x=4 (or emitters of every level). Phase 1 = built, 2 = blocker broken /
// 3 = emitters removed. Sky scenes: open sky at NOON, no emitter, a 5x5 roof of one material at dy 4; phase 1 = built, 2 = roof broken.
// Probes read `location_check` light = max(block, sky - darkness), darkness 0 at clear noon.
export const GY = -61, NOON = 6000, PITCH = 24;
export const origin = (i) => ({ x: i * PITCH, z: 0 });
const m = (n, p) => 'minecraft:' + n + (p ? '[' + p + ']' : '');
const LANES = [1, 3, 5, 7, 9, 11, 13];

function boxScene(id, lanes, mode) {
  const setup = [{ fill: [0, 0, 0, 15, 5, 15, m('stone'), 'hollow'] }];
  for (let z = 2; z <= 14; z += 2) setup.push({ fill: [1, 1, z, 14, 4, z, m('stone')] });
  const p2 = [], p3 = [];
  lanes.forEach((ln, i) => {
    const z = LANES[i];
    if (mode === 'block') {
      setup.push({ set: [1, 1, z, m('glowstone')] });
      if (ln.cage) { setup.push({ set: [3, 1, z, m('glass')] }, { set: [5, 1, z, m('glass')] }, { set: [4, 2, z, m('glass')] }); }
      setup.push({ set: [4, 1, z, ln.b] });
      p2.push({ set: [4, 1, z, m('air')] });
      p3.push({ set: [1, 1, z, m('air')] });
    } else {
      setup.push({ set: [1, 1, z, ln.b] });
      if (i === 0) setup.push({ set: [9, 1, z, m('glowstone')] });
      p3.push({ set: [1, 1, z, m('air')] });
    }
  });
  const probes = [];
  for (const z of LANES) for (let x = 1; x <= 14; x++) for (let dy = 1; dy <= 3; dy++) probes.push([x, dy, z]);
  return { id, box: true, setup, phases: mode === 'block' ? [p2, p3] : [p3], probes };
}
const L = (b, cage) => ({ b, cage });
const BLOCKERS = [
  [m('oak_leaves', 'persistent=true'), m('ice'), m('cobweb'), m('glass'), m('oak_slab', 'type=bottom'), m('oak_slab', 'type=top'), m('oak_stairs', 'facing=east,half=bottom')],
  [m('oak_stairs', 'facing=west,half=top'), m('snow', 'layers=1'), m('snow', 'layers=4'), m('snow', 'layers=8'), m('farmland'), m('dirt_path'), m('oak_slab', 'type=double')],
  [m('water'), m('oak_slab', 'type=bottom,waterlogged=true'), m('honey_block'), m('slime_block'), m('tinted_glass'), m('oak_fence'), m('oak_stairs', 'facing=north,half=bottom')],
];
const EMITTERS = [
  [m('glowstone'), m('torch'), m('soul_torch'), m('redstone_torch'), m('magma_block'), m('brewing_stand'), m('sea_lantern')],
  [m('end_rod'), m('lantern'), m('candle', 'candles=3,lit=true'), m('campfire'), m('jack_o_lantern', 'facing=north'), m('shroomlight'), m('furnace', 'lit=true,facing=north')],
];
export const SCENES = [];
BLOCKERS.forEach((bl, i) => SCENES.push(boxScene('block' + (i + 1), bl.map((b) => L(b, b === m('water'))), 'block')));
EMITTERS.forEach((em, i) => SCENES.push(boxScene('emit' + (i + 1), em.map((b) => L(b)), 'emit')));

const ROOFS = [['stone', m('stone')], ['leaves', m('oak_leaves', 'persistent=true')], ['ice', m('ice')], ['glass', m('glass')], ['cobweb', m('cobweb')],
  ['slabb', m('oak_slab', 'type=bottom')], ['slabt', m('oak_slab', 'type=top')], ['stairs', m('oak_stairs', 'facing=east,half=bottom')],
  ['snow1', m('snow', 'layers=1')], ['snow4', m('snow', 'layers=4')], ['snow8', m('snow', 'layers=8')], ['honey', m('honey_block')], ['tinted', m('tinted_glass')]];
for (const [id, b] of ROOFS) {
  const probes = [];
  for (const z of [1, 4]) for (let x = 0; x <= 10; x++) for (let dy = 1; dy <= 6; dy++) probes.push([x, dy, z]);
  // a snow layer floats over air for one block update and pops (canPlaceAt): it stands on a glass layer (opacity 0, fully supporting)
  SCENES.push({ id: 'sky-' + id, box: false, setup: [...(/snow/.test(id) ? [{ fill: [3, 3, 2, 7, 3, 6, m('glass')] }] : []), { fill: [3, 4, 2, 7, 4, 6, b] }], phases: [[{ fill: [3, 4, 2, 7, 4, 6, m('air')] }]], probes });
}
{ // leaves three deep, and a water pool open to the sky
  const probes = [];
  for (const z of [1, 4]) for (let x = 0; x <= 10; x++) for (let dy = 1; dy <= 7; dy++) probes.push([x, dy, z]);
  SCENES.push({ id: 'sky-leaves3', box: false, setup: [{ fill: [3, 4, 2, 7, 6, 6, m('oak_leaves', 'persistent=true')] }], phases: [[{ fill: [3, 4, 2, 7, 6, 6, m('air')] }]], probes });
  SCENES.push({ id: 'sky-pool', box: false, setup: [{ fill: [2, 1, 1, 8, 4, 7, m('stone'), 'hollow'] }, { fill: [3, 1, 2, 7, 3, 6, m('water')] }, { fill: [3, 4, 2, 7, 4, 6, m('air')] }],
    phases: [[{ fill: [3, 1, 2, 7, 3, 6, m('air')] }]], probes: probes.filter(([, , z]) => z === 4) });
}
export const serverSetup = () => {
  const s = ['gamerule doDaylightCycle false', 'gamerule doWeatherCycle false', 'gamerule randomTickSpeed 0', 'gamerule doMobSpawning false', 'gamerule doFireTick false',
    'weather clear 1000000', `time set ${NOON}`];
  const xMax = origin(SCENES.length - 1).x + 15;
  s.push(`forceload add -16 -16 ${xMax + 16} 31`);
  for (let x = -16; x <= xMax + 16; x += 16) s.push(`fill ${x} ${GY + 1} -16 ${x + 15} ${GY + 12} 31 minecraft:air`);
  for (let x = -16; x <= xMax + 16; x += 16) s.push(`fill ${x} ${GY} -16 ${x + 15} ${GY} 31 minecraft:grass_block`);
  return s;
};
export const opCmd = (o, op) => op.fill
  ? `fill ${o.x + op.fill[0]} ${GY + op.fill[1]} ${o.z + op.fill[2]} ${o.x + op.fill[3]} ${GY + op.fill[4]} ${o.z + op.fill[5]} ${op.fill[6]}${op.fill[7] ? ' ' + op.fill[7] : ''}`
  : `setblock ${o.x + op.set[0]} ${GY + op.set[1]} ${o.z + op.set[2]} ${op.set[3]}`;
