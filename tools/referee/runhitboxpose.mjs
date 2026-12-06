#!/usr/bin/env node
// runhitboxpose.mjs — #12326 POSE boxes on the real server: a VILLAGER asleep in a bed (EntityPose.SLEEPING, LivingEntity.SLEEPING_DIMENSIONS 0.2x0.2),
// brought about the vanilla way (night + a bed + the HOME memory; no NoAI so the brain runs). Reads Pos and probes the box at 0.2x0.2 and at the standing 0.6x1.95.
// Golden (GENERATED, never committed -- D-6): <referee dir>/golden/mob-hitbox-pose.json  { cases: { villager_sleep: { pos, sleepBox: [bool x12], standBox: [bool x12] } } }
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { probes, fmt } from './hitboxscen.mjs';
const BED = { x: 8, y: -60, z: 104 };   // foot cell; the head (HOME) is z+1
async function main() {
  const server = await startServer({}); let rcon; const cases = {}, notes = [];
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await new Promise((r) => setTimeout(r, 500)); } }
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    await rcon.command('forceload add 0 96 40 112'); await sleep(1500);
    await rcon.command('gamerule doDaylightCycle false'); await rcon.command('time set 18000');
    await rcon.command('fill 4 -61 100 12 -55 110 air'); await rcon.command('fill 4 -61 100 12 -61 110 stone');
    await rcon.command(`setblock ${BED.x} ${BED.y} ${BED.z} minecraft:red_bed[facing=south,part=foot]`);
    await rcon.command(`setblock ${BED.x} ${BED.y} ${BED.z + 1} minecraft:red_bed[facing=south,part=head]`);
    await rcon.command(`summon minecraft:villager ${BED.x + 0.5} ${BED.y} ${BED.z + 2.5} {Tags:["mrp"],PersistenceRequired:1b,Brain:{memories:{"minecraft:home":{value:{pos:[I;${BED.x},${BED.y},${BED.z + 1}],dimension:"minecraft:overworld"}}}}}`);
    let pos = null;
    for (let i = 0; i < 20 && !pos; i++) {   // asleep once LAST_SLEPT is remembered
      await sleep(1000);
      const mem = await rcon.command('data get entity @e[tag=mrp,limit=1] Brain.memories');
      if (/last_slept/.test(mem)) { const p = await rcon.command('data get entity @e[tag=mrp,limit=1] Pos'); const m = p.match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); if (m) pos = { x: +m[1], y: +m[2], z: +m[3] }; }
    }
    if (!pos) { notes.push('villager_sleep: never slept'); }
    else {
      const run = async (w, h) => { const res = []; for (const p of probes(pos.x, pos.y, pos.z, w, h)) { const r = await rcon.command(`execute if entity @e[tag=mrp,limit=1,x=${fmt(p.at[0])},y=${fmt(p.at[1])},z=${fmt(p.at[2])},dx=0,dy=0,dz=0]`); res.push(/Test passed/i.test(r)); } return res; };
      cases.villager_sleep = { pos, sleepBox: await run(0.2, 0.2), standBox: await run(Math.fround(0.6), Math.fround(1.95)) };
    }
    // #12380: GOAT LONG_JUMPING (GoatEntity.LONG_JUMPING_DIMENSIONS 0.63x0.91). Brain-driven, so the goat is not NoAI: its brain picks a long jump on open stone,
    // the pose is seen atomically (`at @s` + a cube 0.38 east of the centre: inside the 0.9 standing box, outside the 0.63 one), then the 12 probes are taken relative to the goat.
    try {
      await rcon.command('forceload add 16 140 40 164'); await sleep(1500); await rcon.command('fill 16 -61 140 40 -55 164 air'); await rcon.command('fill 16 -61 140 40 -61 164 stone');
      await rcon.command('gamerule doMobSpawning false');
      await rcon.command('fill 29 -64 150 31 -62 154 air'); await rcon.command('fill 29 -61 150 31 -61 154 air');   // an unreachable island 3 blocks east: LongJumpTask only takes targets the goat cannot walk to
      await rcon.command('fill 16 -61 140 28 -61 164 air'); await rcon.command('fill 26 -61 151 28 -61 153 stone'); await rcon.command('fill 32 -61 151 34 -61 153 stone');
      await rcon.command('summon minecraft:goat 28.5 -60 152.5 {Tags:["mrg"],PersistenceRequired:1b}');
      const lj = 'execute as @e[tag=mrg,limit=1] at @s positioned ~0.38 ~ ~ if entity @e[tag=mrg,limit=1,dx=0,dy=0,dz=0]';
      const ok = (r) => /Test passed/i.test(r);
      let got = null;
      for (const t0 = Date.now(); Date.now() - t0 < 180000 && !got;) {
        if (!ok(await rcon.command('execute if entity @e[tag=mrg]'))) { notes.push('goat_long_jump: goat gone'); break; }
        if (ok(await rcon.command(lj))) continue;   // standing box intersects: not the long-jump pose
        const rel = async (w, h) => { const res = []; for (const p of probes(0, 0, 0, w, h)) res.push(ok(await rcon.command(`execute as @e[tag=mrg,limit=1] at @s positioned ~${fmt(p.at[0])} ~${fmt(p.at[1])} ~${fmt(p.at[2])} if entity @e[tag=mrg,limit=1,dx=0,dy=0,dz=0]`))); return res; };
        const jump = await rel(Math.fround(0.63), Math.fround(0.91));
        if (!ok(await rcon.command(lj))) got = { jumpBox: jump, standBox: await rel(Math.fround(0.9), Math.fround(1.3)) };
      }
      if (got) cases.goat_long_jump = got; else notes.push('goat_long_jump: no long-jump pose seen');
    } catch (e) { notes.push('goat_long_jump: ' + e.message); }
  } finally { if (rcon) rcon.close(); await server.stop(); }
  const dir = process.env.MOBHITBOX_OUT || join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true });
  const out = join(dir, 'mob-hitbox-pose.json');
  writeFileSync(out, JSON.stringify({ pack: 'mob-hitbox-pose', version: '1.18.2', generatedAt: new Date().toISOString(), cases, notes }) + '\n');
  console.log(`referee/runhitboxpose: ${Object.keys(cases).length} poses -> ${out}`); for (const n of notes) console.log('  - ' + n);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
