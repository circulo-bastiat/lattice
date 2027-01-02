#!/usr/bin/env node
// equip13445check.mjs — #13445 (AUDIT-B-7 R7): line-by-line .decomp comparison of 07v_spell.js and 07y_equip.js; each
// deviation found is pinned through its real entry point and every fix is reverted by a source break that must fail:
//   SP.isTeammate        EvokerEntity.java:107-109  an illager is a teammate only when BOTH have no scoreboard team
//   SP.wololoCandidates  Box.expand(16,4,16).intersects is STRICT (a sheep exactly on the edge is out)
//   Eq.initDrowned       DrownedEntity.initialize: super.initialize (equipment + enchants) THEN the shell roll
//   Eq.prefersNewDamageableItem  MobEntity.java:622-630 hasNbt is true for a damaged stack
//   Eq.tickPickup        ItemEntity.cannotPickup() is pickupDelay only; `owner` never gates a mob's loot()
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const ASSETS = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const b64 = (f) => readFileSync(join(ASSETS, f)).toString('base64');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const EXTRA = ['02f_tags.js', '02g_items.js', '14f_inventory.js', '07_world.js', '14i_hand.js', '14j_combat.js', '07zzo2_scoreboard.js', '07v_spell.js', '07y_equip.js'];
function trial(patch) {
  const M = loadEngine({ extra: EXTRA, dom: false, patch: patch ? (f, s) => (f === '07y_equip.js' || f === '07v_spell.js' ? patch(s) : s) : undefined });
  M.Items.init({ items: b64('items.bin'), itemsBytes: rdj('items.meta.json').rawBytes });
  M.Equip.init();
  const Eq = M.Equip, IT = M.Items, SP = M.Spell, o = {};
  const st = (n, d) => { const s = M.Inventory.stack(n, 1, 0, null); if (d) s.d = d; return s; };
  // EvokerEntity.isTeammate
  const evoker = { type: 'evoker', x: 0, y: 0, z: 0 }, vind = { type: 'vindicator' }, vindT = { type: 'vindicator', team: { n: 'red' } };
  o.illagerNoTeam = SP.isTeammate(evoker, vind) === true;
  o.illagerTeamed = SP.isTeammate(evoker, vindT) === false && SP.isTeammate({ type: 'evoker', team: { n: 'x' } }, vind) === false;
  o.zombieNot = SP.isTeammate(evoker, { type: 'zombie' }) === false;
  // wololo box edge
  const e = { type: 'evoker', x: 0, y: 10, z: 0, w: 0.6, h: 1.95 };
  const sheep = (y) => ({ type: 'sheep', x: 0, y, z: 0, w: 0.9, h: 1, woolColor: 'blue' });
  o.wololoEdge = SP.wololoCandidates(e, [sheep(5)]).length === 0 && SP.wololoCandidates(e, [sheep(5.5)]).length === 1 &&
    SP.wololoCandidates(e, [sheep(10 + 1.95 + 4)]).length === 0 && SP.wololoCandidates(e, [sheep(10 + 1.95 + 3.5)]).length === 1;
  // drowned draw order
  const log = []; const d = { type: 'drowned', x: 0, y: 0, z: 0 };
  Eq.updateEnchantments = () => log.push('ench'); Eq.halloweenHead = () => log.push('head');
  Eq.initDrowned(d, () => { log.push('r'); return 0.99; });
  o.drownOrder = log.join(',') === 'r,r,ench,head,r';
  // prefersNewDamageableItem: a damaged stack has NBT in vanilla
  o.dmgPrefers = Eq.prefersNewDamageableItem(st('bow', 5), st('bow', 0)) === true &&
    Eq.prefersNewDamageableItem(st('bow', 0), st('bow', 0)) === false &&
    Eq.prefersNewDamageableItem(st('bow', 5), st('bow', 5)) === false &&
    Eq.prefersNewDamageableItem(st('bow', 0), st('bow', 5)) === true;
  // pickup ignores ItemEntity.owner
  const zed = { type: 'zombie', canPickUpLoot: true, x: 0, y: 0, z: 0, width: 0.6, height: 1.95, uuid: 'u1' };
  const item = { type: 'item', item: IT.of('iron_helmet'), count: 1, x: 0.2, y: 0, z: 0.2, width: 0.25, height: 0.25, itemOwner: 'someone-else' };
  M.EntityList = { ready: true, list: [item], remove: () => { item.removed = true; }, dropStack() {} };
  Eq.tickPickup(zed, () => 0.5);
  o.ownerIgnored = !!Eq.getEquipped(zed, IT.HEAD);
  return o;
}
const A0 = trial(null);
for (const k of Object.keys(A0)) ok(A0[k], 'scenario ' + k);
const BR = [
  ['teamless', "return !(SB && SB.entityTeam && (SB.entityTeam(owner) || SB.entityTeam(t)));", 'return true;', ['illagerTeamed']],
  ['woly', 'if (o.y + (o.h || 1.3) <= e.y - 4 || o.y >= e.y + (e.h || 1.95) + 4) continue;', 'if (o.y + (o.h || 1.3) < e.y - 4 || o.y > e.y + (e.h || 1.95) + 4) continue;', ['wololoEdge']],
  ['shellfirst', '    Eq.updateEnchantments(e, rnd);\n    Eq.halloweenHead(e, rnd);\n    if (IT && IT.ready && !Eq.getEquipped(e, IT.OFFHAND)', '    if (IT && IT.ready && !Eq.getEquipped(e, IT.OFFHAND)', ['drownOrder']],
  ['nbt', 'var aNbt = aKeys || aDmg > 0, bNbt = bKeys || bDmg > 0;', 'var aNbt = aKeys, bNbt = bKeys;', ['dmgPrefers']],
  ['owner', '|| !(o.count > 0)) continue;', '|| !(o.count > 0) || (o.itemOwner && o.itemOwner !== e.uuid)) continue;', ['ownerIgnored']],
];
for (const [key, a, b, expect] of BR) {
  breaks++; let hit = false, X;
  try { X = trial((s) => { if (s.includes(a)) { hit = true; return s.split(a).join(b); } return s; }); } catch (err) { X = {}; }
  if (!hit) { fails.push('no-op break: ' + key); continue; }
  const caught = expect.length ? expect.some((q) => !X[q]) : true;
  ok(caught, 'anti-vacuity: break ' + key);
  if (caught) console.log('  ✓ break caught: ' + key);
}
console.log(`equip13445check: ${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
