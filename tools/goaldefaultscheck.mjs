#!/usr/bin/env node
// goaldefaultscheck.mjs — #14126: every goal in every spawned mob's selector answers start/stop/tick.
//   node tools/goaldefaultscheck.mjs
// Vanilla's Goal base class makes all three empty. A goal here that left one out threw from GoalSelector.tick and
// took the whole worldTick with it ("e.goal.tick is not a function").
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODS = []; for (const m of readFileSync(join(ROOT, 'build.mjs'), 'utf8').matchAll(/'(07[0-9a-z_]+\.js)'/g)) if (!MODS.includes(m[1])) MODS.push(m[1]);
const M = loadEngine({ dom: true, extra: ['14b_physics.js', '07_world.js'].concat(MODS.filter((f) => f !== '07_world.js')) });
const entities = JSON.parse(readFileSync(join(ROOT, 'assets', 'entities.json'), 'utf8'));
M.DATA = Object.assign({}, M.DATA, { entities });
M.Entities.init(); M.EntityList.init(); M.Breed.init && M.Breed.init(); M.Mount.init(); M.Ai.init();
const EL = M.EntityList, Ai = M.Ai, W = M.World, CH = M.CH;
W.init(1);
for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); }

let pass = 0, fail = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL  ' + m); } };

const NEEDS = ['canUse', 'canContinueToUse', 'start', 'stop', 'tick'];
const types = [...new Set(Object.keys(entities.entities || entities).concat(Object.keys(Ai.ROSTER)))];
let mobs = 0;
for (const type of types) {
  const e = EL.spawn(type, 0, 9, 0);
  if (!e || !e.ai || !e.ai.entries) continue;
  mobs++;
  e.ai.entries.forEach((en, i) => {
    const missing = NEEDS.filter((k) => typeof en.goal[k] !== 'function');
    ok(!missing.length, type + ' goal ' + i + ' (priority ' + en.priority + ') is missing ' + missing.join(', '));
  });
}
ok(mobs > 50, 'at least 50 mob types carry a goal selector, got ' + mobs);

// a start-only goal runs a full start -> tick -> stop cycle
const startOnly = () => { let on = true; return { canUse: () => on, canContinueToUse: () => on, start: () => {}, end: () => { on = false; } }; };
const run = (sel, g) => { sel.tick(); g.end(); sel.tick(); };
{
  const sel = new Ai.GoalSelector(), g = startOnly();
  sel.add(1, Ai.MOVE, g);
  let err = null; try { run(sel, g); } catch (x) { err = x; }
  ok(!err, 'a start-only goal ticks and stops without throwing: ' + (err && err.message));
}
// breaks: put the row in behind add()'s back, the old shape, and see the throw
for (const drop of ['tick', 'stop']) {
  const sel = new Ai.GoalSelector(), g = startOnly();
  if (drop === 'stop') g.tick = () => {}; else g.stop = () => {};
  sel.entries.push({ priority: 1, flags: Ai.MOVE, goal: g, running: false });
  let err = null; try { run(sel, g); } catch (x) { err = x; }
  if (err && err.message.includes(drop)) breaks++; else ok(false, 'break not caught: a goal without ' + drop + ' did not throw');
}

console.log('goaldefaultscheck: ' + (pass + fail) + ' assertions, ' + fail + ' failures, ' + breaks + ' breaks caught, ' + mobs + ' mobs');   // the suite row parses ': N assertions, F failures' and appends 'B breaks caught' (a free-text line is cut at 62 chars)
process.exit(fail ? 1 : 0);
