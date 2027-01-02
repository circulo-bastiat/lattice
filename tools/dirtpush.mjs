#!/usr/bin/env node
// dirtpush.mjs — #14917: FarmlandBlock.setToDirt lifts entities (pushEntitiesUpBeforeBlockChange).
import { loadEngine } from './loadsrc.mjs';
const MCL = loadEngine({ extra: ['02f_tags.js', '07_world.js', '07b_behaviour.js'], dom: false });
const W = MCL.World, S = MCL.States, R = MCL.Reg, B = MCL.Behave;
W.init(1); B.init(W);
const c = W.makeChunk(0, 0); c.state = MCL.CH.GENERATED; W.chunks.set(W.key(0, 0), c);
const mk = (o) => Object.assign({ type: 'zombie', x: 8.5, y: 60.9375, z: 8.5, width: 0.6, height: 1.95 }, o);
const isDirt = () => S.block[W.getBlock(8, 60, 8)] === R.id.dirt;
function scene(ground, act) {
  const e = { mob: mk(), edge: mk({ x: 9.2 }), beside: mk({ x: 9.5 }), below: mk({ y: 59.5 }), ghost: mk({ gamemode: 'spectator' }) };
  W.setBlock(8, 61, 8, 0); W.setBlock(8, 60, 8, S.stateOf(ground));
  MCL.EntityList = { list: Object.values(e) };
  act();
  return { dirt: isDirt(), y: Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v.y])) };
}
const scenarios = {
  'farmland dries in a random tick': () => scene('farmland', () => B.randomTick(8, 60, 8, () => 0.5)),
  'farmland covered by a solid block': () => scene('farmland', () => { W.setBlock(8, 61, 8, S.stateOf('stone')); for (let i = 0; i < 3; i++) B.tick(); }),
  'dirt path covered by a solid block': () => scene('dirt_path', () => { W.setBlock(8, 61, 8, S.stateOf('stone')); for (let i = 0; i < 3; i++) B.tick(); }),
};
function run() {
  const bad = [];
  for (const [name, f] of Object.entries(scenarios)) {
    const r = f(), y = r.y;
    if (!r.dirt) bad.push(name + ': no dirt');
    if (y.mob !== 61 || y.edge !== 61) bad.push(name + ': entity on the block not lifted to 61 (' + y.mob + ', ' + y.edge + ')');
    if (y.beside !== 60.9375 || y.below !== 59.5 || y.ghost !== 60.9375) bad.push(name + ': moved an entity it must not');
  }
  return bad;
}
console.log('dirtpush — #14917');
const fails = run();
let breaks = 0;
const orig = B.setToDirt;
for (const [name, fake] of [
  ['no push', (x, y, z) => { W.setBlock(x, y, z, S.stateOf('dirt')); }],
  ['pushes everything', (x, y, z) => { for (const t of MCL.EntityList.list) t.y = y + 1; W.setBlock(x, y, z, S.stateOf('dirt')); }],
]) {
  B.setToDirt = fake;
  if (run().length) { breaks++; console.log('  ✓ caught: ' + name); } else fails.push('break not caught: ' + name);
  B.setToDirt = orig;
}
for (const f of fails) console.log('   ✗ ' + f);
console.log(` assertions passed .. ${Object.keys(scenarios).length * 3 - fails.length}\n failures ........... ${fails.length}\n breaks caught ...... ${breaks}`);
process.exit(fails.length ? 1 : 0);
