// #12324: entity-hitbox-sources golden: every value of entity-hitbox-extras has a source file:line, the cited line is the right kind of
// line (anchor regex) in the committed table. Pure golden check (no .decomp needed: line text is checked only when .decomp exists).
// Proves it can fail: mutates the table and asserts each mutation is caught -> "<n> breaks caught".
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), D = join(HERE, '..', '.decomp') + '/';
const rows = (p) => readFileSync(join(HERE, 'golden', p), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const ANCHOR = { size: /"/, eyeAdult: /getActiveEyeHeight|getEyeHeight|STANDING|Eye/i, eyeBaby: /getActiveEyeHeight|getEyeHeight/, babyScale: /getScaleFactor/,
  sleepBox: /SLEEPING|field_18078/, swimBox: /POSE_DIMENSIONS|getDimensions/, crouchBox: /POSE_DIMENSIONS|getDimensions/, sitBox: /POSE_DIMENSIONS|getDimensions/,
  longJumpBox: /getDimensions/, eyeSleep: /field_18078/, eyeSwim: /getActiveEyeHeight/, eyeCrouch: /getActiveEyeHeight/ };
const EXTRA = 'name living eyeAdult eyeBaby babyScale sleepBox swimBox crouchBox sitBox longJumpBox eyeSleep eyeSwim eyeCrouch'.split(' ');
const lines = {};
const srcLine = (s) => { const [f, n] = s.split(':'); if (!existsSync(D + f)) return undefined; return (lines[f] ??= readFileSync(D + f, 'utf8').split('\n'))[+n - 1]; };
export function verify(extras, sources) {
  const errs = [], have = new Map(sources.map((r) => [r[0] + '/' + r[1], r]));
  for (const r of extras) for (let i = 2; i < EXTRA.length; i++) {
    if (r[i] === '-') { if (have.has(r[0] + '/' + EXTRA[i])) errs.push(`${r[0]}.${EXTRA[i]}: source for a '-' value`); continue; }
    const s = have.get(r[0] + '/' + EXTRA[i]);
    if (!s) { errs.push(`${r[0]}.${EXTRA[i]}: no source`); continue; }
    if (s[2] !== r[i]) errs.push(`${r[0]}.${EXTRA[i]}: source value ${s[2]} != table ${r[i]}`);
  }
  for (const r of extras) if (!have.has(r[0] + '/size')) errs.push(`${r[0]}: no size source`);
  for (const s of sources) {
    if (!/^net\/minecraft\/[\w/]+\.java:\d+$/.test(s[3])) { errs.push(`${s[0]}.${s[1]}: bad source ${s[3]}`); continue; }
    const t = srcLine(s[3]);
    if (t === undefined) continue;   // no .decomp here: format check only
    if (!ANCHOR[s[1]] || !ANCHOR[s[1]].test(t || '')) errs.push(`${s[0]}.${s[1]}: ${s[3]} is not a ${s[1]} line: ${(t || '').trim()}`);
  }
  return errs;
}
const extras = rows('entity-hitbox-extras-1.18.2.tsv'), sources = rows('entity-hitbox-sources-1.18.2.tsv');
let bad = 0; const fail = (m) => { if (bad < 10) console.log("FAIL " + m); bad++; };
if (extras.length < 91) fail(`only ${extras.length} mobs in extras (need >= 91)`);
for (const e of verify(extras, sources)) fail(e);
const cp = (a) => a.map((r) => r.slice());
const muts = [
  ['value mismatch', (e, s) => { s[5][2] = '9.99'; }],
  ['missing source', (e, s) => { s.splice(7, 1); }],
  ['bad path', (e, s) => { s[9][3] = 'nowhere'; }],
  ['changed table value', (e, s) => { e[3][2] = '123'; }],
  ['source for dash', (e, s) => { const i = e.findIndex((r) => r[3] === '-'); e[i][3] = '-'; s.push([e[i][0], 'eyeBaby', '1', 'net/minecraft/entity/Entity.java:1']); }],
  ['missing size', (e, s) => { s.splice(s.findIndex((r) => r[1] === 'size'), 1); }],
];
if (existsSync(D + 'net/minecraft/entity/Entity.java')) muts.push(['wrong line', (e, s) => { const i = s.findIndex((r) => r[1] === 'babyScale'); s[i][3] = 'net/minecraft/entity/Entity.java:1'; }]);
let caught = 0;
for (const [n, f] of muts) { const e = cp(extras), s = cp(sources); f(e, s); if (verify(e, s).length) { caught++; console.log("✓ caught: " + n); } else fail('mutation not caught: ' + n); }
console.log(`${extras.length} mobs, ${sources.length} sourced values\nassertions passed ..... ${extras.length + sources.length}\n${caught} breaks caught`);
process.exit(bad ? 1 : 0);
