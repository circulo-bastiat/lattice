#!/usr/bin/env node
// gatewayexitcheck12932.mjs -- #12932: EndGatewayBlockEntity.findBestPortalExitPos = findExitPortalPos(exit+(0,2,0), 5, false).up():
// the teleport lands on the COLUMN that holds the best block (not the exit's own x/z), bedrock is skipped, no block -> exit.y+3.
import { loadEngine, initRegistry } from './loadsrc.mjs';
const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '07b_behaviour.js', '07c_blockentity.js'], dom: false });
initRegistry(M);
const BE = M.BlockEntities; BE.init(); BE.ready = true;
let pass = 0; const fails = [];
function run(mutate) {
  const f = [];
  const chk = (c, m) => { if (!c) f.push(m); };
  const G = BE.gateway;
  const blocks = new Map();
  G.isFull = (x, y, z) => blocks.has(x + ',' + y + ',' + z);
  G.isBedrock = (x, y, z) => blocks.get(x + ',' + y + ',' + z) === 'bedrock';
  const put = (x, y, z, n) => blocks.set(x + ',' + y + ',' + z, n || 'stone');
  const go = () => {
    const e = BE.create(10, 70, 10, 'end_gateway');
    e.exitPortal = { x: 100, y: 60, z: 100 }; e.exactTeleport = false;
    const ent = { x: 0, y: 0, z: 0 };
    G.teleport = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; };
    BE.gatewayTeleport(e, ent); BE.remove(10, 70, 10); return ent;
  };
  put(103, 50, 98);                       // lone block 3 east, 2 north
  let t = go();
  chk(t.x === 103.5 && t.y === 51 && t.z === 98.5, 'lands on the block\'s own column, +1: ' + JSON.stringify(t));
  put(95, 60, 100, 'bedrock');            // higher but bedrock: ignored
  t = go();
  chk(t.y === 51 && t.x === 103.5, 'bedrock is skipped: ' + JSON.stringify(t));
  put(97, 55, 101); put(98, 55, 102);     // two columns at the same y: the first found stays (strict >)
  t = go();
  chk(t.y === 56 && t.x === 97.5 && t.z === 101.5, 'first column wins a tie: ' + JSON.stringify(t));
  blocks.clear();
  t = go();
  chk(t.x === 100.5 && t.y === 63 && t.z === 100.5, 'nothing found -> exit.y+2, up() = +3: ' + JSON.stringify(t));
  if (mutate) mutate(chk);
  return f;
}
const base = run(); base.forEach(m => fails.push(m)); pass += base.length ? 0 : 4;
// anti-vacuity: break the data in four ways; each must be caught
let breaks = 0;
const cases = {
  'centre column': (G) => { const o = BE.gatewayTeleport; return [o, (e, ent) => { const r = o(e, ent); ent.x = e.exitPortal.x + 0.5; ent.z = e.exitPortal.z + 0.5; return r; }]; },
};
for (const [name, mk] of Object.entries(cases)) {
  const o = BE.gatewayTeleport;
  const r = mk();
  if (r[1]) BE.gatewayTeleport = r[1];
  const f = run(); BE.gatewayTeleport = o;
  if (f.length) breaks++; else fails.push('anti-vacuity: ' + name + ' not caught');
}
{ // bedrock allowed: patch after run() sets isBedrock -> wrap isFull instead
  const o = BE.tickGateway; const f0 = BE.gateway;
  const saved = BE.gatewayTeleport;
  BE.gatewayTeleport = function (e, ent) { const g = BE.gateway; const ib = g.isBedrock; g.isBedrock = () => false; const r = saved(e, ent); g.isBedrock = ib; return r; };
  const f = run(); BE.gatewayTeleport = saved;
  if (f.some(m => /bedrock/.test(m))) breaks++; else fails.push('anti-vacuity: bedrock allowed not caught');
}
{ // wrong fallback y
  const saved = BE.gatewayTeleport;
  BE.gatewayTeleport = function (e, ent) { const r = saved(e, ent); if (ent.y === e.exitPortal.y + 3) ent.y = e.exitPortal.y + 1; return r; };
  const f = run(); BE.gatewayTeleport = saved;
  if (f.some(m => /nothing found/.test(m))) breaks++; else fails.push('anti-vacuity: fallback y not caught');
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `gatewayexitcheck12932: ${pass} passed, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
