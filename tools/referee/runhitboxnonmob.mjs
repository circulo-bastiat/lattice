#!/usr/bin/env node
// runhitboxnonmob.mjs — #13081: real 1.18.2 server hitbox probes for the non-mob entities. node tools/referee/runhitboxnonmob.mjs
// Golden (GENERATED, never committed -- D-6): <referee dir>/golden/nonmob-hitbox.json { cases: { type: { spawn: [bool x12] } } }
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { origin, probes, fmt } from './hitboxscen.mjs';
import { ROWS, DIMS, names } from './hitboxnonmob.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
async function main() {
  const jar = {}; for (const l of readFileSync(join(HERE, '..', 'golden/entity-types-1.18.2.tsv'), 'utf8').split('\n')) { const c = l.split('\t'); if (l && l[0] !== '#') jar[c[0]] = [+c[1], +c[2]]; }
  const list = names(), cases = {}, notes = [], server = await startServer({});
  let rcon;
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await new Promise((r) => setTimeout(r, 500)); } }
    const maxX = origin(list.length).x + 16;
    await rcon.command(`forceload add 0 96 ${maxX} 112`);
    await new Promise((r) => setTimeout(r, 1500));
    await rcon.command(`kill @e[type=!player,x=0,y=-64,z=96,dx=${maxX},dy=60,dz=16]`);
    for (let i = 0; i < list.length; i++) {
      const n = list[i], o = origin(i), c = { x: o.x + 0.5, y: o.y, z: o.z + 0.5 }, j = DIMS[n] || jar[n];
      const r = await rcon.command(`summon minecraft:${n} ${fmt(c.x)} ${fmt(c.y)} ${fmt(c.z)} {NoGravity:1b,Silent:1b,Motion:[0.0,0.0,0.0],Tags:["mrn${i}"]${ROWS[n]}}`);
      if (/Unknown|Invalid|Incorrect|Could not|expected|error/i.test(r)) { notes.push(`${n}: ${r.trim().slice(0, 100)}`); continue; }
      const res = [];
      for (const p of probes(c.x, c.y, c.z, j[0], j[1])) {
        const q = await rcon.command(`execute if entity @e[tag=mrn${i},limit=1,x=${fmt(p.at[0])},y=${fmt(p.at[1])},z=${fmt(p.at[2])},dx=0,dy=0,dz=0]`);
        res.push(/Test passed/i.test(q));
      }
      cases[n] = { spawn: res };
      await rcon.command(`kill @e[tag=mrn${i}]`);
    }
  } finally { if (rcon) rcon.close(); await server.stop(); }
  const dir = join(refereeWorkDir(), 'golden'); mkdirSync(dir, { recursive: true });
  const out = join(dir, 'nonmob-hitbox.json');
  writeFileSync(out, JSON.stringify({ pack: 'nonmob-hitbox', version: '1.18.2', generatedAt: new Date().toISOString(), cases, notes }) + '\n');
  console.log(`referee/runhitboxnonmob: ${Object.keys(cases).length} types -> ${out}`);
  for (const n of notes) console.log('  - ' + n);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
