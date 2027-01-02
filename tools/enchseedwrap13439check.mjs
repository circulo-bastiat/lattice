#!/usr/bin/env node
// #13439: EnchantmentScreenHandler.generateEnchantments seeds `seed.get() + button` as a Java INT add (wraps at 2^31).
import { loadEngine } from './loadsrc.mjs';
const EXTRA = ['02f_tags.js', '02g_items.js', '07ox_enchhelper.js', '07oy_enchtable.js'];
function trial(patch) {
  const MCL = loadEngine({ extra: EXTRA, dom: false, ...(patch ? { patch } : {}) });
  const ET = MCL.EnchTable, info = ET.info('diamond_sword');
  const ids = (l) => JSON.stringify(l);
  const seed = 2147483647;
  const a = ET.rollFor(seed, 1, info, 30), b = ET.rollWith(new ET.Random(-2147483648), info, 30);
  const c = ET.rollFor(seed, 1, info, 30);
  return ids(a) === ids(b) && ids(a) === ids(c) && a.length > 0;
}
let fails = 0, caught = 0;
if (!trial()) { fails++; console.log('FAIL: wrap'); }
if (!trial((f, s) => f.includes('07oy') ? s.replace('(seed + button) | 0', 'seed + button') : s)) caught++; else { fails++; console.log('FAIL: break not caught'); }
console.log(fails ? 'FAIL' : `ok: seed wrap matches Java int; ${caught} breaks caught`);
process.exit(fails ? 1 : 0);
