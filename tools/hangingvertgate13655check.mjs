#!/usr/bin/env node
// #13655: vertical item frame must not stay on a repeater/comparator (ItemFrameEntity.canStayAttached: gate only if facing axis horizontal).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
function run(edit) {
  let h = readFileSync(ROOT + 'src/07zzv_hanging.js', 'utf8');
  if (edit) { if (!h.includes(edit[0])) throw new Error('missing ' + edit[0]); h = h.replace(edit[0], edit[1]); }
  const NS = { CFG: {}, States: { solidMat: [0, 1], block: [0, 0, 1], name: (s) => (s === 1 ? 'minecraft:repeater' : 'minecraft:stone') } };
  globalThis.MCL = NS; new Function('MCL', h)(NS);
  const H = NS.Hanging; H.spaceEmpty = () => true;
  const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
  const mk = (f) => { const e = { type: 'item_frame' }; H.attach(e, 0, 5, 0, f, 12, 12); return e; };
  const gate = { getBlock: () => 1 };
  ok(H.canStayAttached(mk(4), gate, []) === false, 'floor frame on repeater must fall');
  ok(H.canStayAttached(mk(5), gate, []) === false, 'ceiling frame on gate must fall');
  ok(H.canStayAttached(mk(0), gate, []) === true, 'wall frame on repeater stays');
  ok(H.canStayAttached(mk(4), { getBlock: () => 2 }, []) === true, 'floor frame on solid stays');
  return fails;
}
const base = run(); if (base.length) { console.log('FAIL ' + base.join('; ')); process.exit(1); }
const breaks = [['SR.block[st]] === 1) return true;\n    if (noGate) return false;', 'SR.block[st]] === 1) return true;'], ['p.z), true) &&', 'p.z)) &&']];
let c = 0;
for (const b of breaks) { try { if (run(b).length) c++; else console.log('NOT CAUGHT ' + b[0]); } catch (x) { console.log('ERR ' + x.message); } }
console.log(c + ' breaks caught' + (c === breaks.length ? '' : ' (of ' + breaks.length + ')'));
process.exit(c === breaks.length ? 0 : 1);
