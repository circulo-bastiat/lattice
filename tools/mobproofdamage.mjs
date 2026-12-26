// #13562 (part of #9188): mobproof DAMAGE dimension producer, EXPLOSION source. node tools/mobproofdamage.mjs [outdir] -> <outdir>/damage-src-explosion.json (#14534: never damage.json; mobdamageproof folds the failures in)
// Per roster mob, through the real path (EntityList.spawn -> Explosion.damageEntities -> Combat.hurt -> Combat.tickEntity), a TNT-power (4) blast
// 3 blocks away, recorded tick by tick (health, hurtTime, invulnerableTime, knockback vector, death) against the vanilla rules from .decomp:
//   Explosion.collectBlocksAndDamageEntities: s=(1-dist/diameter)*exposure, dmg=floor((s*s+s)/2*7*diameter+1), knockback = dir*transformExplosionKnockback(s)
//   (NO knockback-resistance term in 1.18.2), LivingEntity.damage: timeUntilRegen 20 / hurt window 10, armor absorb (explosion is not bypassArmor),
//   a 2nd blast inside the window only deals the excess over lastDamageTaken, ShulkerEntity.setVelocity no-op, Entity.isImmuneToExplosion false
//   except ArmorStandEntity (isInvisible). Non-living roster rows are proven from the engine path they take, never skipped.
// pass stays false while the real-server per-mob lockstep (lane explosiondamage covers the zombie only) is in notCovered. Not wired (#9189).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { absorb, loadData as loadBase, sliceRoster as _s } from './mobproof/damage-slice-24-46.mjs';
import { loadData as loadWither } from './mobproof/damage-slice-70-91.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
const rd = (p) => readFileSync(p, 'utf8');
export async function load() {
  const { loadEngine } = await import('./loadsrc.mjs'), ROOT = join(HERE, '..');
  const M = loadEngine({ extra: ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07_world.js', '07h_entities.js', '09b_sky.js', '14b_physics.js', '07y_equip.js', '07i_entitylist.js', '07l_spawn.js', '14i_hand.js', '14j_combat.js', '14d_survival.js', '07zj_goat.js', '07zj_fox.js', '07za_explosion.js', '07zzn_endcrystal.js'] });
  M.DATA = Object.assign({}, M.DATA, { entities: JSON.parse(rd(join(ROOT, 'assets', 'entities.json'))) });
  const meta = JSON.parse(rd(join(ROOT, 'assets', 'items.meta.json'))); M.Items.init({ items: readFileSync(join(ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
  M.Entities.init(); M.EntityList.init(); M.Equip.init(); M.Hand.init(); M.Combat.init(); M.Explosion.init && M.Explosion.init();
  return M;
}
export const roster = () => Object.keys(JSON.parse(rd(join(HERE, 'mobl3-mobs.json'))).mobs);
export const NOT_COVERED = ['real-server per-mob tick-by-tick explosion rows (lane explosiondamage covers the zombie only; one lane per mob owed)'];
const ALIAS = { llama_decor: 'llama', fish: 'cod' };
const DIAM = 8, FACT = 7;
export function data() { const d = loadBase(), w = loadWither(); d.armor = Object.assign({}, w.armor);
  const zp = rd(join(HERE, '..', '.decomp', 'net', 'minecraft', 'entity', 'mob', 'ZombifiedPiglinEntity.java'));   // createZombifiedPiglinAttributes() = ZombieEntity.createZombieAttributes() + adds that do not touch armor (field_23724)
  if (/createZombifiedPiglinAttributes\(\) \{\s*return ZombieEntity\.createZombieAttributes\(\)/.test(zp) && !/field_23724/.test(zp.split('createZombifiedPiglinAttributes')[1].split('}')[0])) d.zombieAttr.add('zombified_piglin');
  return d; }
export function prove(M, rosterList, d, mutate) {
  const out = {}, Ex = M.Explosion, Cb = M.Combat, W = M.World, CH = M.CH, STONE = M.States.stateOf('stone') | 0;
  const fresh = () => { M.EntityList.clear(); W.init(1); for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) { const c = W.makeChunk(cx, cz); c.state = CH.GENERATED; W.chunks.set(W.key(cx, cz), c); } for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) W.setBlock(x, 60, z, STONE); };
  Ex.init && Ex.init();
  if (mutate) mutate(M);
  for (const m of rosterList) {
    const failed = [], nc = NOT_COVERED.slice(); let checked = 0;
    const no = (c, t) => { checked++; if (!c) failed.push(t); return !!c; };
    const name = ALIAS[m] || m;
    const spawn = (hp) => { fresh(); const e = M.EntityList.spawn(name, 0.5, 61, 0.5); if (e && e.maxHealth !== undefined) { e.maxHealth = e.health = hp; e.invulnerableTime = 0; e.hurtTime = 0; e.lastHurt = 0; e.absorption = 0; e.vx = e.vy = e.vz = 0; } return e; };
    if (m === 'player_slim') { nc.push('player_slim: skin variant of player, no EntityType; the player takes Explosion.damageEntities through Survival.hurt (own path, lockstep-explosiondamage owes a player row)'); out[m] = { pass: false, checked, notCovered: nc, failed }; continue; }
    const e0 = spawn(1000);
    if (!no(!!e0, 'spawn failed')) { out[m] = { pass: false, checked, notCovered: nc, failed }; continue; }
    if (e0.maxHealth === undefined || name === 'armor_stand') {   // non-living: proven from the engine path, never a silent skip
      if (name === 'armor_stand') {
        fresh(); const s1 = M.EntityList.spawn('armor_stand', 0.5, 61, 0.5);
        Ex.damageEntities(null, 3.5, 61, 0.5, 4); no(s1.removed === true || (s1.health !== undefined && s1.health <= 0) || s1.dead, 'visible armor stand survived a TNT blast');
        fresh(); const s2 = M.EntityList.spawn('armor_stand', 0.5, 61, 0.5); s2.invisible = true; s2.vx = 0; Ex.damageEntities(null, 3.5, 61, 0.5, 4);
        no(!s2.removed && !s2.vx, 'invisible armor stand (ArmorStandEntity.isImmuneToExplosion) took the blast');
      } else {
        fresh(); const e = M.EntityList.spawn(name, 0.5, 61, 0.5); e.vx = 0; const h = Ex.damageEntities(null, 3.5, 61, 0.5, 4);
        nc.push(`${m}: not a LivingEntity; engine explosion hits=${h}, vx after=${e.vx || 0} (vanilla shoves every entity in the box; own path)`);
      }
      out[m] = { pass: false, checked, notCovered: nc, failed };
      continue;
    }
    const armor = (d.zombieAttr.has(name) ? 2 : 0) || d.armor[name] || 0;
    // tick-by-tick: blast at t=2, second blast at t=5 (inside the window), 14 ticks
    const e = spawn(1000), rows = []; const cx = 3.5, cy = 61, cz = 0.5;
    const eye = e.y + (Cb.eyeHeightOf ? Cb.eyeHeightOf(e) : e.height * 0.85);
    const frac = Math.hypot(e.x - cx, e.y - cy, e.z - cz) / DIAM, expo = Ex.getExposure(cx, cy, cz, e), s = (1 - frac) * expo;
    const dmg = Math.floor((s * s + s) / 2 * FACT * DIAM + 1);
    const ix = e.x - cx, iy = eye - cy, iz = e.z - cz, il = Math.hypot(ix, iy, iz);
    for (let t = 0; t < 14; t++) {
      if (t === 2 || t === 5) Ex.damageEntities(null, cx, cy, cz, 4);
      rows.push({ t, health: e.health, hurt: e.hurtTime, inv: e.invulnerableTime, vx: e.vx });
      Cb.tickEntity(e);
    }
    if (!no(s > 0, `exposure 0 at 3 blocks (${expo})`)) { out[m] = { pass: false, checked, notCovered: nc, failed }; continue; }
    const hit = absorb(dmg, armor, 0);
    no(rows[1].health === 1000 && rows[1].hurt === 0, 'hurt before the blast');
    no(Math.abs(1000 - rows[2].health - hit) < 1e-3, `blast damage: took ${1000 - rows[2].health} vs ${hit} (raw ${dmg}, armor ${armor})`);
    no(rows[2].hurt === 10 && rows[2].inv === 20, `hurt window after blast: hurt ${rows[2].hurt} inv ${rows[2].inv}`);
    no(rows[3].hurt === 9 && rows[3].inv === 19, `hurt window counts down: ${rows[3].hurt}/${rows[3].inv}`);
    no(rows[5].health === rows[4].health, `2nd equal blast inside the window was not swallowed: ${rows[4].health} -> ${rows[5].health}`);
    no(rows[12].hurt === 0 && rows[12].inv === 10, `window at t=12: ${rows[12].hurt}/${rows[12].inv}`);
    const wantVx = name === 'shulker' ? 0 : ix / il * s;   // ShulkerEntity.setVelocity no-op; NO knockbackResistance term (1.18.2 Explosion)
    no(Math.abs(rows[2].vx - wantVx) < 1e-9, `explosion knockback vx ${rows[2].vx} vs ${wantVx} (kbRes ignored)`);
    // death: 1 health dies to the blast
    const k = spawn(1); Ex.damageEntities(null, cx, cy, cz, 4);
    no(k.health <= 0 || k.dead || k.removed || k.deathTime > 0 || k.dying, `1-health mob survived the blast (health ${k.health})`);
    out[m] = { pass: failed.length === 0 && nc.length === 0, checked, notCovered: nc, failed, rows: rows.slice(0, 4) };
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const M = await load();
  const res = prove(M, roster(), data());
  const dir = process.argv[2] || join(HERE, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
  res.__sha = process.env.MCLITE_SHA || undefined;
  writeFileSync(join(dir, 'damage-src-explosion.json'), JSON.stringify(res, null, 1));
  let bad = 0; for (const m of roster()) if (res[m].failed.length) { bad++; console.log(`FAIL ${m}: ${res[m].failed.slice(0, 4).join(' | ')}`); }
  try { const t = (await import('node:child_process')).execFileSync(process.execPath, [join(HERE, 'mobproofdamagecheck.mjs')], { encoding: 'utf8' }); console.log(t.trim().split('\n').pop()); } catch (x) { console.log('mobproofdamage: break check FAILED'); bad++; }
  console.log(`mobproof damage (explosion): ${roster().length} mobs, ${bad} with failures`);
  process.exit(bad ? 1 : 0);
}
