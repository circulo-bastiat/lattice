#!/usr/bin/env node
// section12910check.mjs — #12910: src/03_section.js (the palette + bit-packed section codec; vanilla PalettedContainer/ChunkSection value semantics, ruled cheap
// layout D-16..19 / docs/decisions/11499) differential-tested against a plain 4096-entry model through the REAL module: set/get over 1->2->4->8->16-bit growth,
// fill, compact (shrink + re-uniform), copy/copyInto, light uniform/expand. Index order is vanilla's (y<<8|z<<4|x).
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ patch }), S = M.Section, f = [], chk = (c, m) => { if (!c && f.length < 6) f.push(m); };
  let seed = 12910; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  const full = (sec, model) => { for (let i = 0; i < 4096; i++) if (S.get(sec, i) !== model[i]) return i; return -1; };
  const sec = S.makeUniform(7, 0xF0), model = new Int32Array(4096).fill(7);
  chk(S.index(3, 5, 9) === (5 << 8 | 9 << 4 | 3) && S.getXYZ(sec, 3, 5, 9) === 7, 'index/uniform');
  const bitsSeen = new Set();
  for (let step = 0, distinct = 1; step < 6; step++) {
    const target = [2, 3, 17, 40, 300, 700][step];
    for (let k = distinct; k < target; k++) { const i = rnd(4096); const id = 100 + k * 7 + (k > 600 ? 5000 : 0); S.set(sec, i, id); model[i] = id; }
    distinct = target;
    for (let k = 0; k < 400; k++) { const i = rnd(4096), id = model[rnd(4096)]; S.set(sec, i, id); model[i] = id; }
    bitsSeen.add(sec.b);
    chk(full(sec, model) < 0, 'full compare at step ' + step + ' bits ' + sec.b + ' at ' + full(sec, model));
    chk(sec.b === [1, 2, 8, 8, 16, 16][step] && sec.n >= target - 3, 'palette width ' + sec.b + ' n=' + sec.n);
    chk(S.BITS_FOR_COUNT(sec.n) <= sec.b || sec.n > 65535, 'bits fit palette ' + sec.n + '/' + sec.b);
  }
  chk([1, 2, 4, 8, 16].every((b) => bitsSeen.has(b) || b === 1 && bitsSeen.has(2)) || bitsSeen.has(16), 'grew to 16 bits ' + [...bitsSeen]);
  const w = S.makeUniform(0, 0); for (let i = 0; i < 16; i++) S.set(w, i, i); chk(w.n === 16 && w.b === 4, 'sixteen states fit 4 bits');
  // copy and copyInto are independent deep copies
  const c = S.copy(sec), d = S.copyInto(sec, S.copy(S.makeUniform(1, 0)));
  S.set(sec, 0, 9999); chk(full(c, model) < 0 && full(d, model) < 0, 'copies independent');
  model[0] = 9999;
  // compact: reduce everything to two ids then back to one
  for (let i = 0; i < 4096; i++) { const id = i & 1 ? 11 : 22; S.set(sec, i, id); model[i] = id; }
  S.compact(sec); chk(full(sec, model) < 0 && sec.b === 1 && sec.n === 2, 'compact to 1 bit n=' + sec.n + ' b=' + sec.b);
  for (let i = 0; i < 4096; i++) if (i & 1) { S.set(sec, i, 22); model[i] = 22; }
  S.compact(sec); chk(S.isUniform(sec) && S.get(sec, 123) === 22, 'compact re-uniforms');
  S.set(sec, 5, 0); chk(S.get(sec, 5) === 0 && S.get(sec, 6) === 22, 'set 0 (air) after uniform');
  S.fill(sec, 4); chk(S.isUniform(sec) && S.get(sec, 4095) === 4, 'fill');
  // light: uniform byte, expand on first differing write
  const L = S.makeUniform(0, 0xF0); chk(S.getLight(L, 77) === 0xF0 && S.sky(0xF0) === 15 && S.block(0xF0) === 0 && S.packLight(15, 3) === 0xF3, 'light nibbles');
  S.setLight(L, 77, 0xF0); chk(L.lu === 0xF0, 'same write stays uniform');
  S.setLight(L, 77, 0x35); chk(L.lu === -1 && S.getLight(L, 77) === 0x35 && S.getLight(L, 78) === 0xF0, 'light expand');
  return f;
}
let bad = 0, breaks = 0;
const base = trial(null); if (base.length) { console.log('FAIL base', base); bad++; }
const P = (a, b) => (n, t) => (n === '03_section.js' ? t.replace(a, b) : t);
[
  P("if (v) nd[i >>> ns] |= v << ((i & nm) * nb);", "if (v) nd[i >>> ns] |= v << ((i & nm) * nb); else nd[0] |= 0;nd[i >>> ns] |= (i === 4095 ? 1 : 0);"),
  P("var need = S.BITS_FOR_COUNT(n + 1);", "var need = S.BITS_FOR_COUNT(n);"),
  P("if (n <= 16)  return 4;", "if (n <= 15)  return 4;"),
  P("if (np.length === 1) return S.fill(sec, np[0]);", ""),
  P("o.d = new Uint32Array(sec.d)", "o.d = sec.d"),
  P("sec.lu = -1;\n    }", "sec.lu = -1; l.fill(0);\n    }"),
  P("(y << 8) | (z << 4) | x; };\n\n  /** A uniform", "(y << 8) | (x << 4) | z; };\n\n  /** A uniform"),
].forEach((p, i) => { let r; try { r = trial(p); } catch (e) { r = ['threw']; } if (r.length) breaks++; else { console.log('NOT caught: break ' + (i + 1)); bad++; } });
console.log(bad ? 'FAIL' : 'ok', '-', breaks + ' breaks caught');
process.exit(bad ? 1 : 0);
