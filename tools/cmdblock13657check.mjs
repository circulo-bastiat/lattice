#!/usr/bin/env node
// cmdblock13657check.mjs — #13657: CommandBlockExecutor.execute returns true for an EMPTY command (successCount 0), so a
// chain goes on past it; CommandBlock.scheduledTick re-evaluates the condition only for the AUTO (repeating) type.
import { loadEngine } from './loadsrc.mjs';
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const EXTRA = ['02f_tags.js', '02g_items.js', '07b_behaviour.js', '07c_blockentity.js', '07f_redstone.js', '07zzz_cmdblock.js'];
function trial(patch) {
  const MCL = loadEngine({ extra: EXTRA, dom: false, patch: patch ? (f, s) => (f === '07zzz_cmdblock.js' ? patch(s) : s) : undefined });
  const S = MCL.States, B = MCL.Behave, o = {};
  const N = 32, MID = 16, cells = new Uint16Array(N * N * N);
  const idx = (x, y, z) => (((y + MID) * N + (z + MID)) * N + (x + MID));
  const W = { getBlock: (x, y, z) => cells[idx(x, y, z)], setBlock(x, y, z, id) { cells[idx(x, y, z)] = id; if (B.ready) B.changed(x, y, z); return true; }, blockLightAt: () => 15 };
  MCL.World = W; B.init(W); MCL.BlockEntities.init(); B.clearSchedule(); MCL.Redstone.init();
  const order = [];
  MCL.Commands = { ruleGet: () => 'true', run(c) { order.push(c); return { ok: true, result: 1, lines: [] }; } };
  const e = { command: '', successCount: 5 };
  o.emptyTrue = MCL.CmdBlock.executeCommand(e, 0, 0, 0, S.withLocal('chain_command_block', 1) | 0) === true && e.successCount === 0;
  // conditional command_block (facing south: parent is north = air) with auto set: stored conditionMet (true) is used, not re-evaluated
  W.setBlock(0, 0, 0, S.withLocal('command_block', 1) | 0);
  const b = MCL.BlockEntities.get(0, 0, 0); b.command = 'x'; b.auto = true; b.conditionMet = true;
  MCL.CmdBlock.tick(0, 0, 0);
  o.storedFlag = order.length === 1 && b.conditionMet === true;
  b.conditionMet = false; MCL.CmdBlock.tick(0, 0, 0);
  o.storedFlag = o.storedFlag && order.length === 1 && b.conditionMet === false;
  // repeating block, not conditional-affected: stored flag false -> nothing runs this tick even though re-evaluation would give true
  order.length = 0;
  let rs = 0; for (let l = 0; l < 12; l++) { const q = S.withLocal('repeating_command_block', l) | 0; if (B.propName(q, 'conditional') === 'false') { rs = q; break; } }
  W.setBlock(1, 0, 0, rs);
  const r = MCL.BlockEntities.get(1, 0, 0); r.command = 'y'; r.conditionMet = false; r.auto = true;
  MCL.CmdBlock.tick(1, 0, 0);
  o.lag = order.length === 0 && r.conditionMet === true;
  MCL.CmdBlock.tick(1, 0, 0);
  o.lag2 = order.length === 1;
  // same world tick twice -> second execute refused (lastExecution guard)
  const g = { command: 'z' }; const st0 = S.withLocal('command_block', 1) | 0;
  const a1 = MCL.CmdBlock.executeCommand(g, 0, 0, 0, st0), a2 = MCL.CmdBlock.executeCommand(g, 0, 0, 0, st0);
  o.guard = a1 === true && a2 === false;
  const sg = { command: 'SeArGe' };
  o.searge = MCL.CmdBlock.executeCommand(sg, 0, 0, 0, st0) === true && sg.successCount === 1 && sg.lastOutput.includes('itzlipofutzli');
  return o;
}
const A0 = trial(null);
for (const k of Object.keys(A0)) ok(A0[k], 'scenario ' + k);
const BR = [
  ['empty', "if (!e.command) { e.lastExecution = now; return true; }", "if (!e.command) return false;", ['emptyTrue']],
  ['lag', "var wasMet = !!e.conditionMet,", "var wasMet = (nm(st) === 'repeating_command_block' ? (updateConditionMet(x, y, z, st, e), !!e.conditionMet) : !!e.conditionMet),", ['lag']],
  ['guard', "if (now === e.lastExecution) return false;", "", ['guard']],
  ['searge', "e.command.toLowerCase() === 'searge'", "false", ['searge']],
  ['type', "if (nm(st) === 'repeating_command_block') updateConditionMet", "if (e.auto) updateConditionMet", ['storedFlag']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (err) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.some((q) => !X[q]);
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(`cmdblock13657check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
