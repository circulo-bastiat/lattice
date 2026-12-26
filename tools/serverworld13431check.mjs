#!/usr/bin/env node
// #13431: PORTAL ticket argument comparator must be Vec3i.compareTo order (y, then z, then x) from .decomp.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const vec = readFileSync(join(ROOT, '.decomp/net/minecraft/util/math/Vec3i.java'), 'utf8');
const real = readFileSync(join(ROOT, 'src/02r_serverworld.js'), 'utf8');
function run(code) {
  const NS = {};
  new Function('MCL', readFileSync(join(ROOT, 'src/02r0_entitycache.js'), 'utf8'))(NS); new Function('MCL', code)(NS);
  const c = NS.ServerWorld.TicketTypes.PORTAL.getArgumentComparator(), P = (x, y, z) => ({ x, y, z });
  const sg = n => Math.sign(n);
  // javaCmp mirrors Vec3i.method_10265 (asserted present in the decomp text)
  if (!/getZ\(\) == \$\$0\.getZ\(\) \? this\.getX\(\) - \$\$0\.getX\(\) : this\.getZ\(\) - \$\$0\.getZ\(\)/.test(vec)) return ['decomp shape changed'];
  const f = [];
  if (sg(c(P(5, 0, 1), P(1, 0, 2))) !== -1) f.push('z must outrank x');
  if (sg(c(P(1, 0, 2), P(5, 0, 1))) !== 1) f.push('z must outrank x (rev)');
  if (sg(c(P(1, 0, 1), P(5, 0, 1))) !== -1) f.push('x tiebreak');
  if (sg(c(P(9, 1, 9), P(0, 2, 0))) !== -1) f.push('y first');
  return f;
}
const base = run(real);
if (base.length) { console.log('FAIL: ' + base.join('; ')); process.exit(1); }
const mutants = [real.replace('cmpNum(a.z, b.z) || cmpNum(a.x, b.x); }, 300', 'cmpNum(a.x, b.x) || cmpNum(a.z, b.z); }, 300'), real.replace('cmpNum(a.y, b.y) || cmpNum(a.z', 'cmpNum(a.z, b.z) || cmpNum(a.y')];
let caught = 0; mutants.forEach(m => { if (m !== real && run(m).length) caught++; });
if (caught !== mutants.length) { console.log('FAIL: only ' + caught + ' breaks caught'); process.exit(1); }
console.log('PASS serverworld13431check — ' + caught + ' breaks caught');
