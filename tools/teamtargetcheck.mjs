#!/usr/bin/env node
// #12960 teamtargetcheck: TargetPredicate.test `!includeTeammates && base.isTeammate(target)` -> false.
// Ai.canTargetLiving / NearestAttackableTargetGoal / RevengeGoal / dropUntargetable / Phantom FindTargetGoal.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(MCLITE_ROOT, 'assets', f)).toString('base64');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07h_entities.js', '14b_physics.js',
  '14c_raycast.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '14f_inventory.js', '14j_combat.js', '07zz1_phantom.js', '07zzo2_scoreboard.js'], dom: false });
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.World.init(1); M.Behave.init(M.World); M.Entities.init(); M.EntityList.init(); M.Ai.init();
const Ai = M.Ai, SB = M.Scoreboard, Ph = M.Phantom;
const mk = (type, x, uuid) => ({ type, x, y: 10, z: 0, uuid, health: 20, width: 0.6, height: 1.8, ai: {}, kind: 'mob', followRange: 35 });
const player = { type: 'player', isPlayer: true, name: 'Steve', x: 3, y: 10, z: 0, health: 20, width: 0.6, height: 1.8 };
M.Player = player;
function round(teamed) {
  SB.reset();
  const z = mk('zombie', 0, 'u-zombie'), m2 = mk('skeleton', 4, 'u-skel');
  const out = {};
  if (teamed) { const t = SB.addTeam('red'); SB.joinTeam('u-zombie', t); SB.joinTeam('Steve', t); SB.joinTeam('u-skel', t); }
  out.can = Ai.canTargetLiving(player, z);
  out.canMob = Ai.canTargetLiving(m2, z);
  const g = new Ai.NearestAttackableTargetGoal(z, () => [player], { sight: false });
  out.nearest = g.canUse() && z.target === player;
  z.target = player; Ai.dropUntargetable(z); out.dropped = z.target === null;
  const z2 = mk('zombie', 0, 'u-zombie'); z2.lastHurtByEntity = player; z2.hurtSeq = 1;
  out.revenge = new Ai.RevengeGoal(z2, { animals: () => [] }, {}).canUse();
  const ph = mk('phantom', 0, 'u-ph'); ph.width = 0.9; ph.height = 0.5;
  if (teamed) SB.joinTeam('u-ph', SB.getTeam('red'));
  const pg = new Ph.FindTargetGoal(ph, { players: () => [player] });
  let got = false; for (let i = 0; i < 90 && !got; i++) got = pg.canUse();
  out.phantom = got && ph.target === player;
  return out;
}
const free = round(false), team = round(true);
ok(free.can && free.canMob && free.nearest && !free.dropped && free.revenge, 'no team: targets acquired ' + JSON.stringify(free));
ok(free.phantom, 'no team: phantom acquires');
ok(!team.can && !team.canMob, 'team: canTargetLiving refuses ' + JSON.stringify(team));
ok(!team.nearest, 'team: NearestAttackable acquires nothing');
ok(team.dropped, 'team: dropUntargetable clears a teammate target');
ok(!team.revenge, 'team: revenge refuses a teammate attacker');
ok(!team.phantom, 'team: phantom refuses a teammate');
// anti-vacuity: remove the team test and the team round must go wrong; and a one-sided team must not block
const orig = SB.isTeammate; SB.isTeammate = () => false;
const broken = round(true); breaks++;
ok(broken.can && broken.nearest && broken.revenge && broken.phantom, 'anti-vacuity: without the team test the teamed round targets');
SB.isTeammate = orig; breaks++;
SB.reset(); { const t = SB.addTeam('a'); SB.joinTeam('u-zombie', t); }
ok(Ai.canTargetLiving(player, mk('zombie', 0, 'u-zombie')), 'anti-vacuity: one-sided team does not block');
console.log(`teamtargetcheck: ${pass} passed, ${fails.length} failed, ${breaks} breaks caught`);
fails.forEach((f) => console.log('  FAIL ' + f));
process.exit(fails.length ? 1 : 0);
