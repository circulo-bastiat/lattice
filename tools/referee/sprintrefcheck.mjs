#!/usr/bin/env node
// sprintrefcheck -- #13567/#13673: the engine's sprint exhaustion vs the REAL 1.18.2 server (golden: runsprint.mjs, player-sprint.json).
// The server is position-authoritative (client-driven movement), so what it can referee is what it charges from the reported packets:
// sprinting travel 0.1/m on ground, walking 0, jump 0.05 / sprint-jump 0.2 (PlayerEntity.increaseTravelMotionStats / jump). The engine side replays
// the SAME packets through NS.Survival.movement / jumped.
// Travel rows must match to 1e-6; jump rows to 0.01 (the server adds <=0.008 of its own tick travel after a sprint jump -- a bot artefact).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadEngine, MCLITE_ROOT } from '../loadsrc.mjs';
import { SPRINT_SCEN } from './sprintscen.mjs';
const refDir = process.env.MCLITE_REFEREE_DIR || join(homedir(), '.mclite-referee', '1.18.2');
const GOLDEN = [join(MCLITE_ROOT, 'tools', 'referee', 'golden', 'player-sprint.json'), join(refDir, 'golden', 'player-sprint.json'), join(MCLITE_ROOT, '..', 'mclite-store', 'golden', 'player-sprint.json')].find((f) => existsSync(f));
if (!GOLDEN) { console.log('sprintrefcheck: golden not generated -- run node tools/referee/runsprint.mjs (skipped)'); process.exit(process.env.MCLITE_REQUIRE_REFEREE ? 1 : 0); }
const golden = JSON.parse(readFileSync(GOLDEN, 'utf8'));
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07_world.js', '14b_physics.js', '14d_survival.js'], dom: false, initReg: true });
const Sv = M.Survival;
let bad = 0, n = 0, breaks = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
function engineDelta(s) {
  const e = { exhaustion: 0, saturation: 5, food: 20, dead: false, health: 20, hunger: 0 };
  let sprinting = false;
  for (const st of s.steps) {
    if (st.cmd === 'sprint') sprinting = st.on;
    if (st.cmd === 'walk') for (let i = 0; i < st.ticks; i++) Sv.movement(e, st.dx, { sprinting, walking: true });
    if (st.cmd === 'jump') Sv.jumped(e, sprinting);
  }
  return e.exhaustion;
}
const tolOf = (s) => (s.steps.some((x) => x.cmd === 'jump') ? 0.01 : 1e-6);
for (const s of SPRINT_SCEN) {
  const g = golden.cases[s.id];
  if (!g) { ok(false, `${s.id}: no golden`); continue; }
  const got = engineDelta(s);
  ok(Math.abs(got - g.exhaustion) <= tolOf(s), `${s.id}: engine ${got} vs server ${g.exhaustion}`);
}
const caught = (c, m) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + m); } };
const S = (id) => SPRINT_SCEN.find((x) => x.id === id);
const off = (id, v) => Math.abs(v - golden.cases[id].exhaustion) > tolOf(S(id));
caught(off('sprint_20m', engineDelta(S('sprint_20m')) * 2), 'double sprint rate');
caught(off('walk_20m', engineDelta(S('walk_20m')) + 0.1), 'walking charged');
caught(off('sprint_jump', 0.05), 'sprint jump charged like a plain jump');
caught(off('walk_jump', 0.2), 'plain jump charged like a sprint jump');
caught(off('sprint_start_stop', engineDelta(S('sprint_start_stop')) * 2), 'sprint stop ignored');
const saved = Sv.EX_SPRINT; Sv.EX_SPRINT = 0.2; caught(off('sprint_20m', engineDelta(S('sprint_20m'))), 'engine constant broken'); Sv.EX_SPRINT = saved;
console.log(`${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
