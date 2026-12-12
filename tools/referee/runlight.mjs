#!/usr/bin/env node
// runlight.mjs — the referee's LIGHT runner (#13585): block + sky light after scripted builds, then after removals.
//   node tools/referee/runlight.mjs      # the real server
// Golden (GENERATED, never committed -- D-6): <referee dir>/golden/light.json  { scenes: { id: { phases: [ {"x,dy,z": level} ] } } }
// (phase 0 = built, then one per ops list in lightscen.mjs). One bounded wait (2 s, > the light engine's tick) after each ops batch.
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, refereeWorkDir, lockReferee, resolveBusyPort } from './server.mjs';
import { connectRcon } from './rcon.mjs';
import { SCENES, GY, origin, serverSetup, opCmd } from './lightscen.mjs';

// LIGHT_ONLY=id,id re-measures just those scenes and merges them into the existing golden
const ONLY = process.env.LIGHT_ONLY ? new Set(process.env.LIGHT_ONLY.split(',')) : null;
const sel = (sc) => !ONLY || ONLY.has(sc.id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  await lockReferee();
  const sopts = await resolveBusyPort({ port: 25633, rconPort: 25634 });   // a busy port moves the run to its own workDir: the datapack must follow
  const dp = join(sopts.workDir || refereeWorkDir(), 'world', 'datapacks', 'mcliteref');
  rmSync(dp, { recursive: true, force: true });
  const pdir = join(dp, 'data', 'mcliteref', 'predicates');
  mkdirSync(pdir, { recursive: true });
  writeFileSync(join(dp, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 9, description: 'mclite referee light' } }));
  for (let n = 0; n <= 15; n++) writeFileSync(join(pdir, `l${n}.json`), JSON.stringify({ condition: 'minecraft:location_check', predicate: { light: { light: { min: n } } } }));
  const server = await startServer(sopts);
  let rcon; const t0 = Date.now(), notes = [], out = {};
  const run = async (c) => { const r = await rcon.command(c); if (/Unknown|Invalid|Incorrect|Could not|expected|error|Too many|not loaded/i.test(r)) notes.push(`${c}: ${r.trim().slice(0, 120)}`); return r; };
  // predicate l<n> = light >= n: a binary search, 4 commands a probe (1 for a dark cell)
  const ge = async (x, y, z, n) => /passed/i.test(await rcon.command(`execute positioned ${x + 0.5} ${y + 0.5} ${z + 0.5} if predicate mcliteref:l${n}`));
  const lightAt = async (x, y, z) => {
    if (!(await ge(x, y, z, 1))) return 0;
    let lo = 1, hi = 15;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (await ge(x, y, z, mid)) lo = mid; else hi = mid - 1; }
    return lo;
  };
  const measure = async (sc, i) => { const o = origin(i), r = {}; for (const [x, dy, z] of sc.probes) r[`${x},${dy},${z}`] = await lightAt(o.x + x, GY + dy, o.z + z); return r; };
  try {
    for (let a = 1; ; a++) { try { rcon = await connectRcon({ port: server.rconPort, password: server.rconPassword }); break; } catch (e) { if (a >= 15) throw e; await sleep(500); } }
    if (!/mcliteref/.test(await rcon.command('datapack list'))) throw new Error('datapack not loaded');
    for (const c of serverSetup()) await run(c);
    SCENES.forEach((sc) => { out[sc.id] = { phases: [] }; });
    for (let i = 0; i < SCENES.length; i++) if (sel(SCENES[i])) for (const op of SCENES[i].setup) await run(opCmd(origin(i), op));
    await sleep(3000);
    for (let i = 0; i < SCENES.length; i++) if (sel(SCENES[i])) out[SCENES[i].id].phases.push(await measure(SCENES[i], i));
    const nph = Math.max(...SCENES.map((s) => s.phases.length));
    for (let p = 0; p < nph; p++) {
      for (let i = 0; i < SCENES.length; i++) if (sel(SCENES[i])) for (const op of SCENES[i].phases[p] || []) await run(opCmd(origin(i), op));
      await sleep(3000);
      for (let i = 0; i < SCENES.length; i++) if (sel(SCENES[i]) && SCENES[i].phases[p]) out[SCENES[i].id].phases.push(await measure(SCENES[i], i));
    }
  } finally { if (rcon) rcon.close(); await server.stop(); }
  if (ONLY) { const gf = join(refereeWorkDir(), 'golden', 'light.json'); if (existsSync(gf)) { const old = JSON.parse(readFileSync(gf, 'utf8')); for (const k of Object.keys(out)) if (!sel({ id: k })) out[k] = old.scenes[k]; } }
  const golden = { pack: 'light', version: '1.18.2', generatedAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), scenes: out, notes };
  const dir = join(refereeWorkDir(), 'golden');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'light.json'), JSON.stringify(golden) + '\n');
  console.log(`referee/runlight: ${SCENES.length} scenes in ${golden.seconds} s -> ${join(dir, 'light.json')}`);
  for (const n of notes) console.log('  - ' + n);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
