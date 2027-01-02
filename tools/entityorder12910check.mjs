#!/usr/bin/env node
// entityorder12910check.mjs — #12910: SectionedEntityCache iteration order = LongAVLTreeSet over ChunkSectionPos.asLong (.decomp): x signed (top 22 bits), z unsigned, y unsigned.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const src = readFileSync(join(ROOT, 'src/02r0_entitycache.js'), 'utf8');
const java = readFileSync(join(ROOT, '.decomp/net/minecraft/util/math/ChunkSectionPos.java'), 'utf8');
if (!/\(long\)\$\$0 & 4194303L\) << 42/.test(java)) { console.log('FAIL: java asLong layout changed'); process.exit(1); }
const asLong = (x, y, z) => ((BigInt(x) & 0x3FFFFFn) << 42n) | (BigInt(y) & 0xFFFFFn) | ((BigInt(z) & 0x3FFFFFn) << 20n);
const toSigned = v => BigInt.asIntN(64, v);
const pts = [[0, 0, 0], [-1, 0, 0], [1, 0, 0], [-3, 5, -2], [-3, -4, 2], [-3, 5, 2], [2, -1, -1], [2, -1, 1], [0, 3, -1], [0, -3, -1]];
function scenario(code) {
  try {
    const NS = {}; new Function('MCL', code)(NS); const EC = NS.EntityCache;
    const c = new EC.SectionedEntityCache(() => 'TICKING'), K = EC.SectionedEntityCache.key;
    const f = [];
    pts.forEach(p => c.getTrackingSection(K(...p)).add({ getBoundingBox: () => ({ minX: -999, minY: -999, minZ: -999, maxX: 999, maxY: 999, maxZ: 999 }) }));
    const want = pts.slice().sort((a, b) => { const d = toSigned(asLong(...a)) - toSigned(asLong(...b)); return d < 0n ? -1 : d > 0n ? 1 : 0; }).map(p => p.join());
    const keys = []; c.forEachInBox({ minX: -999, minY: -999, minZ: -999, maxX: 999, maxY: 999, maxZ: 999 }, s => keys.push(s));
    const seen = []; keys.forEach(s => { for (const [k, v] of c.trackingSections) if (v === s) seen.push(k); });
    if (seen.join('|') !== want.join('|')) f.push('forEachInBox order ' + seen.join('|') + ' != ' + want.join('|'));
    return f;
  } catch (e) { return ['threw: ' + e.message]; }
}
const bad = scenario(src);
if (bad.length) { console.log('FAIL: ' + bad.join('; ')); process.exit(1); }
const breaks = [
  [s => s.replace('(a[0] - b[0])', '(u22(a[0]) - u22(b[0]))'), 'unsigned x'],
  [s => s.replace('(u22(a[2]) - u22(b[2]))', '(a[2] - b[2])'), 'signed z'],
  [s => s.replace('(u22(a[2]) - u22(b[2])) || ((a[1] & 0xFFFFF) - (b[1] & 0xFFFFF))', '((a[1] & 0xFFFFF) - (b[1] & 0xFFFFF)) || (u22(a[2]) - u22(b[2]))'), 'y before z'],
  [s => s.replace('((a[1] & 0xFFFFF) - (b[1] & 0xFFFFF))', '(a[1] - b[1])'), 'signed y'],
];
let caught = 0;
for (const [fn, name] of breaks) { const m = fn(src); if (m === src || !scenario(m).length) { console.log('NOT CAUGHT: ' + name); process.exit(1); } caught++; }
console.log('entityorder12910check: OK, ' + caught + ' breaks caught');
