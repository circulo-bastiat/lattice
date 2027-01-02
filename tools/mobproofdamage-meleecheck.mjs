#!/usr/bin/env node
// #13556: breaks the melee-taken damage.json producer's own tick traces (tools/mobproofdamage-melee.mjs); every break must be caught.
import { prove, judgeTrace, serverWindow, judgeServerWindow, serverHealth, judgeServerHealth } from './mobproofdamage-melee.mjs';
import { readFileSync } from 'node:fs';
let bad = 0, caught = 0;
const res = prove(['cow', 'zombie', 'iron_golem', 'minecart', 'armor_stand', 'shulker', 'player']);
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
for (const m of Object.keys(res)) ok(!res[m].failed.length, `${m}: ${res[m].failed.join('; ')}`);
ok(res.cow.ticks.length >= 5 && res.cow.ticks[0].health > 0, 'cow has a tick trace');
ok(res.player.ruled && res.armor_stand.ruled, 'special rows carry a ruling');
const cow = res.cow.ticks, sw = { lost: 6, lost2: 0 };
const clone = (x) => JSON.parse(JSON.stringify(x));
const brk = (n, fn, s = sw) => { const t = clone(cow); fn(t); if (judgeTrace('cow', t, s).length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
ok(judgeTrace('cow', cow, sw).length === 0, 'baseline trace judges clean');
brk('hurtTime never set', (t) => t.forEach((x) => { x.hurtTime = 0; }));
brk('second blow lands in window', (t) => { t.filter((x) => x.t >= 3).forEach((x) => { x.health -= 6; }); });
brk('health drifts at tick 2', (t) => { t.find((x) => x.t === 2).health -= 1; });
brk('hurtTime rises', (t) => { t.find((x) => x.t === 2).hurtTime = 99; });
brk('sword costs nothing', () => {}, { lost: 0, lost2: 0 });
brk('lost2 reported', () => {}, { lost: 6, lost2: 6 });
brk('trace missing', (t) => { t.length = 0; });
brk('tick 3 missing', (t) => { t.splice(t.findIndex((x) => x.t === 3), 1); });
{ const t = clone(cow); t.find((x) => x.t === 1).dead = true; t.find((x) => x.t === 4).dead = false; if (judgeTrace('cow', t, sw).length) caught++; else { bad++; console.log('NOT CAUGHT revived'); } }
// real-server per-tick hurt window (golden kbdamage lanes)
{
  const mobs = ['zombie', 'husk', 'skeleton', 'spider', 'cave_spider', 'creeper', 'drowned', 'witch'];
  const r2 = prove(mobs.filter((m) => serverWindow(m)));
  const have = Object.keys(r2).filter((m) => r2[m].server);
  ok(have.length >= 6, 'real-server window rows present: ' + have.join(','));
  for (const m of have) ok(!r2[m].failed.length, `${m}: ${r2[m].failed.join('; ')}`);
  const srv = serverWindow('zombie'), tr = r2.zombie.ticks;
  ok(judgeServerWindow('zombie', srv, tr).length === 0, 'zombie server window judges clean');
  const sb = (n, f, t = tr) => { const s2 = clone(srv); f(s2); if (judgeServerWindow('zombie', s2, t).length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
  sb('server hurtTime starts at 9', (s2) => { s2.ht[0] = 9; });
  sb('server window shifted', (s2) => { s2.ht = s2.ht.map((x) => Math.max(0, x - 1)); });
  sb('server lost nothing', (s2) => { s2.lost = 0; });
  sb('server health moves in window', (s2) => { s2.stable = false; });
  sb('engine hurtTime off by one', () => {}, clone(tr).map((x) => ({ ...x, hurtTime: x.hurtTime + 1 })));
  sb('no hit in golden', (s2) => { s2.hit = -1; });
}
// real-server per-tick health window of ~27 mobs (golden arrow<mob>damage)
{
  const all = ['cow','pig','sheep','zombie','spider','creeper','skeleton','wolf','horse','villager','iron_golem','rabbit','cat','fox'].filter((m) => serverHealth(m));
  ok(all.length >= 10, 'server health rows present: ' + all.length);
  for (const m of all) ok(judgeServerHealth(m, serverHealth(m)).length === 0, m + ' server health window clean');
  const sh = serverHealth('cow'), sb2 = (n, f) => { const s2 = clone(sh); f(s2); if (judgeServerHealth('cow', s2).length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
  sb2('no health lost', (s2) => { s2.lost = 0; });
  sb2('health moves in window', (s2) => { s2.window[4] = s2.window[4] - 1; });
  sb2('extra drop', (s2) => { s2.drops = 1; });
  sb2('no hit', (s2) => { s2.hit = -1; });
}
console.log(`${bad ? 'FAIL' : 'ok'}: mobproofdamage-melee: ${bad} problems, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
