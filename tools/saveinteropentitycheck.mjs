#!/usr/bin/env node
// #13574 (slice 5): NS.ChunkSerializer.entity = Entity.saveSelfNbt for a tamed wolf (Entity/Living/Mob/Passive/Animal/Tameable/Wolf keys, in vanilla put order)
// and a villager (Merchant Offers = TradeOfferList.toNbt, VillagerData codec type/profession/level, Xp, Gossips...). Breaks its own source.
import { readFileSync } from 'node:fs';
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['02n_nbt.js', '16bc_chunkser.js'], dom: false, ...(patch ? { patch } : {}) });
  const f = [];
  try { run(M, f); } catch (e) { f.push('threw ' + e.message); }
  return f;
}
const U = '12345678-9abc-def0-8123-456789abcdef';
function run(M, f) {
  const N = M.Nbt, S = M.ChunkSerializer, g = (c, k) => N.get(c, k);
  const w = S.entity({ type: 'wolf', pos: [10.5, 64, -3.25], uuid: U, health: 20, attributes: [{ name: 'generic.max_health', base: 20 }], owner: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', sitting: true, collarColor: 3, age: 0, onGround: true });
  const wk = [...w.value.keys()].join(',');
  const want = 'id,Pos,Motion,Rotation,FallDistance,Fire,Air,OnGround,Invulnerable,PortalCooldown,UUID,Health,HurtTime,HurtByTimestamp,DeathTime,AbsorptionAmount,Attributes,FallFlying,Brain,CanPickUpLoot,PersistenceRequired,ArmorItems,HandItems,ArmorDropChances,HandDropChances,LeftHanded,Age,ForcedAge,InLove,Owner,Sitting,CollarColor,AngerTime';
  if (wk !== want) f.push('wolf keys ' + wk);
  if (g(w, 'id').value !== 'minecraft:wolf') f.push('id');
  if (g(w, 'Pos').value.map(t => t.type + ':' + t.value).join() !== '6:10.5,6:64,6:-3.25') f.push('Pos');
  if (g(w, 'Rotation').value[0].type !== 5) f.push('Rotation float');
  if (g(w, 'Fire').type !== 2 || g(w, 'Fire').value !== -1 || g(w, 'Air').value !== 300) f.push('Fire/Air');
  const u = g(w, 'UUID'); if (u.type !== 11 || u.value.join() !== [0x12345678, 0x9abcdef0 | 0, 0x81234567 | 0, 0x89abcdef | 0].join()) f.push('UUID ' + u.value);
  if (g(w, 'Owner').type !== 11 || g(w, 'Owner').value[0] !== (0xaaaaaaaa | 0)) f.push('Owner');
  if (g(w, 'Sitting').type !== 1 || g(w, 'Sitting').value !== 1 || g(w, 'CollarColor').type !== 1 || g(w, 'CollarColor').value !== 3) f.push('tame');
  if (g(w, 'ArmorItems').value.length !== 4 || g(w, 'HandItems').value.length !== 2 || g(w, 'ArmorItems').value[0].value.size) f.push('slots');
  if (g(w, 'ArmorDropChances').value[0].value !== Math.fround(0.085)) f.push('drop chance');
  if (g(g(w, 'Brain'), 'memories').type !== 10) f.push('Brain');
  if (g(w, 'Health').type !== 5 || g(g(w, 'Attributes').value[0], 'Name').value !== 'minecraft:generic.max_health' || g(g(w, 'Attributes').value[0], 'Base').type !== 6) f.push('Health/Attributes');
  const v = S.entity({ type: 'villager', pos: [0, 70, 0], uuid: U, health: 20, attributes: [], villagerData: { type: 'snow', profession: 'librarian', level: 3 }, xp: 25, foodLevel: 2, lastRestock: 24000, restocksToday: 1,
    offers: [{ buy: { n: 'paper', c: 24 }, sell: { n: 'emerald', c: 1 }, maxUses: 16, xp: 2, priceMultiplier: 0.05, uses: 3 }, { buy: { n: 'emerald', c: 9 }, buyB: { n: 'book', c: 1 }, sell: { n: 'enchanted_book', c: 1, t: { StoredEnchantments: [] } }, demand: 5 }] });
  const vk = [...v.value.keys()].join(',');
  if (!vk.endsWith('LeftHanded,Age,ForcedAge,Offers,Inventory,VillagerData,FoodLevel,Gossips,Xp,LastRestock,LastGossipDecay,RestocksToday')) f.push('villager keys ' + vk);
  const vd = g(v, 'VillagerData');
  if ([...vd.value.keys()].join() !== 'type,profession,level' || g(vd, 'type').value !== 'minecraft:snow' || g(vd, 'profession').value !== 'minecraft:librarian' || g(vd, 'level').type !== 3 || g(vd, 'level').value !== 3) f.push('VillagerData');
  const rec = g(g(v, 'Offers'), 'Recipes').value;
  if (rec.length !== 2) f.push('recipes');
  else {
    if ([...rec[0].value.keys()].join() !== 'buy,sell,buyB,uses,maxUses,rewardExp,xp,priceMultiplier,specialPrice,demand') f.push('offer keys ' + [...rec[0].value.keys()]);
    if (g(g(rec[0], 'buyB'), 'id').value !== 'minecraft:air' || g(g(rec[0], 'buyB'), 'Count').value !== 0) f.push('empty buyB');
    if (g(g(rec[0], 'buy'), 'Count').value !== 24 || g(rec[0], 'uses').value !== 3 || g(rec[0], 'maxUses').value !== 16 || g(rec[0], 'rewardExp').type !== 1 || g(rec[0], 'priceMultiplier').type !== 5) f.push('offer fields');
    if (g(rec[1], 'demand').value !== 5 || !g(g(rec[1], 'sell'), 'tag')) f.push('offer 2');
  }
  if (g(v, 'Xp').value !== 25 || g(v, 'FoodLevel').type !== 1 || g(v, 'LastRestock').type !== 4) f.push('villager scalars');
  if (g(v, 'Owner') || g(v, 'CollarColor')) f.push('villager has wolf keys');
  if (g(S.entity({ type: 'villager', pos: [0, 0, 0], uuid: U, health: 1, offers: [] }), 'Offers')) f.push('Offers present when empty');
}
const base = trial();
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const src = readFileSync(new URL('../src/16bc_chunkser.js', import.meta.url), 'utf8');
const muts = [["N.put(c, 'Pos', dlist(p, N.double))", "N.put(c, 'Pos', dlist(p, N.float))"], ["N.put(c, 'Fire', N.short(r.fire === undefined ? -1 : r.fire))", "N.put(c, 'Fire', N.short(r.fire === undefined ? 0 : r.fire))"],
  ["a.push(parseInt(h.substr(i * 8, 8), 16) | 0)", "a.push(parseInt(h.substr(i * 8, 8), 16) & 0xffff)"], ["N.put(c, 'Sitting', N.byte(r.sitting ? 1 : 0));", "N.put(c, 'Sitting', N.int(r.sitting ? 1 : 0));"],
  ["N.put(c, 'CollarColor', N.byte(", "N.put(c, 'CollarColor', N.int("], ["N.put(br, 'memories', N.compound())", "N.put(br, 'memories', N.list([]))"],
  ["stackOrEmpty(j) { return j ? CS.itemStack(j) : CS.itemStack({ n: 'air', c: 0 }); }", "stackOrEmpty(j) { return j ? CS.itemStack(j) : N.compound(); }"],
  ["N.put(c, 'demand', N.int(o.demand | 0))".replace('c,', 'c,'), "N.put(c, 'demand', N.int(0))"], ["N.put(d, 'level', N.int(vd.level || 1))", "N.put(d, 'level', N.byte(vd.level || 1))"],
  ["N.put(c, 'Xp', N.int(r.xp | 0))", "N.put(c, 'Xp', N.long(r.xp | 0))"], ["if (r.offers && r.offers.length) N.put", "if (r.offers) N.put"],
  ["N.put(c, 'ArmorItems', slots(r.armorItems, 4))", "N.put(c, 'ArmorItems', slots(r.armorItems, 3))"]];
let caught = 0;
for (const [a, b] of muts) { if (!src.includes(a)) { console.log('FAIL: mutation target gone: ' + a); process.exit(1); } const r = trial((n, s2) => n === '16bc_chunkser.js' ? s2.replace(a, b) : s2); if (r.length) caught++; else console.log('uncaught', a); }
if (caught !== muts.length) { console.log('FAIL: only ' + caught + '/' + muts.length + ' breaks caught'); process.exit(1); }
console.log('entity NBT: 0 failures, ' + caught + ' breaks caught');
