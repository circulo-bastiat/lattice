#!/usr/bin/env node
// #13455: hanging (fixed frame survives tick/push; pushed frame runs onBreak) and Brain.remember (.decomp setMemory) vs vanilla.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const rd = (f) => readFileSync(ROOT + 'src/' + f, 'utf8');
function run(edits) {
  const NS = { CFG: {} }; globalThis.MCL = NS; const fails = [];
  let h = rd('07zzv_hanging.js'), b = rd('07zzzb_brain.js');
  for (const [f, o, n] of edits) { const src = f === 'h' ? h : b; if (!src.includes(o)) throw new Error('missing ' + o); if (f === 'h') h = h.replace(o, n); else b = b.replace(o, n); }
  new Function('MCL', b)(NS); new Function('MCL', h)(NS);
  const B = NS.Brain, H = NS.Hanging, ok = (c, m) => { if (!c) fails.push(m); };
  const br = new B.Brain(); br.registerMemory('m');
  br.remember('zz', 1); ok(!br.memories.has('zz'), 'unregistered memory ignored');
  br.remember('m', 5); br.remember('m', null); ok(!br.hasMemory('m'), 'null forgets');
  br.remember('m', 5); br.remember('m', []); ok(!br.hasMemory('m'), 'empty collection forgets');
  br.remember('m', [1]); ok(br.hasMemory('m'), 'non-empty stored');
  const frame = () => { const e = { type: 'item_frame', fixed: true }; H.attach(e, 0, 0, 0, 0, 12, 12); return e; };
  const world = { getBlock: () => 0 };
  H.spaceEmpty = () => true;
  ok(H.canStayAttached(frame(), world, []) === true, 'fixed frame canStayAttached');
  const f = frame(); H.move(f, 1, 0, 0); ok(!f.removed, 'fixed frame ignores push');
  const g = frame(); g.fixed = false; let broke = 0; NS.Sound = { play: (n) => { if (n === 'entity.item_frame.break') broke++; } };
  H.move(g, 1, 0, 0); ok(g.removed && broke === 1, 'loose frame pushed: removed + break sound');
  return fails;
}
const base = run([]); if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
const breaks = [
  [['b', 'if (!this.memories.has(type)) return;', '']],
  [['b', 'value === null || value === undefined ||', 'false ||']],
  [['b', '(value.length === 0 || value.size === 0)', 'false']],
  [['h', '    if (e.fixed) return true;', '']],
  [['h', '    if (e.fixed) return;   // ItemFrameEntity.move', '    // ItemFrameEntity.move']],
  [['h', "H.onBreak(e, null);\n  };\n  H.addVelocity", "0;\n  };\n  H.addVelocity"]],
];
let caught = 0;
for (const e of breaks) { try { if (run(e).length) caught++; else console.log('NOT CAUGHT ' + e[0][1]); } catch (x) { console.log('ERR ' + x.message); } }
console.log(caught + ' breaks caught' + (caught === breaks.length ? '' : ' (of ' + breaks.length + ')'));
process.exit(caught === breaks.length ? 0 : 1);
