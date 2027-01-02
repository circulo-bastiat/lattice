#!/usr/bin/env node
// mapmarkerwire14174check.mjs — #14174: banner/frame/destination markers wired into the live map store (07pr over 07pm/07pn/07pq), stub world; breaks its own rules.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => readFileSync(join(ROOT, 'src', f), 'utf8');
const PRE = ['07pm_mapcontent.js', '07pn_mapmarkers.js', '07pq_mapblockcolor.js'].map(src).join('\n'), MSRC = src('07pr_mapstate.js');

function scenario(code) {
  const world = { block: 'red_wall_banner' };
  const NS = { sineIdx: () => 0, World: { heightAt: () => 70, getBlock: () => world.block }, States: { name: (b) => 'minecraft:' + b },
    BlockEntities: { ready: true, get: () => ({ customName: '{"text":"Home"}' }) }, Items: { of: () => 7 }, Inventory: { OFFHAND: 1 } };
  vm.runInNewContext(PRE + '\n' + code, { MCL: NS, btoa, atob });
  const MS = NS.MapState, P = { x: 0, z: 0, slot: 0, inventory: { slots: [] } }, stack = { i: 7, n: 1, t: { scale: 0 } }, bad = [];
  const ok = (c, m) => { if (!c) bad.push(m); };
  const names = () => MS.iconList(MS.maps[stack.t.map], stack.t).map((i) => NS.MapMarkers.byId(i.type).name).sort().join();
  ok(MS.useOnBanner(stack, P, 10, 64, 10) === true, 'banner added');
  ok(names() === 'banner_red' && MS.iconList(MS.maps[stack.t.map])[0].text === 'Home', 'red banner icon with its name');
  ok(MS.useOnBanner(stack, P, 10, 64, 10) === true && names() === '', 'second use removes it');
  ok(MS.useOnBanner(stack, P, 5000, 64, 10) === false, 'outside the map fails');
  MS.useOnBanner(stack, P, 10, 64, 10);
  const saved = JSON.parse(JSON.stringify(MS.toJSON())); MS.fromJSON(saved);
  ok(names() === 'banner_red', 'banner survives save/load');
  P.inventory.slots[0] = stack; world.block = 'air';
  MS.tick(P, { chunkEmpty: () => true, hasCeiling: false, bottomY: -64 });
  ok(names() === '', 'broken banner loses its marker on tick');
  const frame = { type: 'item_frame', id: 3, facing: 1, attachmentPos: { x: 4, y: 64, z: 4 }, item: { i: 7, t: stack.t } };
  MS.scanFrames([frame]);
  ok(names() === 'frame', 'framed map shows the frame icon');
  MS.frameRemoved(frame);
  ok(names() === '', 'taking the map out removes it');
  stack.t = Object.assign({}, stack.t, { target: { x: 20, z: 20 }, decorationType: 9 });
  ok(names() === 'monument', 'explorer destination icon');
  return bad;
}
const base = scenario(MSRC);
base.forEach((m) => console.log('  ✗', m));
let breaks = 0, fails = base.length;
for (const [name, a, b] of [
  ['banner never added', 'return !!m && NS.MapMarkers.addBanner(', 'return !!m && !NS.MapMarkers.addBanner('],
  ['name dropped', 'name: e && e.customName != null ?', 'name: false ?'],
  ['icons not saved', 'if (st.ic) o.maps[k].ic', 'if (false) o.maps[k].ic'],
  ['broken banner kept', 'if (st.ic) Object.keys(st.ic.banners)', 'if (false) Object.keys(st.ic.banners)'],
  ['frame not marked', 'if (st) NS.MapMarkers.updateFrame(', 'if (false) NS.MapMarkers.updateFrame('],
  ['frame not removed', 'NS.MapMarkers.removeFrame(MS.icons(st)', 'void (MS.icons(st)'],
  ['destination lost', 'if (d) out.push(d);', '']]) {
  if (!MSRC.includes(a)) { console.log('  ✗ break anchor missing:', name); fails++; continue; }
  let caught; try { caught = scenario(MSRC.replace(a, b)).length > 0; } catch { caught = true; }
  if (caught) breaks++; else { console.log('  ✗ NOT caught:', name); fails++; }
}
console.log(`mapmarkerwire14174check: ${fails ? 'FAIL' : 'ok'}, ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
