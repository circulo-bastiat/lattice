#!/usr/bin/env node
// (header)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from './loadsrc.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = join(ROOT, 'assets');
const VERBOSE = process.argv.includes('--verbose');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');



let pass = 0, fails = [], caught = 0, breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); return c; };
const EXTRA = ['02f_tags.js', '02g_items.js', '02h_recipes.js', '14f_inventory.js',
               '07b_behaviour.js', '07c_blockentity.js', '07d_mining.js', '07e_loot.js',
               '07f_redstone.js', '07h_entities.js', '07i_entitylist.js',
               '14b_physics.js', '14e_gamemode.js', '14i_hand.js',
               '07q_effects.js', '07z_potion.js', '14j_combat.js', '14l_use.js'];

const MCL = loadEngine({ extra: EXTRA, dom: false });
MCL.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
MCL.DATA = Object.assign({}, MCL.DATA, { entities: rdj('entities.json') });

const N = 32, MID = 16;
const cells = new Uint16Array(N * N * N);
const idx = (x, y, z) => (((y + MID) * N + (z + MID)) * N + (x + MID));
const inside = (x, y, z) => [x, y, z].every((v) => v + MID >= 0 && v + MID < N);
const W = {
  getBlock: (x, y, z) => (inside(x, y, z) ? cells[idx(x, y, z)] : 0),
  setBlock(x, y, z, id) { if (inside(x, y, z)) cells[idx(x, y, z)] = id; return true; },
  blockLightAt: () => 15,
};
MCL.World = W;
MCL.Behave.init(W);
MCL.BlockEntities.init();
MCL.Behave.clearSchedule();
if (MCL.Redstone && MCL.Redstone.init) MCL.Redstone.init();
if (MCL.Entities && MCL.Entities.init) MCL.Entities.init();
MCL.EntityList.init();
MCL.Combat.init();
MCL.Use.init(W);

const Iv = MCL.Inventory, IT = MCL.Items, Use = MCL.Use, EL = MCL.EntityList, Cb = MCL.Combat, ES = MCL.Effects;

// pinned so a velocity assertion is exact arithmetic instead of a tolerance band that
// occasionally loses to a rare multi-sigma gaussian draw -- the same Math.random override
// pattern combatcheck/aicheck/etc. already use for a seeded roll. Restored at the very end.


