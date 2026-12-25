#!/usr/bin/env node
// runpmeleetick.mjs -- #13556 (part of #9188): the REAL-SERVER per-TICK trace of a player's iron-sword blow on a mob. Same growbot as runpmeleediff.mjs.
//   node tools/referee/runpmeleetick.mjs [mob,mob,...]  -> <referee dir>/golden/player-melee-tick.json and tools/referee/lockstep/golden/player-melee-tick.json
// A datapack tick function appends the victim's Health, HurtTime and Motion to storage EVERY server tick (so the trace is tick-exact, not wall-clock polled);
// the bot's Attack packet lands in one of those ticks and the engine trace is aligned on the first tick Health drops (pmeleetickcheck.mjs).
import { mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { connectFakePlayer } from './growbot.mjs';
export const T = 24, DZ = 2, DEFAULT_MOBS = ['zombie', 'cow', 'pig', 'sheep', 'chicken', 'skeleton', 'creeper', 'spider', 'iron_golem', 'villager', 'wolf', 'cat'];   // #13983: the rest of the roster is run in subsets: node tools/referee/runpmeleetick.mjs <list of the other MELEE_ALL mobs> (the golden merges)
const GOLDEN_FILE = join(dirname(fileURLToPath(import.meta.url)), 'lockstep', 'golden', 'player-melee-tick.json');   // #13983: a run for a SUBSET of mobs merges into the golden already there
const DZ_OF = { giant: 4 };   // #13983: a giant's 1.8-block half-width overlaps the bot at 2 blocks, so the entity push (not the blow) moves it before the hit
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FLOOR = -60;
const floats = (key, t) => ((new RegExp(key + ': \\[([^\\]]*)\\]').exec(t) || [0, ''])[1].match(/-?\d+(?:\.\d+)?(?:E-?\d+)?/g) || []).map(parseFloat);
async function main() {
  const mobs = (process.argv[2] || process.env.MCLITE_PMT_MOBS || DEFAULT_MOBS.join(',')).split(',');
  const workDir = process.env.MCLITE_PMT_WORKDIR || join(homedir(), '.mclite-referee-pmtick');
  rmSync(join(workDir, 'world', 'playerdata'), { recursive: true, force: true });
  const dp = join(workDir, 'world', 'datapacks', 'pmtick'), fdir = join(dp, 'data', 'pmtick', 'functions');
  rmSync(dp, { recursive: true, force: true }); mkdirSync(fdir, { recursive: true }); mkdirSync(join(dp, 'data', 'minecraft', 'tags', 'functions'), { recursive: true });
  writeFileSync(join(dp, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 9, description: 'pmtick' } }));
  writeFileSync(join(dp, 'data', 'minecraft', 'tags', 'functions', 'tick.json'), JSON.stringify({ values: ['pmtick:tick'] }));
  const V = '@e[tag=tg,limit=1]';
  writeFileSync(join(fdir, 'tick.mcfunction'), [`execute if score #run mc matches 1 if score #t mc matches ..${T - 1} run function pmtick:log`, 'execute if score #run mc matches 1 run scoreboard players add #t mc 1'].join('\n') + '\n');
  writeFileSync(join(fdir, 'log.mcfunction'), [`data modify storage mclite:pmt hp append from entity ${V} Health`, `data modify storage mclite:pmt ht append from entity ${V} HurtTime`, `data modify storage mclite:pmt mv append from entity ${V} Motion[]`].join('\n') + '\n');
  const server = await startServer({ workDir, port: 25677, rconPort: 26677, xmx: '1024M' });
  const t0 = Date.now(), cases = {}, notes = [];
  let rcon, bot, loop;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await sleep(500); } }
    const C = (c) => rcon.command(c);
    for (const c of ['difficulty normal', 'gamerule doDaylightCycle false', 'time set 18000', 'gamerule doMobSpawning false', 'gamerule doWeatherCycle false', 'weather clear', 'gamerule doMobLoot false',
      'gamerule naturalRegeneration false', 'forceload add -16 -16 16 16', `fill -4 ${FLOOR - 1} -4 4 ${FLOOR + 4} 6 minecraft:air`, `fill -4 ${FLOOR - 1} -4 4 ${FLOOR - 1} 6 minecraft:stone`,
      'scoreboard objectives add mc dummy', 'scoreboard players set #run mc 0', 'scoreboard players set #t mc 0']) await C(c);
    bot = await connectFakePlayer({ port: server.port, name: 'pm0', confirmTeleports: true, captureVelocity: true });
    await sleep(1500);
    await C('gamemode survival pm0'); await C(`tp pm0 0.5 ${FLOOR} 0.5 0 0`);
    loop = setInterval(() => { if (!bot.closed) bot.sendPos(0.5, FLOOR, 0.5, true); }, 50);
    await sleep(3500);
    for (const mob of mobs) {
      const c = cases[mob] = { hp: [], ht: [], mv: [] };
      for (let rep = 0; rep < 2; rep++) {
        await C('scoreboard players set #run mc 0'); await C('kill @e[type=!player]'); await C('clear pm0');
        await C('item replace entity pm0 weapon.mainhand with minecraft:iron_sword'); await sleep(200);
        const n0 = bot.spawnedIds.length;
        await C(`summon minecraft:${mob} 0.5 ${FLOOR} ${0.5 + (DZ_OF[mob] || DZ)} {PersistenceRequired:1b,Silent:1b,NoAI:1b,Tags:["tg"],Attributes:[{Name:"minecraft:generic.max_health",Base:100d}],Health:100f,ArmorItems:[{},{},{},{}],HandItems:[{},{}]}`);
        await sleep(1800);
        const ids = bot.spawnedIds.slice(n0);
        if (!ids.length) { notes.push(`${mob} rep ${rep}: no spawn id seen`); continue; }
        await C('data modify storage mclite:pmt hp set value []'); await C('data modify storage mclite:pmt ht set value []'); await C('data modify storage mclite:pmt mv set value []');
        await C('scoreboard players set #t mc 0'); await C('scoreboard players set #run mc 1');
        bot.attack(ids[0]);
        await sleep(T * 50 + 800);
        const st = await C('data get storage mclite:pmt');
        c.hp.push(floats('hp', st)); c.ht.push(floats('ht', st)); c.mv.push(floats('mv', st));
      }
    }
  } finally {
    if (loop) clearInterval(loop);
    if (bot) { try { bot.close(); } catch (e) { /* gone */ } }
    if (rcon) rcon.close();
    await server.stop();
  }
  for (const m of mobs) { const c = cases[m]; console.log(`  ${m.padEnd(12)} hp ${JSON.stringify((c.hp[0] || []).slice(0, 8))} ht ${JSON.stringify((c.ht[0] || []).slice(0, 14))}`); }
  const prev = existsSync(GOLDEN_FILE) ? JSON.parse(readFileSync(GOLDEN_FILE, 'utf8')) : { cases: {}, notes: [] };
  const golden = { pack: 'player-melee-tick', version: '1.18.2', T, clock: 'growbot survival, iron sword, NoAI 100-HP mob 2 blocks +z; datapack tick function logs Health/HurtTime/Motion every server tick; aligned on the first Health drop',
    generatedAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), cases: { ...prev.cases, ...cases }, notes: [...(prev.notes || []).filter((n) => !mobs.some((m) => n.startsWith(m + ' '))), ...notes] };
  const body = JSON.stringify(golden) + '\n';
  const dir = join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'player-melee-tick.json'), body);
  const repo = join(dirname(fileURLToPath(import.meta.url)), 'lockstep', 'golden'); mkdirSync(repo, { recursive: true }); writeFileSync(join(repo, 'player-melee-tick.json'), body);
  console.log(`referee/runpmeleetick: ${golden.seconds} s`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
