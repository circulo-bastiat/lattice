#!/usr/bin/env node
// audit-dupescan -- #12874 AUDIT-C2: no two lockstep stage scripts may carry the same coverage fingerprint
// (same engineZombieTrace opts, same F field list, same SALTS expression). Measured from the script text of every
// stage in tools/stages.d whose file matches tools/lockstep*.mjs, never from titles. Proves it can fail: a
// copied script is injected and must be reported.
import { readFileSync, readdirSync } from 'node:fs';
const root = new URL('./', import.meta.url);
const norm = (s) => s.replace(/\s+/g, '');
export function fingerprint(src) {
  const call = /engineZombieTrace\([^,)]*(?:,\s*(\{[^}]*\}))?\)/.exec(src);
  if (!call) return null;
  const F = /const F = (\[[^\]]*\])/.exec(src);
  const S = /SALTS\s*=\s*(.*?);\s*$/m.exec(src);
  if (!F || !S) return null;
  return norm(`${call[1] || '{}'}|${F[1]}|${S[1]}`);
}
export function dupes(files) {   // files: [{name, src}] -> groups of >1 names with one fingerprint
  const m = new Map();
  for (const f of files) { const k = fingerprint(f.src); if (k) (m.get(k) || m.set(k, []).get(k)).push(f.name); }
  return [...m.values()].filter((g) => g.length > 1);
}
const files = [], allRefs = [];
for (const j of readdirSync(new URL('stages.d/', root)).filter((n) => /^lockstep.*\.json$/.test(n))) {
  for (const st of JSON.parse(readFileSync(new URL('stages.d/' + j, root), 'utf8'))) {
    allRefs.push({ name: st.file + ' ' + JSON.stringify(st.args || []), id: st.id });
    if (!files.some((f) => f.name === st.file) && (/^tools\/(referee\/)?[^/]*lockstep[^/]*\.mjs$/.test(st.file) || /^tools\/lockstep[^/]*\.mjs$/.test(st.file))) files.push({ name: st.file, src: readFileSync(new URL('../' + st.file, import.meta.url), 'utf8') });
  }
}
let bad = 0, breaks = 0;
// two stages pointing at one script, or two scripts with identical text, are the same coverage under two names
export function sameFile(refs) { const m = new Map(); for (const r of refs) (m.get(r.name) || m.set(r.name, []).get(r.name)).push(r.id); return [...m.values()].filter((g) => g.length > 1); }
export function sameText(fs) { const m = new Map(); for (const f of fs) { const k = norm(f.src); (m.get(k) || m.set(k, []).get(k)).push(f.name); } return [...m.values()].filter((g) => g.length > 1); }
for (const g of sameFile(allRefs)) { bad++; console.log('ONE SCRIPT, TWO STAGES: ' + g.join(' = ')); }
for (const g of sameText(files)) { bad++; console.log('IDENTICAL TEXT: ' + g.join(' = ')); }
if (sameFile([...allRefs, allRefs[0]]).length === 1) breaks++; else { bad++; console.log('NOT CAUGHT same-file'); }
if (sameText([files[0], { name: 'copy', src: files[0].src }]).length === 1) breaks++; else { bad++; console.log('NOT CAUGHT same-text'); }
const groups = dupes(files);
for (const g of groups) { bad++; console.log('DUPLICATE coverage: ' + g.join(' = ')); }
const fp = files.filter((f) => fingerprint(f.src)).length;
if (fp < 80) { bad++; console.log(`only ${fp} scripts fingerprinted`); }
// anti-vacuity: a copied script and a copy with one different salt list
const a = files.find((f) => fingerprint(f.src));
if (dupes([a, { name: 'copy', src: a.src }]).length === 1) breaks++; else { bad++; console.log('NOT CAUGHT copy'); }
if (dupes([a, { name: 'copy', src: a.src.replace(/(const F = \[)/, "$1'x',") }]).length === 0) breaks++; else { bad++; console.log('NOT CAUGHT false positive on changed F'); }
console.log(`${breaks} breaks caught, ${files.length + 4} assertions, ${bad} failures; ${files.length} lockstep scripts, ${fp} fingerprinted, ${groups.length} duplicate groups`);
process.exit(bad ? 1 : 0);
