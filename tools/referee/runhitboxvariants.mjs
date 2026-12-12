#!/usr/bin/env node
// runhitboxvariants.mjs — #13549 SIZE/STATE-dependent boxes on the real server: slime/magma_cube Size, phantom Size, pufferfish PuffState, armor_stand Small.
// Each state is summoned NoAI/NoGravity and the box probed at spawn and after tp, with the same 12 probes as runhitbox.mjs, built for the box in `box` ([w,h], the decomp formula).
// A probe is true iff the server's mob box intersects that cube, so the verdicts pin the real width/height. Shulker (non-cube box) and marker armor stands (no box) are not probed here.
// Golden (GENERATED, never committed -- D-6): <referee dir>/golden/mob-hitbox-variants.json  { cases: { "slime_size_4": { mob, nbt, box:[w,h], spawn:[bool x12], moved:[bool x12] } } }
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { origin, MOVE, probes, fmt } from './hitboxscen.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
const F = Math.fround;
const jar = (m) => { for (const l of readFileSync(join(HERE, '..', 'golden/entity-types-1.18.2.tsv'), 'utf8').split('\n')) { const c = l.split('\t'); if (c[0] === m) return [+c[1], +c[2]]; } throw new Error('no jar row ' + m); };
const sc = (d, f) => [F(d[0] * F(f)), F(d[1] * F(f))];
/** the states proven on the server: [case, mob, nbt, [w,h] from the decomp formula]. Shared with mobproofhitboxvariants.mjs. */
export function cases() {
  const out = [];
  for (const [m, ns] of [['slime', [0, 1, 3, 7]], ['magma_cube', [0, 2]]]) for (const n of ns) out.push([`${m}_size_${n + 1}`, m, `Size:${n}`, sc(jar(m), 0.255 * (n + 1))]);
  for (const s of [0, 3, 9]) { const d = jar('phantom'); out.push([`phantom_size_${s}`, 'phantom', `Size:${s}`, sc(d, F(F(d[0] + F(0.2 * s)) / d[0]))]); }
  for (const [s, k] of [[0, 0.5], [1, 0.7], [2, 1.0]]) out.push([`pufferfish_puff_${s}`, 'pufferfish', `PuffState:${s}`, sc(jar('pufferfish'), k)]);
  out.push(['armor_stand_small', 'armor_stand', 'Small:1b', sc(jar('armor_stand'), 0.5)], ['armor_stand_big', 'armor_stand', 'Small:0b', jar('armor_stand')]);
  return out;
}
async function main() {
  const server = await startServer({}); let rcon; const out = {}, notes = [], list = cases();
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await new Promise((r) => setTimeout(r, 500)); } }
    const maxX = origin(list.length).x + 16;
    await rcon.command(`forceload add 0 96 ${maxX} 112`); await new Promise((r) => setTimeout(r, 1500));
    await rcon.command(`kill @e[type=!player,x=0,y=-64,z=96,dx=${maxX},dy=60,dz=16]`);
    const run = async (i, c, box) => { const res = []; for (const p of probes(c.x, c.y, c.z, box[0], box[1])) { const r = await rcon.command(`execute if entity @e[tag=mrv${i},limit=1,x=${fmt(p.at[0])},y=${fmt(p.at[1])},z=${fmt(p.at[2])},dx=0,dy=0,dz=0]`); res.push(/Test passed/i.test(r)); } return res; };
    for (let i = 0; i < list.length; i++) {
      const [key, mob, nbt, box] = list[i], o = origin(i), c = { x: o.x + 0.5, y: o.y, z: o.z + 0.5 };
      const r = await rcon.command(`summon minecraft:${mob} ${fmt(c.x)} ${fmt(c.y)} ${fmt(c.z)} {NoAI:1b,NoGravity:1b,Silent:1b,PersistenceRequired:1b,Tags:["mrv${i}"],${nbt}}`);
      if (/Unknown|Invalid|Incorrect|Could not|expected|error/i.test(r)) { notes.push(`${key}: ${r.trim().slice(0, 100)}`); continue; }
      await new Promise((r2) => setTimeout(r2, 100));
      const spawn = await run(i, c, box), mv = { x: c.x + MOVE.x, y: c.y + MOVE.y, z: c.z + MOVE.z };
      await rcon.command(`tp @e[tag=mrv${i},limit=1] ${fmt(mv.x)} ${fmt(mv.y)} ${fmt(mv.z)}`); await new Promise((r2) => setTimeout(r2, 150));
      out[key] = { mob, nbt, box, spawn, moved: await run(i, mv, box) };
      await rcon.command(`kill @e[tag=mrv${i}]`);
    }
  } finally { if (rcon) rcon.close(); await server.stop(); }
  const dir = process.env.MOBHITBOX_OUT || join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true });
  const f = join(dir, 'mob-hitbox-variants.json');
  writeFileSync(f, JSON.stringify({ pack: 'mob-hitbox-variants', version: '1.18.2', generatedAt: new Date().toISOString(), cases: out, notes }) + '\n');
  console.log(`referee/runhitboxvariants: ${Object.keys(out).length}/${list.length} states -> ${f}`); for (const n of notes) console.log('  - ' + n);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
