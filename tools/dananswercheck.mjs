// tools/dananswercheck.mjs - #14853: Dan's app answer to a finished work/ branch reaches the next holder, and one tap posts
// one message. Pure node, no GitHub: the real bus.mjs, the real controls.js and the real answerQ out of app.js.
// Every break below reintroduces a failure and must be caught.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const T = dirname(fileURLToPath(import.meta.url));
const rd = (f) => readFileSync(join(T, f), 'utf8').replace(/\r/g, '');
const SRC = { bus: rd('infra/bus.mjs'), controls: rd('phone-web/controls.js'), app: rd('phone-web/app.js'), brain: rd('brain/brain.mjs'), go: rd('go.mjs'), yml: rd('../.github/workflows/brain.yml') };

async function verdicts(S) {
  const out = [], ok = (c, what) => { if (!c) out.push(what); };
  const d = mkdtempSync(join(tmpdir(), 'da-'));
  writeFileSync(join(d, 'bus.mjs'), S.bus);
  const B = await import(pathToFileURL(join(d, 'bus.mjs')).href);
  rmSync(d, { recursive: true, force: true });
  const mod = { exports: {} }; new Function('module', 'self', S.controls)(mod, {}); const C = mod.exports;

  // one tap, one message: four taps while the post is in flight
  const q = { busId: '77', mirrorId: 1, from: 'work/14818-slug', text: 'Which?', options: ['A', 'B'], raw: '' };
  const body = (S.app.match(/(?:const answerOnce[^\n]*\n)?async function answerQ[\s\S]*?\n}\n/) || [''])[0];
  const posts = []; let fail = false;
  const ctl = { qs: [q], qMsg: '' };
  const answerQ = new Function('Controls', 'ctl', 'postBus', 'gh', 'need', 'setBadge', 'drawQuestions', 'document', `${body}return answerQ;`)(
    C, ctl, async (m) => { await null; if (fail) throw new Error('x'); posts.push(m); }, async () => {}, () => 'failed', () => {}, () => {}, { querySelectorAll: () => [] });
  fail = true; await answerQ(0, 0);
  ok(!posts.length && ctl.qs.length === 1, 'a failed post keeps the question');
  fail = false; await Promise.all([answerQ(0, 0), answerQ(0, 0), answerQ(0, 0), answerQ(0, 0)]);
  ok(posts.length === 1, `four taps post one message (and a failure can be retried), got ${posts.length}`);
  ctl.qs = [q]; await answerQ(0, 0);
  ok(posts.length === 1, 'the same answer is not posted again after a reload');

  // the answer is copied onto the issue, once
  const issue = [];
  const api = { ghAll: async () => issue, gh: async (m, path, b) => { if (!/issues\/14818\/comments$/.test(path)) throw new Error('GitHub 404 '); issue.push(b); } };
  const msg = C.answerMessage(q, 'A');
  ok(await B.carryAnswer(msg, api) === 'copied' && issue.length === 1 && /\n\nA\n\n\(Dan's answer to: Which\?\)$/.test(issue[0].body), 'an answer to work/<n> is copied onto issue #n');
  for (let i = 0; i < 3; i++) await B.carryAnswer(msg, api);
  ok(issue.length === 1, 'the same about+text is copied once');
  ok(B.danAnswer(C.answerMessage({ ...q, from: '#12' }, 'A'))?.issue === 12, '#<n> addresses the issue too');
  ok(!B.danAnswer(C.answerMessage({ ...q, from: 'commander' }, 'A')) && !B.danAnswer(msg.replace('from: dan', 'from: fixer')) && !B.danAnswer('to: #5\nfrom: dan\n\nabout: 3'), "only Dan's answer to an issue or work branch is copied");
  ok(B.answersOf([...issue, { body: '**Hand-off** x' }]).length === 1, 'the brief picks the copy out of the issue comments');
  ok((S.brain.match(/await carryAnswer\(/g) || []).length === 2, 'both brain routes (event and poll) copy the answer');
  ok(S.go.includes('for (const a of answersOf(comments)) console.log('), "the next holder's brief prints the answer");
  ok(S.yml.includes("contains(github.event.comment.body, 'from: dan') && contains(github.event.comment.body, 'about: ')"), 'brain.yml wakes the router for an answer');
  return out;
}

const rep = (k, a, b) => (S) => { if (!S[k].includes(a)) throw new Error(`no such text in ${k}: ${a}`); return { ...S, [k]: S[k].replace(a, b) }; };
const BREAKS = [
  ['no in-flight dedupe', rep('controls', 'if (seen.has(key)) return false;', '')],
  ['a failed post stays locked', rep('controls', 'seen.delete(key); ', '')],
  ['work/ branches are not recognised', rep('bus', '(?:#|work\\/)', '(?:#)')],
  ['every copy is written', rep('bus', "return 'duplicate';", '{}')],
  ['the brief drops the answer', rep('go', 'of answersOf(comments))', 'of [])')],
  ['the poll route does not copy', rep('brain', 'const r = await carryAnswer(', 'const r = String(')],
  ['brain.yml skips the answer', rep('yml', "'from: dan'", "'from: nobody'")],
];
const real = await verdicts(SRC);
if (real.length) { console.error('FAIL dananswercheck:\n  ' + real.join('\n  ')); process.exit(1); }
let caught = 0;
for (const [name, mut] of BREAKS) {
  if ((await verdicts(mut(SRC))).length) { caught++; console.log(`  ✓ break caught: ${name}`); } else console.error(`  ✗ break NOT caught: ${name}`);
}
console.log(`dananswercheck: ${caught} breaks caught (of ${BREAKS.length})`);
process.exit(caught === BREAKS.length ? 0 : 1);
