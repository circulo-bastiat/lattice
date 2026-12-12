// #13440: .decomp comparison, 07p_trade.js / 07pm / 07pn / 07pp vs the 1.18.2 classes. Rows: [java text, regex in src, src, java].
import fs from 'fs';
const R = f => fs.readFileSync(f, 'utf8');
const V = R('.decomp/net/minecraft/entity/passive/VillagerEntity.java');
const T = R('.decomp/net/minecraft/village/TradeOffer.java');
const F = R('.decomp/net/minecraft/item/FilledMapItem.java');
const t = R('src/07p_trade.js'), m = R('src/07pm_mapcontent.js');
export const ROWS = [
  ['!this.hasCustomer() && this.levelUpTimer > 0', /if \(!e\.customer && e\.tradeCelebrateTicks > 0\)/, t, V],
  ['this.levelUpTimer = 40;', /CELEBRATE_TICKS = 40/, t, V],
  ['this.restocksToday < 2 && this.world.getTime() > this.lastRestockTime + 2400L', /gameTime > \(e\.tradeLastRestock \|\| 0\) \+ RESTOCK_MIN_GAP_TICKS/, t, V],
  ['this.lastRestockTime + 12000L', /gameTime > last \+ RESTOCK_HALF_DAY_TICKS/, t, V],
  ['int $$0 = 2 - this.restocksToday;', /var missed = 2 - \(e\.tradeRestocksToday \|\| 0\)/, t, V],
  ['StatusEffects.field_5924, 200, 0', /CELEBRATE_REGEN_TICKS = 200/, t, V],
  ['this.demandBonus + this.uses - (this.maxUses - this.uses)', /\+ u - \(Trade\.maxUses\(e\.tradeOffers\[i\]\) - u\)/, t, T],
  ['MathHelper.floor((float)($$0 * this.demandBonus) * this.priceMultiplier)', /Math\.fround\(Math\.fround\(n \* demand\) \* priceMultOf\(o\)\)/, t, T],
  ['for (int $$13 = 1; $$13 < 127; $$13++)', /for \(var px = 1; px < 127; px\+\+\)/, m, F],
  ['$$15 > 7 && $$14 % 2 == 0', /n > 7 && py % 2 === 0/, m, F],
];
const ok = (j, re, src, java) => java.includes(j) && re.test(src);
const bad = ROWS.filter(r => !ok(...r)).map(r => r[0]);
let breaks = 0;
for (const [j, re, src, java] of ROWS) {
  const x = re.exec(src); if (!x) continue;
  if (!ok(j, re, src.split(x[0]).join('BROKEN'), java)) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} villager-trade rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
