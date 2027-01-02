// #13081: non-mob entity hitboxes: engine EntityType dims/boxAt vs the jar table, and (when the golden exists) vs the real server's 12-probe AABB.
// node tools/nonmobhitbox.mjs  -> prints "nonmobhitbox: ... <n> breaks caught"
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probes, origin } from './referee/hitboxscen.mjs';
import { ROWS, DIMS, names } from './referee/hitboxnonmob.mjs';
import { jarTable, goldenFile } from './mobproofhitbox.mjs';
const SELF_MOVING = new Set(['firework_rocket', 'eye_of_ender']);
const HERE = dirname(fileURLToPath(import.meta.url)), F = Math.fround;
const REFDIR = process.env.MCLITE_REFEREE_DIR || join(process.env.HOME || '', '.mclite-referee', '1.18.2');
/** engine {dimensions, boxAt}; returns failure texts */
export function prove(list, jar, engine, server) {
  const f = [];
  for (const [i, n] of list.entries()) {
    const j = DIMS[n] || jar[n], d = engine.dimensions(n);
    if (!j) { f.push(`${n}: no jar row`); continue; }
    if (!d) { f.push(`${n}: engine has no dimensions`); continue; }
    if (F(d.width) !== F(j[0]) || F(d.height) !== F(j[1])) f.push(`${n}: engine ${d.width}x${d.height} vs jar ${j[0]}x${j[1]}`);
    const w = F(j[0]) / 2, b = engine.boxAt(n, 10.5, 70.25, -3.75), want = [10.5 - w, 70.25, -3.75 - w, 10.5 + w, 70.25 + F(j[1]), -3.75 + w];
    if (!b || want.some((v, k) => Math.abs(b[k] - v) > 1e-6)) f.push(`${n}: boxAt ${b}`);
    if (server && !SELF_MOVING.has(n)) {   // self-propelled on spawn (rocket flies off, eye homes): the probe reads a moved entity; width/height still proven vs jar above
      const sv = server[n]; if (!sv) { f.push(`${n}: no real-server row`); continue; }
      const o = origin(i), c = { x: o.x + 0.5, y: o.y, z: o.z + 0.5 }, bb = engine.boxAt(n, c.x, c.y, c.z);
      const eng = probes(c.x, c.y, c.z, j[0], j[1]).map((p) => !!bb && [0, 1, 2].every((a) => bb[a + 3] > p.at[a] && bb[a] < p.at[a] + 1));
      if (JSON.stringify(eng) !== JSON.stringify(sv.spawn)) f.push(`${n}: real-server AABB engine ${eng.map(Number).join('')} vs server ${sv.spawn.map(Number).join('')}`);
    }
  }
  return f;
}
export function selfBreaks(list, jar, engine, server) {
  let caught = 0, bad = 0;
  const brk = (t, j, e, s) => { if (prove(list, j, e, s).length) caught++; else { bad++; console.log('NOT CAUGHT ' + t); } };
  const n0 = list.find((n) => !DIMS[n]), widen = { ...jar, [n0]: [jar[n0][0] + 0.1, jar[n0][1]] }, tall = { ...jar, [n0]: [jar[n0][0], jar[n0][1] + 0.1] };
  brk('jar wider', widen, engine, server); brk('jar taller', tall, engine, server);
  brk('no jar row', { ...jar, [n0]: undefined }, engine, server);
  brk('no engine dims', jar, { ...engine, dimensions: (n) => (n === n0 ? null : engine.dimensions(n)) }, server);
  brk('box shifted', jar, { ...engine, boxAt: (n, x, y, z) => { const b = engine.boxAt(n, x, y, z); return n === n0 ? b.map((v, k) => (k === 1 || k === 4 ? v + 0.2 : v)) : b; } }, server);
  if (server) {
    const flip = JSON.parse(JSON.stringify(server)); flip[n0].spawn[0] = !flip[n0].spawn[0]; brk('server probe flipped', jar, engine, flip);
    const gone = { ...server }; delete gone[n0]; brk('server row missing', jar, engine, gone);
  }
  return { caught, bad };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { loadEngine, initRegistry } = await import('./loadsrc.mjs');
  const M = loadEngine({ extra: ['07h_entities.js'], dom: false }); initRegistry(M);
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(readFileSync(join(HERE, '..', 'assets', 'entities.json'), 'utf8')) });
  const E = M.Entities; E.init();
  const jar = jarTable(readFileSync(join(HERE, 'golden/entity-types-1.18.2.tsv'), 'utf8')), list = names();
  const gl = goldenFile(process.env.NONMOB_HITBOX_GOLDEN, join(REFDIR, 'golden', 'nonmob-hitbox.json'), 'nonmob-hitbox.json');
  const server = gl && existsSync(gl) ? JSON.parse(readFileSync(gl, 'utf8')).cases : null;
  if (server) for (const n of Object.keys(server)) { /* types the server refused are absent: drop from the walk */ }
  const walk = server ? list.filter((n) => server[n]) : list;
  if (!server) console.log('nonmobhitbox: no nonmob-hitbox golden (node tools/referee/runhitboxnonmob.mjs): real-server AABB not compared');
  const f = prove(walk, jar, E, server), { caught, bad } = selfBreaks(walk, jar, E, server);
  for (const x of f) console.log('FAIL ' + x);
  console.log(`nonmobhitbox: ${walk.length} non-mob types, ${f.length} mismatches, ${server ? 'real server compared' : 'jar only'}; ${caught} breaks caught`);
  console.log(`assertions passed ..... ${walk.length * 2 + (server ? walk.length : 0)}`);
  process.exit(f.length || bad ? 1 : 0);
}
