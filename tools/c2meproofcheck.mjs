#!/usr/bin/env node
// c2meproofcheck.mjs — #13384: the C2ME proof harness (tools/c2meproof.mjs) itself. One seed x 400 chunks:
// (a) its hashes equal the C2ME-1 golden entry for the same chunk; (b) a 3-process split reassembles to the same set;
// (c) breaks: a flipped hash, a dropped chunk and a swapped pair are all caught by the compare.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GOLDEN_FILE } from './chunkgenprofile.mjs';
const script = fileURLToPath(new URL('./c2meproof.mjs', import.meta.url));
const emit = (slice) => { const r = spawnSync(process.execPath, [script, '--emit', '--seeds', '1337', '--slice', slice], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const l = r.stdout.split('\n').find((x) => x.startsWith('@@')); if (!l) { console.log(r.stderr); process.exit(1); } return JSON.parse(l.slice(2)).hashes[1337]; };
let pass = 0, caught = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const whole = emit('0/1');
const parts = [0, 1, 2].flatMap((k) => emit(k + '/3'));
const golden = JSON.parse(readFileSync(GOLDEN_FILE, 'utf8'));
const g = (golden.seeds && golden.seeds[1337]) || golden[1337] || golden['1337'];
ok(whole.length === 400, '400 chunks');
let gm = 0;
if (g) for (const e of whole) { const [c, h] = e.split(':'); const [cx, cz] = c.split(',').map(Number); if (g[(cz + 10) * 21 + (cx + 10)] === h) gm++; }
ok(g && gm === 400, 'every chunk equals the C2ME-1 golden (' + gm + '/400)');
const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
ok(same(whole, parts), 'a 3-way split reassembles to the same 400 hashes');
const brk = (name, f) => { const m = f(whole.slice()); if (!same(whole, m)) { caught++; pass++; } else fails.push('break not caught: ' + name); };
brk('flipped hash', (a) => { a[7] = a[7].replace(/.$/, (c) => (c === '0' ? '1' : '0')); return a; });
brk('dropped chunk', (a) => a.slice(1));
brk('swapped pair', (a) => { const [c0, h0] = a[3].split(':'), [c1, h1] = a[9].split(':'); if (h0 === h1) throw 0; a[3] = c0 + ':' + h1; a[9] = c1 + ':' + h0; return a; });
console.log(' assertions passed .. ' + pass);
console.log(' ' + caught + ' breaks caught');
for (const f of fails) console.log('   ✗ ' + f);
process.exit(fails.length ? 1 : 0);
