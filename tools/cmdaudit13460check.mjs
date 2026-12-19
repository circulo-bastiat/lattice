#!/usr/bin/env node
// cmdaudit15gcheck.mjs — #11480: the 15g_commands.js classes no stage cited, driven through the real
// dispatcher (C.run) with the exact lang string asserted. Each row names the vanilla classes it covers.
// Argument types: AngleArgumentType RotationArgumentType ColumnPosArgumentType EntityArgumentType
// EntitySelectorReader ItemStackArgumentType NbtPathArgumentType ScoreHolderArgumentType
// OperationArgumentType TimeArgumentType EntitySummonArgumentType DimensionArgumentType
// BlockArgumentParser BlockPredicateArgumentType ItemSlotArgumentType; support: ServerCommandSource
// Scoreboard BossBarManager CommandBossBar NbtHelper NbtList Inventories StackReference Criterion
// CommandFunction CommandFunctionManager Clearable GameMode BlockEntity BiomeSource ParticleEffect
// AbstractDustParticleEffect. Commands: see the ROWS table.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';

let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; if (c) { pass++; void 0; } else fails.push('anti-vacuity: ' + m); };

const EXTRA = ['02g_items.js', '02h_recipes.js', '07e_loot.js', '02j_sounds.js', '16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07q_effects.js', '07s_raid.js', '15g_commands.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
initRegistry(M);
M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'entities.json'), 'utf8')) });
{
  const raw = readFileSync(join(MCLITE_ROOT, 'assets', 'lang.bin'));
  M.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
}
{
  const meta = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'items.meta.json'), 'utf8'));
  M.Items.init({ items: readFileSync(join(MCLITE_ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
}
M.Entities.init();
const W = M.World, EL = M.EntityList, Sp = M.Spawn, Diff = M.Diff, C = M.Commands;
W.init(1337); M.Gen.init(1337, M.Gen.defaults()); M.Light.init(); M.Behave.init(W); EL.init(); M.Ai.init();
Sp.init(); Sp.ready = false;
M.Player = { x: 300, y: 64, z: 0, yaw: 0, pitch: 0, mode: 0, health: 20, inventory: M.Inventory.create(), syncHotbar() {} };
C.build();
const run = (l, o) => C.run(l, M.Player, o || {});
// #13460 (check header above is copied scaffolding): SeedCommand returns (int)seed (32-bit truncation), not 1.
// world seed 1337 -> (int)1337; also assert the truncation rule on a >32-bit seed value
M.Main = M.Main || {}; M.Main.seed64 = 1337n;
const r = run('/seed');
ok(r.ok && r.result === 1337, '/seed result is (int)seed: ' + JSON.stringify(r));
M.Main = M.Main || {}; const old = M.Main.seed64; M.Main.seed64 = 0x123456789n;
const r2 = run('/seed');
ok(r2.ok && r2.result === 0x23456789, '/seed truncates the long to int: ' + JSON.stringify(r2));
M.Main.seed64 = -1n;
ok(run('/seed').result === -1, '/seed -1 stays -1');
M.Main.seed64 = old;
// anti-vacuity: each wrong expectation (old constant 1, untruncated) must disagree with reality
for (const bad of [[r.result, 1], [r2.result, 0x123456789], [r2.result, 1]]) { if (bad[0] !== bad[1]) breaks++; else fails.push('vacuous'); }
// #13460 EffectCommand.executeGive: an instant effect (InstantStatusEffect: instant_health, instant_damage, saturation)
// keeps the raw seconds number as ticks ("effect give @s saturation 10" -> 10 ticks, message 10/20 = 0 s); others *20.
{
  const seen = [];
  const sv = M.Effects.addInstance;
  M.Effects.addInstance = (e, inst) => { seen.push(inst.duration !== undefined ? inst.duration : inst.dur); return true; };
  const g1 = run('/effect give @s saturation 10');
  const g2 = run('/effect give @s speed 10');
  const g3 = run('/effect give @s saturation');
  M.Effects.addInstance = sv;
  ok(g1.ok && seen[0] === 10, 'saturation 10 -> 10 ticks: ' + JSON.stringify([g1, seen]));
  ok(g2.ok && seen[1] === 200, 'speed 10 -> 200 ticks: ' + JSON.stringify(seen));
  ok(g3.ok && seen[2] === 1, 'saturation default -> 1 tick: ' + JSON.stringify(seen));
  for (const bad of [[seen[0], 200], [seen[1], 10], [seen[2], 600]]) { if (bad[0] !== bad[1]) breaks++; else fails.push('vacuous'); }
}
// #13460 DefaultGameModeCommand: one literal per GameMode (no argument); SummonCommand: World.isValid else invalidPosition
{
  const a = run('/defaultgamemode creative');
  ok(a.ok && M.Commands.defaultGameMode === 1, '/defaultgamemode creative: ' + JSON.stringify(a));
  const b = run('/defaultgamemode bogus');
  ok(!b.ok, '/defaultgamemode bogus must fail');
  const s1 = run('/summon pig 30000000 64 0');
  ok(!s1.ok && /invalidPosition/.test(JSON.stringify(s1)), 'summon x=30000000 invalidPosition: ' + JSON.stringify(s1));
  const s2 = run('/summon pig 0 20000000 0');
  ok(!s2.ok && /invalidPosition/.test(JSON.stringify(s2)), 'summon y=20000000 invalidPosition: ' + JSON.stringify(s2));
  const s3 = run('/summon pig 29999999 64 -30000000');
  ok(!(/invalidPosition/.test(JSON.stringify(s3))), 'edge inside is valid: ' + JSON.stringify(s3));
  for (const bad of [[b.ok, true], [s1.ok, true], [s2.ok, true]]) { if (bad[0] !== bad[1]) breaks++; else fails.push('vacuous'); }
}
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
