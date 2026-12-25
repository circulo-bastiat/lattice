#!/usr/bin/env node
// #13565: breaks-check for tools/mobproof/damage-lifecycle.mjs (void, /kill, death animation, loot/xp trigger, killed-by-player window, thorns; all 91 roster mobs).
// The clean run is green with no silent skip; each broken engine rule is caught. Pins the ender dragon fix (void refused, /kill = remove at once).
import { harness } from './referee/lockstep/zombielane.mjs';
import { prove, roster } from './mobproof/damage-lifecycle.mjs';
const H = harness(), { M } = H, list = roster();
const red = (res) => Object.keys(res).filter((m) => !res[m].pass);
let ok = true, caught = 0;
const base = prove(H, list);
if (list.length !== 91 || Object.keys(base).length !== 91 || red(base).length) { ok = false; console.log('FAIL clean run', list.length, red(base).map((m) => m + ': ' + base[m].failed[0])); }
for (const m of list) if (!base[m].checked.length) { ok = false; console.log('FAIL silent skip: ' + m); }
for (const [m, k] of [['ender_dragon', 'void: EnderDragonEntity'], ['armor_stand', 'void: armor stand'], ['boat', 'void: non-living'], ['pig', '/kill: deathTime'], ['zombie', 'window: killed_by_player inside'], ['zombie', 'thorns: health lost'], ['witch', 'thorns: health lost']])
  if (!base[m].checked.some((c) => c.startsWith(k))) { ok = false; console.log(`FAIL no checked row ${m} ${k}`); }
const brk = (label, fn, who) => { let undo; try { undo = fn(); } catch (e) { ok = false; console.log('BREAK SETUP', label, e.message); return; }
  let res; try { res = prove(H, who); } finally { if (undo) undo(); }
  if (red(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); } };
const patch = (o, k, v) => { const old = o[k]; o[k] = v; return () => { o[k] = old; }; };
const Cb = M.Combat, EL = M.EntityList;
brk('death animation lasts 25 ticks', () => patch(Cb, 'DEATH_TICKS', 25), ['zombie', 'pig']);
brk('player hit window 99', () => patch(Cb, 'PLAYER_HIT_TICKS', 99), ['zombie']);
brk('void hit does 5', () => patch(EL, 'tickInVoid', (e) => { if (e.maxHealth !== undefined && !e.dead && e.y < EL.voidY()) Cb.hurt(e, 5, undefined, false, { source: 'outOfWorld', bypassArmor: true }); }), ['pig']);
brk('void line moved to -200', () => patch(EL, 'VOID_DEPTH', 136), ['pig', 'blaze']);
brk('void is reduced by armor', () => patch(EL, 'tickInVoid', (e) => { if (e.maxHealth !== undefined && !e.dead && e.y < EL.voidY()) Cb.hurt(e, 4, undefined, false, { source: 'outOfWorld' }); }), ['zombie']);
brk('the dragon takes void damage again', () => patch(EL, 'tickInVoid', (e) => { if (e.type === 'ender_dragon' && e.y < EL.voidY()) e.health -= 4; else if (e.maxHealth !== undefined && !e.dead && e.y < EL.voidY()) Cb.hurt(e, 4, undefined, false, { source: 'outOfWorld', bypassArmor: true }); }), ['ender_dragon']);
brk('thorns bypasses armor', () => { const o = Cb.hurt; Cb.hurt = function (e, a, x, b, src) { if (src && src.source === 'thorns') src = Object.assign({}, src, { bypassArmor: true }); return o.call(this, e, a, x, b, src); }; return () => { Cb.hurt = o; }; }, ['zombie']);
brk('a player hit no longer arms the timer', () => patch(Cb, 'notePlayerHit', () => {}), ['zombie']);
brk('the timer never decays', () => patch(Cb, 'tickPlayerHit', () => {}), ['zombie']);
brk('killed_by_player ignores the window', () => patch(Cb, 'killedByPlayer', () => true), ['zombie']);
brk('death animation lasts only 19 ticks', () => patch(Cb, 'DEATH_TICKS', 19), ['zombie']);
brk('no knockback from a thorns hit', () => { const o = Cb.hurt; Cb.hurt = function (e, a, x, b, src) { const r = o.call(this, e, a, x, b, src); if (src && src.source === 'thorns') e.vx = e.vz = 0; return r; }; return () => { Cb.hurt = o; }; }, ['zombie']);
const hookArmor = (label, who, f) => { const res = prove(H, who, { armor: f }); if (red(res).length) caught++; else { ok = false; console.log('NOT CAUGHT:', label); } };
hookArmor('expect a zombie without armor', ['zombie'], () => 0);
console.log(`${ok ? 'ok' : 'FAILED'}: ${caught} breaks caught (${list.length} mobs, ${red(base).length} red)`);
process.exit(ok && caught === 13 ? 0 : 1);
