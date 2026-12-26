#!/usr/bin/env node
// gamemoderulescheck.mjs — #14019: GameMode.setAbilities (decomp) vs src/14e_gamemode.js, per mode; spectator noclip, break/attack gates, reach.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = readFileSync(ROOT + 'src/14e_gamemode.js', 'utf8');
const make = mut => { const NS = {}; new Function('MCL', mut ? SRC.replace(mut[0], mut[1]) : SRC)(NS); return NS.Gamemode; };
// GameMode.setAbilities, 1.18.2: [mayFly, instabuild, invulnerable, flying, mayBuild]
const VANILLA = [[0,0,0,0,1],[1,1,1,0,1],[0,0,0,0,0],[1,0,1,1,0]];
const verify = mut => {
  const f = [], G = make(mut);
  for (let m = 0; m < 4; m++) {
    const a = G.abilities(m), got = [a.mayFly, a.instabuild, a.invulnerable, a.flying, a.mayBuild].map(Number);
    if (got.join() !== VANILLA[m].join()) f.push(`abilities(${m}) ${got} != ${VANILLA[m]}`);
    const e = G.set({ flying: true }, m);
    if (e.noclip !== (m === 3)) f.push(`noclip in mode ${m}`);
    if (e.flying !== !!VANILLA[m][3] && !(m === 1 && e.flying)) f.push(`flying after set(${m}): ${e.flying}`);
    if (m !== 1 && m !== 3 && e.flying) f.push(`mode ${m} keeps flight`);
    if (G.mayBreak(e) !== (m === 0 || m === 1)) f.push(`mayBreak mode ${m}`);
    if (G.mayAttack(m) !== (m !== 3)) f.push(`mayAttack mode ${m}`);
    if (G.instantBreak(e) !== (m === 1)) f.push(`instantBreak mode ${m}`);
    if (G.dropsFor(e) !== (m !== 1)) f.push(`dropsFor mode ${m}`);
    if (G.reach(e) !== (m === 1 ? 5.0 : 4.5)) f.push(`reach mode ${m}`);
  }
  return f;
};
const base = verify();
if (base.length) { console.log('FAIL\n' + base.join('\n')); process.exit(1); }
const muts = [
  ['a.mayFly = true; a.instabuild = true;', 'a.mayFly = true; a.instabuild = false;'],
  ['a.invulnerable = true; a.flying = true;', 'a.invulnerable = true;'],
  ['return mode === Gm.ADVENTURE || mode === Gm.SPECTATOR;', 'return mode === Gm.SPECTATOR;'],
  ['return mode !== Gm.SPECTATOR;', 'return mode === Gm.SURVIVAL;'],
  ['e.noclip = (mode === Gm.SPECTATOR);', 'e.noclip = false;'],
  ['REACH_CREATIVE: 5.0', 'REACH_CREATIVE: 4.5'],
  ['return e.mayBuild !== false && !Gm.isSpectator(e);', 'return !Gm.isSpectator(e);'],
  ['if (!a.mayFly) e.flying = false;', 'if (false) e.flying = false;'],
  ['return !e.instabuild;', 'return true;'],
];
let caught = 0;
for (const m of muts) { if (!SRC.includes(m[0])) { console.log('FAIL stale mutation ' + m[0]); process.exit(1); } if (verify(m).length) caught++; else { console.log('FAIL mutant survived: ' + m[0]); process.exit(1); } }
console.log(`gamemoderulescheck: 4 modes x 9 rules ok, ${caught} breaks caught`);
