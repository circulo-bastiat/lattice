#!/usr/bin/env node
// appleskin4check.mjs — #13766: AppleSkin rendered text. Real H.stackTooltipLines/H.foodTooltipLines: ON -> 'Hunger: +n' / 'Saturation: +x' equal Sv.eat's
// real change for every food + cake, OFF -> list identical to the list with the appleSkin line cut, non-foods never get lines.
// The F3 food line (extracted from H.drawDebug source) is present only when ON with P's numbers. Settings default appleSkin=false and is in the save list.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const rd = f => readFileSync(ROOT + 'src/' + f, 'utf8');
const R = JSON.parse(readFileSync(ROOT + 'assets/item-registry.json', 'utf8'));
const foods = Object.values(R.items).filter(x => x.food && x.food.nutrition > 0);
const IT = { names: [], nutrition: [], saturation: [] };
foods.forEach((x, i) => { IT.names[i] = x.name; IT.nutrition[i] = x.food.nutrition; IT.saturation[i] = x.food.saturation; });
IT.names.push('cake'); IT.nutrition.push(0); IT.saturation.push(0);
const nFood = IT.names.length;
['stick', 'stone', 'diamond_sword'].forEach(n => { IT.names.push(n); IT.nutrition.push(0); IT.saturation.push(0); });
IT.nameOf = i => IT.names[i]; IT.equipSlot = () => -1; IT.maxDamage = () => 0; IT.isWearable = () => false; IT.defenseOf = () => 0;
const mut = (t, p) => { if (!p) return t; if (!t.includes(p[0])) throw new Error('mutation target missing: ' + p[0]); return t.replace(p[0], p[1]); };
function load(pSv, pHud) {
  const NS = {}; globalThis.MCL = NS;
  new Function('MCL', ['00_ns.js', '01_util.js'].map(rd).join('\n') + '\n' + mut(rd('14d_survival.js'), pSv))(NS);
  new Function('MCL', rd('07q_effects.js'))(NS);
  new Function('MCL', mut(rd('15_hud.js'), pHud))(NS);
  NS.Items = IT; NS.Settings = {};
  return NS;
}
const txt = L => L.map(l => l.text);
function verify(NS, o = {}) {
  const f = [], H = NS.Hud, Sv = NS.Survival;
  for (let i = 0; i < IT.names.length; i++) {
    const st = { i, n: 1, t: null }, isFood = i < nFood;
    NS.Settings = { appleSkin: false }; const off = txt(H.stackTooltipLines(st));
    NS.Settings = { appleSkin: true }; const on = txt(H.stackTooltipLines(st));
    // OFF == list with the appleSkin line cut out (ON list minus its trailing food lines)
    const cut = on.slice(0, isFood ? on.length - 2 : on.length);
    if (JSON.stringify(off) !== JSON.stringify(cut)) f.push(IT.names[i] + ': OFF list differs from cut list');
    if (!isFood) { if (on.length !== off.length) f.push(IT.names[i] + ': non-food got lines'); continue; }
    const e = { food: 0, saturation: 0, exhaustion: 0, dead: false };
    if (IT.names[i] === 'cake') Sv.eat(e, 2, 0.1); else Sv.eatAbs(e, IT.nutrition[i], IT.saturation[i]);
    const [h, s] = on.slice(-2);
    const m1 = /^Hunger: \+(\d+)$/.exec(h || ''), m2 = /^Saturation: \+([\d.]+)$/.exec(s || '');
    if (!m1 || !m2) { f.push(IT.names[i] + ': lines missing ' + h + '|' + s); continue; }
    if (Math.abs(+m1[1] - e.food) > 1e-6) f.push(IT.names[i] + ' hunger ' + m1[1] + ' actual ' + e.food);
    if (Math.abs(Math.min(+m2[1], +m1[1]) - e.saturation) > 0.01) f.push(IT.names[i] + ' saturation ' + m2[1] + ' actual ' + e.saturation);
  }
  // F3 line from the real drawDebug source
  const src = o.hud || rd('15_hud.js');
  const m = /if \(S\.appleSkin && P\.food !== undefined\)[^\n]*\n\s*lines\.push\(([^\n]*)\);/.exec(src);
  if (!m) f.push('F3 food line not found in drawDebug');
  else {
    const gen = (on, P) => { const lines = []; new Function('S', 'P', 'lines', m[0].replace(/lines\.push\(/, 'lines.push(').replace(/^if \(S\.appleSkin/, 'if (S.appleSkin'))(on ? { appleSkin: true } : { appleSkin: false }, P, lines); return lines; };
    const P = { food: 13, saturation: 4.256, exhaustion: 1.234 };
    const a = gen(false, P), b = gen(true, P);
    if (a.length) f.push('F3 line shown when OFF');
    if (b.length !== 1 || b[0] !== 'food 13   saturation 4.26   exhaustion 1.23') f.push('F3 line wrong: ' + b[0]);
    if (gen(true, { food: undefined }).length) f.push('F3 line with no food');
  }
  // settings
  const st = o.set || rd('16_settings.js');
  if (!/^\s*appleSkin:\s*false,/m.test(st)) f.push('appleSkin default is not false');
  if (!/'advancedTooltips', 'appleSkin',/.test(st)) f.push('appleSkin not in the save list');
  return f;
}
const base = verify(load());
if (base.length) { console.log('FAIL\n' + base.slice(0, 10).join('\n')); process.exit(1); }
const muts = [
  { sv: ['hunger: nutrition,', 'hunger: nutrition + 1,'] },
  { hud: ["text: 'Hunger: +' + v.hunger", "text: 'Hunger: +' + (v.hunger + 1)"] },
  { hud: ["if (NS.Settings && NS.Settings.appleSkin) lines.push.apply(lines, H.foodTooltipLines(st));", "lines.push.apply(lines, H.foodTooltipLines(st));"] },
  { hud: ["if (!v) return [];\n    return [{ text: 'Hunger", "return [{ text: 'Hunger"] },
  { hudsrc: ['if (S.appleSkin && P.food !== undefined)', 'if (P.food !== undefined)'] },
  { hudsrc: ["'   saturation ' + (Math.round(P.saturation * 100)", "'   saturation ' + (Math.round(P.exhaustion * 100)"] },
  { set: ['    appleSkin: false,', '    appleSkin: true,'] },
  { set: ["'advancedTooltips', 'appleSkin',", "'advancedTooltips',"] },
];
let caught = 0;
for (const m of muts) {
  let r;
  try {
    r = verify(load(m.sv, m.hud), { hud: m.hudsrc ? mut(rd('15_hud.js'), m.hudsrc) : undefined, set: m.set ? mut(rd('16_settings.js'), m.set) : undefined });
  } catch (e) { if (/mutation target missing/.test(e.message)) { console.log('FAIL\n' + e.message); process.exit(1); } r = [String(e)]; }
  if (r.length) caught++; else { console.log('FAIL\nmutant survived: ' + JSON.stringify(m)); process.exit(1); }
}
console.log(`appleskin4check: ${caught} breaks caught (${nFood} foods + ${IT.names.length - nFood} non-foods, 0 failed)`);
