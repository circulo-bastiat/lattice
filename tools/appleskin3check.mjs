#!/usr/bin/env node
// appleskin3check.mjs — #13382: AppleSkin proof. Switch OFF (default) changes nothing: the REAL H.drawSurvival paints identical pixels
// with the switch absent/false vs. the appleSkin block cut out, nothing outside HUD/settings reads the switch, and 400 ticks of the
// survival tick give the same fingerprint either way. Switch ON: the preview equals Sv.eat for every food + cake, the regen preview
// equals real regeneration for 200 random states. Writes docs/audits/appleskin-hud-on.png (the ON HUD) for Dan.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const rd = f => readFileSync(ROOT + 'src/' + f, 'utf8');
const R = JSON.parse(readFileSync(ROOT + 'assets/item-registry.json', 'utf8'));
const foods = Object.values(R.items).filter(x => x.food && x.food.nutrition > 0);
const IT = { names: [], nutrition: [], saturation: [] };
foods.forEach((x, i) => { IT.names[i] = x.name; IT.nutrition[i] = x.food.nutrition; IT.saturation[i] = x.food.saturation; });
IT.names.push('cake'); IT.nutrition.push(0); IT.saturation.push(0);

const W = 400, H_ = 300;
function load(patchSv, patchHud) {
  const NS = {}; globalThis.MCL = NS;
  const mut = (t, p) => { if (!p) return t; if (!t.includes(p[0])) throw new Error('mutation target missing: ' + p[0]); return t.replace(p[0], p[1]); };
  new Function('MCL', ['00_ns.js', '01_util.js'].map(rd).join('\n') + '\n' + mut(rd('14d_survival.js'), patchSv))(NS);
  new Function('MCL', rd('07q_effects.js'))(NS);
  new Function('MCL', mut(rd('15_hud.js'), patchHud))(NS);
  NS.Items = IT;
  return NS;
}
// real-renderer frame on a recording canvas -> RGBA pixels
function frame(NS, P, appleSkin) {
  const px = new Uint8Array(W * H_ * 4); let alpha = 1, fill = [0, 0, 0], stroke = [0, 0, 0];
  const col = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const put = (x, y, rgb, a) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H_) return; const o = (y * W + x) * 4; for (let k = 0; k < 3; k++) px[o + k] = Math.round(px[o + k] * (1 - a) + rgb[k] * a); px[o + 3] = 255; };
  const rect = (x, y, w, h, rgb, a) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, rgb, a); };
  const c = { save() {}, restore() {}, set globalAlpha(v) { alpha = v; }, get globalAlpha() { return alpha; },
    set fillStyle(v) { fill = col(v); }, set strokeStyle(v) { stroke = col(v); }, set lineWidth(v) {},
    fillRect: (x, y, w, h) => rect(x, y, w, h, fill, alpha),
    strokeRect: (x, y, w, h) => { rect(x, y, w, 1, stroke, alpha); rect(x, y + h - 1, w, 1, stroke, alpha); rect(x, y, 1, h, stroke, alpha); rect(x + w - 1, y, 1, h, stroke, alpha); } };
  const hue = (u, v) => { const h = (u * 31 + v * 17) >>> 0; return [80 + h % 150, 60 + (h >> 3) % 150, 60 + (h >> 6) % 150]; };
  NS.Hud.w = W; NS.Hud.h = H_; NS.Hud.scale = 2; NS.Hud.hearts = null; NS.Hud.ticks = 7; NS.Hud.heartNow = () => 0;
  NS.Player = P;
  NS.Settings = appleSkin === undefined ? {} : { appleSkin };
  NS.Gui = { ready: true, HUD: { barW: 182, rowY: -39, xpY: -29, xpLevelY: -35, armourDY: -10, count: 10, heartX: i => i * 8, hungerX: i => 173 - i * 8 },
    ICON: { heartBg: [16, 0, 9, 9], heartBgBlink: [25, 0, 9, 9], armourFull: [34, 9, 9, 9], armourHalf: [25, 9, 9, 9], armourEmpty: [16, 9, 9, 9],
      hungerBg: [16, 27, 9, 9], hungerFull: [52, 27, 9, 9], hungerHalf: [61, 27, 9, 9], xpBarBg: [0, 64, 182, 5], xpBarFg: [0, 69, 182, 5] },
    blit: (cc, sh, r, x, y, s) => rect(x, y, r[2] * s, r[3] * s, hue(r[0], r[1]), 1), blitPart() {}, textWidth: () => 0, text() {} };
  const rr = Math.random; let seed = 1; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  try { NS.Hud.drawSurvival(c); } finally { Math.random = rr; }
  return px;
}
const hash = a => { let h = 2166136261; for (let i = 0; i < a.length; i++) h = Math.imul(h ^ a[i], 16777619); return h >>> 0; };
const mkP = o => Object.assign({ health: 14, maxHealth: 20, food: 13, saturation: 5, exhaustion: 2.5, age: 1, effects: {}, armor: 0, absorption: 0,
  heldItem: () => ({ i: 0, n: 1 }) }, o);
