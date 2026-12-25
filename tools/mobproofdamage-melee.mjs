// #13556 (part of #9188): mobproof DAMAGE dimension producer, PLAYER-MELEE-TAKEN source. node tools/mobproofdamage-melee.mjs [outdir] -> <outdir>/damage-src-melee.json (#14534: never damage.json; mobdamageproof folds the failures in)
// One row per roster mob (stamped __sha): the judged melee-taken result (tools/mobproof/damage-melee-taken.mjs, engine vs .decomp + real-server golden) plus
// `ticks`: the iron-sword blow at tick 1 and the second blow at tick 3 recorded tick by tick (health, hurtTime, invulnerableTime, knockback vector, death).
// The trace is judged here against the vanilla rules: health drops once (tick 1), the 10-tick hurt window swallows the blow at tick 3 (health unchanged),
// hurtTime counts down, a dead/removed victim stays dead. Mobs the source cannot apply to (special/non-living/player) carry their .decomp ruling in `ruled`. Not wired (#9189).
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure, judge, factsOf, loadServerGolden, SPECIAL, MINECART } from './mobproof/damage-melee-taken.mjs';
import { loadCtx, roster, ALIAS } from './mobproof/damage-slice.mjs';
import { compareMob, loadTickGolden } from './mobproof/damage-melee-tick.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
/** judge a tick trace; returns failure strings. */
export function judgeTrace(mob, tr, sword) {
  const f = [];
  if (!tr || tr.length < 5) return [`${mob}: no tick trace`];
  const by = (t) => tr.find((x) => x.t === t);
  const a = by(1), b = by(2), c = by(3), d = by(4);
  if (!a || !b || !c || !d) return [`${mob}: trace misses ticks 1-4`];
  if (sword && !(sword.lost > 0)) f.push(`${mob}: the sword blow cost no health`);
  if (!a.removed && !(a.hurtTime > 0 || a.dead)) f.push(`${mob}: hurtTime not set after the blow (${a.hurtTime})`);
  if (!a.removed && !a.dead && b.hurtTime > a.hurtTime) f.push(`${mob}: hurtTime rose between ticks 1 and 2`);
  if (!a.dead && !a.removed && sword && sword.lost2 !== 0) f.push(`${mob}: second blow inside the window lost ${sword.lost2}`);
  if (!a.dead && !a.removed && !(a.health === b.health && b.health === c.health && c.health === d.health)) f.push(`${mob}: health moved between ticks 1-4 without a vanilla blow`);
  for (const x of tr) if (a.dead && !x.dead) f.push(`${mob}: tick ${x.t} alive after death`);
  return f;
}
/** the REAL 1.18.2 server's per-tick Health/HurtTime for a mob hit once (referee/lockstep/golden/<mob>kbdamage.json, rep0 of the pilot lane): the hit tick, the hurtTime countdown after it, the health lost. */
export function serverWindow(mob, dir = join(HERE, 'referee', 'lockstep', 'golden')) {
  const f = join(dir, (mob === 'zombie' ? 'arrow' : mob) + 'kbdamage.json');
  if (!existsSync(f)) return null;
  const g = JSON.parse(readFileSync(f, 'utf8')), h = g.ht.findIndex((x, i) => x > 0 && !(g.ht[i - 1] > 0));
  if (h < 1) return { mob, hit: -1 };
  return { mob, hit: h, ht: g.ht.slice(h, h + 7), lost: g.hp[h - 1] - g.hp[h], stable: g.hp.slice(h, h + 10).every((x) => x === g.hp[h]) };
}
/** judge the engine's tick trace (ticks 1-7 after the blow) against the real server's hurt window: hurtTime starts at 10 and falls 1 per tick, identically; one health loss on the hit tick, none inside the window. */
export function judgeServerWindow(mob, srv, tr) {
  if (!srv) return [];
  const f = [];
  if (srv.hit < 1) return [`${mob}: server golden shows no hit`];
  if (srv.ht[0] !== 10) f.push(`${mob}: real server hurtTime after the hit is ${srv.ht[0]}, not 10`);
  if (!(srv.lost > 0)) f.push(`${mob}: real server lost no health on the hit tick`);
  if (!srv.stable) f.push(`${mob}: real server health moved inside the hurt window`);
  const eng = (tr || []).filter((x) => !x.dead && !x.removed).slice(0, 7).map((x) => x.hurtTime);
  if (eng.length >= 5) for (let i = 0; i < Math.min(eng.length, srv.ht.length); i++) if (eng[i] !== srv.ht[i]) { f.push(`${mob}: hurtTime tick +${i}: engine ${eng[i]}, real server ${srv.ht[i]}`); break; }
  return f;
}
/** REAL 1.18.2 server per-tick Health of a mob hit once by an arrow (golden arrow<mob>damage.json, rep0): the same LivingEntity.damage window applies to any hit, so the health must drop exactly once at the hit tick and stay put for the 10-tick window after it. */
export function serverHealth(mob, dir = join(HERE, 'referee', 'lockstep', 'golden')) {
  const f = join(dir, 'arrow' + mob + 'damage.json');
  if (!existsSync(f)) return null;
  const hp = JSON.parse(readFileSync(f, 'utf8')).hp, h = hp.findIndex((x, i) => i > 0 && x < hp[i - 1]);
  if (h < 1) return null;   // no drop: the arrow was dodged (enderman), absorbed (wither) or missed - no hit to judge, not evidence either way
  return { mob, hit: h, lost: hp[h - 1] - hp[h], window: hp.slice(h, h + 10), drops: hp.slice(h, h + 10).filter((x, i, a) => i > 0 && x < a[i - 1]).length };
}
export function judgeServerHealth(mob, sh) {
  if (!sh) return [];
  if (sh.hit < 1) return [`${mob}: real server health never dropped in the arrow golden`];
  const f = [];
  if (!(sh.lost > 0)) f.push(`${mob}: real server lost no health at the hit`);
  if (sh.drops !== 0 || sh.window.some((x) => x !== sh.window[0])) f.push(`${mob}: real server health moved inside the 10-tick hurt window`);
  return f;
}
export function prove(R = roster(), o = {}) {
  const ctx = loadCtx(), gold = loadServerGolden(), tg = loadTickGolden(), out = {}, meas = o.measure || measure;
  for (const m of R) {
    const living = !!ctx.attrs.get(ALIAS[m] || m);
    if (m === 'player' || m === 'player_slim') { const r = judge(m, null, null); out[m] = { ...r, ruled: SPECIAL[m], ticks: [] }; continue; }
    const S = meas(m), r = judge(m, living ? factsOf(m, ctx) : null, S, gold), ticks = S.trace || [];
    const failed = r.failed.slice();
    if (S.trace && !SPECIAL[m] && !MINECART.has(m)) failed.push(...judgeTrace(m, S.trace, S.sword));
    else if (!SPECIAL[m] && living) failed.push(`${m}: living mob without a tick trace`);
    const srv = serverWindow(m); if (srv && !SPECIAL[m]) failed.push(...judgeServerWindow(m, srv, ticks));
    const sh = serverHealth(m); if (sh && !SPECIAL[m]) failed.push(...judgeServerHealth(m, sh));
    let rs = null;   // real 1.18.2 server per-tick lockstep (tools/referee/runpmeleetick.mjs golden): health lost, hurtTime, knockback speed each tick
    if (tg.cases[m] && S.trace) { rs = compareMob(m, S.trace, tg.cases[m]); failed.push(...rs.failed); }
    out[m] = { server: srv, serverHealth: sh, realServerTicks: rs ? rs.ticks : 0, pass: false && !failed.length, checked: r.checked.concat(S.trace ? ['tick trace 1-7 (health, hurtTime, invulnerableTime, knockback, death)'] : []).concat(srv ? ['hurtTime window tick by tick vs the real 1.18.2 server (golden ' + m + ' kbdamage)'] : []).concat(sh ? ['real-server health drops once and holds through the 10-tick window (golden arrow' + m + 'damage)'] : []).concat(rs && rs.ticks ? [`real-server per-tick lockstep (${rs.ticks} ticks: health, hurtTime, knockback speed)`] : []), notCovered: r.notCovered, failed, ruled: SPECIAL[m] || null, ticks };
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const res = prove(), dir = process.argv[2] || join(HERE, 'mobproof', 'out'); mkdirSync(dir, { recursive: true });
  res.__sha = process.env.MCLITE_SHA || undefined;
  writeFileSync(join(dir, 'damage-src-melee.json'), JSON.stringify(res, null, 1));
  let bad = 0; for (const m of roster()) if (res[m].failed.length) { bad++; console.log(`FAIL ${m}: ${res[m].failed.slice(0, 3).join(' | ')}`); }
  console.log(`mobproof damage (melee taken): ${roster().length} mobs, ${bad} with failures`);
  process.exit(bad ? 1 : 0);
}
