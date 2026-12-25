#!/usr/bin/env node
// gatewaysetup14655check.mjs -- #14655: a gateway with no ExitPortal (the dragon's death spawns it) builds its far exit
// (EndGatewayBlockEntity.setupExitPortalLocation + createPortal) in a REAL generated End world and leads back.
import { loadEngine, initRegistry } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
const SRC = readFileSync(new URL('../src/07c_blockentity.js', import.meta.url), 'utf8');

function verdict(patch) {
  const M = loadEngine({ extra: ['02g_items.js', '02f_tags.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js'], dom: false,
    patch: (f, t) => (f === '07c_blockentity.js' && patch ? patch(t) : t) });
  initRegistry(M);
  const W = M.World, BE = M.BlockEntities, G = BE.gateway, bad = [];
  W.init(12345); M.Gen.init(12345, {}); W.setDimension('the_end');
  BE.init(); M.Behave.init && M.Behave.init();
  const load = (k) => {
    const [cx, cz] = W.unforceKey(k);
    M.Dim.cur = 'the_end';
    W.getOrCreate(cx, cz); W.installChunk(cx, cz, M.Gen.genColumn(cx, cz));
  };
  const pump = () => { for (const k of [...W.portalTickets]) { const [cx, cz] = W.unforceKey(k); if (!W.loadedAt(cx * 16, cz * 16)) load(k); } };
  for (let cx = 5; cx <= 6; cx++) for (let cz = -1; cz <= 0; cz++) load(W.forceKey(cx, cz));
  // the dragon's death: a gateway placed by setBlock, no ExitPortal
  const gx = 96, gz = 0, st = (n) => M.States.stateOf(n);
  W.setBlock(gx, 75, gz, st('end_gateway'), true);
  const e = BE.get(gx, 75, gz);
  if (!e || e.exitPortal) return ['spawned gateway has no block entity / already has an exit'];
  const p = { type: 'player', x: gx + 0.5, y: 75, z: gz + 0.5, vx: 0, vy: 0, vz: 0 };
  M.Player = p;
  let ticks = 0;
  for (; ticks < 200 && p.x === gx + 0.5; ticks++) { BE.tickGateway(e); pump(); }
  const x = e.exitPortal;
  if (!x) return ['no ExitPortal after ' + ticks + ' ticks'];
  const d = Math.hypot(x.x, x.z);
  if (!(d > 700 && d < 1400)) bad.push('exit ~1024 out, got ' + Math.round(d));
  if (Math.hypot(p.x - x.x, p.z - x.z) > 9) bad.push('player not at the far exit: ' + [p.x, p.y, p.z] + ' exit ' + [x.x, x.y, x.z]);
  const under = W.getBlock(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z));
  if (!under || !G.isFull(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z))) bad.push('player must stand on a solid block');
  const r = BE.get(x.x, x.y, x.z);
  if (W.getBlock(x.x, x.y, x.z) !== st('end_gateway') || W.getBlock(x.x, x.y + 2, x.z) !== st('bedrock') || W.getBlock(x.x + 1, x.y + 1, x.z) !== st('bedrock')) bad.push('return gateway structure');
  if (!r || !r.exitPortal || r.exitPortal.x !== gx || r.exitPortal.y !== 75 || r.exitPortal.z !== gz || r.exactTeleport) bad.push('return gateway ExitPortal: ' + JSON.stringify(r && r.exitPortal));
  if (e.teleportCooldown !== 40 || e.pending) bad.push('cooldown / pending after teleport: ' + e.teleportCooldown);
  if (W.portalTickets.size) bad.push('tickets left behind: ' + W.portalTickets.size);
  // up(10): the gateway column's highest full cube was 10 below it
  if (!G.isFull(x.x, x.y - 10, x.z) || G.isFull(x.x, x.y - 9, x.z)) bad.push('return gateway 10 above the highest block of its column: ' + x.y);
  // no end stone found -> END_ISLAND at y 75 (EndIslandFeature), gateway 10 above it
  const find = G.findPortalPosition; G.findPortalPosition = () => null;
  const e2 = BE.create(0, 75, 96, 'end_gateway');
  for (let t = 0; t < 200 && !e2.exitPortal; t++) { G.setupExit(e2); pump(); }
  G.findPortalPosition = find; G.release(e2);
  const q = e2.exitPortal;
  if (!q) bad.push('island path: no exit');
  else {
    if (q.y < 85) bad.push('island path: exit at ' + q.y);
    if (W.getBlock(q.x, q.y - 10, q.z) !== st('end_stone')) bad.push('island path: no end stone 10 below the gateway: ' + [q.x, q.y, q.z]);
  }
  if (!r) return bad;
  // and back
  p.x = x.x + 0.5; p.y = x.y; p.z = x.z + 0.5; p.netherPortalCooldown = 0;
  for (let t = 0; t < 50; t++) { BE.tickGateway(r); pump(); if (Math.abs(p.x - gx) < 9) break; }
  if (Math.hypot(p.x - gx - 0.5, p.z - gz - 0.5) > 9) bad.push('return gateway does not lead back: ' + [p.x, p.y, p.z]);
  // a pearl takes its owner through and is discarded
  const owner = { x: 0, y: 0, z: 0 }, pearl = { type: 'ender_pearl', shooter: owner, x: 0, y: 0, z: 0 };
  e.teleportCooldown = 0; BE.gatewayTeleport(e, pearl);
  if (!pearl.removed || Math.hypot(owner.x - x.x, owner.z - x.z) > 9) bad.push('pearl owner not teleported');
  return bad;
}

const base = verdict(null);
if (base.length) { console.log('gatewaysetup14655check FAIL\n  ' + base.join('\n  ')); process.exit(1); }
const BREAKS = [
  ['no setup', 'var waiting = !e.exitPortal && W', 'var waiting = false && !e.exitPortal && W'],
  ['short walk', 'vx = ux * 1024, vz = uz * 1024', 'vx = ux * 300, vz = uz * 300'],
  ['no island', 'if (!found) G.spawnIsland(at);', ''],
  ['no lift', 'y: q.y + 10', 'y: q.y'],
  ['no return exit', 'r.exitPortal = { x: back.x, y: back.y, z: back.z };', ''],
  ['tickets kept', 'if (e.tickets) for', 'if (false) for'],
  ['pearl itself goes', "ent.type === 'ender_pearl' && ent.shooter", 'false'],
];
let caught = 0;
for (const [n, a, b] of BREAKS) {
  if (!SRC.includes(a)) { console.log('break did not match: ' + n); process.exit(1); }
  let r; try { r = verdict((t) => t.replace(a, b)); } catch (err) { r = ['throws']; }
  if (r.length) caught++; else { console.log('BREAK NOT CAUGHT: ' + n); process.exitCode = 1; }
}
console.log(caught + ' breaks caught (gatewaysetup14655check)');
