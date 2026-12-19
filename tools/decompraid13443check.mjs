// #13443: .decomp comparison, 07s_raid.js / 07x_patrol.js / 07x2_catspawner.js. Rows: [java text, regex in src, src, java].
import fs from 'fs';
const R = f => fs.readFileSync(f, 'utf8');
const P = R('.decomp/net/minecraft/entity/mob/PillagerEntity.java');
const Rj = R('.decomp/net/minecraft/village/raid/Raid.java');
const Ps = R('.decomp/net/minecraft/world/spawner/PatrolSpawner.java');
const Cs = R('.decomp/net/minecraft/world/spawner/CatSpawner.java');
const raid = R('src/07s_raid.js'), pat = R('src/07x_patrol.js'), cat = R('src/07x2_catspawner.js');
export const ROWS = [
  ['if ($$0 > $$2.getMaxWaves(Difficulty.field_5802)) {\n                $$5.put(Enchantments.field_9098, 2);', /if \(wave > Rd\.MAX_WAVES\.normal\) list\.push\(\{ id: 'quick_charge', lvl: 2 \}\)/, raid, P],
  ['else if ($$0 > $$2.getMaxWaves(Difficulty.field_5805)) {\n                $$5.put(Enchantments.field_9098, 1);', /else if \(wave > Rd\.MAX_WAVES\.easy\) list\.push\(\{ id: 'quick_charge', lvl: 1 \}\)/, raid, P],
  ['return 3;', /easy: 3, normal: 5, hard: 7/, raid, Rj],
  ['new int[]{0, 4, 3, 3, 4, 4, 4, 2}', /pillager: +\[0, 4, 3, 3, 4, 4, 4, 2\]/, raid, Rj],
  ['this.cooldown = this.cooldown + 12000 + $$3.nextInt(1200);', /cooldown \+ Ps\.SPAWN_COOLDOWN_MIN \+ Math\.floor\(RNDFB\(\) \* Ps\.SPAWN_COOLDOWN_SPAN\)/, pat, Ps],
  ['$$3.nextInt(5) != 0', /Math\.floor\(RNDFB\(\) \* Ps\.ODDS_DENOM\) !== 0/, pat, Ps],
  ['this.cooldown = 1200;', /INTERVAL = 1200/, cat, Cs],
  ['$$3.size() < 5', /catsNear\(NS2, pos, 48, 8, 48\) < 5/, cat, Cs],
];
const ok = (j, re, src, java) => java.includes(j) && re.test(src);
const bad = ROWS.filter(r => !ok(...r)).map(r => r[0]);
let breaks = 0;
for (const [j, re, src, java] of ROWS) {
  const x = re.exec(src); if (!x) continue;
  if (!ok(j, re, src.split(x[0]).join('BROKEN'), java)) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} raid/patrol/cat rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
