#!/usr/bin/env node
// shulker13641check.mjs — #13641: ShulkerEntity vs .decomp. (1) tickOpenProgress runs in float32 (close from peek 30 = 6 ticks);
// (2) damage(): the nextInt(4) teleport roll is drawn even on a lethal hit (tryTeleport then refuses: dead).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const fails = []; let breaks = 0;
const ok = (c, m) => { if (!c) fails.push(m); };
function trial(patch) {
  const MCL = loadEngine({ extra: ['07zzl_shulkerdraw.js'], dom: false, patch: patch ? (f, s) => patch(f, s) : undefined });
  const SD = MCL.ShulkerDraw, o = {};
  const e = { shulkerOpen: 0, shulkerPeek: 30 }; let n = 0;
  while (SD.tickOpenProgress(e) && n < 50) n++;
  e.shulkerPeek = 0; let m = 0;
  while (SD.tickOpenProgress(e) && m < 50) m++;
  o.open6 = n === 6; o.close6 = m === 6;
  return o;
}
const A = trial(null);
for (const k of Object.keys(A)) ok(A[k], 'scenario ' + k);
const rd = (f) => readFileSync(join(MCLITE_ROOT, 'src', f), 'utf8');
const c = rd('14j_combat.js');
ok(!/e\.type === 'shulker' && !e\.dead && NS\.Shulker && NS\.Shulker\.ready/.test(c), 'lethal hit still rolls the teleport nextInt(4)');
const BR = [['float', 'var F = Math.fround, want = F((e.shulkerPeek || 0) * F(0.01));', 'var F = function (v) { return v; }, want = (e.shulkerPeek || 0) * 0.01;', ['close6']]];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((f, s) => { if (f === '07zzl_shulkerdraw.js' && s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (e) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]); ok(caught, 'anti-vacuity: ' + key);
}
// source break: re-add the dead gate
breaks++; ok(/!e\.dead && NS\.Shulker/.test(c.replace("e.type === 'shulker' && NS.Shulker && NS.Shulker.ready", "e.type === 'shulker' && !e.dead && NS.Shulker && NS.Shulker.ready")), 'anti-vacuity: dead gate');
if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(`shulker13641check: ${4 - fails.length} assertions, ${fails.length} failures, ${breaks} breaks caught`);
