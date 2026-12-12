#!/usr/bin/env node
// utilclasses13429check.mjs — #13429: FileNameUtil vs .decomp (FilenameUtils.normalize semantics, Integer.parseInt("") throws).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const src = readFileSync(ROOT + 'src/02q_utilclasses.js', 'utf8');
function load(code) { const M = {}; new Function('MCL', code)(M); return M.UtilClasses; }
function scenario(U) {
  const f = [], chk = (c, m) => { if (!c) f.push(m); }, F = U.FileNameUtil;
  chk(F.normalizeToPosix('a/b/') === 'a/b/', 'trailing sep kept');
  chk(F.normalizeToPosix('a/b/.') === 'a/b' && F.normalizeToPosix('a/./') === 'a/', 'dot handling');
  chk(F.normalizeToPosix('../a') === null && F.normalizeToPosix('/../') === null, 'above root is null');
  chk(F.normalizeToPosix('/foo//') === '/foo/' && F.normalizeToPosix('/foo/../bar') === '/bar', 'abs');
  chk(F.normalizeToPosix('a/..') === '', 'empty');
  let t = false; try { F.getNextUniqueName(() => false, 'W ()', ''); } catch (e) { t = true; }
  chk(t, 'empty count throws');
  return f;
}
const good = scenario(load(src));
if (good.length) { console.log('FAIL', good.join('; ')); process.exit(1); }
const breaks = [
  ['trailing', (s) => s.replace("var endsDir = p.charAt(p.length - 1) === '/';", 'var endsDir = false;')],
  ['null', (s) => s.replace('if (bad) return null;', '')],
  ['count', (s) => s.replace("if (m[2] === '') throw", 'if (false) throw')],
];
let caught = 0;
for (const [n, fn] of breaks) { const b = fn(src); if (b !== src && scenario(load(b)).length) caught++; else { console.log('NOT caught', n); } }
if (caught !== breaks.length) process.exit(1);
console.log('utilclasses13429check ok; ' + caught + ' breaks caught');
