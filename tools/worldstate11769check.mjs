#!/usr/bin/env node
// worldstate11769check.mjs — #11769: src/02q_worldstate.js (net/minecraft/world ports).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const util = readFileSync(ROOT + 'src/01_util.js', 'utf8'); // NS.Util.clamp (#12958)
const nbt = readFileSync(ROOT + 'src/02n_nbt.js', 'utf8');
const src = readFileSync(ROOT + 'src/02q_worldstate.js', 'utf8');
function load(code) { const M = {}; new Function('MCL', 'NS', util + '\n' + nbt + '\n' + code + '\n')(M, M); return M; }
function scenario(M) {
  const W = M.WorldState, N = M.Nbt, f = [], chk = (c, m) => { if (!c) f.push(m); };
  const mem = () => { const m = new Map(); return { m, has: (k) => m.has(k), read: (k) => m.get(k), write: (k, v) => m.set(k, v) }; };
  // persistent states round trip through a manager
  const st = mem(), mgr = new W.PersistentStateManager(st);
  const ids = mgr.getOrCreate(W.IdCountsState.fromNbt, () => new W.IdCountsState(), 'idcounts');
  chk(ids.getNextMapId() === 0 && ids.getNextMapId() === 1 && ids.isDirty(), 'map ids start at 0');
  const fc = mgr.getOrCreate(W.ForcedChunkState.fromNbt, () => new W.ForcedChunkState(), 'chunks');
  fc.getChunks().add(W.ChunkPos.toLong(-3, 7)); fc.markDirty();
  const cu = mgr.getOrCreate(W.ChunkUpdateState.fromNbt, () => new W.ChunkUpdateState(), 'features');
  cu.add(5n); cu.add(6n); cu.markResolved(5n); cu.markDirty();
  mgr.save();
  chk(!ids.isDirty() && st.m.has('idcounts') && st.m.has('chunks'), 'save clears dirty and writes');
  const mgr2 = new W.PersistentStateManager(st);
  const ids2 = mgr2.get(W.IdCountsState.fromNbt, 'idcounts');
  chk(ids2 && ids2.getNextMapId() === 2, 'idcounts reload continues at 2');
  chk(mgr2.get(W.ForcedChunkState.fromNbt, 'chunks').getChunks().has(W.ChunkPos.toLong(-3, 7)), 'forced chunk reload');
  const cu2 = mgr2.get(W.ChunkUpdateState.fromNbt, 'features');
  chk(cu2.contains(5n) && !cu2.isRemaining(5n) && cu2.isRemaining(6n), 'chunk update state');
  chk(mgr2.get(W.IdCountsState.fromNbt, 'nope') === null, 'missing state is null');
  const clean = new W.IdCountsState(); const st2 = mem(); clean.save(st2, 'x'); chk(st2.m.size === 0, 'clean state is not written');
  // chunk long packing
  const l = W.ChunkPos.toLong(-1, 2); chk(W.ChunkPos.x(l) === -1 && W.ChunkPos.z(l) === 2, 'chunkpos pack');
  const s = W.ChunkSectionPos.asLong(-5, -4, 9); chk(W.ChunkSectionPos.unpackX(s) === -5 && W.ChunkSectionPos.unpackY(s) === -4 && W.ChunkSectionPos.unpackZ(s) === 9, 'section pack');
  chk(W.ChunkSectionPos.unpackY(W.ChunkSectionPos.offset(s, 1, 1, -1)) === -3 && W.ChunkSectionPos.unpackX(W.ChunkSectionPos.offset(s, 1, 1, -1)) === -4 && W.ChunkSectionPos.unpackZ(W.ChunkSectionPos.offset(s, 1, 1, -1)) === 8, 'section offset');
  // simulation distance: a ticket of level 31 spreads +1 per chunk to level 33
  const sim = new W.SimulationDistanceLevelPropagator(), c0 = W.ChunkPos.toLong(0, 0);
  const tk = W.ChunkTicket('player', 31, 0);
  sim.add(c0, tk); sim.updateLevels();
  chk(sim.getLevel(c0) === 31 && sim.getLevel(W.ChunkPos.toLong(1, 1)) === 32 && sim.getLevel(W.ChunkPos.toLong(2, -2)) === 33 && sim.getLevel(W.ChunkPos.toLong(3, 0)) === 33, 'ticket spread (square distance)');
  chk(sim.getTickingTicket(c0) === 'player/31' && sim.getTickingTicket(1n) === 'no_ticket', 'ticking ticket');
  const tk2 = W.ChunkTicket('x', 33, 1); sim.add(W.ChunkPos.toLong(1, 0), tk2); sim.updateLevels();
  chk(sim.getLevel(W.ChunkPos.toLong(1, 0)) === 32, 'weaker ticket keeps lower level');
  sim.remove(c0, tk); sim.updateLevels();
  chk(sim.getLevel(c0) === 33 && sim.getLevel(W.ChunkPos.toLong(1, 0)) === 33 && sim.getLevel(W.ChunkPos.toLong(1, 1)) === 33, 'removal raises levels ' + sim.getLevel(c0) + sim.getLevel(W.ChunkPos.toLong(1, 0)));
  sim.add(c0, W.ChunkTicket('player', 31, 0)); sim.updateLevels(); sim.updatePlayerTickets(30); sim.updateLevels();
  chk(sim.getLevel(c0) === 30, 'player tickets retargeted');
  // section propagator
  const sec = new W.SectionDistanceLevelPropagator(8);
  sec.getInitialLevel = (id) => id === W.ChunkSectionPos.asLong(0, 0, 0) ? 0 : 7;
  const lv = new Map(); sec.getLevel = (id) => lv.has(id) ? lv.get(id) : 7; sec.setLevel = (id, v) => lv.set(id, v);
  sec.update(W.ChunkSectionPos.asLong(0, 0, 0), 0, true); sec.applyPendingUpdates(100000);
  chk(sec.getLevel(W.ChunkSectionPos.asLong(1, 1, 1)) === 1 && sec.getLevel(W.ChunkSectionPos.asLong(0, 0, 3)) === 3 && !sec.hasPendingUpdates(), 'section spread');
  sec.getInitialLevel = () => 7; sec.update(W.ChunkSectionPos.asLong(0, 0, 0), 7, false); sec.applyPendingUpdates(100000);
  chk(sec.getLevel(W.ChunkSectionPos.asLong(0, 0, 0)) === 7 && sec.getLevel(W.ChunkSectionPos.asLong(0, 0, 2)) === 7, 'section removal');
  let th = false; try { new W.SectionDistanceLevelPropagator(254); } catch (e) { th = true; } chk(th, 'level count limit');
  // constants
  chk(W.YLevels.OVERWORLD_MIN_Y === -64 && W.YLevels.NETHER_LOGICAL_HEIGHT === 128 && W.YLevels.END_LOGICAL_HEIGHT === 256, 'ylevels');
  // mob spawner entry
  const e0 = W.MobSpawnerEntry(); chk(N.get(e0.getNbt(), 'id').value === 'minecraft:pig', 'default pig');
  const ec = N.compound(); N.put(ec, 'id', N.string('zombie')); chk(N.get(W.MobSpawnerEntry(ec).getNbt(), 'id').value === 'minecraft:zombie', 'id normalised');
  const eb = N.compound(); N.put(eb, 'id', N.string('Bad Id!')); chk(N.get(W.MobSpawnerEntry(eb).getNbt(), 'id').value === 'minecraft:pig', 'bad id falls back to pig');
  // #13430: Identifier.tryParse("") is valid -> "minecraft:" (missing id / empty path), not the pig fallback
  chk(N.get(W.MobSpawnerEntry(N.compound()).getNbt(), 'id').value === 'minecraft:', 'missing id -> minecraft:');
  const ee = N.compound(); N.put(ee, 'id', N.string('foo:')); chk(N.get(W.MobSpawnerEntry(ee).getNbt(), 'id').value === 'foo:', 'empty path kept');
  chk(W.MobSpawnerEntry.validateRange([0, 15]) && !W.MobSpawnerEntry.validateRange([0, 16]), 'spawn rule range');
  // timers
  const calls = []; const server = { getFunction: (n) => n === 'a:f' ? 'F' : null, execute: (x) => calls.push(x), getTag: (n) => ['T1', 'T2'] };
  const ser = W.TimerCallbackSerializer.INSTANCE;
  const c1 = ser.deserialize(ser.serialize(W.FunctionTimerCallback('a:f'))), c2 = ser.deserialize(ser.serialize(W.FunctionTagTimerCallback('a:t')));
  c1.call(server); W.FunctionTimerCallback('a:none').call(server); c2.call(server);
  chk(calls.join() === 'F,T1,T2', 'callbacks ' + calls.join());
  chk(N.get(ser.serialize(c2), 'Type').value === 'minecraft:function_tag', 'type tag');
  const bad = N.compound(); N.put(bad, 'Type', N.string('minecraft:nope')); chk(ser.deserialize(bad) === null, 'unknown callback type');
  const svi = W.SaveVersionInfo.fromDynamic(N.compound()); chk(svi.getVersionId() === 2975 && svi.isStable() && svi.getVersionName() === '1.18.2', 'svi default');
  const vc = N.compound(); N.put(vc, 'Name', N.string('21w')); N.put(vc, 'Snapshot', N.byte ? N.byte(1) : N.int(1)); const dc = N.compound(); N.put(dc, 'Version', vc);
  chk(W.SaveVersionInfo.fromDynamic(dc).isStable() === false && W.SaveVersionInfo.fromDynamic(dc).getVersionName() === '21w', 'svi snapshot');
  const locks = new Set(); const L1 = W.SessionLock(locks, 'w'); let thr = false; try { W.SessionLock(locks, 'w'); } catch (e) { thr = e.name === 'LevelStorageException'; }
  chk(thr && L1.isValid(), 'second lock refused'); L1.close(); chk(!L1.isValid() && W.SessionLock(locks, 'w').isValid(), 'lock released');
  chk(typeof W.WorldBorderListener().onSizeChange === 'function', 'border listener');
  const props = { getSpawnX: () => 5, getSpawnY: () => 6, getSpawnZ: () => 7, getTime: () => 9, getTimeOfDay: () => 10, isThundering: () => false, isRaining: () => true, getRainTime: () => 1, getThunderTime: () => 2, setTime() { throw new Error('wrote'); } };
  const sp = { isHardcore: () => true, getGameMode: () => 1, areCommandsAllowed: () => true, getDifficulty: () => 3, isDifficultyLocked: () => false };
  const up = W.UnmodifiableLevelProperties(sp, props); up.setTime(5);
  chk(up.getSpawnY() === 6 && up.isRaining() && up.isHardcore() && up.getDifficulty() === 3, 'unmodifiable reads');
  const mk = (n, t) => W.LevelSummary({ name: n, fileName: n, lastPlayed: t }, W.SaveVersionInfo(19133, t, '1.18.2', 'anvil', 2975, false), false, false);
  chk(mk('a', 1).compareTo(mk('b', 2)) > 0 && mk('a', 2).compareTo(mk('b', 1)) < 0 && mk('a', 1).compareTo(mk('b', 1)) < 0, 'summary order');
  chk(!mk('a', 1).isDifferentVersion() && W.LevelSummary({ name: 'x', fileName: 'x', lastPlayed: 1 }, W.SaveVersionInfo(1, 1, 'n', 'anvil', 3000, false)).isFutureLevel(), 'summary version');
  const bed = { id: 'home', ticketCount: 1 }; let ups = 0; const ps = W.PointOfInterestSet(() => ups++); const P = { x: 33, y: 5, z: -1 };
  chk(ps.add(P, bed) && !ps.add(P, bed) && ps.size() === 1 && ups === 1, 'poi add');
  chk(ps.add({ x: 41, y: 5, z: -1 }, bed) && ps.size() === 2 && ps.remove({ x: 41, y: 5, z: -1 }), 'poi distinct x bit3');
  const other = { id: 'x', ticketCount: 1 }; const u0 = ups; chk(ps.add(P, other) && ps.getType(P) === other && ps.add(P, bed) && ps.getType(P) === bed && ups === u0 + 2, 'poi mismatch replaces (vanilla Util.error only logs)');
  const u1 = ups; ps.releaseTicket(P); chk(ups === u1 + 1, 'releaseTicket always notifies');
  chk(!W.LevelSummary({ name: 'x', fileName: 'x', lastPlayed: 1 }, W.SaveVersionInfo(1, 1, 'n', 'anvil', 2000, false)).isDifferentVersion(), 'older save on stable game is not different');
  chk(W.LevelSummary({ name: 'x', fileName: 'x', lastPlayed: 1 }, W.SaveVersionInfo(1, 1, 'n', 'anvil', 3000, false)).isDifferentVersion(), 'future save is different');
  chk(ps.reserveTicket(P) && ps.getFreeTickets(P) === 0 && !ps.reserveTicket(P) && ps.releaseTicket(P) && !ps.releaseTicket(P), 'poi tickets');
  chk(ps.get((t) => t === bed).length === 1 && ps.exists(P) && ps.remove(P) && !ps.remove(P) && ps.getFreeTickets(P) === 0, 'poi remove');
  const wp = W.WorldProperties({ time: 5 }); wp.setSpawn({ x: 3.9, y: -2, z: 7 }, 90); wp.setRaining(1); wp.setTimeOfDay(77);
  chk(wp.getTime() === 5 && wp.getSpawnX() === 3 && wp.getSpawnY() === -2 && wp.getSpawnZ() === 7 && wp.getSpawnAngle() === 90 && wp.isRaining() === true && wp.getTimeOfDay() === 77, 'worldprops');
  let ld = 0; const sl = W.StructureLocator((st, x, z) => { ld++; return st === 'v' ? 2 : 0; });
  chk(sl.getStructurePresence('v', 1, 2, false) === 2 && sl.getStructurePresence('v', 1, 2, false) === 2 && ld === 1, 'locator cache');
  sl.cache(5, 5, { v: 1 }); chk(sl.getStructurePresence('v', 5, 5, true) === 2 && ld === 2, 'locator skipExisting');
  sl.clearCache(1, 2); sl.getStructurePresence('v', 1, 2, false); chk(ld === 3 && sl.size() === 2, 'locator clear');
  const ls = W.LevelStorage(); ls.addLevel('a', { name: 'A', lastPlayed: 5 }); ls.addLevel('b', { name: 'B', lastPlayed: 9 });
  const lst = ls.getLevelList(); chk(lst.length === 2 && lst[0].getName() === 'B' && !lst[0].isLocked(), 'storage list order');
  const ses = ls.createSession('b'); chk(ls.getLevelList()[0].isLocked(), 'storage locked');
  let thr2 = false; try { ls.deleteLevel('b'); } catch (e) { thr2 = true; } chk(thr2 && ls.levelExists('b'), 'storage delete locked');
  ses.close(); chk(ls.deleteLevel('b') && !ls.levelExists('b'), 'storage delete');
  const seen = []; const wu = W.WorldUpdater([1, 2, 3, 4], (r) => seen.push(r)); wu.step(); wu.step();
  chk(wu.getProgress() === 0.5 && !wu.isDone() && seen.join() === '1,2', 'updater progress'); wu.cancel(); chk(!wu.step() && wu.isDone() && seen.length === 2, 'updater cancel');
  return f;
}
const base = scenario(load(src));
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const cuts = [
  (s) => s.replace("[a-z0-9_./-]*$/.test(s)", "[a-z0-9_./-]+$/.test(s)"),
  (s) => s.replace("lvl + 1; };\n  CPD.prototype.updateChunkLevel", "lvl + 2; };\n  CPD.prototype.updateChunkLevel"),
  (s) => s.replace("var v = (this.idCounts.has('map') ? this.idCounts.get('map') : -1) + 1", "var v = (this.idCounts.has('map') ? this.idCounts.get('map') : 0) + 1"),
  (s) => s.replace("if (!this.isDirty()) return;", ""),
  (s) => s.replace("this.setDirty(false);\n  };", "};"),
  (s) => s.replace("this.all.add(l); this.remaining.add(l);", "this.all.add(l);"),
  (s) => s.replace("this.remaining.delete(l);", ""),
  (s) => s.replace("if (v > 33) this.levels.delete(l)", "if (v > 31) this.levels.delete(l)"),
  (s) => s.replace("return v === undefined ? 33 : v; };", "return v === undefined ? 34 : v; };"),
  (s) => s.replace("if (tk.level < old) this.updateChunkLevel", "if (false) this.updateChunkLevel"),
  (s) => s.replace("this.updateChunkLevel(l, topLevel(t), false);", ""),
  (s) => s.replace("x.type === 'player'", "x.type === 'nope'"),
  (s) => s.replace("if (levelCount >= 254)", "if (levelCount >= 999)"),
  (s) => s.replace("var n = CP.toLong(x + dx, z + dz); if (n !== l) this.propagateLevel4", "var n = CP.toLong(x + dx, z + dz); if (n === l) this.propagateLevel4"),
  (s) => s.replace("if (best === 0) return best; }\n    }\n    return best;\n  };\n  SDL.prototype.getProp", "}\n    }\n    return best + 1;\n  };\n  SDL.prototype.getProp"),
  (s) => s.replace("SP.unpackY(l) + dy", "SP.unpackY(l) - dy"),
  (s) => s.replace("BigInt.asIntN(20, l)", "BigInt.asUintN(20, l)"),
  (s) => s.replace("'minecraft:' + cb.kind", "'' + cb.kind"),
  (s) => s.replace("if (f) server.execute(f);", "server.execute(f);"),
  (s) => s.replace("server.getTag(name).forEach(function (f) { server.execute(f); });", "server.getTag(name).slice(0, 1).forEach(function (f) { server.execute(f); });"),
  (s) => s.replace("if (!ctor) return null;", ""),
  (s) => s.replace("'minecraft:pig';\n    if (!id", "'minecraft:cow';\n    if (!id"),
  (s) => s.replace("r[0] >= 0 && r[1] <= 15", "r[0] >= 0 && r[1] <= 16"),
  (s) => s.replace("NETHER_LOGICAL_HEIGHT: 128", "NETHER_LOGICAL_HEIGHT: 256"),
  (s) => s.replace("if (this.store.has(name)) return", "if (false) return"),
  (s) => s.replace("has ? g(v, 'Id', 2975) : 2975", "has ? g(v, 'Id', 0) : 0"),
  (s) => s.replace("if (locks.has(dir)) throw", "if (false) throw"),
  (s) => s.replace("if (open) { open = false; locks.delete(dir); }", "open = false;"),
  (s) => s.replace("isStable: function () { return !snapshot; }", "isStable: function () { return !!snapshot; }"),
  (s) => s.replace("['setSpawnX', 'setSpawnY', 'setSpawnZ', 'setTime',", "['setSpawnX', 'setSpawnY', 'setSpawnZ',"),
  (s) => s.replace("o.getSpawnY = function () { return props.getSpawnY(); }", "o.getSpawnY = function () { return 0; }"),
  (s) => s.replace("a < b ? 1 : a > b ? -1", "a < b ? -1 : a > b ? 1"),
  (s) => s.replace("version.getVersionId() > 2975", "version.getVersionId() > 9999"),
  (s) => s.replace("if (old.type === type) return false;", "if (old.type === type) return true;"),
  (s) => s.replace("p.freeTickets <= 0) return false; p.freeTickets--", "p.freeTickets < 0) return false; p.freeTickets--"),
  (s) => s.replace("var ok = p.freeTickets < p.type.ticketCount; if (ok) p.freeTickets++;", "var ok = true; p.freeTickets++;"),
  (s) => s.replace("if (!byPos.delete(key(pos))) return false; listen();", "byPos.delete(key(pos)); listen();"),
  (s) => s.replace("(p.x & 15) << 8", "(p.x & 7) << 8"),
  (s) => s.replace("d.spawnZ = pos.z | 0; d.spawnAngle = angle;", "d.spawnZ = pos.z | 0;"),
  (s) => s.replace("setRaining: function (v) { d.raining = !!v; }", "setRaining: function (v) { d.raining = false; }"),
  (s) => s.replace("if (!skipExisting || v !== W.StructurePresence.field_36240) return v;", "return v;"),
  (s) => s.replace("var r = load(st, x, z); m.set(key, r); return r;", "return load(st, x, z);"),
  (s) => s.replace("q.endsWith(suf)", "false"),
  (s) => s.replace("if (locks.has(dir)) throw W.LevelStorageException('Failed", "if (false) throw W.LevelStorageException('Failed"),
  (s) => s.replace("return a.compareTo(b); }", "return b.compareTo(a); }"),
  (s) => s.replace("locks.has(dir))); });\n        return r.sort", "false)); });\n        return r.sort"),
  (s) => s.replace("if (cancelled || i >= regions.length) return false;", "if (i >= regions.length) return false;"),
  (s) => s.replace("return regions.length ? i / regions.length : 1;", "return regions.length ? i / 2 : 1;"),
  (s) => s.replace("/* vanilla Util.error only logs, then replaces */", "throw new Error('mismatch');"),
  (s) => s.replace("var ok = p.freeTickets < p.type.ticketCount; if (ok) p.freeTickets++; listen(); return ok;", "var ok = p.freeTickets < p.type.ticketCount; if (ok) { p.freeTickets++; listen(); } return ok;"),
  (s) => s.replace("return version.getVersionId() > 2975; /*", "return version.getVersionId() !== 2975; /*"),
];
let caught = 0;
cuts.forEach((cut, i) => {
  const mut = cut(src);
  if (mut === src) { console.log('FAIL cut ' + i + ' did not change the source'); process.exit(1); }
  let bad; try { bad = scenario(load(mut)).length > 0; } catch (e) { bad = true; }
  if (bad) caught++; else { console.log('FAIL cut ' + i + ' not caught'); process.exit(1); }
});
console.log("PASS worldstate11769check — " + caught + " breaks caught");
