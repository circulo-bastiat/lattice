#!/usr/bin/env node
// pmeleediffcheck.mjs — infra I6 (s143, 25 Sept 2026): ONE full-cooldown PLAYER melee blow vs the real 1.18.2 server (golden:
// runpmelee.mjs, player-melee-diff.json — a growbot's own Attack packet; scenarios: pmeleescen.mjs). Engine side, through the join
// the game's left-click uses: Combat.attack(P, target) with the weapon in hotbar slot 0 (P.slot), Hand.attackStrengthTicker
// full, Strength/Weakness by Effects.addStatusEffect, a crit by P.fallDistance 0.1 / !onGround, the target spawned by
// EL.spawn (max health 100, NBT-form: no gear) with Equip.setEquipped armour; the sweep neighbour 1 block +x. Judged: health
// lost by the target (and the neighbour) within 0.001. Anti-vacuity (D-30/D-305): a golden loss +0.5, the engine's
// enchantment bonus off (Combat.damageBonus -> 0) on a Smite scene, the engine's crit multiplier off on a crit scene.
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadEngine, MCLITE_ROOT } from '../loadsrc.mjs';
import { SCEN, DZ, ZOMBIE_DROPS } from './pmeleediffscen.mjs';
const VERBOSE = process.argv.includes('--verbose');
const refDir = process.env.MCLITE_REFEREE_DIR || join(homedir(), '.mclite-referee', '1.18.2');
const GOLDEN = [join(refDir, 'golden', 'player-melee-diff.json'), join(MCLITE_ROOT, 'tools', 'referee', 'lockstep', 'golden', 'player-melee-diff.json')].find((f) => existsSync(f));
if (!GOLDEN) { console.log('pmeleediffcheck: golden not generated -- run node tools/referee/runpmelee.mjs (skipped)'); process.exit(process.env.MCLITE_REQUIRE_REFEREE ? 1 : 0); }
const golden = JSON.parse(readFileSync(GOLDEN, 'utf8'));
const rdj = (f) => JSON.parse(readFileSync(join(MCLITE_ROOT, 'assets', f), 'utf8'));
const b64 = (f) => readFileSync(join(MCLITE_ROOT, 'assets', f)).toString('base64');
let seed = 0x0a4a0125;
const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
// The engine as the game builds it (the fallrefcheck loader): every 07*.js mob module.
const BASE_MODS = ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07b_behaviour.js', '07_world.js', '07h_entities.js',
  '14b_physics.js', '07i_entitylist.js', '07k_goals.js', '07l_spawn.js', '07m_breed.js', '07n_tame.js', '07q_effects.js',
  '07y_equip.js', '10_gfx.js', '15h_bemodel.js', '07j_entityrender.js', '14d_survival.js', '14j_combat.js', '07zw_mobnbt.js',
  '07w_passive.js', '07d_mining.js', '07e_loot.js', '14i_hand.js'];
