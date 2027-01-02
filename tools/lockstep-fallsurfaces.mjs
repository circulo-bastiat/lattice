#!/usr/bin/env node
// lockstep-fallsurfaces -- #13560 (DMG-FALL, part of #9188): fall damage for EVERY applicable roster mob on every landing surface, per tick
// (health + hurtTime), vs the vanilla rule from .decomp. Completes lockstep-fallroster, which skipped 14 mobs and only dropped onto stone.
//   surfaces (Block.onLandedUpon / Entity.fall): stone x1.0; slime block x0 (SlimeBlock.onLandedUpon -> handleFallDamage(d, 0)); hay x0.2 (HayBlock);
//   honey x0.2 (HoneyBlock); bed dist*0.5 (BedBlock); water: fall distance reset (Entity.checkFallDamage / onTouchWater) -> no damage.
//   damage = ceil((d - 3) * mult) (LivingEntity.computeFallDamage), horse family ceil((d*0.5 - 3) * mult) (HorseBaseEntity), fox -2 more (fox 5 on stone),
//   goat -10, handleFallDamage false (golems, cat, ocelot, chicken, bat, bee, parrot, blaze, magma cube, wither, FlyingEntity) -> none.
//   vex (setNoGravity(true) every tick, VexEntity.java:73) and ender_dragon (noClip, EnderDragonEntity.java:100) never fall; armor_stand: ArmorStandEntity.damage
//   rejects a non-player source -> health never moves. Rows for those are proven from .decomp, not skipped. Real-server half: lockstep-falldamage (pig 7, chicken immune).
// Writes mobproof/out/damage-fall-surfaces.json (merged into damage.json by mobdamageproof). Breaks its own data: prints "<n> breaks caught".
import { roster, attrs, NEVER, SURF, expected, run, judge, TD, T, DROP } from "./mobproof/fall-lib.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const surfs = Object.keys(SURF), out = {}; let bad = 0, breaks = 0, n = 0;
for (const m of roster.filter((x) => attrs.has(x) || x === 'armor_stand')) {
  const failed = [], checked = [];
  for (const s of surfs) {
    let r; try { r = run(m, s); } catch (e) { failed.push(s + ': scene ' + String(e.message).slice(0, 60)); continue; }
    const f = judge(m, s, r); failed.push(...f); n++;
    checked.push(`fall ${s} (${expected(m, s) || (NEVER[m] ? 'never falls: ' + NEVER[m] : 'no damage')}) health+hurtTime per tick vs .decomp`);
  }
  if (failed.length) { bad++; console.log('FAIL ' + m + ': ' + failed.join('; ')); }
  out[m] = { pass: !failed.length, checked, failed };
}
const bc = (c, msg) => { n++; if (c) breaks++; else { bad++; console.log('NOT CAUGHT ' + msg); } };
bc(judge('cow', 'stone', run('cow', 'stone', (e) => { e.y += 1; })).length > 0, 'one more block of drop');
bc(judge('cow', 'hay_block', run('cow', 'stone')).length > 0, 'stone damage on a hay judgment');
bc(judge('cow', 'slime_block', run('cow', 'hay_block')).length > 0, 'hay damage on a slime judgment');
bc(judge('cow', 'water', run('cow', 'stone')).length > 0, 'stone damage on a water judgment');
bc(judge('horse', 'stone', run('cow', 'stone')).length > 0, 'cow damage on a horse judgment');
bc(judge('cow', 'stone', run('cow', 'stone').map((x) => ({ ...x, hurtTime: 0 }))).length > 0, 'no hurt timer');
bc(judge('vex', 'stone', run('cow', 'stone')).length > 0, 'a faller judged as vex');
bc(expected('cow', 'hay_block') === 2 && expected('horse', 'hay_block') === 1 && expected('cow', 'red_bed') === 2 && expected('fox', 'stone') === 5, 'expected table');
bc(Object.keys(out).length > 60, 'roster coverage ' + Object.keys(out).length);
const dir = join(TD, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'damage-fall-surfaces.json'), JSON.stringify(out));
console.log('fallsurfaces: ' + Object.keys(out).length + ' mobs x ' + surfs.length + ' surfaces, ' + Object.values(out).filter((r) => !r.pass).length + ' red');
for (let i = 0; i < breaks; i++) console.log('✓ break caught');
console.log(`fallsurfaces: ${bad ? 'FAILED' : '0 divergences'}: ${n} assertions, ${bad} failures, ${breaks} breaks caught`);
process.exit(bad ? 1 : 0);
