#!/usr/bin/env node
// nbtmutf8check.mjs — #13666: NbtIo writes/reads strings with DataOutput.writeUTF / DataInput.readUTF (modified UTF-8:
// NUL = C0 80, astral chars as two 3-byte surrogate units, >65535 bytes refused). Breaks its own data.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
function run(patch) {
  const NS = {}; globalThis.MCL = NS;
  for (const f of ['00_ns.js', '01_util.js', '02i_text.js', '02n_nbt.js']) new Function('MCL', readFileSync(join(ROOT, 'src', f), 'utf8'))(NS);
  const N = NS.Nbt; if (patch) patch(N);
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const hex = (u) => Array.from(u).map((x) => x.toString(16).padStart(2, '0')).join('');
  const c = N.compound(); c.value.set('k', N.string('a\u0000é€\u{1F600}'));
  const b = N.write(c);
  // 0a 0000 | 08 0001 'k' | len | a, c0 80, c3 a9, e2 82 ac, ed a0 bd ed b8 80 | 00
  chk(hex(b) === '0a000008' + '0001' + '6b' + '000e' + '61c080c3a9e282aceda0bdedb880' + '00', 'bytes: ' + hex(b));
  const r = (() => { try { return N.read(b).value.get('k').value; } catch (e) { return 'ERR ' + e.message; } })();
  chk(r === 'a\u0000é€\u{1F600}', 'round trip: ' + r);
  let threw = false; try { const d = N.compound(); d.value.set('k', N.string('x'.repeat(65536))); N.write(d); } catch (e) { threw = true; }
  chk(threw, 'over-long string refused');
  return f;
}
const base = run();
if (base.length) { console.log('FAIL', base.join('; ')); process.exit(1); }
const cuts = [
  (N) => { N.encodeModifiedUtf8 = N.encodeModifiedUtf8; const o = new TextEncoder(); N.encodeModifiedUtf8 = (s) => Array.from(o.encode(s)); },
  (N) => { N.decodeModifiedUtf8 = (u, a, b) => new TextDecoder().decode(u.subarray(a, b)); },
];
let caught = 0;
for (const p of cuts) { try { /* patching after load does not reach Out.utf's closure over N.* ? it calls N.* so it does */ if (run(p).length) caught++; } catch { caught++; } }
console.log(`nbtmutf8check ok: ${cuts.length} cases, ${caught} breaks caught`);
process.exit(caught === cuts.length ? 0 : 1);
