// lockstep/maplane.mjs -- #14279 (part of #13616): the ENGINE side of the map lane. The server side runs the same scenario on the real
// 1.18.2 server and reads the result back with `data get` / world/data/map_N.dat; a trace row here has the SAME shape as the NBT it is
// compared with (data.colors bytes, data.banners[] {Pos,Color,Name}, data.frames[] {Pos,Rotation,EntityId}, data.locked, data.scale,
// xCenter/zCenter), so the pilot compare is a plain deep-equal per part:
//   pixels   salt -> (scale 0-4, centre) -> colors[16384] of MapState after FilledMapItem.fillExplorationMap
//   banner   salt -> addBanner / toggle / rename sequence -> banners[] + icon list
//   frame    salt -> item-frame marker add / replace / remove -> frames[] + icon list
//   locked   salt -> lock + copy (MapState.copy is always locked; zoomOut of a locked map is refused by the item)
//   explorer salt -> cartographer map tag for woodland_mansion / monument: decoration type, tint, rot, scale 2, centre
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const SRC = { content: 'src/07pm_mapcontent.js', markers: 'src/07pn_mapmarkers.js', trade: 'src/07p_trade.js' };
export const loadMap = (over = {}) => {
  const NS = { sineIdx: (i) => Math.fround(Math.sin(i * Math.PI * 2 / 65536)) };
  for (const k of ['content', 'markers']) vm.runInNewContext(over[k] ?? readFileSync(join(ROOT, SRC[k]), 'utf8'), { MCL: NS, Math });
  return NS;
};
export const stream = (salt) => { let s = (salt * 2654435761 + 12345) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
export const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);
// a synthetic salt-dependent ocean/land world (the pixel lane compares fill logic; biome sampling is the worldgen referee's job)
const catFor = (salt) => (x, z) => { const h = Math.imul((x >> 3) * 73856093 ^ (z >> 3) * 19349663 ^ salt * 83492791, 2654435761) >>> 0; const v = h % 7; return v < 3 ? 'ocean' : v === 3 ? 'river' : v === 4 ? 'swamp' : 'plains'; };

export function enginePixels(salt, NS = loadMap()) {
  const r = stream(salt), scale = salt % 5, c = NS.MapContent.center(Math.floor(r() * 4000 - 2000), Math.floor(r() * 4000 - 2000), scale);
  const colors = NS.MapContent.fillExploration(scale, c.x, c.z, catFor(salt));
  return { scale, xCenter: c.x, zCenter: c.z, len: colors.length, sha: sha(Buffer.from(colors)), nonzero: colors.reduce((n, b) => n + (b ? 1 : 0), 0) };
}
const COLORS = (MM) => MM.DYES;
export function engineBanner(salt, NS = loadMap()) {
  const MM = NS.MapMarkers, r = stream(salt), scale = salt % 5, st = MM.newIconState(scale, 0, 0, false), span = 63 << scale;
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const bx = Math.floor((r() * 2 - 1) * span), bz = Math.floor((r() * 2 - 1) * span), color = COLORS(MM)[Math.floor(r() * 16)], name = r() < 0.5 ? null : 'B' + i;
    const m = { pos: { x: bx, y: 64, z: bz }, color, name };
    const ok = MM.addBanner(st, m, bx, bz); rows.push({ ok, ...(ok && r() < 0.3 ? { again: MM.addBanner(st, m, bx, bz) } : null) });
  }
  return { rows, banners: Object.keys(st.banners).sort().map((k) => MM.bannerNbt(st.banners[k])), icons: Object.keys(st.icons).sort().map((k) => [k, st.icons[k]]), count: st.count };
}
export function engineFrame(salt, NS = loadMap()) {
  const MM = NS.MapMarkers, r = stream(salt), st = MM.newIconState(salt % 5, 0, 0, false), span = 60 << (salt % 5);
  const fr = (id) => ({ pos: { x: Math.floor((r() * 2 - 1) * span), y: 70, z: Math.floor((r() * 2 - 1) * span) }, facing: Math.floor(r() * 4), id });
  const a = fr(100 + salt), b = fr(200 + salt);
  MM.updateFrame(st, a); MM.updateFrame(st, b); MM.updateFrame(st, { ...a, id: a.id + 1 });   // second call at a's pos with a new entity id replaces it
  MM.removeFrame(st, b.pos, b.id);
  return { frames: Object.keys(st.frames).sort().map((k) => MM.frameNbt(st.frames[k])), icons: Object.keys(st.icons).sort().map((k) => [k, st.icons[k]]), count: st.count };
}
export function engineLocked(salt, NS = loadMap()) {
  const MM = NS.MapMarkers, r = stream(salt), st = MM.stateOf(Math.floor(r() * 4000 - 2000), Math.floor(r() * 4000 - 2000), salt % 5);
  st.colors = new Uint8Array(16384).map(() => Math.floor(r() * 256));
  const cp = MM.lockedCopy(st), z = MM.zoomOut(st, 1);
  cp.colors[0] ^= 1;
  return { scale: cp.scale, xCenter: cp.cx, zCenter: cp.cz, locked: cp.locked, srcLocked: st.locked, srcSha: sha(Buffer.from(st.colors)), copySha: sha(Buffer.from(cp.colors)), zoom: [z.scale, z.cx, z.cz, z.locked, z.colors ? 1 : 0] };
}
export function engineExplorer(salt, NS = loadMap()) {
  const MM = NS.MapMarkers, kind = salt % 2 ? 'monument' : 'mansion', id = MM.typeId(kind), t = MM.byId(id), r = stream(salt);
  const c = NS.MapContent.center(Math.floor(r() * 8000 - 4000), Math.floor(r() * 8000 - 4000), 2), tx = c.x + Math.floor(r() * 400 - 200), tz = c.z + Math.floor(r() * 400 - 200);   // the structure lies inside its own scale-2 map
  const st = MM.newIconState(2, c.x, c.z, true); MM.addIcon(st, id, 'target', tx, tz, 180, null);
  return { kind, type: id, tint: t.hasTint ? t.tint : null, scale: 2, xCenter: c.x, zCenter: c.z, unlimitedTracking: true, locked: true, icon: st.icons.target };
}

// ---- server scenario shared with referee/runmap.mjs (#14279): which loot-table map a salt asks for, and where the loot spawns ----
export const KINDS = { mansion: { dest: 'minecraft:on_woodland_explorer_maps', decoration: 'mansion' }, monument: { dest: 'minecraft:on_ocean_explorer_maps', decoration: 'monument' } };
export const mapKind = (salt) => ({ kind: salt % 2 ? 'monument' : 'mansion', scale: salt % 5 });
// the referee world is seed 14279 (default generator): its nearest mansion is at [4352,3168] and a monument at [-96,832] (`locate`), so a salt's origin lies within ~1000 blocks of its target
export const NEAR = { mansion: [4352, 3168], monument: [-96, 832] };
export const saltPos = (salt) => { const r = stream(salt + 7777), [cx, cz] = NEAR[mapKind(salt).kind]; return { x: Math.floor(cx + r() * 1600 - 800), z: Math.floor(cz + r() * 1600 - 800) }; };
