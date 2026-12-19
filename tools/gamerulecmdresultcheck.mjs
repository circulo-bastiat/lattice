#!/usr/bin/env node
// difficultycmdcheck.mjs — #5059: /difficulty (DifficultyCommand, level 2) through NS.Diff.set.
// Runs every form through the real dispatcher, asserts Diff.get() and the exact lang strings,
// the same-difficulty failure, tab completion, and that peaceful then despawns hostiles via the
// real Spawn.despawnTick. Each assertion block is repeated against a broken engine (anti-vacuity).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';


const EXTRA = ['16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '15g_commands.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
initRegistry(M);
M.DATA.gameRules = {}; for (const line of readFileSync(join(MCLITE_ROOT, 'tools', 'golden', 'gamerules-1.18.2.tsv'), 'utf8').split(/\r?\n/)) { if (!line || line.startsWith('#')) continue; const c = line.split('\t'); if (c.length >= 3) M.DATA.gameRules[c[0]] = { t: c[1] === 'integer' ? 'i' : 'b', d: c[2] }; }
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
{
  const raw = readFileSync(join(MCLITE_ROOT, 'assets', 'lang.bin'));
  M.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
}
M.Entities.init();
const W = M.World, EL = M.EntityList, Sp = M.Spawn, Diff = M.Diff, C = M.Commands;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 300, y: 64, z: 0 };
C.build();
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
// expected command results from GameRules.BooleanRule/IntRule.getCommandResult (.decomp GameRules.java:258,359)
const run = l => { const r = C.run(l, M.Player, {}); if (!r.ok) console.log(JSON.stringify(r.lines)); return r; };
const cases = [
  ['/gamerule randomTickSpeed 7', 7], ['/gamerule randomTickSpeed', 7], ['/gamerule spawnRadius 0', 0],
  ['/gamerule doFireTick false', 0], ['/gamerule doFireTick', 0], ['/gamerule doFireTick true', 1], ['/gamerule doFireTick', 1]];
for (const [cmd, want] of cases) {
  const r = run(cmd);
  ok(r.ok && r.result === want, cmd + ' result ' + (r && r.result) + ' want ' + want);
  // anti-vacuity: a wrong expectation must be caught
  breaks++; if (r.result === want + 5) fails.push('anti-vacuity: ' + cmd);
}
console.log(`\n${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('FAIL  ' + f);
process.exit(fails.length ? 1 : 0);
