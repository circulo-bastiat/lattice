// #7683: the pre-launch gate must recognise a RED issue's checks, and must NOT fire for ordinary issues.
import { redChecks, closeIfOpen } from './infra/prelaunch.mjs';
const known = new Set(['usagestalecheck', 'lockstep-tablecheck', 'bemodelcheck']);
const cases = [
  ['RED usagestalecheck fails on master', ['usagestalecheck']],
  ['RED lockstep-tablecheck and bemodelcheck', ['lockstep-tablecheck', 'bemodelcheck']],
  ['Worker runs keep getting shorter usagestalecheck', []],
  ['RED something with no known id', []],
];
let fails = 0, n = 0;
const ok = (a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { fails++; console.log('FAIL', JSON.stringify(a), '!=', JSON.stringify(b)); } };
for (const [t, want] of cases) ok(redChecks(t, known), want);
// anti-vacuity (D-30): break the gate three ways; each must be caught by the cases above
const broken = [
  (t) => redChecks(t, new Set()),                       // knows no check
  (t, k) => redChecks('RED ' + t, k),                   // fires on non-RED titles
  () => ['usagestalecheck'],                            // fires always
];
let caught = 0;
for (const f of broken) if (cases.some(([t, want]) => JSON.stringify(f(t, known)) !== JSON.stringify(want))) caught++;
// #13855: an issue go.mjs left open is closed here; one already closed is not touched
const fakeGh = (state) => { const calls = []; const f = async (m, p, b) => { calls.push(m + ' ' + p.replace(/\d+/g, 'N') + (b && b.state ? ' ' + b.state : '')); return m === 'GET' ? { state } : {}; }; f.calls = calls; return f; };
const runClose = async (fn, state) => { const g = fakeGh(state); const r = await fn(g, 7, 'x'); return { r, calls: g.calls }; };
const opened = await runClose(closeIfOpen, 'open'), shut = await runClose(closeIfOpen, 'closed');
ok(opened.r, true); ok(opened.calls.filter((c) => c.endsWith(' closed')).length, 1); ok(opened.calls.some((c) => /POST .*\/comments/.test(c)), true);
ok(shut.r, false); ok(shut.calls, ['GET /repos/{repo}/issues/N']);
const brokenClose = [async () => false, async (g, num) => { await g('PATCH', `/repos/{repo}/issues/${num}`, { state: 'closed' }); return true; }];
let caught2 = 0;
for (const f of brokenClose) { const a = await runClose(f, 'open'), b = await runClose(f, 'closed'); if (!(a.r === true && a.calls.some((c) => c.endsWith(' closed')) && a.calls.some((c) => /POST .*\/comments/.test(c)) && b.r === false && b.calls.length === 1)) caught2++; }
caught += caught2;
console.log(`${n} assertions, ${fails} failures, ${caught} breaks caught`);
process.exit(fails || caught < broken.length + brokenClose.length ? 1 : 0);
