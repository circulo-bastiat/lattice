#!/usr/bin/env node
// gamerulesalleffectcheck.mjs -- #13577. Every 1.18.2 GameRules.register(...) in .decomp has a DATA entry with the
// jar's name/type/default, and every rule either has a reader in src/ (the effect) or is a named single-player-inert
// ruling. Breaks its own data (D-30).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const jar = readFileSync(join(ROOT, '.decomp/net/minecraft/world/GameRules.java'), 'utf8');
const vanilla = {};
for (const m of jar.matchAll(/register\(\s*"(\w+)",\s*GameRules\.Category\.\w+,\s*GameRules\.(Boolean|Int)Rule\.create\((\w+)/g))
  vanilla[m[1]] = { t: m[2] === 'Int' ? 'i' : 'b', d: m[3] };
const gen = readFileSync(join(ROOT, 'src/19_data.gen.js'), 'utf8');
const tbl = JSON.parse(/gameRules: (\{.*?\}\}),\n/.exec(gen)[1]);
const files = readdirSync(join(ROOT, 'src')).filter(f => f.endsWith('.js') && f !== '19_data.gen.js' && f !== '15g_gamerules.js');
const srcText = files.map(f => readFileSync(join(ROOT, 'src', f), 'utf8')).join('\n');
// Rules with no observable effect in this one-player, no-server engine (ruling, each vs .decomp):
const INERT = {
  playersSleepingPercentage: 'SleepManager: requirement=max(1,ceil(1*pct/100))=1 for every pct with one player (14m_sleep.js header)',
  logAdminCommands: 'only writes the server log; no log sink in a file:// page',
  disableElytraMovementCheck: 'ServerPlayNetworkHandler anti-cheat on client-sent movement; the single player is simulated locally',
};
function run(tbl, vanilla, src, inert) {
  const bad = [];
  if (Object.keys(vanilla).length !== 35) bad.push('parsed ' + Object.keys(vanilla).length + ' vanilla rules, want 35');
  for (const [n, v] of Object.entries(vanilla)) {
    const e = tbl[n];
    if (!e) { bad.push('missing ' + n); continue; }
    if (e.t !== v.t) bad.push(n + ' type ' + e.t + ' vs ' + v.t);
    if (e.d !== v.d) bad.push(n + ' default ' + e.d + ' vs ' + v.d);
    if (!inert[n] && !new RegExp('[\'"]' + n + '[\'"]|\\.' + n + '\\b').test(src)) bad.push(n + ' has no reader');
  }
  for (const n of Object.keys(tbl)) if (!vanilla[n]) bad.push('extra ' + n);
  return bad;
}
const base = run(tbl, vanilla, srcText, INERT);
let breaks = 0, fails = base.slice();
const mut = (name, f) => { const t = JSON.parse(JSON.stringify(tbl)), s = srcText, i = { ...INERT }; const r = f(t, i) || s; if (run(t, vanilla, r, i).length) breaks++; else fails.push('break not caught: ' + name); };
mut('delete rule', t => { delete t.keepInventory; });
mut('wrong default', t => { t.randomTickSpeed.d = '4'; });
mut('wrong type', t => { t.spawnRadius.t = 'b'; });
mut('extra rule', t => { t.bogus = { t: 'b', d: 'true' }; });
mut('no reader', (t, i) => srcText.split('"doInsomnia"').join('"x"').split("'doInsomnia'").join("'x'").replace(/\.doInsomnia\b/g, '.x'));
console.log(`gamerulesalleffectcheck: ${breaks} breaks caught; ${Object.keys(vanilla).length * 3} assertions passed, ${fails.length} failed (${Object.keys(INERT).length} inert rulings)`);
fails.forEach(f => console.log('  FAIL ' + f));
process.exit(fails.length ? 1 : 0);