const rng = (s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)(12345);

const verify = (NS, o = {}) => {
  const f = []; const bad = m => f.push(m); const Sv = NS.Survival; let n = 0;
  // ── OFF: pixels identical to the HUD with the whole appleSkin block removed (cut at source) ──
  const NSref = load(null, ['if (NS.Settings && NS.Settings.appleSkin && !mountN', 'if (false && !mountN']);
  for (let k = 0; k < 40; k++) {
    const P = mkP({ food: (rng() * 21) | 0, health: 1 + ((rng() * 20) | 0), saturation: rng() * 20, exhaustion: rng() * 4, heldItem: () => ({ i: (rng() * IT.names.length) | 0 }) });
    P.saturation = Math.min(P.saturation, P.food);
    const ref = hash(frame(NSref, P, false));
    for (const sw of [undefined, false]) { n++; if (hash(frame(NS, P, sw)) !== ref) bad('switch OFF (' + sw + ') changed HUD pixels: food ' + P.food); }
  }
  // ── ON actually differs (anti-vacuity of the pixel comparison) and the exhaustion bar tracks exhaustion ──
  const Pn = mkP({ food: 13, saturation: 5, exhaustion: 2.5, heldItem: () => ({ i: 0 }) });
  if (hash(frame(NS, Pn, true)) === hash(frame(NS, Pn, false))) bad('switch ON paints nothing');
  // ── nothing outside HUD/settings reads the switch ──
  for (const fn of readdirSync(ROOT + 'src')) if (/\.js$/.test(fn) && !/^(15_hud|16_settings|19_data\.gen)/.test(fn)) {
    const t = rd(fn).split('\n').filter(l => /\bappleSkin\b/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l));
    if (t.length) bad(fn + ' reads the appleSkin switch: ' + t[0].trim());
  }
  // ── 400 ticks of the engine: world-state fingerprint identical with the switch either way, and tick cost ──
  const run = sw => {
    NS.Settings = { appleSkin: sw };
    const e = { type: 'player', health: 8, maxHealth: 20, food: 20, saturation: 5, exhaustion: 0, foodTimer: 0, lastFood: 20, invulnerable: 0, lastHurt: 0, air: 300, deathTicks: 0, dead: false, effects: {}, absorption: 0 };
    let s = 99; const r = () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; const t0 = process.hrtime.bigint(); const trace = [];
    for (let t = 0; t < 400; t++) { Sv.addExhaustion && Sv.addExhaustion(e, r() * 0.3); e.exhaustion += r() * 0.2; Sv.tick(e); if (t % 50 === 0) Sv.eatAbs(e, 4, 4.8); trace.push(e.health, e.food, e.saturation, e.exhaustion, e.foodTimer); }
    return { fp: hash(new Float64Array(trace).buffer ? new Uint8Array(new Float64Array(trace).buffer) : []), ms: Number(process.hrtime.bigint() - t0) / 1e6 };
  };
  const a = run(false), b = run(true);
  if (a.fp !== b.fp) bad('400-tick fingerprint differs with switch');
  if (!o.quiet) verify.cost = `400 ticks: off ${a.ms.toFixed(2)} ms, on ${b.ms.toFixed(2)} ms, fingerprint ${a.fp.toString(16)} both`;
  // ── ON: preview == Sv.eat for every food and cake (random starting food state), via the real renderer's geometry ──
  const SvR = NS.Survival;
  for (let i = 0; i < IT.names.length; i++) {
    const fv = SvR.foodValuesOf(IT, i), hv = (NS.Settings = { appleSkin: true }, NS.Hud.heldFoodValues({ heldItem: () => ({ i }) }));
    if (!fv || !hv) { bad(IT.names[i] + ' has no preview'); continue; }
    for (let k = 0; k < 6; k++) {
      const food = (rng() * 21) | 0, sat = Math.min(rng() * 20, food);
      const P = { food, saturation: sat, exhaustion: 0 }; const g = NS.Hud.appleSkinGeom(P, hv); n++;
      const e = { food, saturation: sat, exhaustion: 0, dead: false };
      if (IT.names[i] === 'cake') SvR.eat(e, 2, 0.1); else SvR.eatAbs(e, IT.nutrition[i], IT.saturation[i]);
      if (!g.after || g.after.food !== e.food) bad(IT.names[i] + ' preview food ' + (g.after && g.after.food) + ' vs eat ' + e.food);
      else if (Math.abs(g.after.saturation - e.saturation) > 1e-9) bad(IT.names[i] + ' preview sat ' + g.after.saturation + ' vs ' + e.saturation);
      if (Math.abs(g.previewSat - (e.saturation - sat)) > 1e-9) bad(IT.names[i] + ' previewSat');
      const filled = Math.ceil(e.food / 2) - Math.ceil(food / 2) + (food % 2 === 1 && e.food > food ? 1 : 0);
      if (g.preview.length !== filled || g.preview.filter(p => p.half).length !== (e.food % 2 === 1 && e.food > food ? 1 : 0)) bad(IT.names[i] + ' preview icons ' + g.preview.length + ' want ' + filled + ' (food ' + food + '->' + e.food + ')');
    }
  }
  // ── regen preview == the engine's real regeneration for 200 random states ──
  for (let k = 0; k < 200; k++) {
    const food = 14 + ((rng() * 7) | 0), sat = Math.min(rng() * 20, food), exh = rng() * 3.9, i = (rng() * IT.names.length) | 0;
    const hv = NS.Hud.heldFoodValues({ heldItem: () => ({ i }) }); if (!hv) { bad('no held values ' + i); continue; }
    const g = NS.Hud.appleSkinGeom({ food, saturation: sat, exhaustion: exh }, hv);
    const e = { food, saturation: sat, exhaustion: exh, dead: false }; SvR.eatAbs(e, hv.nutrition, hv.satAbs);
    const real = (st, ex) => { const r = { type: 'sim', health: 1, maxHealth: 1e6, food: st.food, saturation: st.saturation, exhaustion: ex, foodTimer: 0, lastFood: st.food, invulnerable: 0, lastHurt: 0, air: 300, deathTicks: 0, dead: false, effects: {}, absorption: 0 }; for (let t = 0; t < 4000 && r.food >= 18; t++) SvR.tick(r); return r.health - 1; };
    const want = (real(e, exh) - real({ food, saturation: sat }, exh)) / 2; n++;
    if (Math.abs(g.regenHearts - want) > 1e-9) bad(`regen preview ${g.regenHearts} vs real ${want} (food ${food} sat ${sat.toFixed(2)} exh ${exh.toFixed(2)})`);
  }
  if (n < 400) bad('only ' + n + ' cases');
  verify.n = n;
  return f;
};
const base = verify(load());
if (base.length) { console.log('FAIL\n' + base.slice(0, 10).join('\n')); process.exit(1); }
const costLine = verify.cost, nCases = verify.n;

