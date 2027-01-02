#!/usr/bin/env node
// dedupe12858check.mjs — #12858 (AUDIT-B-2): the helpers 04i/04j/04k/04m used to carry twice are one copy each.
//   anchor  : 04i_carvers.js (04j calls it with the 'feature' error prefix)
//   maxOf   : 04j_features.js as Features.maxOf (04k and 04m take it from there)
// Part 1 counts top-level definitions across src/04*.js. Part 2 runs the shared copies. Part 3 is the anti-vacuity:
// a pasted second copy must be flagged, and a broken shared copy must fail its own probe ("<n> breaks caught").
import fs from 'node:fs';
import path from 'node:path';
import { loadEngine } from './loadsrc.mjs';
const SRC = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src');
let pass = 0, breaks = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const brk = (c, m) => { breaks++; ok(c, 'anti-vacuity: ' + m); };

const files = () => fs.readdirSync(SRC).filter(f => /^04.*\.js$/.test(f));
function defs(name, texts) {            // [{file, line}] of 2-space-indented `function name(`
  const re = new RegExp('^  function ' + name + '\\(', 'm'), out = [];
  for (const [f, t] of texts) if (re.test(t)) out.push(f);
  return out;
}
const real = files().map(f => [f, fs.readFileSync(path.join(SRC, f), 'utf8')]);
ok(defs('anchor', real).join() === '04i_carvers.js,04j_features.js', 'anchor defs: ' + defs('anchor', real)); // 04j keeps a one-line wrapper
const j = fs.readFileSync(path.join(SRC, '04j_features.js'), 'utf8');
ok(!/function anchor\(a\) \{\s*\n\s*if \(a === undefined/.test(j), '04j must not carry its own anchor body');
ok(!/above_bottom/.test(j.split('function anchor')[1].split('\n').slice(0, 3).join('\n')), '04j anchor is a wrapper');
ok(defs('maxOf', real).join() === '04j_features.js', 'maxOf defined once, in 04j: ' + defs('maxOf', real));
// anti-vacuity for the scan: paste a second maxOf into 04m and it must be seen
const pasted = real.map(([f, t]) => f === '04m_feat_water.js' ? [f, t + '\n  function maxOf(v, d) { return d; }\n'] : [f, t]);
brk(defs('maxOf', pasted).length === 2, 'a pasted second maxOf is flagged');

const M = loadEngine({});
M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla', features: true }));
const CV = M.Carvers, F = M.Features, A = F.api;
const MINY = A.MINY, H = A.H;
ok(typeof CV.anchor === 'function' && typeof F.maxOf === 'function', 'exports exist');
ok(CV.anchor({ absolute: 12 }) === 12 && CV.anchor({ above_bottom: 8 }) === MINY + 8 && CV.anchor({ below_top: 0 }) === MINY + H - 1, 'anchor forms');
const msg = f => { try { f(); } catch (e) { return e.message; } return ''; };
ok(/^carver: missing/.test(msg(() => CV.anchor(null))), 'carver prefix');
ok(/^feature: unknown vertical anchor/.test(msg(() => A.heightProvider({ type: 'minecraft:uniform', min_inclusive: {}, max_inclusive: { absolute: 1 } }, 't'))), 'feature prefix via 04j');
const uni = { type: 'minecraft:uniform', value: { min_inclusive: 1, max_inclusive: 9 } };
const wl = { type: 'minecraft:weighted_list', distribution: [{ weight: 1, data: 3 }, { weight: 1, data: uni }] };
ok(F.maxOf(7, 0) === 7 && F.maxOf(null, 5) === 5 && F.maxOf({ type: 'minecraft:constant', value: 4 }, 0) === 4, 'maxOf scalar');
ok(F.maxOf(uni, 0) === 9 && F.maxOf({ type: 'minecraft:clamped', value: { max_inclusive: 6 } }, 0) === 6 && F.maxOf(wl, 0) === 9, 'maxOf provider shapes');
ok(F.maxOf({ type: 'minecraft:odd' }, 3) === 3 && F.maxOf({}, 2) === 2, 'maxOf unknown -> default');
// the rngFor wrappers in 04j and 04r are the same mixing (salt folded into the seed): equal streams for the same arguments
const a = F.rngFor(77, 3, -4, 5), b = M.Structures.rngFor(77, 3, -4, 5);
ok(a.nextInt(1 << 20) === b.nextInt(1 << 20) && a.nextInt(1 << 20) === b.nextInt(1 << 20), 'rngFor 04j == 04r');
// anti-vacuity: a mutated shared copy fails its probe
for (const [what, patch, probe] of [
  ['anchor below_top off by one', (f, s) => s.replace('MAXY - 1 - (a.below_top | 0)', 'MAXY - (a.below_top | 0)'), E => E.Carvers.anchor({ below_top: 0 }) !== E.Features.api.MINY + E.Features.api.H - 1],
  ['maxOf weighted_list ignores entries', (f, s) => s.replace('m = Math.max(m, maxOf(v.distribution[i].data, dflt))', 'm = 0'), E => E.Features.maxOf(wl, 0) !== 9],
]) {
  let caught = false;
  try { const E = loadEngine({ patch }); E.Gen.init(1, Object.assign(E.Gen.defaults(), { climate: 'vanilla', features: true })); caught = probe(E); } catch (e) { caught = false; fails.push('patched engine failed to load: ' + e.message); }
  brk(caught, what);
}
console.log(fails.length ? 'FAIL\n' + fails.join('\n') : `${pass} ok, ${breaks} breaks caught, 0 failed`);
process.exit(fails.length ? 1 : 0);
