#!/usr/bin/env node
// poem13612check.mjs — #13612: WinGameScreen (CreditsScreen endCredits=true): texts/end.txt from the 1.18.2 jar, PLAYERNAME substitution,
// the obfuscated placeholder (§f§k§a§b -> §f§k + 3..6 X from Random(8124371)), poem -> credits.json -> postcredits order, speed 0.5,
// Space x5, Escape finishes (respawn), and the End exit portal opens it. Reference: CreditsScreen.readPoem (.decomp), a BigInt LCG.
// ANTI-VACUITY: each deliberate cut of the engine must be caught: "<n> breaks caught".
import { readFileSync, existsSync } from 'node:fs';
import { Jar } from './jarlib.mjs';
import { JARS } from './paths.mjs';
import { loadEngine, SRC } from './loadsrc.mjs';
const jp = existsSync(JARS + '/1.18.2.jar') ? JARS + '/1.18.2.jar' : JARS + '/1.18.2/1.18.2.jar';
const raw = new Jar(jp).read('assets/minecraft/texts/end.txt').toString('utf8');
const poem = raw.split(/\r?\n/);
const gui = readFileSync(SRC + '/15b_gui.js', 'utf8'), portal = readFileSync(SRC + '/07zzs_portal.js', 'utf8');
const MASK = (1n << 48n) - 1n;
function jrand(seed) { let s = (BigInt(seed) ^ 0x5DEECE66Dn) & MASK;
  return (bound) => { for (;;) { s = (s * 0x5DEECE66Dn + 0xBn) & MASK; const bits = Number(s >> 17n); if ((bound & -bound) === bound) return Number((BigInt(bound) * BigInt(bits)) >> 31n); const v = bits % bound; if (bits - v + (bound - 1) <= 2147483647) return v; } }; }
const PH = '§f§k§a§b';
function ref(name) { const r = jrand(8124371), out = [];
  const lines = raw.split(/\r?\n/); if (lines[lines.length - 1] === '') lines.pop();
  for (let t of lines) { t = t.split('PLAYERNAME').join(name); let k;
    while ((k = t.indexOf(PH)) !== -1) t = t.slice(0, k) + '§f§k' + 'XXXXXXXX'.slice(0, r(4) + 3) + t.slice(k + PH.length);
    out.push(t); }
  return out; }
let N = 0;
function run(patch) {
  const f = []; const ok = (c, m) => { N++; if (!c) f.push(m); };
  try {
    const E = loadEngine({ extra: ['15m_credits.js'], ...(patch ? { patch: (fn, t) => (fn === '15m_credits.js' ? patch(t) : t) } : {}) });
    const C = E.Credits; E.Hud = E.Hud || {}; E.Gui = E.Gui || {};
    ok(poem.some((l) => l.includes('PLAYERNAME')) && raw.includes(PH), 'jar end.txt has PLAYERNAME and the obfuscation placeholder');
    ok(/G\.poem = head\.poem/.test(gui), 'gui payload poem loaded');
    const data = [{ section: 'S', titles: [{ title: 'T', names: ['a'] }] }];
    const cr = C.build(data, false).length;
    const L = C.build(data, true, ['post', ''], poem, 'Steve');
    const text = L.map((l) => l.t).join('\n');
    ok(!text.includes('PLAYERNAME') && text.includes('Steve'), 'PLAYERNAME replaced by the player name');
    ok(!text.includes(PH) && /§f§kX{3,6}(?!X)/.test(text), 'obfuscated placeholder expanded');
    const want = ref('Steve');   // unwrapped lines; wrapped output must contain each (all lines < 274 px are unchanged)
    const have = new Set(L.map((l) => l.t));
    const short = want.filter((w) => w.length < 40);
    ok(short.length > 5 && short.every((w) => have.has(w)), 'poem lines match readPoem incl. Random(8124371) widths');
    const runs = (x) => (x.match(/\u00a7f\u00a7k(X+)/g) || []).map((m) => m.length - 4).join(',');
    const rr = runs(want.join('\n'));
    ok(rr.split(',').length === 8 && runs(text) === rr, 'obfuscation widths equal java.util.Random(8124371): ' + rr + ' vs ' + runs(text));
    const iPoem = L.findIndex((l) => l.t === want[0]), iCred = L.findIndex((l) => l.t === 'S'), iPost = L.findIndex((l) => l.t === 'post');
    ok(iPoem >= 0 && iPoem < iCred && iCred < iPost, 'order: end.txt, credits.json, postcredits');
    ok(L.length > cr + 1 + 8 + poem.length, 'poem adds lines');
    E.Gui.credits = data; E.Gui.poem = poem; E.Gui.postcredits = [];
    let fin = 0; C.open(true, () => fin++);
    const v = C.view; ok(v.base === 0.5 && v.end, 'end scroll speed 0.5');
    C.keyDown(' '); ok(C.speed(v) === 2.5, 'space x5'); C.keyUp(' ');
    C.keyDown('Escape'); ok(C.view === null && fin === 1, 'Escape finishes (respawn follows)');
    ok(/NS\.Credits\.open\(true\)/.test(portal), 'End exit portal opens the credits');
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL poem13612check\n  ' + base.join('\n  ')); process.exit(1); }
const cuts = [
  ['no poem', (t) => t.replace('if (endCredits && poem)', 'if (false)')],
  ['no player name', (t) => t.replace("split('PLAYERNAME').join(name)", "split('PLAYERNAME').join('PLAYERNAME')")],
  ['wrong seed', (t) => t.replace('javaRandom(8124371)', 'javaRandom(8124372)')],
  ['fixed width', (t) => t.replace('rnd.nextInt(4) + 3', '3')],
  ['wrong speed', (t) => t.replace('endCredits ? 0.5 : 0.75', 'endCredits ? 0.75 : 0.75')],
  ['poem last', (t) => t.replace('if (endCredits && poem) {', 'if (false) {').replace('    if (endCredits && postcredits) {', "    if (endCredits && poem) { var pl2 = C.poemLines(poem, name || 'Player'); for (var z2 = 0; z2 < pl2.length; z2++) L.push({ t: pl2[z2], color: C.WHITE, center: false }); }\n    if (endCredits && postcredits) {")],
  ['no esc', (t) => t.replace("if (key === 'Escape') C.close();", '')],
];
let caught = 0;
for (const [n, p] of cuts) { if (run(p).length) caught++; else console.log('NOT CAUGHT: ' + n); }
console.log(`${N} assertions · ${caught} breaks caught`);
process.exit(caught === cuts.length ? 0 : 1);
