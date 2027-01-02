#!/usr/bin/env node
// mapupdatecolors13616check.mjs — #13616: FilledMapItem.updateColors port (MC.updateColors) on scripted worlds; breaks its own rules.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const A = readFileSync(join(ROOT, 'src/07pm_mapcontent.js'), 'utf8'), B = readFileSync(join(ROOT, 'src/07pq_mapblockcolor.js'), 'utf8');
const load = (b) => { const NS = { sineIdx: () => 0 }; vm.runInNewContext(A + '\n' + b, { MCL: NS }); return NS.MapContent; };
// world: grass flat at y=63; stone step y=70 for z>=70; shallow water at (30,30); deep water column (90..100, 40..)
const mk = () => {
  const col = (wx, y, wz) => { const x = wx + 64, z = wz + 64;
    if (z >= 70 && x < 20) return y <= 70 ? 11 : 0;
    if (x === 30 && z === 30) return y === 62 ? 12 : y <= 61 ? 11 : 0;
    if (x === 90 && z === 40) return y >= 58 && y <= 62 ? 12 : y < 58 ? 11 : 0;
    return y <= 63 ? 1 : 0;
  };
  const top = (x, z) => { for (let y = 120; y > -64; y--) if (col(x, y, z)) return y + 1; return -64; };
  return { bottomY: -64, hasCeiling: false, chunkEmpty: () => false, topFree: top, colorAt: col, fluidAt: (x, y, z) => col(x, y, z) === 12, visibleFluidColor: () => -1 };
};
const run = (MC, scale) => {
  const m = { scale, centerX: 0, centerZ: 0, colors: new Uint8Array(16384) }, t = { n: 0 };
  const ch = MC.updateColors(mk(), m, t, 0, 0); return { m, ch, t };
};
const verdict = (MC) => {
  const f = [], eq = (n, g, w) => { if (g !== w) f.push(n + ' got ' + g + ' want ' + w); };
  const { m, ch, t } = run(MC, 0), c = (x, z) => m.colors[x + z * 128];
  eq('changed', ch, true); eq('tracker', t.n, 1);
  eq('col0skipped', c(0, 64), 0);            // (x&15)!=(n&15) and no carry yet
  eq('col1', c(1, 64), 1 << 2 | 1);
  eq('flatgrass', c(64, 64), 1 << 2 | 1);    // NORMAL
  eq('stepHigh', c(10, 70), 11 << 2 | 2);    // +7 height row -> HIGH
  eq('stepAfter', c(10, 71), 11 << 2 | 1);
  eq('shallow', c(30, 30), 12 << 2 | 2);     // depth 1 -> e<0.5 HIGH
  eq('deep', c(90, 40), 12 << 2 | 1);        // depth 5 -> e=0.5 NORMAL
  const t2 = { n: 0 }, m2 = { scale: 0, centerX: 0, centerZ: 0, colors: new Uint8Array(16384) }; MC.updateColors(mk(), m2, t2, 0, 0);
  eq('idempotent', MC.updateColors(mk(), m2, { n: 0 }, 0, 0), false);
  const s2 = run(MC, 2).m.colors; eq('scale2', s2[64 + 64 * 128], 1 << 2 | 1);
  eq('edgeOdd', s2[95 + 64 * 128], 1 << 2 | 1); eq('edgeEvenSkipped', s2[95 + 65 * 128], 0); eq('outside', s2[96 + 64 * 128], 0);
  return f;
};
let breaks = 0; const fails = verdict(load(B)).map((x) => 'base ' + x);
const BR = [['hi', 'd > 0.6 ? 2 : d < -0.6 ? 0 : 1; }\n        prevH', 'd > 0.6 ? 0 : d < -0.6 ? 2 : 1; }\n        prevH'],
  ['depth', 'e < 0.5 ? 2 : e > 0.9 ? 0 : 1; }\n        else', 'e < 0.5 ? 1 : e > 0.9 ? 0 : 1; }\n        else'],
  ['carry', 'map.colors[idx] = bt; carry = true;', 'map.colors[idx] = bt; carry = false;'],
  ['phase', '(x & 15) !== (tracker.n & 15) && !carry', '(x & 15) !== ((tracker.n + 1) & 15) && !carry'],
  ['depthinit', 'depth++; } while', 'depth += 2; } while'],
  ['prev', 'prevH = hsum;', 'prevH = 0;'],
  ['checker', '!edge || ((x + z) & 1) !== 0', 'true']];
for (const [n, a, b] of BR) {
  if (!B.includes(a)) { fails.push('pattern missing ' + n); continue; }
  let r; try { r = verdict(load(B.replace(a, b))); } catch (e) { r = ['threw']; }
  if (r.length) breaks++; else fails.push('break not caught: ' + n);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `mapupdatecolors13616check: 12 assertions, 0 failures, ${breaks} breaks caught`);
process.exit(fails.length ? 1 : 0);
