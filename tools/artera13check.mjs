// tools/artera13check.mjs - #13286 (D-5): every sheet build-gui reads from the 1.18.2 jar must be absent from the 1.13.2 jar
// (1.14 redrew buttons/hotbar/hearts) or allowlisted with a reason in tools/guisrc.mjs. Uses the committed 1.13.2 manifest
// (tools/golden/gui-1.13.2-manifest.json, tools/gen-gui-manifest.mjs); fails if it is missing; cross-checks it against the jar when present.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { forcedNew, NEW_ONLY, TITLE_PATHS, allowReason } from './guisrc.mjs';
import { Jar } from './jarlib.mjs';
const R = new URL('..', import.meta.url).pathname, T = 'assets/minecraft/textures/';
const MF = R + 'tools/golden/gui-1.13.2-manifest.json';
if (!existsSync(MF)) { console.log('FAILED: manifest ' + MF + ' is missing (node tools/gen-gui-manifest.mjs)'); process.exit(1); }
const manifest = JSON.parse(readFileSync(MF, 'utf8'));
const SRC = readFileSync(R + 'tools/build-gui.mjs', 'utf8');
const pats = readFileSync(R + 'tools/golden/banner-patterns-1.18.2.tsv', 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')).filter((c) => c[2] === '1').map((c) => c[0]);
// every (name, path) build-gui may read from 1.18.2
const sheets = (extra) => {
  const out = [];
  TITLE_PATHS.forEach((p) => out.push(['title_' + p, p]));
  for (const n of pats) out.push(['bp_' + n, T + 'entity/banner/' + n + '.png'], ['sp_' + n, T + 'entity/shield/' + n + '.png']);
  out.push(['be_shield_base', T + 'entity/shield_base.png'], ['spyglass_scope', T + 'misc/spyglass_scope.png']);
  for (const p of NEW_ONLY) out.push(['new_' + p, p]);
  for (const n of extra) out.push([n, T + 'gui/' + n + '.png']);
  return out;
};
const verdict = (extra, forced, mf, src) => {
  const bad = [], titleNames = new Set(TITLE_PATHS.map((p) => 'title_' + p));
  for (const [name, path] of sheets(extra)) {
    const isNew = name.startsWith('new_') || forced(name, titleNames) || extra.includes(name);
    if (isNew && mf[path] && !allowReason(path)) bad.push(path + ' is read from 1.18.2 but exists in 1.13.2 (md5 ' + mf[path].slice(0, 8) + ') with no allowlist reason');
  }
  if (!/forcedNew\(name, TITLE_NAMES\)/.test(src)) bad.push('build-gui.mjs does not use guisrc forcedNew');
  if (/for \(const n of \['recipe_book', 'recipe_button', 'book'\]\) \{\s*\n\s*const rp/.test(src) || !/SHEETS\.push\(\[n, 'assets\/minecraft\/textures\/gui\/' \+ n/.test(src)) bad.push('recipe_book/recipe_button are not plain 1.13.2 SHEETS entries');
  for (const n of ['recipe_book', 'recipe_button', 'book']) if (!mf[T + 'gui/' + n + '.png']) bad.push(n + ' missing from the 1.13.2 manifest');
  return bad;
};
const real = verdict([], forcedNew, manifest, SRC);
const J = R + 'jars/1.13.2/1.13.2.jar'; let jarNote = 'jar absent, manifest only';
if (existsSync(J)) {
  const j = new Jar(J); let n = 0;
  for (const [p, m] of Object.entries(manifest)) { n++; if (!j.has(p) || createHash('md5').update(j.read(p)).digest('hex') !== m) real.push('manifest is stale against the jar: ' + p); }
  jarNote = 'manifest cross-checked against the jar (' + n + ')';
}
const NOMF = {};
const breaks = [
  ['recipe_button forced to 1.18.2', () => verdict(['recipe_button'], forcedNew, manifest, SRC)],
  ['recipe_book forced to 1.18.2', () => verdict(['recipe_book'], forcedNew, manifest, SRC)],
  ['hotbar widgets forced', () => verdict(['widgets'], forcedNew, manifest, SRC)],
  ['allowlist bypass: forced predicate catches inventory', () => verdict([], (n, t) => forcedNew(n, t) || n === 'be_shield_base' && false || false, { ...manifest, [T + 'misc/spyglass_scope.png']: 'x' }, SRC)],
  ['build-gui back on the jarNew recipe block', () => verdict([], forcedNew, manifest, SRC.replace("SHEETS.push([n, 'assets/minecraft/textures/gui/' + n", "SHEETS.push([n, 'x' + n"))],
  ['build-gui stops using guisrc', () => verdict([], forcedNew, manifest, SRC.replace('forcedNew(name, TITLE_NAMES)', 'false'))],
  ['manifest lacks recipe_button', () => verdict([], forcedNew, { ...manifest, [T + 'gui/recipe_button.png']: undefined }, SRC)],
];
let caught = 0; const missed = [];
for (const [n, f] of breaks) { if (f().length) caught++; else missed.push(n); }
real.forEach((b) => console.log('  BAD ' + b)); missed.forEach((m) => console.log('  NOT CAUGHT: ' + m));
const ok = !real.length && !missed.length;
console.log(ok ? `${sheets([]).length} assertions, 0 failures, ${caught} breaks caught` : 'FAILED');
process.exit(ok ? 0 : 1);
