// #12950: line-by-line .decomp comparison, goat (07zj_goat.js vs GoatEntity.java + GoatBrain.java).
// Each row pairs a literal in the vanilla source with the engine literal that must carry the same number.
import fs from 'fs';
const D = '.decomp/net/minecraft/entity/passive/';
const java = fs.readFileSync(D + 'GoatEntity.java', 'utf8') + fs.readFileSync(D + 'GoatBrain.java', 'utf8');
const js = fs.readFileSync('src/07zj_goat.js', 'utf8');
export const ROWS = [
  ['DEFAULT_ATTACK_DAMAGE = 2', /Gt\.DEFAULT_ATTACK_DAMAGE = 2;/],
  ['BABY_ATTACK_DAMAGE = 1', /Gt\.BABY_ATTACK_DAMAGE = 1;/],
  ['FALL_DAMAGE_SUBTRACTOR = 10', /Gt\.FALL_DAMAGE_SUBTRACTOR = 10;/],
  ['SCREAMING_CHANCE = 0.02', /Gt\.SCREAMING_CHANCE = 0\.02;/],
  ['.add(EntityAttributes.field_23716, 10.0)', /MAX_HEALTH 10\.0/],
  ['.add(EntityAttributes.field_23719, 0.2F)', /MOVEMENT_SPEED 0\.2,/],
  ['.add(EntityAttributes.field_23721, 2.0)', /ATTACK_DAMAGE 2\.0/],
  ['PREPARE_RAM_DURATION = 20', /Gt\.PREPARE_RAM_DURATION = 20;/],
  ['MAX_RAM_TARGET_DISTANCE = 7', /Gt\.MAX_RAM_TARGET_DISTANCE = 7;/],
  ['MIN_RAM_TARGET_DISTANCE = 4', /Gt\.MIN_RAM_TARGET_DISTANCE = 4;/],
  ['RAM_SPEED = 3.0F', /Gt\.RAM_SPEED = 3\.0;/],
  ['RAM_COOLDOWN_RANGE = UniformIntProvider.create(600, 6000)', /Gt\.RAM_COOLDOWN_MIN = 600; Gt\.RAM_COOLDOWN_MAX = 6000;/],
  ['SCREAMING_RAM_COOLDOWN_RANGE = UniformIntProvider.create(100, 300)', /Gt\.SCREAMING_RAM_COOLDOWN_MIN = 100; Gt\.SCREAMING_RAM_COOLDOWN_MAX = 300;/],
  ['ADULT_RAM_STRENGTH_MULTIPLIER = 2.5F', /Gt\.ADULT_RAM_STRENGTH_MULTIPLIER = 2\.5;/],
  ['BABY_RAM_STRENGTH_MULTIPLIER = 1.0F', /Gt\.BABY_RAM_STRENGTH_MULTIPLIER = 1\.0;/],
  ['LONG_JUMP_COOLDOWN_RANGE = UniformIntProvider.create(600, 1200)', /Gt\.LONG_JUMP_COOLDOWN_MIN = 600; Gt\.LONG_JUMP_COOLDOWN_MAX = 1200;/],
  ['LONG_JUMP_VERTICAL_RANGE = 5', /Gt\.LONG_JUMP_VERTICAL_RANGE = 5;/],
  ['LONG_JUMP_HORIZONTAL_RANGE = 5', /Gt\.LONG_JUMP_HORIZONTAL_RANGE = 5;/],
  ['LONG_JUMP_MAX_RANGE = 1.5F', /Gt\.LONG_JUMP_MAX_RANGE = 1\.5;/],
  ['PREPARING_RAM_WALK_SPEED = 1.25F', /Gt\.RAM_PREPARE_WALK_SPEED = 1\.25;/],
  ['(float)this.field_33488 / 20.0F * 30.0F', /Gt\.RAM_HEAD_TICKS = 20; Gt\.RAM_HEAD_PITCH_DEG = 30;/],
  ['this.field_33488 -= 2', /Math\.max\(0, n - 2\)/],
];
const ok = (j, re, src) => java.includes(j) && re.test(src);
const bad = ROWS.filter(([j, re]) => !ok(j, re, js)).map(r => r[0]);
let breaks = 0;
for (const [j, re] of ROWS) { // anti-vacuity: break the engine side of each row
  const m = re.exec(js); if (!m) continue;
  if (!ok(j, re, js.replace(m[0], 'BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} goat rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
