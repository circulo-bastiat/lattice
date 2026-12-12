// #12864 AUDIT-B-8: stale-prose guard for the 07zc..07zt mob files. Phrases that were true once and are now
// false (entities not persisted; "no live caller" for functions that have callers) must not come back.
import fs from 'fs';
export const STALE = [/TntEntity\.explode\(\)` -- always `DESTROY`/, /does not persist entities/i, /golem.*no live caller|NO LIVE CALLER \(`SG\.OWED/i, /Zv\.OWED`,/, /not placeable world blocks/i,
  /no generic Ai\.PowderSnowJumpGoal exists/i, /DefendFriendGoal needs ctx\.trustedEntities/i, /no fish\s*'?\s*\+?\s*'?\s*entity TYPE exists/i, /no world-event\/particle-sound emitter/i, /save\/load has no hook/i, /no generic "pick up and carry/i, /no rostered goal in this codebase plays a sound/i, /downstream of the PickUpFoodGoal gap/i, /the FIGHT activity \(`RangedApproachTask/, /no `FollowMobTask` equivalent/i];
export function scan(files) { const out = []; for (const [f, t] of files) t.split('\n').forEach((l, i) => { for (const re of STALE) if (re.test(l)) out.push(f + ':' + (i + 1)); }); return out; }
let bad = 0, breaks = 0; const fail = (m) => { console.log('FAIL ' + m); bad++; };
const files = fs.readdirSync('src').filter(f => /^07z[c-t]/.test(f) && f.endsWith('.js')).map(f => [f, fs.readFileSync('src/' + f, 'utf8')]);
const hits = scan(files); if (hits.length) fail('stale prose: ' + hits.join(', '));
// the claims the phrases denied must really hold
const save = fs.readFileSync('src/16b_save.js', 'utf8'); if (/mobs:\s*\(NS\.MobNbt/.test(save)) breaks += 0; else fail('16b_save no longer persists mobs');
const comb = fs.readFileSync('src/14j_combat.js', 'utf8'); if (/convertVillagerToZombie/.test(comb)) breaks += 0; else fail('convertVillagerToZombie lost its caller');
const be = fs.readFileSync('src/07c_blockentity.js', 'utf8'); if (!/searchGolemPattern/.test(be)) fail('searchGolemPattern lost its caller');
for (const [n, b] of [['Ai.PowderSnowJumpGoal = function', 'src/07k_goals.js'], ['trustedEntities: function', 'src/07i_entitylist.js'], ['tropical_fish: function', 'src/07i_entitylist.js'], ['Sound.blockBreak', 'src/07zp_turtle.js'], ["hasJockey", 'src/07zw_mobnbt.js'], ['new Pd.PickUpFoodGoal', 'src/07k_goals.js'], ['new Pd.PlayGoal', 'src/07k_goals.js'], ['Pd.tickAnim = function', 'src/07zl_panda.js'], ['new Ax.FightGoal', 'src/07k_goals.js'], ['Ax.appreciatePlayer = function', 'src/07zm_axolotl.js']])
  if (!fs.readFileSync(b, 'utf8').includes(n)) fail('claim struck from OWED no longer holds: ' + n);
// anti-vacuity
if (scan([['x', 'the save does not persist entities at all']]).length === 1) breaks++; else fail('b1');
if (scan([['x', '// NO LIVE CALLER (`SG.OWED` x']]).length === 1) breaks++; else fail('b2');
if (scan([['x', 'no generic Ai.PowderSnowJumpGoal exists yet']]).length === 1) breaks++; else fail('b4');
if (scan([['x', '// no generic "pick up and carry a mainhand item" goal']]).length === 1) breaks++; else fail('b5');
if (scan([['x', '//   - the FIGHT activity (`RangedApproachTask`/x']]).length === 1) breaks++; else fail('b6');
if (scan([['x', '/** `TntEntity.explode()` -- always `DESTROY`, never']]).length === 1) breaks++; else fail('b7');
if (scan([['x', 'persisted by MobNbt']]).length === 0) breaks++; else fail('b3');
console.log('assertions done, ' + bad + ' failures, ' + breaks + ' breaks caught; scanned ' + files.length + ' files');
process.exit(bad || breaks < 6 ? 1 : 0);