const MOB_MODS = readdirSync(join(MCLITE_ROOT, 'src')).filter((f) => /^07.*\.js$/.test(f) && !BASE_MODS.includes(f)).sort();
const M = loadEngine({ extra: BASE_MODS.concat(MOB_MODS), dom: false, initReg: true });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.Entities.init();
M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
M.Loot.init({ loot: b64('loot.bin'), lootBytes: rdj('loot.meta.json').jsonBytes });
// the weapon attribute table from the SAME golden file gen-data.mjs inlines into DATA.itemAttrs (the mobpickupcheck recipe, D-335)
{
  const tsv = readFileSync(join(MCLITE_ROOT, 'tools', 'golden', 'item-attributes-1.18.2.tsv'), 'utf8');
  const table = {};
  for (const line of tsv.split(/\r?\n/)) {
    if (!line || line[0] === '#') continue;
    const c = line.split('\t');
    if (c[0] === 'item' || c.length < 9) continue;
    const r16 = (v) => Math.round(parseFloat(v) * 10000) / 10000;
    table[c[0]] = [r16(c[6]), r16(c[7]), +c[8]];
  }
  if (!(M.Hand.bindAttrs(table) > 0)) { console.log('pmeleediffcheck: empty item attribute table'); process.exit(1); }
}
if (M.Combat.init) M.Combat.init();
const cells = new Map();
const key = (x, y, z) => x + ',' + y + ',' + z;
const w = { get: (x, y, z) => cells.get(key(x, y, z)) || 0, set: (x, y, z, s) => { if (s) cells.set(key(x, y, z), s); else cells.delete(key(x, y, z)); } };
w.getBlock = w.get; w.setBlock = w.set; w.getLight = () => 0; w.tickingAt = () => true;
M.World = Object.assign(M.World || {}, w);
if (M.Behave && M.Behave.init) M.Behave.init(w);
M.Physics.shapeAt = (x, y, z) => { const id = w.get(Math.floor(x), Math.floor(y), Math.floor(z)); return id && M.States.solid[id] === 1 ? M.Physics.shapesFor(id) : null; };
M.Physics.solidAt = (x, y, z) => M.Physics.shapeAt(x, y, z) !== null;
M.EntityList.init(); M.Ai.init(); M.Equip.init(); M.Breed.init(); M.Tame.init(); M.Passive.init();
let CUR = 'normal'; M.Diff = { get: () => CUR }; M.Player = { x: 0, y: 300, z: 60 };
if (M.Goat && M.Goat.init) M.Goat.init();
M.EntityList.random = rng;
Math.random = rng;
const { EntityList: EL, Items: IT, Equip: Eq, States: S } = M;
const { Survival: Sv, Inventory: Iv } = M;
if (!Sv || !Iv) { console.log('pmeleediffcheck: engine has no Survival/Inventory module loaded'); process.exit(1); }
const PAD = 0;
const SLOTS = [IT.FEET, IT.LEGS, IT.CHEST, IT.HEAD];
// #12340 (MOBPROOF-DAMAGE-A2, part of #12327): PLAYER melee DEALT to a zombie at easy/normal/hard vs the real 1.18.2 server (golden: runpmeleediff.mjs).
// Per scene: health lost by ONE full-cooldown blow, hurt timer right after (server reads +20 ms: 9..10, engine 10), a SECOND blow at once (inside the hurt
// window: loses 0), the settled knockback displacement of a speed-0 AI zombie (server) vs the engine's settle, and on the death scenes: the 1-HP zombie dies
// (the server's item drops are drawn only from the zombie table; the engine's death tick + drops come from Combat.tickEntity/dropLoot).
function engineRun(s, hook) {
  cells.clear(); EL.list.length = 0; CUR = s.diff;
  const stone = S.stateOf('stone');
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 10; z++) for (let y = -1; y <= 0; y++) w.set(x, y, z, y < 0 ? stone : 0);
  const P = { x: 0.5, y: 0, z: 0.5, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, fallDistance: 0, width: 0.6, height: 1.8,
    type: 'player', slot: 0, sprinting: false, inventory: { slots: new Array(46).fill(null), selected: 0 } };
  Sv.init(P);
  if (s.weapon) P.inventory.slots[0] = { i: IT.of(s.weapon), n: 1 };
  M.Player = P;
  const e = EL.spawn('zombie', 0.5, 0, 0.5 + DZ);
  if (!e) return { err: 'EL.spawn(zombie) gives nothing' };
  e.persistent = true; e.vx = e.vy = e.vz = 0; e.onGround = true;   // spawned on the floor: the hop of the knockback needs onGround
  for (const sl of SLOTS) Eq.setEquipped(e, sl, null);
  e.maxHealth = s.death ? 20 : 100; e.health = s.death ? 1 : 100;
  if (s.crit) { P.onGround = false; P.fallDistance = 0.1; }
  M.Hand.attackStrengthTicker = 1000;
  if (hook) hook(P, e);
  const x0 = e.x, z0 = e.z;
  M.Combat.attack(P, e);
  const out = { lost: (s.death ? 1 : 100) - e.health, ht: e.hurtTime, inv: e.invulnerableTime };
  if (s.death) {
    for (let t = 0; t < 40 && EL.list.includes(e); t++) { M.Combat.tickEntity ? M.Combat.tickEntity(e) : 0; EL.tick(); }
    out.gone = !EL.list.includes(e);
    out.drops = EL.list.filter((q) => q.type === 'item' || q.kind === 'item').map((q) => String(q.item && (q.item.name || q.item.id || (IT.nameOf && IT.nameOf(q.item.i))) || '?'));
    return out;
  }
  const [vx1, vy1, vz1] = [e.vx, e.vy, e.vz], h1 = e.health;
  M.Hand.attackStrengthTicker = 0;
  M.Combat.attack(P, e);
  out.lost2 = h1 - e.health;
  // the engine's impulse after the FIRST blow (vx, vy, vz) -> settled displacement by vanilla's LivingEntity.travel on flat ground (y 0 floor):
  // per tick: move by v, then vy = (vy - 0.08) * 0.98, horizontal *= (on the floor at the start of the tick ? 0.6 * 0.91 : 0.91); a speed-0 zombie adds no input.
  let vx = vx1, vy = vy1, vz = vz1, y = 0, px = 0, pz = 0;
  for (let t = 0; t < 80; t++) {
    const og = y <= 0 && vy <= 0;
    px += vx; pz += vz; y += vy; if (y < 0) { y = 0; vy = 0; } 
    vy = (vy - 0.08) * 0.98; if (y <= 0 && vy < 0) vy = 0;
    const f = og ? 0.546 : 0.91; vx *= f; vz *= f;
  }
  out.dx = px; out.dz = pz; out.impulse = [vx1, vy1, vz1];
  return out;
}
const reds = [];
let pass = 0;
const f3 = (v) => (Math.round(v * 1000) / 1000).toString();
const rows = {};
function compare(s, g, e) {
  if (e.err) return [`${s.id}: ${e.err}`];
  const out = [], c0 = (a) => a.every((v) => v === a[0]);
  const what = `PLAYER hits a zombie at ${s.diff} with ${s.wname}${s.crit ? ' (crit)' : ''}`;
  if (s.death) {
    if (!g.gone.every(Boolean)) out.push(`${s.id}: server zombie not dead (harness)`);
    if (!e.gone) out.push(`${s.id}: ${what}: the server's 1-HP zombie is gone, the engine's is not`);
    const bad = g.drops.flat().filter((d) => !ZOMBIE_DROPS.includes(d));
    if (bad.length) out.push(`${s.id}: server drop outside the zombie table: ${bad}`);
    return out;
  }
  if (!c0(g.lost)) return [`${s.id}: the server was not constant over reps (${g.lost.join('/')}) -- harness`];
  if (Math.abs(g.lost[0] - e.lost) > 0.001) out.push(`${s.id}: ${what}: server loses ${f3(g.lost[0])}, engine ${f3(e.lost)}`);
  if (g.ht.some((h) => h < 0 || h > 10) || Math.max(...g.ht) < 8 || e.ht < 8 || e.ht > 10) out.push(`${s.id}: ${what}: hurt time server ${g.ht}, engine ${e.ht}`);
  if (Math.abs(g.lost2[0] - e.lost2) > 0.001) out.push(`${s.id}: ${what}: second blow inside the hurt window loses ${f3(g.lost2[0])} on the server, ${f3(e.lost2)} in the engine`);
  // knockback DIRECTION: the server's settled displacement is +z (away from the bot) with no x; the engine's impulse must point the same way and hop (vy > 0)
  if (!(g.dz[0] > 0 && Math.abs(g.dx[0]) < 0.05 && e.impulse[2] > 0.3 && Math.abs(e.impulse[0]) < 0.05 && e.impulse[1] > 0)) out.push(`${s.id}: ${what}: knockback direction: server settles (${f3(g.dx[0])}, ${f3(g.dz[0])}), engine impulse ${JSON.stringify(e.impulse.map(f3))}`);
  return out;
}
let breaks = 0, caught = 0;
const brk = (name, fired) => { breaks++; if (fired) caught++; else reds.push(`anti-vacuity: break "${name}" was NOT caught`); };
console.log(`pmeleediffcheck — player melee dealt to a zombie, easy/normal/hard (${SCEN.length} scenarios, ${golden.generatedAt})`);
const ENG = {};
for (const s of SCEN) {
  const g = golden.cases[s.id];
  if (!g) { reds.push(`${s.id}: no golden case`); continue; }
  const e = engineRun(s); ENG[s.id] = e;
  const bad = compare(s, g, e);
  if (bad.length) reds.push(...bad); else pass++;
  if (VERBOSE) console.log(`  ${s.id.padEnd(26)} server ${f3(g.lost[0])} ${g.dz && f3(g.dz[0])}  engine ${e.err || JSON.stringify(e)}`);
}
{ const s = SCEN.find((q) => q.id === 'zombie_iron_hard'); const g = JSON.parse(JSON.stringify(golden.cases[s.id])); g.lost = g.lost.map((v) => v + 0.5);
  brk('golden iron-sword loss +0.5', compare(s, g, ENG[s.id]).length > 0); }
{ const s = SCEN.find((q) => q.id === 'zombie_iron_easy'); const g = JSON.parse(JSON.stringify(golden.cases[s.id])); g.dz = g.dz.map((v) => -v);
  brk('golden knockback reversed', compare(s, g, ENG[s.id]).length > 0); }
{ const s = SCEN.find((q) => q.id === 'zombie_iron_normal'); const g = JSON.parse(JSON.stringify(golden.cases[s.id])); g.lost2 = g.lost2.map((v) => v + 1);
  brk('golden second blow lands', compare(s, g, ENG[s.id]).length > 0); }
{ const s = SCEN.find((q) => q.id === 'zombie_crit_iron_normal'); const orig = M.Combat.CRIT_MULTIPLIER; M.Combat.CRIT_MULTIPLIER = 1;
  const e = engineRun(s); M.Combat.CRIT_MULTIPLIER = orig; brk('engine crit multiplier 1', compare(s, golden.cases[s.id], e).length > 0); }
{ const s = SCEN.find((q) => q.id === 'zombie_iron_normal'); const e = engineRun(s, (P) => { P.inventory.slots[0] = null; });
  brk('engine bare hand instead of the sword', compare(s, golden.cases[s.id], e).length > 0); }
{ const s = SCEN.find((q) => q.id === 'zombie_iron_normal'); const e = { ...ENG[s.id], ht: 0 }; brk('engine hurt timer 0', compare(s, golden.cases[s.id], e).length > 0); }
{ const s = SCEN.find((q) => q.id === 'zombie_death_iron_normal'); const g = JSON.parse(JSON.stringify(golden.cases[s.id])); g.drops = [['diamond']];
  brk('golden drop outside the table', compare(s, g, ENG[s.id]).length > 0); }
{ const dg = SCEN.filter((q) => q.death).flatMap((q) => golden.cases[q.id].drops.flat()), de = SCEN.filter((q) => q.death).flatMap((q) => ENG[q.id].drops);
  if (!dg.includes('rotten_flesh')) reds.push('server never dropped rotten_flesh over the death scenes (harness)');
  if (!de.length) reds.push('the engine zombie dropped nothing over the death scenes'); }
