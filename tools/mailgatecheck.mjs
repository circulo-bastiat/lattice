#!/usr/bin/env node
// mailgatecheck.mjs - #14863: a commander run starts only for mail nobody answered or just handled, and waiting mail shares one run.
// Cases on route.mjs mailGate / mailTag, the wiring in launch.mjs, then anti-vacuity: mutated copies must each be caught.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const rd = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const SRC = { route: rd('./brain/route.mjs'), launch: rd('./brain/launch.mjs') };
const cfg = JSON.parse(rd('./brain/roles.json'));
const load = async (s) => { const f = join(mkdtempSync(join(tmpdir(), 'mgc-')), 'route.mjs'); writeFileSync(f, s); return import('file://' + f.replace(/\\/g, '/')); };
const now = Date.parse('2026-12-26T03:00:00Z'), M = 60e3;
const c = (id, body, minAgo = 5) => ({ id, body, created_at: new Date(now - minAgo * M).toISOString() });
const mail = (id, text, minAgo) => c(id, `to: commander\nfrom: brain\n\n${text}`, minAgo);
const ran = (id, ids, minAgo) => c(id, `to: log\nfrom: brain\n\nbrain: commander run ended (ok, 5 turns, pro) [usage x; total $0.20; 1 min] - MAIL ${ids}. done`, minAgo);
async function verdict(S) {
  const bad = []; let R; try { R = await load(S.route); } catch (e) { return ['route.mjs does not load: ' + e.message]; }
  const t = (n, f) => { let r = false; try { r = !!f(); } catch { r = false; } if (!r) bad.push(n); };
  const gate = (comments, reason = 'bus:1', role = 'commander') => R.mailGate({ role, reason, comments, now, cfg });
  t('fresh mail runs', () => { const g = gate([mail(1, 'alpha')]); return g.run && g.ids.join() === '1' && /alpha/.test(g.reason); });
  t('answered mail is skipped', () => !gate([mail(1, 'alpha'), c(2, 'to: brain\nfrom: commander\nre: 1\n\nok')]).run);
  t('mail handled 3 min ago is skipped', () => !gate([mail(1, 'alpha'), ran(2, '1', 3)]).run);
  t('the long reason form is read too', () => !gate([mail(1, 'alpha'), ran(2, '1', 3)], 'mail from brain: alpha (bus message 1)').run);
  t('unanswered trigger runs again after 10 min', () => gate([mail(1, 'alpha', 30), ran(2, '1', 11)]).run);
  t('waiting mail is batched', () => { const g = gate([mail(1, 'alpha'), mail(2, 'beta')]); return g.ids.join() === '1,2' && /alpha.*beta/.test(g.reason) && /2 waiting/.test(g.reason); });
  t('the second trigger of a batch is skipped', () => !gate([mail(1, 'alpha'), mail(2, 'beta'), ran(3, '1,2', 1)], 'bus:2').run);
  t('handled trigger, newer mail still runs', () => gate([mail(1, 'alpha'), ran(2, '1', 3), mail(3, 'beta')]).ids.join() === '3');
  t('old mail is not dragged along', () => gate([mail(1, 'alpha', 9 * 60), mail(2, 'beta')], 'bus:2').ids.join() === '2');
  t('handled mail is not dragged along', () => gate([mail(1, 'alpha', 50), ran(2, '1', 40), mail(3, 'beta')], 'bus:3').ids.join() === '3');
  t('batch is capped, trigger kept', () => { const g = gate(Array.from({ length: 9 }, (_, i) => mail(i + 1, 'm')), 'bus:9'); return g.ids.length === 6 && g.ids[0] === 9; });
  t('a manual start passes', () => gate([], 'started by Dan').run);
  t('unread bus passes', () => gate([]).run);
  t('a CONTINUE run passes', () => gate([mail(1, 'a'), ran(2, '1', 1)], 'CONTINUE (salvaged): x (bus message 1)').run);
  t('other roles are not gated', () => gate([mail(1, 'a'), ran(2, '1', 1)], 'bus:1', 'fixer').run);
  t('tag written for commander only', () => R.mailTag('commander', [1, 2]) === ' MAIL 1,2.' && R.mailTag('fixer', [1]) === '');
  t('launch gates before the rate cap', () => S.launch.includes('mailGate({ role, reason, comments') && S.launch.indexOf('mailGate({') < S.launch.indexOf('if (!rateOk(') && /if \(!g\.run\) \{[^}]*\}?[^\n]*process\.exit\(0\)/.test(S.launch));
  t('launch writes the tag', () => S.launch.includes('mailTag(role, mailIds)'));
  return bad;
}
const edit = (k, a, b) => { if (!SRC[k].includes(a)) throw new Error('break target missing: ' + a); return { ...SRC, [k]: SRC[k].replace(a, b) }; };
const BREAKS = [
  ['answered ignored', edit('route', '&& !answered.has(c.id); };', '; };')],
  ['handled window ignored', edit('route', '!(now - handled.get(c.id) < HANDLED_MIN * 60e3)', 'true')],
  ['no batching', edit('route', '.slice(0, BATCH_MAX)', '.slice(0, 1)')],
  ['handled mail re-batched', edit('route', '!handled.has(c.id) && ', '')],
  ['old mail batched', edit('route', 'now - Date.parse(c.created_at) < BATCH_AGE_H * 3600e3', 'true')],
  ['tag never written', edit('launch', 'mailTag(role, mailIds)', "''")],
  ['gate not wired', edit('launch', 'if (!g.run) {', 'if (false) {')],
];
const real = await verdict(SRC); let caught = 0;
for (const [n, S] of BREAKS) { if ((await verdict(S)).length) caught++; else console.log(' NOT CAUGHT:', n); }
for (const x of real) console.log(' FAIL:', x);
console.log(`mailgatecheck: ${real.length ? 'FAILED' : 'ok'}, ${caught} breaks caught (of ${BREAKS.length})`);
process.exit(real.length || caught < BREAKS.length ? 1 : 0);
