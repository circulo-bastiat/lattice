#!/usr/bin/env node
// advcatalogue13579check.mjs — #13579: husbandry/complete_catalogue through the real Tame.feed call site.
// The jar's 11 criteria are tame_animal + EntityPredicate.catType (CatEntity.TEXTURES order); the matcher used to ignore catType.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => readFileSync(join(ROOT, 'src', f + '.js'), 'utf8');
const meta = JSON.parse(readFileSync(join(ROOT, 'assets/advancements.meta.json'), 'utf8'));
const data = readFileSync(join(ROOT, 'assets/advancements.bin')).toString('base64');
function engine(adv, tame) {
  const NS = {};
  for (const f of ['00_ns', '01_util', '01b_inflate']) new Function('MCL', rd(f))(NS);
  new Function('MCL', adv)(NS);
  NS.Adv.init({ advancements: data, advancementsBytes: meta.rawBytes });
  new Function('MCL', tame)(NS);
  NS.Breed = { ready: true, isFood: (t, i) => t === 'cat' && (i === 'cod' || i === 'salmon') };
  NS.Tame.ready = true;
  return NS;
}
let asserted = 0;
const TEX = ['tabby', 'black', 'red', 'siamese', 'british_shorthair', 'calico', 'persian', 'ragdoll', 'white', 'jellie', 'all_black'];
function verify(NS) {
  const f = [], no = (c, m) => { asserted++; if (!c) f.push(m); };
  const adv = NS.Adv.manager.get('minecraft:husbandry/complete_catalogue');
  no(adv && Object.keys(adv.criteria).length === 11, 'complete_catalogue should have 11 criteria');
  const P = { x: 0, y: 64, z: 0, advancements: new NS.Adv.Tracker({}) };
  const pr = () => P.advancements.getProgress(adv);
  const got = (i) => pr().criteria.get('textures/entity/cat/' + TEX[i] + '.png').date !== null;
  const cat = (v) => ({ type: 'cat', x: 1, y: 64, z: 1, tamed: false, catVariant: v });
  // a wolf never counts, and a tamed cat counts only its own coat
  NS.Tame.feed({ type: 'wolf', x: 1, y: 64, z: 1, tamed: false }, 'bone', { player: P, random: () => 0 });
  no(TEX.every((_, i) => !got(i)), 'a wolf completed a catalogue criterion');
  for (let v = 0; v < 11; v++) {
    no(!pr().isDone(), 'done before cat ' + v);
    NS.Tame.feed(cat(v), 'cod', { player: P, random: () => 0 });
    no(got(v), 'cat variant ' + v + ' (' + TEX[v] + ') not recorded');
    no(TEX.every((_, i) => got(i) === (i <= v)), 'taming variant ' + v + ' recorded another coat');
  }
  no(pr().isDone(), 'complete_catalogue not done after all 11 coats');
  return f;
}
const ADV = rd('02l_advancements'), TAME = rd('07n_tame');
const mut = (s, a, b) => { if (!s.includes(a)) throw new Error('anchor gone: ' + a); return s.replace(a, b); };
const fails = verify(engine(ADV, TAME));
const mutants = [
  ['catType ignored', engine(mut(ADV, 'if (has(j.catType)) {', 'if (false) {'), TAME)],
  ['wrong coat order', engine(mut(ADV, "'tabby', 'black', 'red'", "'black', 'tabby', 'red'"), TAME)],
  ['non-cat passes', engine(mut(ADV, "e.type !== 'cat' ||", ''), TAME)],
  ['no call site', engine(ADV, mut(TAME, "NS.Adv.trigger(tp, 'minecraft:tame_animal'", "(0) && NS.Adv.trigger(tp, 'minecraft:tame_animal'"))],
];
let caught = 0;
for (const [name, ns] of mutants) {
  let bad; try { bad = verify(ns); } catch (e) { bad = [e.message]; }
  if (bad.length) { caught++; console.log('   ✓ broken (' + name + ') → ' + bad[0]); } else fails.push('mutant NOT caught: ' + name);
}
if (fails.length) { console.log('advcatalogue13579check: FAIL'); fails.forEach((m) => console.log('   x ' + m)); process.exit(1); }
console.log(`assertions passed ..... ${asserted}`);
console.log(`advcatalogue13579check: OK — ${caught} breaks caught`);
