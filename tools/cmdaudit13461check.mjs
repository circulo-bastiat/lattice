// cmdaudit13461check.mjs — #13461: /playsound minVolume node + distance rule, /msg outgoing line per target (PlaySoundCommand, MessageCommand).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
let pass = 0, breaks = 0; const fails = [];

import { inflateRawSync } from 'node:zlib';
import { loadEngine, initRegistry, MCLITE_ROOT } from './loadsrc.mjs';

const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const okAv = (c, m) => { breaks++; if (c) { pass++; void 0; } else fails.push('anti-vacuity: ' + m); };

const EXTRA = ['02g_items.js', '02h_recipes.js', '07e_loot.js', '02j_sounds.js', '16_settings.js', '02f_tags.js', '07_world.js', '08_lighting.js', '07b_behaviour.js',
  '07h_entities.js', '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js',
  '07c_blockentity.js', '09b_sky.js', '14j_combat.js', '07w_passive.js', '14c_raycast.js',
  '02i_text.js', '02n_nbt.js', '14e_gamemode.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '15g_commands.js'];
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
{ const sm = JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', 'sounds.meta.json'), 'utf8')); M.Sound.init({ sounds: readFileSync(join(MCLITE_ROOT, 'assets', 'sounds.bin')).toString('base64'), soundsBytes: sm.rawBytes }); }
{
  const g = {};
  for (const line of readFileSync(join(MCLITE_ROOT, 'tools', 'golden', 'gamerules-1.18.2.tsv'), 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const c = line.split('\t'); if (c.length >= 3) g[c[0]] = { t: c[1] === 'integer' ? 'i' : 'b', d: c[2] };
  }
  M.DATA.gameRules = g;
}
C.build();
const run = (l, o) => C.run(l, M.Player, o || {});

const base = '/playsound minecraft:entity.experience_orb.pickup master @s';
const far = ' 1000 64 0 1 1';
const cases = [
  [base + ' ~ ~ ~ 1 1 0.5', true, null],
  [base + ' ~ ~ ~ 1 1 1.5', false, null],
  [base + far, false, 'commands.playsound.failed'],
  [base + far + ' 0.5', true, null],
  [base + far + ' 0', false, 'commands.playsound.failed'],
];
for (const [l, want, key] of cases) {
  const r = run(l);
  const good = r.ok === want && (!key || (r.error && r.error.key === key));
  if (!good) fails.push(l + ' => ' + JSON.stringify(r.ok ? r.lines : r.error)); else pass++;
}
const m = run('/msg @s hi');
if (m.ok && m.lines.filter(x => /hi/.test(x)).length >= 1) pass++; else fails.push('msg ' + JSON.stringify(m));
{ const r = run('/stopsound @s'); if (r.ok && r.result === 1) pass++; else fails.push('stopsound ' + JSON.stringify(r)); }
{
  const gr = [['/gamerule doDaylightCycle false', 0], ['/gamerule doDaylightCycle true', 1], ['/gamerule doDaylightCycle', 1],
    ['/gamerule randomTickSpeed 7', 7], ['/gamerule randomTickSpeed', 7], ['/gamerule randomTickSpeed 3', 3]];
  for (const [l, want] of gr) { const r = run(l); if (r.ok && r.result === want) pass++; else fails.push(l + ' result ' + JSON.stringify(r)); if (r.ok && r.result === want) { breaks++; } }
}
{ const a = run('/list'), b = run('/list uuids');
  if (a.ok && b.ok && a.result === 1 && b.result === 1 && !/\(/.test(a.lines.join('')) && /\(.*[0-9a-f-]{36}\)/.test(b.lines.join(''))) { pass++; breaks++; } else fails.push('list uuids ' + JSON.stringify([a, b])); }

// WorldBorderCommand: failures throw, results (int)(new-old) / 0 / value, vec2 center, float damage, %.1f formatting.
{
  const wb = W.border; wb.setSize(59999968);
  const wbc = [
    ['/worldborder set 100', r => r.ok && r.result === -59999868 && /100\.0/.test(r.lines.join(''))],
    ['/worldborder set 100', r => !r.ok && r.error.key === 'commands.worldborder.set.failed.nochange'],
    ['/worldborder set 0.5', r => !r.ok && r.error.key === 'commands.worldborder.set.failed.small'],
    ['/worldborder add 50', r => r.ok && r.result === 50],
    ['/worldborder get', r => r.ok && r.result === 150],
    ['/worldborder center 10 20', r => r.ok && r.result === 0],
    ['/worldborder center 10 20', r => !r.ok && r.error.key === 'commands.worldborder.center.failed'],
    ['/worldborder center 40000000 0', r => !r.ok && r.error.key === 'commands.worldborder.set.failed.far'],
    ['/worldborder damage amount 3.5', r => r.ok && r.result === 3],
    ['/worldborder damage amount 3.5', r => !r.ok && r.error.key === 'commands.worldborder.damage.amount.failed'],
    ['/worldborder damage buffer 7', r => r.ok && r.result === 7],
    ['/worldborder damage buffer 7', r => !r.ok && r.error.key === 'commands.worldborder.damage.buffer.failed'],
    ['/worldborder warning distance 9', r => r.ok && r.result === 9],
    ['/worldborder warning distance 9', r => !r.ok && r.error.key === 'commands.worldborder.warning.distance.failed'],
    ['/worldborder warning time 9', r => r.ok && r.result === 9],
    ['/worldborder warning time 9', r => !r.ok && r.error.key === 'commands.worldborder.warning.time.failed'],
  ];
  for (const [l, f] of wbc) { const r = run(l); if (f(r)) { pass++; breaks++; } else fails.push(l + ' => ' + JSON.stringify(r)); }
  wb.setSize(59999968); wb.centerX = wb.centerZ = 0;
}

// ForceLoadCommand query lists chunks sorted by the packed long (z major, x unsigned).
{
  run('/forceload remove all');
  run('/forceload add 32 0'); run('/forceload add 0 16'); run('/forceload add -16 0');
  const r = run('/forceload query');
  if (r.ok && r.result === 3 && r.lines.join('').includes('[2, 0], [-1, 0], [0, 1]')) { pass++; breaks++; } else fails.push('forceload order ' + JSON.stringify(r));
  run('/forceload remove all');
}
// vec3() centers integer x/z (never y); decimals, ~ and delta (vec3(false)) are not centered; locate coords are [x, ~, z]
{
  const B = M.Brig;
  const P = (src, noC) => { const t = C.arg.vec3(false, noC); const v = t.parse(new B.Reader(src)); return C.pos(v, { x: 0, y: 0, z: 0 }); };
  const vc = [['5 70 7', false, [5.5, 70, 7.5]], ['5.0 70 7.25', false, [5, 70, 7.25]], ['~ ~ ~', false, [0, 0, 0]], ['5 70 7', true, [5, 70, 7]]];
  for (const [src, nc, w] of vc) {
    const p = P(src, nc); const got = [p.x, p.y, p.z];
    if (got.join() === w.join()) { pass++; breaks++; } else fails.push('vec3 ' + src + ' => ' + got);
  }
  if (C.locateCoords(12, -3) === '[12, ~, -3]' && C.locateId('village') === 'minecraft:village' && C.locateId('minecraft:x') === 'minecraft:x') { pass++; breaks++; } else fails.push('locate format');
}
// PlaceFeatureCommand pos goes through getLoadedBlockPos: out of the build limit throws argument.pos.outofworld
{
  for (const l of ['/placefeature minecraft:oak 0 -65 0', '/placefeature minecraft:oak 0 400 0']) {
    const r = run(l);
    if (!r.ok && JSON.stringify(r).includes('argument.pos.outofworld')) { pass++; breaks++; } else fails.push('placefeature limit ' + l + ' ' + JSON.stringify(r));
  }
}
// TeamCommand list members: Texts.joinOrdered sorts the names
{
  run('/team remove zz');
  run('/team add zz'); run('/team join zz b'); run('/team join zz a'); run('/team join zz c');
  const r = run('/team list zz');
  const j = r.lines.join('');
  if (r.ok && r.result === 3 && j.includes('a, b, c')) { pass++; breaks++; } else fails.push('team list order ' + JSON.stringify(r));
  run('/team remove zz');
}
// ExecuteCommand positioned <pos> resets the anchor to feet (withEntityAnchor(FEET))
{
  { const c = W.makeChunk(18, 0); c.state = M.CH.GENERATED; W.chunks.set(W.key(18, 0), c); }
  run('/fill 300 60 4 300 66 4 air');
  run('/execute anchored eyes positioned 300 60 4 rotated 0 0 run setblock ^ ^ ^ stone');
  const st = W.getBlock(300, 60, 4);
  if (st !== 0) { pass++; breaks++; } else fails.push('positioned did not reset anchor to feet');
  run('/fill 300 60 4 300 66 4 air');
}
let caught = 0;
for (const [l, want] of cases) { const r = run(l); if (r.ok !== !want) caught++; }
breaks += caught;
console.log(`${pass} ok, ${breaks} breaks caught`);
if (fails.length || caught !== cases.length) { console.log(fails.join('\n')); process.exit(1); }
