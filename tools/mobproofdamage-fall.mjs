// #13963 (part of #13560 / #9188): mobproof DAMAGE dimension producer, FALL source. node tools/mobproofdamage-fall.mjs [outdir] -> <outdir>/damage-src-fall.json (#14534: never damage.json; mobdamageproof folds the failures in)
// One row per roster mob (all 91 of tools/mobl3-mobs.json), stamped __sha. Living mobs are dropped 10 blocks through the real path
// (EntityList.spawn -> Physics.landed -> Combat.spendFall -> Combat.hurt) onto stone / slime / hay / honey / bed / water and recorded tick by tick
// (health, hurtTime, invulnerableTime, pos, death), judged by the shared rules of lockstep-fallsurfaces (mobproof/fall-lib.mjs, vanilla rule from .decomp).
// Immune mobs (handleFallDamage false: chicken, bat, parrot, cat, ocelot, golems, bee, blaze...), vex/ender_dragon/armor_stand and non-living entities get a
// row PROVEN from .decomp: the citing file:line of the override (or the Entity/LivingEntity default) is recorded in `proof` and re-read from disk. Never a skip.
// pass stays false while the real-server per-mob lockstep (lane falldamage: pig, chicken only; -b #13964) is in notCovered. Not wired (#9189).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { roster as rosterOf, attrs, fallRows, NEVER, IMMUNE, SURF, expected, runRows, judge } from './mobproof/fall-lib.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), DECOMP = join(HERE, '..', '.decomp');
export const ALIAS = { fish: 'cod', llama_decor: 'llama' };
export const roster = () => rosterOf;
const files = new Map(); (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.java')) files.set(f.slice(0, -5), p); } })(join(DECOMP, 'net', 'minecraft', 'entity'));
const lineOf = (cls, re) => { const p = files.get(cls); if (!p) return null; const L = readFileSync(p, 'utf8').split('\n'); for (let i = 0; i < L.length; i++) if (re.test(L[i])) return `${p.slice(DECOMP.length + 1)}:${i + 1}`; return null; };
// the decomp citation that makes a no-damage row true; null = nothing cited = the row fails
export const proofFor = (m, rows = fallRows) => {
  const r = rows.get(ALIAS[m] || m); if (!r) return null;
  if (NEVER[m]) { const re = { vex: /setNoGravity\(true\)/, ender_dragon: /noClip\s*=\s*true/, armor_stand: /boolean damage\(/ }[m]; return lineOf(r[1], re); }
  if (m === 'goat') return lineOf('GoatEntity', /computeFallDamage/);
  if (r[2] === 'false') return lineOf(r[3], /boolean handleFallDamage/);
  return null;
};
export const NOT_COVERED = ['real-server per-mob tick-by-tick fall rows (lane falldamage covers pig 7 and chicken immune only; one lane per mob owed, #13964)'];
export function prove(R = roster(), o = {}) {
  const rows = o.fallRows || fallRows, runner = o.runRows || runRows, judger = o.judge || judge, out = {};
  for (const m of R) {
    const failed = [], nc = NOT_COVERED.slice(), checked = [], name = ALIAS[m] || m; let proof = null, surfaces = null;
    if (m === 'player' || m === 'player_slim') { nc.push(`${m}: the player falls through Survival/Player (own path, lockstep-falldamage player row), not an EntityList mob`); out[m] = { pass: false, checked, notCovered: nc, failed }; continue; }
    if (!attrs.has(name) && m !== 'armor_stand') {   // not a LivingEntity: no health to lose; proven from the class declaration
      const r = rows.get(m), cls = r && r[1], decl = cls && lineOf(cls, /^public (abstract )?class \w+ extends/), p = files.get(cls || '');
      const living = p && /extends (LivingEntity|MobEntity|PathAwareEntity|AnimalEntity|HostileEntity)\b/.test(readFileSync(p, 'utf8').split('\n')[+decl.split(':').pop() - 1] || '');
      if (!r || !decl || living) failed.push(`${m}: no .decomp proof that it is a non-living entity (${r ? decl : 'no fall row'})`); else { proof = decl; checked.push(`${m}: not a LivingEntity (${decl}) -> Entity.handleFallDamage hurts no health`); }
      if (m === 'boat') nc.push('boat: BoatEntity.fall (:786-813) breaks the boat and hurts passengers on a >3 block fall (own lane)');
      out[m] = { pass: false, checked, notCovered: nc, failed, proof }; continue;
    }
    surfaces = {};
    for (const s of Object.keys(SURF)) {
      let tr; try { tr = runner(name, s); } catch (e) { failed.push(`${s}: scene ${String(e.message).slice(0, 60)}`); continue; }
      const f = judger(name, s, tr.map((x) => ({ health: x.health, hurtTime: x.hurtTime })));
      failed.push(...f);
      surfaces[s] = { want: expected(name, s), rows: tr.slice(0, 40).map((x, t) => ({ t, health: x.health, hurtTime: x.hurtTime, invulnerableTime: x.invulnerableTime, pos: x.pos, dead: x.health <= 0 })) };
      checked.push(`fall ${s}: ${surfaces[s].want} per tick vs .decomp`);
    }
    if (IMMUNE(name) || (m === 'armor_stand')) { proof = proofFor(m, rows); if (!proof) failed.push(`${m}: immune/never-falls row without a .decomp citation`); else checked.push(`${m}: no fall damage proven at ${proof}`); }
    out[m] = { pass: false, checked, notCovered: nc, failed, proof, surfaces };
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const res = prove(); const dir = process.argv[2] || join(HERE, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
  res.__sha = process.env.MCLITE_SHA || undefined;
  writeFileSync(join(dir, 'damage-src-fall.json'), JSON.stringify(res, null, 1));
  let bad = 0; for (const m of roster()) if (res[m].failed.length) { bad++; console.log(`FAIL ${m}: ${res[m].failed.slice(0, 3).join(' | ')}`); }
  console.log(`mobproof damage (fall): ${roster().length} mobs, ${bad} with failures`);
  process.exit(bad ? 1 : 0);
}
