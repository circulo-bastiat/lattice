#!/usr/bin/env node
// jadeoverlaycheck.mjs — #13352 JADE-2: overlay OFF draws nothing; ON draws the expected lines; hidden by screen/boss bar/F1.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = readFileSync(ROOT + 'src/15l3_jadehud.js', 'utf8');
const SET = readFileSync(ROOT + 'src/16_settings.js', 'utf8');
const KEYS = ['lookingAt: false', "lookingAtKey: ''", "lookingAtFluidKey: ''"];
function scene(patch, o = {}) {
  let src = SRC;
  if (patch) { if (!src.includes(patch[0])) throw new Error('mutation target missing: ' + patch[0]); src = src.replace(patch[0], patch[1]); }
  const calls = [];
  const drawn = [];
  const Hud = { screen: o.screen || null, scale: 2, w: 800, h: 600, bossBars: () => (o.boss ? [{}] : []),
    drawLinesTooltip: (c, lines, s, at) => { calls.push('tooltip'); drawn.push(lines.map(l => l.text)); },
    drawItem: () => calls.push('icon') };
  const NS = { Hud, Settings: { lookingAt: o.on !== false, hideGui: !!o.f1, lookingAtFluids: false },
    Gui: { ready: true, textWidth: (t) => t.length * 6 },
    Player: { targetEntity: null, hasTarget: true, tx: 1, ty: 2, tz: 3, slot: 0, inventory: null },
    Inventory: { getItem: () => null }, World: { getBlock: () => 5 }, Reg: { names: ['air', 'furnace'] }, States: { block: [0, 0, 0, 0, 0, 1] },
    Items: { names: ['furnace'] },
    Jade: { lines: () => [{ key: 'name', text: 'Furnace' }, { key: 'cook', text: '50%' }, { key: 'fuel', text: 120 }] } };
  new Function('MCL', src)(NS);
  Hud.drawLookingAt({});
  return { calls, drawn };
}
const fails = []; let pass = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const verify = (patch) => {
  const f = [];
  const t = (c, m) => { if (!c) f.push(m); };
  const off = scene(patch, { on: false }); t(off.calls.length === 0, 'OFF drew ' + off.calls.join());
  const on = scene(patch);
  t(on.calls.includes('tooltip'), 'ON drew no box');
  t(JSON.stringify(on.drawn[0]) === JSON.stringify(['Furnace', 'Progress: 50%', 'Fuel: 120']), 'ON lines ' + JSON.stringify(on.drawn[0]));
  t(on.calls.includes('icon'), 'no item icon');
  t(scene(patch, { screen: 'inventory' }).calls.length === 0, 'drew over a GUI screen');
  t(scene(patch, { boss: true }).calls.length === 0, 'drew over a boss bar');
  t(scene(patch, { f1: true }).calls.length === 0, 'drew in F1');
  return f;
};
const base = verify(null);
base.forEach((m) => fails.push(m)); pass += base.length === 0 ? 7 : 0;
for (const k of KEYS) ok(SET.includes(k), 'settings default missing: ' + k);
const muts = [
  ["S.lookingAt !== true", 'false'],
  ['S.hideGui || ', ''],
  ['H.screen) return', 'false) return'],
  ['(H.bossBars && H.bossBars().length)', 'false'],
  ["cook: 'Progress'", "cook: 'Cook'"],
  ["fuel: 'Fuel', ", ''],
  ['H.drawItem(c,', 'void (c,'],
];
let caught = 0;
for (const m of muts) { if (verify(m).length) caught++; else fails.push('mutant survived: ' + m[0]); }
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `jadeoverlaycheck: ${pass} assertions, ${caught} breaks caught`);
process.exit(fails.length ? 1 : 0);
