#!/usr/bin/env node
// mobproofgoldencheck.mjs - #13341: a proof that reads a referee golden must have that golden on the publish/sync list (proofGoldenNames),
// else it silently compares nothing on the lander ("no mob-hitbox golden"). node tools/mobproofgoldencheck.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { goldenNames, proofGoldenNames } from './infra/golden.mjs';
const T = dirname(fileURLToPath(import.meta.url));
const producers = (dir) => readdirSync(dir).filter((f) => /^mobproof(?!.*check).*\.mjs$/.test(f));
/** golden names read by producers that are missing from `listed` */
export const missing = (dir, listed) => producers(dir).flatMap((f) => goldenNames(readFileSync(join(dir, f), 'utf8')).filter((g) => !listed.includes(g)).map((g) => f + ' -> ' + g));
let fails = 0, breaks = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL ' + m); } };
const listed = proofGoldenNames(T);
const reads = producers(T).flatMap((f) => goldenNames(readFileSync(join(T, f), 'utf8')));
ok(reads.includes('mob-hitbox.json') && reads.includes('mob-hitbox-baby.json') && reads.includes('mob-hitbox-pose.json'), 'mobproofhitbox reads the three hitbox goldens');
ok(missing(T, listed).length === 0, 'every golden a mobproof producer reads is on the publish list: ' + missing(T, listed).join(', '));
// covers.json producers (tools/... files) must also be covered
const cov = readFileSync(join(T, 'mobproof-covers.json'), 'utf8');
for (const f of new Set([...cov.matchAll(/tools\/([\w.-]+\.mjs)/g)].map((m) => m[1]))) { try { for (const g of goldenNames(readFileSync(join(T, f), 'utf8'))) ok(listed.includes(g) || /check/.test(f), f + ' reads unlisted golden ' + g); } catch {} }
// anti-vacuity: drop each listed golden, the check must notice
for (const g of reads) { const l2 = listed.filter((x) => x !== g); if (missing(T, l2).length) breaks++; else ok(false, 'dropping ' + g + ' went unnoticed'); }
ok(breaks === new Set(reads).size || breaks === reads.length, 'every dropped golden caught');
console.log(fails ? 'mobproofgoldencheck FAILED' : `mobproofgoldencheck ok: ${breaks} breaks caught`);
process.exit(fails ? 1 : 0);
