// sprintscen.mjs -- #13673: scenarios for runsprint.mjs (server) and sprintrefcheck.mjs (engine). Each step is a packet batch.
// walk: `ticks` Player Position packets of dx each, on the ground.  jump: Y offsets above the floor per tick (0 = on ground).
const JUMP_YS = [0.42, 0.7532, 1.0013, 1.1661, 1.2492, 1.2492, 1.1661, 1.0013, 0.7532, 0.42, 0];   // a vanilla jump arc, last packet lands
export const SPRINT_SCEN = [
  { id: 'walk_20m', dist: 4, steps: [{ cmd: 'walk', ticks: 20, dx: 0.2 }] },
  { id: 'sprint_20m', dist: 4, steps: [{ cmd: 'sprint', on: true }, { cmd: 'walk', ticks: 20, dx: 0.2 }] },
  { id: 'sprint_start_stop', dist: 4, steps: [{ cmd: 'sprint', on: true }, { cmd: 'walk', ticks: 10, dx: 0.2 }, { cmd: 'sprint', on: false }, { cmd: 'walk', ticks: 10, dx: 0.2 }] },
  { id: 'sprint_jump', dist: 0, steps: [{ cmd: 'sprint', on: true }, { cmd: 'jump', ys: [0, ...JUMP_YS] }] },
  { id: 'walk_jump', dist: 0, steps: [{ cmd: 'jump', ys: [0, ...JUMP_YS] }] },
];
