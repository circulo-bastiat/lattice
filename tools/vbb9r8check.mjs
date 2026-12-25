// vbb9r8check.mjs — #13626: GiveGiftsToHeroTask(100) run-time limit (Task.tick: now > endTime stops);
// HoldTradeOffersTask: offerIndex not reset on a held-stack change, endTime inclusive.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, MCLITE_ROOT } from './loadsrc.mjs';
const ASSETS = join(MCLITE_ROOT, 'assets');
const rdj = (f) => JSON.parse(readFileSync(join(ASSETS, f), 'utf8'));
const EXTRA = ['02f_tags.js', '02g_items.js', '07_world.js', '07b_behaviour.js', '07c_blockentity.js',
  '07d_mining.js', '07e_loot.js', '07h_entities.js', '07y_equip.js', '14b_physics.js', '14c_raycast.js',
  '07i_entitylist.js', '07l_spawn.js', '14d_survival.js', '14f_inventory.js', '14j_combat.js',
  '14l_use.js', '07za_explosion.js', '07m_breed.js', '07q_effects.js', '07zu_poi.js', '07o_profession.js',
  '07k_goals.js', '07zv_villagerbrain.js', '07zv2_vbplay.js', '07zv4_vbidle.js', '07zv5_vbbreed.js',
  '07zv6_vbgather.js', '07zv7_vbgifts.js', '07p_trade.js', '07zv8_vbhold.js', '07zx_particle.js', '07zt_wtrader.js'];
const M = loadEngine({ extra: EXTRA, dom: false });
M.Items.init({ items: readFileSync(join(ASSETS, 'items.bin')).toString('base64'), itemsBytes: rdj('items.meta.json').rawBytes });
M.DATA = Object.assign({}, M.DATA, { entities: rdj('entities.json') });
M.Entities.init(); M.Entities.attrs = M.DATA.entities.attrs;
M.World.init(1); M.EntityList.init(); M.VB.ready = true;
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };
const EL = M.EntityList, G = M.VBGifts, H = M.VBHold, IT = M.Items;

// Gifts: hero far away (never close) -> task must stop after 100 ticks and re-roll the cooldown.
{
  const v = EL.spawn('villager', 0, 64, 0); v.profession = 'farmer';
  const hero = { x: 50, y: 64, z: 0, effects: { hero_of_the_village: { amplifier: 0, duration: 99999 } } };
  v.vbGiftCooldown = 0;
  let t = 1000; G.tick(v, 0, t, hero);                 // run
  ok(!!v.vbGift, 'gift task started');
  for (let i = 0; i < 100; i++) G.tick(v, 0, ++t, hero);   // now = start+100: still running
  brk(!!v.vbGift, 'still running at start+100 (limit is now > endTime)');
  G.tick(v, 0, ++t, hero);                              // start+101: exceeded
  brk(!v.vbGift && v.vbGiftCooldown >= 600, 'stopped at start+101 with a fresh 600.. cooldown');
}
// Hold: endTime inclusive.
{
  const ROWS = [
    { kind: 'buy_item_for_emerald', item: 'bread', itemQty: 6, priceEmerald: 1, maxUses: 16, xp: 1, priceMult: 0.05 },
    { kind: 'buy_item_for_emerald', item: 'carrot', itemQty: 9, priceEmerald: 1, maxUses: 16, xp: 1, priceMult: 0.05 },
    { kind: 'buy_item_for_emerald', item: 'potato', itemQty: 9, priceEmerald: 1, maxUses: 16, xp: 1, priceMult: 0.05 }];
  const v = EL.spawn('villager', 0, 64, 0); v.profession = 'farmer'; v.tradeProfession = 'farmer';
  v.tradeOffers = ROWS.map((r) => Object.assign({}, r));
  v.tradeUses = ROWS.map(() => 0); v.tradeDemand = ROWS.map(() => 0); v.tradeSpecial = ROWS.map(() => 0);
  const p = { x: 3, y: 64, z: 0, heldStack: { i: IT.of('bread'), n: 1 } };
  let t = 0; H.tick(v, 0, t++, p);
  const run = v.vbHoldRun; ok(!!run, 'hold run started');
  if (run) {
    run.endTick = 50;
    run.idx = 1; run.shown = 7;
    H.tick(v, 0, 50, p);
    brk(!!v.vbHoldRun, 'still running at now == endTime');
    H.tick(v, 0, 51, p);
    brk(!v.vbHoldRun, 'stopped at now > endTime');
  }
}
console.log(` assertions passed .. ${pass}\n failures ........... ${fails.length}`);
console.log(fails.length ? 'FAIL vbb9r8check\n' + fails.join('\n') : `PASS vbb9r8check\n${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
