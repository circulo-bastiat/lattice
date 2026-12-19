#!/usr/bin/env node
// appleskin2check.mjs — #13355: the AppleSkin-style HUD overlay geometry matches food/saturation/exhaustion, and the
// held-food preview equals what eating really does (Sv.eat) and what the engine's own tick regenerates.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const rd = f => readFileSync(ROOT + 'src/' + f, 'utf8');
const load = (patchSv, patchHud) => {
  let sv = rd('14d_survival.js'), hud = rd('15_hud.js');
  const mut = (t, p) => { if (!p) return t; if (!t.includes(p[0])) throw new Error('mutation target missing: ' + p[0]); return t.replace(p[0], p[1]); };
  sv = mut(sv, patchSv);
  const i = hud.indexOf('  H.appleSkinGeom = function'), j = hud.indexOf('  H.mountRow = function');
  if (i < 0 || j < i) throw new Error('appleSkinGeom block not found');
  const geom = mut(hud.slice(i, j), patchHud);
  const NS = {}; new Function('MCL', ['00_ns.js', '01_util.js'].map(rd).join('\n') + '\n' + sv)(NS);
  const H = {}; new Function('NS', 'H', geom)(NS, H);
  return { Sv: NS.Survival, H: H.appleSkinGeom ? H : H, NS };
};
const verify = ({ Sv, H }) => {
  const f = [];
  let n = 0;
  const bad = m => f.push(m);
  for (const food of [0, 1, 7, 10, 17, 18, 19, 20]) for (const sat of [0, 1, 2.5, 5, 12, 20]) for (const exh of [0, 1, 2, 3.9, 4, 6]) {
    const P = { food, saturation: Math.min(sat, food), exhaustion: exh };
    const g = H.appleSkinGeom(P, null); n++;
    const eff = Math.min(P.saturation, food);
    if (g.sat.length !== Math.ceil(eff / 2)) bad(`sat icons ${g.sat.length} for sat ${eff}`);
    const halves = g.sat.filter(s => s.half).length;
    if (halves !== (eff > 0 && Math.ceil(eff) % 2 === 1 && eff < Math.ceil(eff / 2) * 2 ? 1 : 0)) bad(`sat half count ${halves} for ${eff}`);
    if (g.exhBar.w !== Math.round(Math.min(exh, 4) / 4 * 81)) bad(`exh bar ${g.exhBar.w} for ${exh}`);
    if (g.preview.length) bad('preview without held food');
  }
  for (const [nu, sa] of [[4, 2.4], [6, 7.2], [8, 12.8], [2, 0.4], [20, 14]]) for (const food of [0, 5, 12, 17, 19, 20]) {
    const P = { food, saturation: 1, exhaustion: 0 };
    const g = H.appleSkinGeom(P, { nutrition: nu, satAbs: sa }); n++;
    const e = { food, saturation: 1, exhaustion: 0, dead: false }; Sv.eatAbs(e, nu, sa);
    if (!g.after || g.after.food !== e.food || Math.abs(g.after.saturation - e.saturation) > 1e-9) bad(`preview after ${JSON.stringify(g.after)} vs eat ${e.food}/${e.saturation}`);
    if (Math.abs(g.previewSat - (e.saturation - 1)) > 1e-9) bad('previewSat');
    const filled = Math.ceil(e.food / 2) - Math.ceil(food / 2) + (food % 2 === 1 && e.food > food ? 1 : 0);
    if (g.preview.length !== filled) bad(`preview icons ${g.preview.length} want ${filled} (food ${food}->${e.food})`);
    if (g.preview.filter(p => p.half).length !== (e.food % 2 === 1 && e.food > food ? 1 : 0)) bad('preview half icon');
    // regen preview equals a real engine run: tick an entity from the eaten state
    const real = (st) => { const r = { type: 'sim', health: 1, maxHealth: 1e6, food: st.food, saturation: st.saturation, exhaustion: 0, foodTimer: 0, lastFood: st.food, invulnerable: 0, lastHurt: 0, air: 300, deathTicks: 0, dead: false, effects: {}, absorption: 0 }; for (let t = 0; t < 4000 && r.food >= 18; t++) Sv.tick(r); return r.health - 1; };
    const want = (real(e) - real({ food, saturation: 1 })) / 2;
    if (Math.abs(g.regenHearts - want) > 1e-9) bad(`regen hearts ${g.regenHearts} want ${want}`);
  }
  // full bar + saturation regenerates, 17 food does not
  if (!(Sv.regenFrom(20, 10, 0) > 0)) bad('no regen at full food');
  if (Sv.regenFrom(17, 10, 0) !== 0) bad('regen below 18');
  if (n < 100) bad('only ' + n + ' cases');
  return f;
};
const base = verify(load());
if (base.length) { console.log('FAIL\n' + base.slice(0, 10).join('\n')); process.exit(1); }
const muts = [
  [null, ['n = Math.ceil(sat / 2)', 'n = Math.floor(sat / 2)']],
  [null, ['Math.round(ex / 4 * 81)', 'Math.round(ex / 4 * 80)']],
  [null, ['Math.min(P.exhaustion || 0, 4)', 'Math.min(P.exhaustion || 0, 5)']],
  [null, ['a.food === lo + 1', 'a.food === lo']],
  [null, ['out.previewSat = a.saturation - (P.saturation || 0)', 'out.previewSat = held.satAbs']],
  [null, ['Sv.regenFrom(a.food, a.saturation, P.exhaustion)', 'Sv.regenFrom(a.food, 0, P.exhaustion)']],
  [['Sv.SLOW_REGEN_FOOD; t++', 'Sv.FAST_REGEN_FOOD; t++'], null],
  [['Sv.eatAbs(e, nutrition, satAbs);\n    return', 'Sv.eatAbs(e, nutrition + 1, satAbs);\n    return'], null],
];
let caught = 0;
for (const [a, b] of muts) { let r; try { r = verify(load(a, b)); } catch (x) { if (/mutation target/.test(x.message)) { console.log('FAIL ' + x.message); process.exit(1); } r = ['threw']; } if (r.length) caught++; else { console.log('FAIL\nmutant survived: ' + JSON.stringify(a || b)); process.exit(1); } }
console.log(`appleskin2check: ${caught} breaks caught (geometry + preview + regen cases, 0 failed)`);
