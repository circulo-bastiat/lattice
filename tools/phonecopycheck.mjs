#!/usr/bin/env node
// phonecopycheck.mjs - #7810: the phone app talks plain English. Breaks: raw HTTP error text shown to the user, a jargon term shown without its "?" explanation, a destructive button without a two-tap confirm, outcome words wrong.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const P = join(dirname(fileURLToPath(import.meta.url)), 'phone-web'), rd = (f) => readFileSync(join(P, f), 'utf8');
const UIsrc = rd('ui.js'), APP = rd('app.js');
const TERMS = ['lander', 'bus', 'fill', 'salts'];
let n = 0;
function run(S) {
  const f = [], ok = (c, m) => { n++; if (!c) f.push(m); };
  const m = { exports: {} }; new Function('module', 'document', S.ui + '\nreturn 0')(m, {}); const UI = m.exports;
  // 1 raw HTTP text never reaches the screen: every catch that shows an error goes through UI.plain
  const leaks = S.app.split('\n').filter((l) => /catch \((e|err)\)/.test(l) && /String\((e|err)\.message \|\| (e|err)\)/.test(l));
  ok(leaks.length === 0, `raw error text shown: ${leaks.map((l) => l.trim().slice(0, 50)).join(' | ')}`);
  ok(!/GitHub \d{3}/.test(UI.ErrorState(new Error('GitHub 403 on GET /x'))), 'ErrorState leaks the HTTP status');
  // 2 every jargon term has a sentence, and the screens that show it carry a "?"
  for (const t of TERMS) ok((UI.explain(t) || '').length > 20, `"${t}" has no explanation`);
  ok(/Help\('fill'\)/.test(S.app), 'the fill controls have no "?"');
  ok(/data-help/.test(S.app) && /BottomSheet/.test(S.app.split('data-help').pop()), '"?" does not open an explanation');
  // 3 every button that stops or spends goes through twoTap with a consequence
  ok(/twoTap\(pb, UI\.CONSEQUENCE\.pause/.test(S.app), 'the Pause button has no two-tap confirm');
  ok(/armed === 'commander'/.test(S.app) && /armed === 'fixer'/.test(S.app), 'start buttons lost their confirm');
  ok(/Stops new workers/.test(UI.CONSEQUENCE.pause(6)) && /6 running/.test(UI.CONSEQUENCE.pause(6)), 'pause consequence not in words');
  // 4 outcomes in words
  const w = (r) => UI.outcomeWord(r);
  ok(w({ ok: true, text: 'done' }) === 'landed' && w({ ok: false, text: '' }) === 'gave up' && w({ ok: true, text: 'already fixed on master' }) === 'already fixed' && w({ ok: true, text: 'partial: x' }) === 'partial' && w({ ok: true, text: 'found nothing to do' }) === 'found nothing', 'outcome words wrong');
  // 5 (#8091) every stat Runs.stats returns has a definition naming its 24 h window; the dots; every card has a ? text
  const R = createRequire(import.meta.url)(join(P, 'runs.js')), st = R.stats([]);
  for (const k of Object.keys(st).concat(['landed', 'partial', 'gaveup'])) { const d = UI.STAT_DEFS[k]; ok(d && d[1].length > 30 && /24 hours/.test(d[1]), `stat "${k}" has no definition naming the 24 h window`); }
  const dd = (s) => UI.dots(s);
  ok(dd({}).filled === 0 && dd({ installed: 1 }).filled === 1 && dd({ installed: 1, token: 1 }).filled === 2 && dd({ installed: 1, token: 1, alerts: 1 }).filled === 3, 'dots: wrong filled index');
  ok(dd({ installed: 1 }).done.join() === 'true,false,false' && (dd({ token: 1 }).html.match(/class="dot[ "]/g) || []).length === 3, 'dots: done steps / 3 dots');
  for (const id of ['needs', 'workers', 'pace', 'lander', 'landed', 'red', 'queue', 'fill', 'runners', 'runs', 'stats']) ok((UI.CARD_HELP[id] || '').length > 20, `card "${id}" has no ? text`);
  ok(/helpQ\(UI\.CARD_HELP\.runs\)/.test(S.app) && /helpQ\(UI\.CARD_HELP\.stats\)/.test(S.app) && /statSheetHtml/.test(S.app) && /UI\.dots\(/.test(S.app), 'app does not use the ? on Runs/Stats, the sheet or the dots');
  // 6 (#14875) the token list names both repos and every permission the app uses, and both places show it
  const needs = (/const TOKEN_NEEDS = '([^']*)'/.exec(S.app) || [])[1] || '', [rw = '', ro = ''] = needs.split('Read only:');
  ok(/mclite and monster-engine/.test(needs), 'token list does not name both repos');
  for (const p of ['Actions', 'Variables', 'Issues', 'Contents']) ok(rw.includes(p), `token list lacks ${p} read and write`);
  ok(ro.includes('Pull requests'), 'token list lacks Pull requests read');
  ok((S.app.match(/\$\{TOKEN_NEEDS\}/g) || []).length === 2, 'token screen or "not allowed" message does not show the token list');
  return f;
}
const base = { ui: UIsrc, app: APP };
n = 0;
const fails = run(base), nBase = n;
if (fails.length) { console.log('FAIL phonecopycheck\n' + fails.map((x) => '  ' + x).join('\n')); process.exit(1); }
const breaks = [
  ['ui', (s) => s.replace('const plain = (e) => {', 'const plain = (e) => { return String(e.message || e);')],
  ['app', (s) => s.replace('UI.plain(e), \'bad\'', 'String(e.message || e), \'bad\'')],
  ['app', (s) => s.replace('UI.twoTap(pb,', 'pb.addEventListener(\'click\',')],
  ['app', (s) => s.replace("UI.Help('fill')", '')],
  ['ui', (s) => s.replace(/fill: 'How many[^']*'/, "fill: 'x'")],
  ['ui', (s) => s.replace("'already fixed'", "'landed'")],
  ['ui', (s) => s.replace(/    perTurn: \['Per turn'[^\n]*\n/, '')],
  ['ui', (s) => s.replace('over the last 24 hours: the average', 'the average')],
  ['ui', (s) => s.replace('filled: at > 2 ? 3 : at', 'filled: 0')],
  ['ui', (s) => s.replace(/    lander: 'The robot that tests finished work and merges it into the game. This is[^\n]*\n/, '')],
  ['ui', (s) => s.replace(/    stats: 'Totals[^\n]*\n/, '')],
  ['app', (s) => s.replace('helpQ(UI.CARD_HELP.runs)', '')],
  ['app', (s) => s.replace('mclite and monster-engine', 'mclite')],
  ['app', (s) => s.replace('Issues and Contents', 'Issues')],
  ['app', (s) => s.replace('Read only: Pull requests', '')],
  ['app', (s) => s.replace('<p class="sub">${TOKEN_NEEDS}</p>', '')],
];
let caught = 0;
for (const [k, fn] of breaks) { const s = { ...base, [k]: fn(base[k]) }; if (s[k] === base[k]) { console.log('FAIL break does not change the source'); process.exit(1); } let c = false; try { c = run(s).length > 0; } catch { c = true; } if (c) { caught++; console.log(` ✓ break caught (${k})`); } }
if (caught !== breaks.length) { console.log(`FAIL only ${caught}/${breaks.length} breaks caught`); process.exit(1); }
console.log(`ok phonecopycheck: ${nBase} assertions, ${caught} breaks caught`);