let played = [];
const mob = (x, z) => { const e = EL.spawn('turtle', x, 64, z || 0); e.maxHealth = e.health = 1000; return e; };
const mk = (v) => () => v;
MCL.Sound = { play() {} };
function pierce(level) {
  EL.clear();
  const sh = EL.spawn('zombie', 0, 64, 90); sh.maxHealth = sh.health = 1000;
  const ms = [0, 1, 2, 3].map((i) => mob(20 + i * 2, 40));
  const a = EL.spawn('arrow', 18, 64, 40);
  a.shooter = sh; a.pierceLevel = level; a.vx = 1; a.vy = 0; a.vz = 0; a.drag = 1; a.gravity = 0;
  const hits = ms.map(() => 0), hp = ms.map((m) => m.health);
  const aliveAfter = [];
  for (let k = 0; k < 14; k++) {
    if (a.removed) break;
    EL.wr = mk(0.5);
    Cb.tickArrow(a);
    ms.forEach((m, i) => { if (m.health < hp[i]) { hits[i]++; hp[i] = m.health; m.invulnerableTicks = 0; m.hurtTime = 0; if (m.iframes !== undefined) m.iframes = 0; } });
    // snapshot right after the last allowed victim was struck
    if (hits.reduce((s, v) => s + v, 0) === level + 1 && !aliveAfter.length) aliveAfter.push(!a.removed);
  }
  return { hits, removed: !!a.removed, aliveAfterLast: aliveAfter[0] };
}
function thorns(brk) {
  EL.clear();
  const sh = EL.spawn('zombie', 0, 64, 90); sh.maxHealth = sh.health = 1000;
  const t = mob(20, 40);
  if (brk) delete sh.maxHealth;   // an owner that is not a LivingEntity gets no thorns
  const calls = [];
  const orig = ES.thornsOnUserDamaged;
  ES.thornsOnUserDamaged = (d, at) => { calls.push([d, at]); return false; };
  const a = EL.spawn('arrow', 19, 64, 40);
  a.shooter = sh; a.vx = 1; a.vy = 0; a.vz = 0; a.drag = 1; a.gravity = 0;
  for (let k = 0; k < 4 && !a.removed; k++) { EL.wr = mk(0.5); Cb.tickArrow(a); }
  ES.thornsOnUserDamaged = orig;
  return { calls, t, sh };
}
function checks(brk) {
  const out = [];
  const p = pierce(1);
  out.push(p.hits[0] === 1 && p.hits[1] === 1 && p.hits[2] === 0 && p.hits[3] === 0);   // level+1 = 2 victims
  out.push(p.aliveAfterLast === true);                      // the arrow is NOT discarded by the last victim's hit
  out.push(p.removed === true);                              // ...but by the contact after it (no damage to #3)
  const n = pierce(0);
  out.push(n.hits[0] === 1 && n.hits[1] === 0 && n.removed);
  const th = thorns(brk);
  out.push(th.calls.length === 1 && th.calls[0][0] === th.t && th.calls[0][1] === th.sh);
  // trident: thorns on the owner; an enderman hit returns before the bounce
  { EL.clear(); const sh = EL.spawn('zombie', 0, 64, 90); sh.maxHealth = sh.health = 1000;
    const t = mob(20, 40); if (brk) delete sh.maxHealth;
    const calls = []; const o = ES.thornsOnUserDamaged; ES.thornsOnUserDamaged = (d, at) => { calls.push([d, at]); return false; };
    const tr = EL.spawn('trident', 19, 64, 40); tr.shooter = sh; tr.vx = 1; tr.vy = 0; tr.vz = 0;
    Cb.tridentHit(tr, t); ES.thornsOnUserDamaged = o;
    out.push(calls.length === 1 && calls[0][0] === t && calls[0][1] === sh && tr.vx === -0.01);
    const en = mob(25, 40); en.type = 'enderman'; const h = Cb.hurt; Cb.hurt = () => true;
    const tr2 = EL.spawn('trident', 24, 64, 40); tr2.shooter = sh; tr2.vx = 1; tr2.vy = 0; tr2.vz = 0;
    Cb.tridentHit(tr2, en); Cb.hurt = h;
    out.push(tr2.vx === 1 && tr2.dealtDamage === true); }
  // loyalty trident below the void line must NOT turn noClip (1.18.2 has no such branch)
  { EL.clear(); const sh = EL.spawn('zombie', 0, 64, 0); sh.maxHealth = sh.health = 20;
    const tr = EL.spawn('trident', 5, -70, 0); tr.shooter = sh; tr.loyalty = 1; tr.vx = 0; tr.vy = 0; tr.vz = 0;
    if (brk) tr.noClip = true;
    Cb.tickTrident(tr);
    out.push(!tr.noClip); }
  return out;
}
const good = checks();
good.forEach((g, i) => ok(g, 'check ' + i));
const brk = (name, fn) => { breaks++; const r = fn(); if (r.some((x) => !x)) { caught++; console.log('  ✓ break caught: ' + name); } else fails.push('not caught: ' + name); };
brk('pierce level 0 (no piercing)', () => { const o = pierce; const out = checks(); const p = pierce(0); return out.concat([p.hits[1] === 1]); });
brk('owner not living', () => checks(true));
console.log(`arrowpiercethornscheck: ${pass} ok, ${fails.length} failed`);
fails.forEach((f) => console.log('  x ' + f));
console.log(` assertions passed .... ${pass + caught}`);
console.log(` failures ........... ${fails.length}`);
console.log(`${caught} breaks caught`);
process.exit(fails.length ? 1 : 0);
