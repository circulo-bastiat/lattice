// #12873 AUDIT-C1: the suite's "no proof" gate (tools/infra/proof.mjs) accepts real evidence and refuses bare output.
import { hasProof, browserSkippedWithChrome } from './infra/proof.mjs';
import { readFileSync } from 'node:fs';
let n = 0, caught = 0, bad = 0;
const yes = (o, a, m) => { n++; if (!hasProof(o, a)) { bad++; console.log('✗ should have proof: ' + m); } };
const no = (o, m) => { n++; if (hasProof(o, undefined)) { bad++; console.log('✗ should be refused: ' + m); } else caught++; };
yes('x', '5', 'assertion count');
yes('12 ok, 0 failed, 3 breaks caught', undefined, 'n breaks caught');
yes('58 ok, 10 anti-vacuity breaks caught', undefined, 'n anti-vacuity breaks caught');
yes('breaks caught ...... 34', undefined, 'dotted breaks caught');
yes('7 anti-vacuity breaks', undefined, 'n anti-vacuity breaks');
no('', 'empty output');
no('SKIP: no assets', 'SKIP line');
no('done, 0 breaks caught', 'zero breaks caught');
no('all good', 'bare words');
no('breaks caught ...... 0', 'dotted zero');
const sk = (o, c, want, m) => { n++; if (browserSkippedWithChrome(o, c) !== want) { bad++; console.log('✗ browser-skip: ' + m); } else if (want) caught++; };
sk('inputcheck: SKIP — no Chromium on this machine', true, true, 'skip with chrome present');
sk('SKIP -- no Chromium', true, true, 'dash skip with chrome present');
sk('SKIP -- no Chromium', false, false, 'skip without chrome is legitimate');
sk('120 assertions', true, false, 'real run');
// the known list must name an issue per entry
const k = JSON.parse(readFileSync(new URL('./noproof-known.json', import.meta.url), 'utf8')).known;
for (const [id, v] of Object.entries(k)) { n++; if (!v || !v.issue) { bad++; console.log('✗ noproof-known entry without issue: ' + id); } }
for (let i = 0; i < caught; i++) console.log("   ✓ break caught " + (i + 1));
console.log(`${n} assertions, ${bad} failed, ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
