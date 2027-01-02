// #13557: damage DEALT by difficulty producer (tools/mobproof/damage-dealt.mjs): every roster mob green through the real strike path, and its model breaks are caught.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prove, baseAmount, hasMeleeGoal, NOT_MELEE } from './mobproof/damage-dealt.mjs';
const T = dirname(fileURLToPath(import.meta.url));
const roster = Object.keys(JSON.parse(readFileSync(join(T, 'mobl3-mobs.json'), 'utf8')).mobs);
let bad = 0, caught = 0;
const out = {};
for (const m of roster) { out[m] = prove(m); if (!out[m].pass) { bad++; console.log('x ' + m + ': ' + out[m].failed.slice(0, 2).join('; ')); } }
const dir = join(T, 'mobproof', 'out'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'damage-dealt.json'), JSON.stringify(out, null, 1));
const brk = (c, w) => { if (c) caught++; else { bad++; console.log('NOT CAUGHT ' + w); } };
brk(prove('zombie', { base: 4 }).pass === false, 'wrong attack damage');
brk(prove('zombie', { base: 3 }).pass === true, 'control: the right base passes');
brk(prove('wither_skeleton', { base: 2 }).pass === false, 'wither skeleton at the builder 2.0 instead of 4.0');
brk(prove('cave_spider', { effects: () => ({ poison: [140, 0] }) }).pass === false, 'cave spider poison at easy');
brk(prove('bee', { effects: (m, d) => d === 'easy' ? {} : { poison: [140, 0] } }).pass === false, 'bee poison wrong duration');
brk(prove('wither_skeleton', { effects: () => ({}) }).pass === false, 'missing wither effect');
brk(prove('giant', { base: 5 }).pass === false, 'giant not lethal');
brk(prove('hoglin', { base: 3 }).pass === false, 'hoglin range wrong');
brk(hasMeleeGoal('blaze', () => 'class BlazeEntity extends MobEntity { new MeleeAttackGoal() }') === true, 'a MeleeAttackGoal in the decomp is seen');
brk(baseAmount('pillager') === null && baseAmount('cow') === null && baseAmount('blaze') === 6, 'crossbow-only / attribute-less mobs have no melee amount; the blaze point-blank tryAttack does');
brk(roster.filter((m) => NOT_MELEE.has(m)).length === NOT_MELEE.size, 'NOT_MELEE mobs are all on the roster');
console.log(`${roster.length} mobs, ${roster.length - roster.filter((m) => !out[m].pass).length} green, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
