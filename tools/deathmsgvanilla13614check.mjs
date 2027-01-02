#!/usr/bin/env node
// deathmsgvanilla13614check.mjs — #13614: T.deathMessage vs DamageSource/EntityDamageSource/ProjectileDamageSource.getDeathMessage
// (.decomp), for EVERY DamageSource name and every death.attack.* key of the real en_us lang.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NS = {}; globalThis.MCL = NS;
for (const f of ['00_ns.js', '01_util.js', '01b_inflate.js', '02i_text.js']) new Function('MCL', readFileSync(join(ROOT, 'src', f), 'utf8'))(NS);
const T = NS.Text;
T.init({ lang: readFileSync(join(ROOT, 'assets/lang.bin')).toString('base64'),
  langBytes: JSON.parse(readFileSync(join(ROOT, 'assets/lang.meta.json'), 'utf8')).rawBytes,
  langOverrides: readFileSync(join(ROOT, 'assets/lang-overrides.json'), 'utf8') });
// the source tables come from the decompiled DamageSource.java, not from memory
const src = readFileSync(join(ROOT, '.decomp/net/minecraft/entity/damage/DamageSource.java'), 'utf8');
const plainNames = [...src.matchAll(/static final DamageSource \w+ = new DamageSource\("(\w+)"\)/g)].map(m => m[1]);
const entityNames = [...src.matchAll(/new EntityDamageSource\("([\w.]+)"/g)].map(m => m[1]);
const projNames = [...src.matchAll(/new ProjectileDamageSource\("(\w+)"/g)].map(m => m[1]);
const fmt = (key, args) => T.plain(T.translatable(key, args));
// vanilla reference, line for line
const refPlain = (n, adv) => adv ? fmt('death.attack.' + n + '.player', ['V', adv]) : fmt('death.attack.' + n, ['V']);
const refEntity = (n, atk, held) => held ? fmt('death.attack.' + n + '.item', ['V', atk, '[' + held + ']']) : fmt('death.attack.' + n, ['V', atk]);
let n = 0, bad = 0; const fails = [];
function eq(got, want, m) { n++; if (got !== want) { bad++; fails.push(m + ': got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want)); } }
const held = T.translatable('chat.square_brackets', [T.literal('Named', { italic: true })]);
function run(msgFn) {
  for (const nm of [...new Set(plainNames)]) if (T.has('death.attack.' + nm)) {
    eq(T.plain(msgFn('V', nm, null, null)), refPlain(nm, null), 'plain ' + nm);
    if (T.has('death.attack.' + nm + '.player')) eq(T.plain(msgFn('V', nm, 'K', null)), refPlain(nm, 'K'), 'plain+adversary ' + nm);
  }
  // `onFire` is both ON_FIRE (plain, + primeAdversary => .player: checked above) and the fire-charge ProjectileDamageSource; the engine's
// cause string cannot tell them apart, so only the plain meaning is modelled.
  for (const nm of new Set([...entityNames, ...projNames])) { if (nm === 'onFire') continue;
    eq(T.plain(msgFn('V', nm, 'K', null)), refEntity(nm, 'K', null), 'entity ' + nm);
    if (T.has('death.attack.' + nm + '.item')) eq(T.plain(msgFn('V', nm, 'K', held)), refEntity(nm, 'K', 'Named'), 'entity+item ' + nm);
  }
}
run((v, c, k, h) => T.deathMessage(v, c, k, h));
if (bad) { console.log(fails.join('\n')); console.log(`deathmsgvanilla13614check: ${bad}/${n} diverge`); process.exit(1); }
// anti-vacuity: a message function that always appends ".player" must be caught
const before = bad;
run((v, c, k, h) => T.translatable('death.attack.generic', [v]));
const breaks = bad - before;
if (breaks < 5) { console.log('anti-vacuity: broken fn not caught'); process.exit(1); }
console.log(`deathmsgvanilla13614check: ${n} cases ok, ${breaks} breaks caught`);
process.exit(0);
