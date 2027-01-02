#!/usr/bin/env node
// gamemodepickcheck.mjs — #13573: pick block = PlayerInventory.addPickBlock / swapSlotWithHotbar (1.18.2 decomp).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = readFileSync(ROOT + 'src/14_player.js', 'utf8');
const a = SRC.indexOf('  P.pick = function'), b = SRC.indexOf('  P.selectSlot = ');
if (a < 0 || b < 0) { console.log('FAIL no P.pick'); process.exit(1); }
const body = SRC.slice(a, b);
const EMPTY = { i: 0, n: 0 };
const isEmpty = s => !s || s.n <= 0;
const make = (mut, insta) => {
  const names = ['air', 'stone', 'dirt', 'oak_log'];
  const NS = {
    Inventory: { MAIN: 36, isEmpty, hasTag: s => !!s.t, stack: (i, n) => ({ i, n, d: 0 }),
      getFreeSlot: inv => { for (let i = 0; i < 36; i++) if (isEmpty(inv.slots[i])) return i; return -1; } },
    Items: { of: n => names.indexOf(n) },
    States: { block: [0, 1, 2, 3] }, Reg: { ready: true, names },
  };
  const slots = Array.from({ length: 41 }, () => EMPTY);
  const P = { inventory: { slots, selected: 0 }, slot: 0, instabuild: insta, syncHotbar() {} };
  new Function('P', 'NS', mut ? body.replace(mut[0], mut[1]) : body)(P, NS);
  return P;
};
const verify = (mut) => {
  const f = [];
  let P = make(mut, false); P.inventory.slots[4] = { i: 2, n: 5 }; P.pick(2);
  if (P.slot !== 4) f.push('hotbar hit selects slot 4, got ' + P.slot);
  P = make(mut, false); P.pick(2);
  if (P.slot !== 0 || !isEmpty(P.inventory.slots[0])) f.push('survival never creates the item');
  P = make(mut, false); P.slot = 2; P.inventory.slots[2] = { i: 1, n: 1 }; P.inventory.slots[20] = { i: 3, n: 9 }; P.pick(3);
  if (P.slot !== 3 || P.inventory.slots[3].i !== 3 || P.inventory.slots[3].n !== 9 || P.inventory.slots[20] !== EMPTY) f.push('main-slot hit swaps with next empty hotbar slot');
  P = make(mut, true); P.pick(1);
  if (P.slot !== 0 || P.inventory.slots[0].i !== 1 || P.inventory.slots[0].n !== 1) f.push('creative puts 1 in selected empty slot');
  P = make(mut, true); for (let i = 0; i < 9; i++) P.inventory.slots[i] = { i: 2, n: 3 }; P.slot = 5; P.pick(1);
  if (P.slot !== 5 || P.inventory.slots[5].i !== 1 || P.inventory.slots[9].i !== 2) f.push('creative full hotbar: replaces selected, displaced goes to first free main slot');
  P = make(mut, true); P.pick(0); if (!isEmpty(P.inventory.slots[0])) f.push('air picks nothing');
  return f;
};
const base = verify();
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  ['else if (P.instabuild)', 'else if (true)'],
  ['if (i >= 0 && i < 9) { P.slot = i; }', 'if (i >= 0 && i < 9) { }'],
  ['for (j = 0; j < 9; j++) { m = (sel() + j) % 9; if (Iv.isEmpty', 'for (j = 0; j < 9; j++) { m = j; if (Iv.isEmpty'],
  ['if (f !== -1) slots[f]', 'if (false) slots[f]'],
];
let caught = 0;
for (const m of muts) { if (verify(m).length) caught++; else { console.log('FAIL mutant survived: ' + m[0]); process.exit(1); } }
console.log(`gamemodepickcheck: 6 scenarios ok, ${caught} breaks caught`);