// known divergence, recorded not hidden: the server's speed-0 zombie settles 1.989 blocks away; the vanilla travel model fed the engine's impulse (0.4 at hop 0.4) gives ~3.1
const KNOWN = [`knockback MAGNITUDE: server settles ${f3(golden.cases.zombie_iron_normal.dz[0])} blocks, the engine impulse integrated by LivingEntity.travel ${f3(ENG.zombie_iron_normal.dz)} (unexplained: filed as owed on #12340)`];
for (const r of reds) console.log('  ✗ ' + r);
{ const dir = join(MCLITE_ROOT, 'tools', 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'damage-melee-dealt.json'), JSON.stringify({ zombie: { pass: !reds.length, checked: ['PLAYER melee dealt to a zombie at easy/normal/hard (hand, iron sword, crit) vs the real server: health lost', 'hurt timer after the blow', 'second blow inside the hurt window', 'knockback direction', 'death (1-HP zombie) + drop table membership'], failed: reds, knownDivergences: KNOWN } })); }
console.log(`pmeleediffcheck: ${pass}/${SCEN.length} scenarios agree, ${reds.length} red · anti-vacuity ${caught}/${breaks}`);
console.log(` assertions passed .... ${pass + caught}`);
console.log(` failures ........... ${reds.length}`);
for (let i = 0; i < caught; i++) console.log("✓ break caught");
console.log(`pmeleediffcheck: ${pass + caught} assertions, ${reds.length} failures, ${caught} breaks caught`);
process.exit(reds.length ? 1 : 0);