// screenshot of the ON HUD (placeholder-coloured icons: this is the real drawSurvival on a recording canvas, not a GPU capture)
{
  const NS = load(); const P = mkP({ food: 13, saturation: 5, exhaustion: 2.5, heldItem: () => ({ i: IT.names.indexOf('bread') }) });
  const px = frame(NS, P, true), S = 2, ow = W * S, oh = 80 * S, y0 = H_ - 80, raw = Buffer.alloc((ow * 4 + 1) * oh);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const o = ((y0 + (y >> 1)) * W + (x >> 1)) * 4, d = y * (ow * 4 + 1) + 1 + x * 4; for (let k = 0; k < 4; k++) raw[d + k] = px[o + k]; }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(ow, 0); ih.writeUInt32BE(oh, 4); ih[8] = 8; ih[9] = 6;
  writeFileSync(ROOT + 'docs/audits/appleskin-hud-on.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', deflateSync(raw)), ch('IEND', Buffer.alloc(0))]));
}

const muts = [
  [null, ['if (NS.Settings && NS.Settings.appleSkin && !mountN', 'if (NS.Settings && !mountN']],            // ON by default
  [null, ['    if (NS.Settings && NS.Settings.appleSkin && !mountN', '    g.blit(c, \'icons\', IC.hungerFull, left, top, s);\n    if (NS.Settings && NS.Settings.appleSkin && !mountN']], // stray draw while OFF
  [null, ['a.food === lo + 1', 'a.food === lo']],
  [null, ['out.after = a;', 'out.after = { food: a.food, saturation: a.saturation + 1 };']],
  [null, ['out.previewSat = a.saturation - (P.saturation || 0)', 'out.previewSat = held.satAbs']],
  [null, ['Sv.regenFrom(a.food, a.saturation, P.exhaustion)', 'Sv.regenFrom(a.food, 0, P.exhaustion)']],
  [['Sv.SLOW_REGEN_FOOD; t++', 'Sv.FAST_REGEN_FOOD; t++'], null],
  [['Sv.CAKE_SLICE = { nutrition: 2,', 'Sv.CAKE_SLICE = { nutrition: 3,'], null],
];
const tryLoad = m => { try { return load(m[0], m[1]); } catch (x) { console.log('FAIL ' + x.message); process.exit(1); } };
let caught = 0;
for (const m of muts) {
  const r = verify(tryLoad(m), { quiet: true });
  if (r.length) caught++; else { console.log('FAIL\nmutant survived: ' + JSON.stringify(m)); process.exit(1); }
}
console.log(`appleskin3check: ${caught} breaks caught (${nCases} cases; ${costLine}; screenshot docs/audits/appleskin-hud-on.png)`);
