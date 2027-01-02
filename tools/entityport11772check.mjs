#!/usr/bin/env node
// entityport11772check.mjs — #11772: src/02r0_entitycache.js (net/minecraft/world/entity) against .decomp, and its reach through ServerWorld.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const rd = f => readFileSync(join(ROOT, '.decomp/net/minecraft/world/entity/', f), 'utf8');
const src = readFileSync(join(ROOT, 'src/02r0_entitycache.js'), 'utf8');
const sw = readFileSync(join(ROOT, 'src/02r_serverworld.js'), 'utf8');
const bld = readFileSync(join(ROOT, 'build.mjs'), 'utf8');
const sts = [...rd('EntityTrackingStatus.java').matchAll(/field_\d+\((\w+), (\w+)\)/g)].map(m => [m[1] === 'true', m[2] === 'true']);
const box = (x0, y0, z0, x1, y1, z1) => ({ minX: x0, minY: y0, minZ: z0, maxX: x1, maxY: y1, maxZ: z1 });
function mk(id, u, b) { return { getId: () => id, getUuid: () => u, getBoundingBox: () => b }; }
function scenario(code, swCode, build) { try { return scenario0(code, swCode, build); } catch (e) { return ['threw: ' + e.message]; } }
function scenario0(code, swCode, build) {
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const NS = {}; new Function('MCL', code)(NS); const EC = NS.EntityCache;
  chk(sts.length === 3, 'java status parse');
  ['HIDDEN', 'TRACKED', 'TICKING'].forEach((n, i) => chk(EC.shouldTrack(n) === sts[i][0] && EC.shouldTick(n) === sts[i][1], 'status ' + n));
  const lv = { ENTITY_TICKING: 3, TICKING: 2, BORDER: 1, INACCESSIBLE: 0 };
  const ft = t => EC.fromLevelType(o => lv[t] >= lv[o]);
  chk(ft('ENTITY_TICKING') === 'TICKING' && ft('TICKING') === 'TRACKED' && ft('BORDER') === 'TRACKED' && ft('INACCESSIBLE') === 'HIDDEN', 'fromLevelType');
  const idx = new EC.EntityIndex(), a = mk(1, 'A', box(0, 0, 0, 1, 1, 1)), b = mk(2, 'B', box(40, 0, 0, 41, 1, 1)), dup = mk(3, 'A', box(0, 0, 0, 1, 1, 1));
  idx.add(a); idx.add(b); idx.add(dup);
  chk(idx.size() === 2 && idx.get(3) === null && idx.warnings.length === 1, 'duplicate uuid refused');
  chk(idx.get(1) === a && idx.getByUuid('B') === b && idx.iterate().length === 2, 'index lookups');
  idx.remove(a); chk(idx.get(1) === null && idx.getByUuid('A') === null && idx.size() === 1, 'index remove');
  idx.add(a);
  const cache = new EC.SectionedEntityCache((x, z) => (x === 0 ? 'TICKING' : 'HIDDEN'));
  const sa = cache.getTrackingSection('0,0,0'), sb = cache.getTrackingSection('2,0,0');
  chk(sa.getStatus() === 'TICKING' && sb.getStatus() === 'HIDDEN', 'section status from posToStatus');
  chk(cache.getTrackingSection('0,0,0') === sa && cache.findTrackingSection('9,9,9') === null && cache.sectionCount() === 2, 'section cache');
  sa.add(a); sb.add(b);
  const seen = []; cache.forEachIntersects(box(-5, -5, -5, 50, 5, 5), e => seen.push(e.getId()));
  chk(seen.join() === '1', 'hidden section skipped, got ' + seen);
  sb.swapStatus('TRACKED'); seen.length = 0; cache.forEachIntersects(box(-5, -5, -5, 50, 5, 5), e => seen.push(e.getId()));
  chk(seen.join() === '1,2', 'tracked section visited in order, got ' + seen);
  seen.length = 0; cache.forEachIntersects(box(1, 0, 0, 2, 1, 1), e => seen.push(e.getId()));
  chk(seen.length === 0, 'touching box is not intersecting');
  seen.length = 0; cache.forEachIntersects(box(0.5, 0.5, 0.5, 2, 2, 2), e => seen.push(e.getId())); chk(seen.join() === '1', 'overlap hit');
  chk(cache.getChunkPositions().size === 2 && cache.getTrackingSections(0, 0).length === 1, 'chunk positions');
  const lk = new EC.SimpleEntityLookup(idx, cache), typed = []; 
  lk.forEachIntersects({ downcast: e => (e.getId() === 2 ? e : null) }, box(-5, -5, -5, 50, 5, 5), e => typed.push(e.getId()));
  chk(typed.join() === '2' && lk.get(2) === b, 'lookup typed query');
  const wide = mk(7, 'W', box(14, 0, 0, 18, 1, 1)); sa.add(wide); seen.length = 0; cache.forEachIntersects(box(17.5, 0, 0, 19, 1, 1), e => seen.push(e.getId())); chk(seen.join() === '7', 'box margin reaches neighbour section, got ' + seen); sa.remove(wide);
  chk(sa.remove(a) && !sa.remove(a) && sa.isEmpty(), 'section remove');
  cache.removeSection('0,0,0'); chk(cache.sectionCount() === 1, 'removeSection');
  let th = 0; try { EC.EntityHandler({}); } catch (e) { th++; } try { EC.EntityLike({}); } catch (e) { th++; } try { EC.EntityChangeListener({}); } catch (e) { th++; }
  chk(th === 3, 'incomplete interfaces refused');
  // wiring: ServerWorld reads the status from here, and the build ships it before 02r
  chk(/NS\.EntityCache\.fromLevelType/.test(swCode) && /NS\.EntityCache\.shouldTrack/.test(swCode), 'ServerWorld does not use EntityCache');
  chk(build.indexOf('02r0_entitycache.js') > 0 && build.indexOf('02r0_entitycache.js') < build.indexOf("'02r_serverworld.js'"), 'build order');
  return f;
}
const bad = scenario(src, sw, bld);
if (bad.length) { console.log('FAIL: ' + bad.join('; ')); process.exit(1); }
const breaks = [
  [s => s.replace("tracked: true, tick: false }, TICKING", "tracked: false, tick: false }, TICKING"), 'status'],
  [s => s.replace("a.maxX > b.minX &&", "a.maxX >= b.minX &&"), 'strict intersect'],
  [s => s.replace("if (this.uuidToEntity.has(u))", "if (false)"), 'dup uuid'],
  [s => s.replace("&& EC.shouldTrack(s.getStatus())", ""), 'tracking filter'],
  [s => s.replace("Math.floor(v) >> 4", "Math.floor(v) >> 5"), 'section coord'],
  [s => s.replace("sec(box.minX - 2)", "sec(box.minX)"), 'margin'],
  [s => s.replace("isAfter('ENTITY_TICKING') ? 'TICKING'", "isAfter('ENTITY_TICKING') ? 'TRACKED'"), 'fromLevelType'],
  [s => s.replace("this.cache.forEachIntersectsTyped(a, b, c)", "this.cache.forEachIntersects(b, c)"), 'typed lookup'],
  [s => s.replace("this.idToEntity.delete(e.getId())", ""), 'remove id'],
  [s => s.replace("'EntityHandler'", "'EntityHandler'").replace("['create', 'destroy', 'startTicking', 'stopTicking', 'startTracking', 'stopTracking']", "[]"), 'handler members'],
];
let caught = 0;
for (const [fn, name] of breaks) { const m = fn(src); if (m === src || !scenario(m, sw, bld).length) { console.log('NOT CAUGHT: ' + name); process.exit(1); } caught++; }
for (const [m, name] of [[sw.replace("NS.EntityCache.fromLevelType", "x.fromLevelType"), 'sw wiring'], [sw.replace("NS.EntityCache.shouldTrack", "y"), 'sw wiring2']]) { if (!scenario(src, m, bld).length) { console.log('NOT CAUGHT: ' + name); process.exit(1); } caught++; }
if (!scenario(src, sw, bld.replace("'02r0_entitycache.js',", '')).length) { console.log('NOT CAUGHT: build'); process.exit(1); } caught++;
console.log('entityport11772check: OK, ' + caught + ' breaks caught');
