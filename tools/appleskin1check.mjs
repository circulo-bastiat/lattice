#!/usr/bin/env node
// appleskin1check.mjs — #13354: the food tooltip numbers equal what eating really changes in food/saturation.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const R = JSON.parse(readFileSync(ROOT + 'assets/item-registry.json', 'utf8'));
const items = Object.values(R.items).filter(x => x.food && x.food.nutrition > 0);
const IT = { names: [], nutrition: [], saturation: [] };
items.forEach((x, i) => { IT.names[i] = x.name; IT.nutrition[i] = x.food.nutrition; IT.saturation[i] = x.food.saturation; });
IT.names.push('cake'); IT.nutrition.push(0); IT.saturation.push(0);
const load = (patch) => {
  const NS = {}; let t = ['00_ns.js', '01_util.js', '14d_survival.js'].map(f => readFileSync(ROOT + 'src/' + f, 'utf8'));
  if (patch) { if (!t[2].includes(patch[0])) throw new Error('mutation target missing: ' + patch[0]); t[2] = t[2].replace(patch[0], patch[1]); }
  new Function('MCL', t.join('\n'))(NS); return NS.Survival;
};
const verify = (Sv) => {
  const f = []; let n = 0;
  for (let i = 0; i < IT.names.length; i++) {
    const v = Sv.foodValuesOf(IT, i);
    const e = { food: 0, saturation: 0, exhaustion: 0, dead: false };
    if (IT.names[i] === 'cake') Sv.eat(e, 2, 0.1); else Sv.eatAbs(e, IT.nutrition[i], IT.saturation[i]);
    n++;
    if (!v) { f.push(IT.names[i] + ': no tooltip values'); continue; }
    if (Math.abs(e.food - v.hunger) > 1e-6) f.push(IT.names[i] + ' hunger tip ' + v.hunger + ' actual ' + e.food);
    const want = Math.min(v.saturation, v.hunger);   // saturation is capped by the food level after eating (empty start)
    if (Math.abs(e.saturation - want) > 1e-4) f.push(IT.names[i] + ' saturation tip ' + v.saturation + ' actual ' + e.saturation);
  }
  if (n < 30) f.push('only ' + n + ' foods');
  return f;
};
const base = verify(load());
if (base.length) { console.log('FAIL\n' + base.slice(0, 10).join('\n')); process.exit(1); }
const muts = [
  ['Sv.foodValues = function (nutrition, satAbs) { return { hunger: nutrition, saturation: satAbs }; }', 'Sv.foodValues = function (nutrition, satAbs) { return { hunger: nutrition, saturation: satAbs * 1.5 }; }'],
  ['saturationModifier: 0.1 }', 'saturationModifier: 0.3 }'],
  ['hunger: nutrition,', 'hunger: nutrition + 1,'],
  ['satAbs / (2 * nutrition)', 'satAbs / nutrition'],
];
let caught = 0;
for (const m of muts) { if (verify(load(m)).length) { caught++; void 0; } else { console.log('FAIL\nmutant survived: ' + m[1]); process.exit(1); } }
console.log(`appleskin1check: ${caught} breaks caught (${IT.names.length} foods, 0 failed)`);
