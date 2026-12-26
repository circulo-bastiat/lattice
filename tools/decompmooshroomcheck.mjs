// #12950: line-by-line .decomp comparison, mooshroom (07zn_mooshroom.js vs MooshroomEntity.java).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/entity/passive/MooshroomEntity.java', 'utf8');
const mo = fs.readFileSync('src/07zn_mooshroom.js', 'utf8');
const goals = fs.readFileSync('src/07k_goals.js', 'utf8');
const spawn = fs.readFileSync('src/07l_spawn.js', 'utf8');
export const ROWS = [
  ['MUTATION_CHANCE = 1024', /Mo\.MUTATION_CHANCE = 1024;/, mo],
  ['$$2 < 5', /Mo\.SHEAR_DROPS = 5;/, mo],
  ['nextInt(1024) == 0', /Math\.floor\(rand\(\) \* Mo\.MUTATION_CHANCE\) === 0/, mo],
  ['this.random.nextBoolean() ? $$1 : $$2', /return rand\(\) < 0\.5 \? ta : tb;/, mo],
  ['SoundEvents.field_18266, 2.0F, 1.0F', /Mo\.sound\(e, 'entity\.mooshroom\.convert', 2\)/, mo],
  ['!$$2.equals(this.lightningId)', /if \(e\.lightningId === boltId\) return false;/, mo],
  ['SoundEvents.field_18267, 2.0F, 1.0F', /Mo\.sound\(e, 'entity\.mooshroom\.eat', 2\)/, mo],
  ['$$2.isOf(Items.field_8428) && !this.isBaby()', /itemName === 'bowl' && !e\.isBaby/, mo],
  ['$$2.isOf(Items.field_8868) && this.isShearable()', /itemName === 'shears' && !e\.isBaby/, mo],
  ['$$9 = 0; $$9 < 2', /Mo\.particles\(e, 'smoke', 2\)/, mo],
  ['$$12 = 0; $$12 < 4', /Mo\.particles\(e, 'effect', 4\)/, mo],
  ['this.getMooshroomType() == MooshroomEntity.Type.field_18110 && $$2.isIn(ItemTags.field_15543)', /Mo\.typeOf\(e\) === 'brown' && Mo\.isSmallFlower\(itemName\)/, mo],
  ['return this.isAlive() && !this.isBaby()', /if \(!e \|\| e\.type !== 'mooshroom' \|\| e\.dead \|\| e\.isBaby\) return null;/, mo],
  ['SoundEvents.field_14705, $$0, 1.0F, 1.0F', /Mo\.sound\(e, 'entity\.mooshroom\.shear', 1\)/, mo],
  ['$$1.setHealth(this.getHealth())', /cow\.health = e\.health/, mo],
  ['$$1.setCustomNameVisible(this.isCustomNameVisible())', /cow\.customNameVisible = true/, mo],
  ['getBodyY(1.0)', /e\.y \+ \(e\.height \|\| 1\.4\), e\.z, d\.item/, mo],
  ['isOf(Blocks.field_10402) ? 10.0F', /Ai\.PATHFINDING_FAVOR_GRASS/, goals],
  ['isIn(BlockTags.field_35570)', /W\.tagBelow\('mooshrooms_spawnable_on', below\)/, spawn],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} mooshroom rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
