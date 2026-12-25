#!/usr/bin/env node
// mapworldenv14174check.mjs — #14174: MC.worldEnv adapts World/States/Reg to MC.updateColors' env; stub engine, breaks its own rules.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const A = readFileSync(join(ROOT, 'src/07pm_mapcontent.js'), 'utf8'), B = readFileSync(join(ROOT, 'src/07pq_mapblockcolor.js'), 'utf8');
const load = (b) => { const NS = { sineIdx: () => 0 }; vm.runInNewContext(A + '\n' + b, { MCL: NS }); return NS.MapContent; };
// states: 0 air, 1 grass_block, 2 water, 3 oak_log axis=x, 4 white_bed head, 5 oak_planks waterlogged-ish (fluid 1)
const names = ['air', 'grass_block', 'water', 'oak_log', 'white_bed', 'oak_planks'];
const R = { names, PROP: { axis: 0, part: 1 }, valueNames: ['x', 'head'] };
const SR = { count: 6, block: [0, 1, 2, 3, 4, 5], fluidKind: [0, 0, 1, 0, 0, 1], propValue: (st, pid) => (st === 3 && pid === 0 ? 0 : st === 4 && pid === 1 ? 1 : -1) };
const W = { heightAt: (x, z) => (x < 0 ? -65 : 63), getBlock: (x, y, z) => (y <= 63 ? 1 : 0) };
let fails = 0, asserts = 0, breaks = 0;
const ok = (c, m) => { asserts++; if (!c) { fails++; console.log('  ✗', m); } };
const run = (MC, SRx = SR) => {
  const e = MC.worldEnv(W, SRx, R, false);
  return [e.chunkEmpty(-5, 0), e.chunkEmpty(5, 5), e.topFree(5, 5), e.colorAt(5, 63, 5), e.colorAt(5, 64, 5), e.fluidAt(0, 0, 0)];
};
const MC = load(B), r = run(MC);
ok(r[0] === true && r[1] === false, 'chunkEmpty from heightAt');
ok(r[2] === 64, 'topFree = first free y above surface');
ok(r[3] === 1 && r[4] === 0, 'colorAt grass=1, air=0');
const e = MC.worldEnv(W, SR, R, false);
const W2 = Object.assign({}, W); 
ok(MC.worldEnv({ heightAt: W.heightAt, getBlock: () => 3 }, SR, R, false).colorAt(1, 1, 1) === 34, 'log axis=x maps bark colour (34)');
ok(MC.worldEnv({ heightAt: W.heightAt, getBlock: () => 4 }, SR, R, false).colorAt(1, 1, 1) === 3, 'bed head maps WHITE_GRAY (3)');
ok(MC.worldEnv({ heightAt: W.heightAt, getBlock: () => 2 }, SR, R, false).colorAt(1, 1, 1) === 12, 'water maps WATER (12)');
ok(MC.worldEnv({ heightAt: W.heightAt, getBlock: () => 5 }, SR, R, false).visibleFluidColor(1, 1, 1) === 12, 'waterlogged -> visible fluid 12');
// full pipe: updateColors on the flat grass world paints grass pixels
const map = { scale: 0, centerX: 0, centerZ: 0, colors: new Uint8Array(16384) }, tr = { n: 0 };
const Wp = { heightAt: () => 63, getBlock: (x, y) => (y <= 63 ? 1 : 0) };
for (let i = 0; i < 16; i++) MC.updateColors(MC.worldEnv(Wp, SR, R, false), map, tr, 0, 0);
ok(map.colors[64 + 64 * 128] >> 2 === 1, 'updateColors paints grass id 1 at the centre');
// breaks
const tryBreak = (name, fn) => { try { const bad = fn(); if (!bad) { console.log('  ✗ NOT caught:', name); fails++; } else { breaks++; console.log('  ✓ break caught:', name); } } catch (e) { breaks++; console.log('  ✓ break caught:', name); } };
tryBreak('state cache ignores axis', () => load(B.replace("if (ax) o.axis = ax;", '')).worldEnv({ heightAt: W.heightAt, getBlock: () => 3 }, SR, R, false).colorAt(1, 1, 1) !== 34);
tryBreak('fluid colour dropped', () => load(B.replace("k === 1 ? 12 :", 'k === 1 ? 0 :')).worldEnv({ heightAt: W.heightAt, getBlock: () => 5 }, SR, R, false).visibleFluidColor(1, 1, 1) !== 12);
tryBreak('chunkEmpty inverted', () => load(B.replace('W.heightAt(x, z) < minY', 'W.heightAt(x, z) >= minY')).worldEnv(W, SR, R, false).chunkEmpty(5, 5) !== false);
tryBreak('topFree scan dropped', () => load(B.replace('while (y < 320 && W.getBlock(x, y, z) !== 0) y++;', '')).worldEnv({ heightAt: () => 60, getBlock: (x, y) => (y <= 63 ? 1 : 0) }, SR, R, false).topFree(5, 5) !== 64);
console.log(`mapworldenv14174check: ${asserts} assertions, ${fails} failures, ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
