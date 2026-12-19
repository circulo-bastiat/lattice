#!/usr/bin/env node
// runpmeleediff.mjs — #12340: the real-server half of pmeleediffcheck (scenes: pmeleediffscen.mjs). Same growbot as runpmelee.mjs.
//   node tools/referee/runpmeleediff.mjs     (12 scenes x REPS x ~5 s) -> <referee dir>/golden/player-melee-diff.json and tools/referee/lockstep/golden/player-melee-diff.json
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
import { SCEN, REPS, DZ, ZOMBIE_DROPS } from './pmeleediffscen.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FLOOR = -60;
const nbt = (s) => `{PersistenceRequired:1b,Silent:1b,Tags:["tg"],Attributes:[{Name:"minecraft:generic.movement_speed",Base:0d}${s.death ? '' : ',{Name:"minecraft:generic.max_health",Base:100d}'}],Health:${s.death ? 1 : 100}f,ArmorItems:[{},{},{},{}],HandItems:[{},{}]}`;
const num = (re, t) => { const m = re.exec(t); return m ? parseFloat(m[1]) : NaN; };
async function main() {
  const workDir = process.env.MCLITE_PMELEE_WORKDIR || join(homedir(), '.mclite-referee-pmelee');
  rmSync(join(workDir, 'world', 'playerdata'), { recursive: true, force: true });
  const server = await startServer({ workDir, port: 25676, rconPort: 26676, xmx: '1024M' });
  const t0 = Date.now(), cases = {}, notes = [];
  for (const s of SCEN) cases[s.id] = { lost: [], ht: [], lost2: [], dx: [], dz: [], gone: [], drops: [] };
  let rcon, bot, loop;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    for (const c of ['difficulty normal', 'gamerule doDaylightCycle false', 'time set 18000', 'gamerule doMobSpawning false', 'gamerule doWeatherCycle false', 'weather clear',
      'gamerule naturalRegeneration false', 'forceload add -16 -16 16 16', `fill -4 ${FLOOR - 1} -4 4 ${FLOOR + 4} 6 minecraft:air`, `fill -4 ${FLOOR - 1} -4 4 ${FLOOR - 1} 6 minecraft:stone`]) await C(c);
    bot = await connectFakePlayer({ port: server.port, name: 'pm0', confirmTeleports: true, captureVelocity: true });
    await sleep(1500);
    await C('gamemode survival pm0'); await C(`tp pm0 0.5 ${FLOOR} 0.5 0 0`);
    let mode = 'stand';
    loop = setInterval(() => { if (!bot.closed && mode === 'stand') bot.sendPos(0.5, FLOOR, 0.5, true); }, 50);
    await sleep(3500);
    const ent = async (path) => (await C(`data get entity @e[tag=tg,limit=1] ${path}`));
    for (const s of SCEN) for (let rep = 0; rep < REPS; rep++) {
      await C(`difficulty ${s.diff}`); await C('kill @e[type=!player]'); await C('clear pm0'); await C('effect clear pm0');
      if (s.weapon) await C(`item replace entity pm0 weapon.mainhand with minecraft:${s.weapon}`);
      await sleep(200);
      const n0 = bot.spawnedIds.length;
      await C(`summon minecraft:zombie 0.5 ${FLOOR} ${0.5 + DZ} ${nbt(s)}`);
      await sleep(1800);
      const ids = bot.spawnedIds.slice(n0), c = cases[s.id];
      if (!ids.length) { notes.push(`${s.id} rep ${rep}: no spawn id seen`); continue; }
      const b = num(/data:\s*([-0-9.Ee]+)f/, await ent('Health')), p0 = await ent('Pos');
      const px = (t) => (/\[([-0-9.Ee]+)d, ([-0-9.Ee]+)d, ([-0-9.Ee]+)d\]/.exec(t) || []).slice(1).map(parseFloat);
      const [x0, , z0] = px(p0);
      if (s.crit) { mode = 'crit'; bot.sendPos(0.5, FLOOR + 0.3, 0.5, false); bot.sendPos(0.5, FLOOR + 0.2, 0.5, false); }
      bot.attack(ids[0]);
      if (s.crit) { bot.sendPos(0.5, FLOOR, 0.5, true); mode = 'stand'; }
      if (!s.death) {
        await sleep(20);
        c.ht.push(num(/(-?\d+)s?$/m, (await ent('HurtTime')).replace(/.*data:\s*/, '')));
        const h1 = num(/data:\s*([-0-9.Ee]+)f/, await ent('Health'));
        bot.attack(ids[0]);   // a second blow straight away: the damage window (invulnerableTime > 10) lets only an excess through
        await sleep(1500);
        const h2 = num(/data:\s*([-0-9.Ee]+)f/, await ent('Health')), [x1, , z1] = px(await ent('Pos'));
        c.lost.push(Math.round((b - h1) * 1e5) / 1e5); c.lost2.push(Math.round((h1 - h2) * 1e5) / 1e5);
        c.dx.push(Math.round((x1 - x0) * 1e3) / 1e3); c.dz.push(Math.round((z1 - z0) * 1e3) / 1e3);
      } else {
        await sleep(1500);
        c.gone.push(!/Health/.test(await C('data get entity @e[tag=tg,limit=1] Health')) || /No entity/.test(await C('data get entity @e[tag=tg,limit=1] Health')));
        const got = [];
        for (const d of ZOMBIE_DROPS) if (/Test passed/.test(await C(`execute if entity @e[type=item,nbt={Item:{id:"minecraft:${d}"}}]`))) got.push(d);
        const any = /Test passed/.test(await C('execute if entity @e[type=item]'));
        c.drops.push(any && !got.length ? ['OTHER'] : got);
      }
    }
  } finally {
    if (loop) clearInterval(loop);
    if (bot) { try { bot.close(); } catch (e) { /* gone */ } }
    if (rcon) rcon.close();
    await server.stop();
  }
  for (const s of SCEN) { const c = cases[s.id]; console.log(`  ${s.id.padEnd(26)} lost ${c.lost} ht ${c.ht} lost2 ${c.lost2} d ${c.dx},${c.dz} gone ${c.gone} drops ${JSON.stringify(c.drops)}`); }
  const golden = { pack: 'player-melee-diff', version: '1.18.2', REPS, clock: 'growbot survival, AI zombie (speed 0, 100 HP) 2 blocks +z, one Attack then a second at once; HurtTime +20 ms, settled displacement +1.5 s',
    generatedAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), cases, notes };
  const body = JSON.stringify(golden) + '\n';
  const dir = join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'player-melee-diff.json'), body);
  const repo = join(dirname(fileURLToPath(import.meta.url)), 'lockstep', 'golden'); mkdirSync(repo, { recursive: true }); writeFileSync(join(repo, 'player-melee-diff.json'), body);
  console.log(`referee/runpmeleediff: ${golden.seconds} s`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
