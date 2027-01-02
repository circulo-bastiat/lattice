// #12950: line-by-line .decomp comparison, zombie villager (07zr_zvillager.js vs ZombieVillagerEntity.java).
import fs from 'fs';
const Z = fs.readFileSync('.decomp/net/minecraft/entity/mob/ZombieVillagerEntity.java', 'utf8');
const s = fs.readFileSync('src/07zr_zvillager.js', 'utf8');
export const ROWS = [
  ['this.random.nextInt(2401) + 3600', /CURE_TIMER_MIN = 3600;/, s, Z],
  ['this.random.nextInt(2401) + 3600', /CURE_TIMER_RANGE = 2401;/, s, Z],
  ['this.random.nextFloat() < 0.01F', /RATE_ROLL_CHANCE = 0\.01;/, s, Z],
  ['this.random.nextFloat() < 0.3F', /RATE_BLOCK_CHANCE = 0\.3;/, s, Z],
  ['$$1 < 14', /RATE_SCAN_CAP = 14;/, s, Z],
  ['(int)this.getX() - 4; $$3 < (int)this.getX() + 4', /RATE_SCAN_HALF = 4;/, s, Z],
  ['StatusEffects.field_5911', /WEAKNESS_EFFECT = 'weakness';/, s, Z],
  ['StatusEffects.field_5910, $$1, Math.min(this.world.getDifficulty().getId() - 1, 0)', /STRENGTH_EFFECT = 'strength';/, s, Z],
  ['StatusEffects.field_5910, $$1, Math.min(this.world.getDifficulty().getId() - 1, 0)', /addStrength\(e, ticks, 0\)/, s, Z],
  ['new StatusEffectInstance(StatusEffects.field_5916, 200, 0)', /NAUSEA_EFFECT = 'nausea';[^]*CURE_NAUSEA_TICKS = 200;/, s, Z],
  ['syncWorldEvent(null, 1027,', /entity\.zombie_villager\.converted', e, 2, jitter\(\)/, s, Z],
  ['1.0F + this.random.nextFloat()', /entity\.zombie_villager\.cure', e, 1 \+ NS\.fbRand\(\)/, s, Z],
  ['this.random.nextFloat() * 0.7F + 0.3F', /NS\.fbRand\(\) \* 0\.7 \+ 0\.3/, s, Z],
  ['(byte)16', /entity\.zombie_villager\.cure/, s, Z],
  ['return !this.isConverting() && this.xp == 0;', /tradeXp/, s, Z],
  ['$$1.getStackReference($$2.getEntitySlotId() + 300)', /ENTITY_SLOT_ID/, s, Z],
  ['$$4 > 1.0', /Eq\.dropChance\(zv, slot\) > 1\.0/, s, Z],
  ['$$0.putInt("ConversionTime", this.isConverting() ? this.conversionTimer : -1)', /conversionTimer/, s, Z],
];
const ok = (j, re, src, java) => java.includes(j) && re.test(src);
const bad = ROWS.filter(r => !ok(r[0], r[1], r[2], r[3])).map(r => r[0]);
let breaks = 0;
for (const [j, re, src, java] of ROWS) {
  const m = re.exec(src); if (!m) continue;
  if (!ok(j, re, src.split(m[0]).join('BROKEN'), java)) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} zombie villager rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
