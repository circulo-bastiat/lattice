#!/usr/bin/env node
// #13963: check + breaks-check for tools/mobproofdamage-fall.mjs (the FALL damage.json producer): the clean run has 91 stamped rows with no failures,
// every immune row cites a .decomp line that exists, and each broken engine trace / broken citation data fails a row.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prove, roster, proofFor } from './mobproofdamage-fall.mjs';
import { runRows, SURF } from './mobproof/fall-lib.mjs';
import { fallRows } from './mobproof/fall-lib.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), R = roster();
let ok = true; const bad = (m) => { ok = false; console.log('FAIL ' + m); };
const fails = (res) => R.filter((m) => res[m].failed.length);
const base = prove(R);
if (R.length !== 91 || fails(base).length) bad(`clean run ${R.length} mobs: ${fails(base).map((m) => m + ': ' + base[m].failed[0])}`);
if (R.some((m) => !base[m] || base[m].pass || !base[m].notCovered.length)) bad('a row is green or has no notCovered while the real-server lockstep is owed');
for (const m of ['chicken', 'bat', 'parrot', 'cat', 'ocelot', 'goat', 'vex', 'ender_dragon', 'armor_stand', 'iron_golem', 'blaze', 'magma_cube', 'bee', 'boat'])
  { const p = base[m].proof; if (!p || !existsSync(join(HERE, '..', '.decomp', p.replace(/:\d+$/, '')))) bad(`${m}: proof ${p} not a .decomp file`); }
for (const m of ['pig', 'cow', 'horse', 'fox', 'slime', 'giant']) if (!base[m].surfaces || Object.keys(base[m].surfaces).length !== Object.keys(SURF).length || base[m].surfaces.stone.rows.length < 30) bad(m + ': per-tick surface rows missing');
if (base.pig.surfaces.stone.want !== 7 || base.pig.surfaces.stone.rows.every((r) => r.health === 100)) bad('pig stone landing recorded no damage');
// the written file: __sha stamp + 91 rows
const dir = mkdtempSync(join(tmpdir(), 'dmgfall-'));
execFileSync(process.execPath, [join(HERE, 'mobproofdamage-fall.mjs'), dir], { encoding: 'utf8', env: { ...process.env, MCLITE_SHA: 'abc123' } });
const file = JSON.parse(readFileSync(join(dir, 'damage-src-fall.json'), 'utf8'));
if (file.__sha !== 'abc123') bad('__sha not stamped'); if (R.filter((m) => file[m]).length !== 91) bad('damage.json does not hold all 91 rows');
const breaks = [
  ['engine: one more block of drop', { runRows: (m, s) => runRows(m, s, (e) => { e.y += 1; }) }],
  ['engine: no hurt timer', { runRows: (m, s) => runRows(m, s).map((r) => ({ ...r, hurtTime: 0 })) }],
  ['engine: every surface lands like stone', { runRows: (m) => runRows(m, 'stone') }],
  ['engine: immune mob takes the fall', { runRows: (m, s) => (m === 'chicken' ? runRows('cow', s) : runRows(m, s)) }],
  ['engine: vex falls like a cow', { runRows: (m, s) => (m === 'vex' ? runRows('cow', s) : runRows(m, s)) }],
  ['data: no fall rows (no .decomp citation)', { fallRows: new Map() }],
  ['data: boat class renamed', { fallRows: new Map([...fallRows].map(([k, v]) => [k, k === 'boat' ? [v[0], 'NoSuchEntity', ...v.slice(2)] : v])) }],
  ['data: chicken owner renamed', { fallRows: new Map([...fallRows].map(([k, v]) => [k, k === 'chicken' ? [v[0], v[1], v[2], 'NoSuchEntity', ...v.slice(4)] : v])) }],
  ['data: minecart claimed to be living', { fallRows: new Map([...fallRows].map(([k, v]) => [k, k === 'minecart' ? [v[0], 'PigEntity', ...v.slice(2)] : v])) }],
];
let caught = 0;
for (const [label, o] of breaks) { const res = prove(R, o); if (fails(res).length) caught++; else bad('NOT CAUGHT: ' + label); }
if (proofFor('chicken', new Map()) !== null) bad('proofFor invents a citation');
console.log(`mobproofdamage-fallcheck ${ok ? 'ok' : 'FAILED'}: ${caught} breaks caught (of ${breaks.length}), 91 rows stamped`);
process.exit(ok ? 0 : 1);
