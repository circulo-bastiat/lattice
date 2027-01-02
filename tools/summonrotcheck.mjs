// summonrotcheck.mjs -- #14820: /summon's Rotation tag is vanilla degrees; the engine holds radians with yaw 0 = north (D-415).
// Found by realshotcheck: our summoned mobs did not face the way the real client's did. Breaks its own copy of the line.
import { readFileSync } from 'node:fs';
const SRC = readFileSync(new URL('../src/15g_commands.js', import.meta.url), 'utf8');
const LINE = SRC.split('\n').find((l) => l.includes('Array.isArray(nbt.Rotation)'));
const verdict = (line) => {
  const e = {};
  new Function('e', 'nbt', line)(e, { Rotation: [270, 30] });
  const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-9;
  // MC yaw 270 looks east (+X): the engine's forward is (sin yaw, -cos yaw)
  return near(e.yaw, Math.PI / 2) && near(e.bodyYaw, e.yaw) && near(e.pitch, Math.PI / 6);
};
const BREAKS = [['raw degrees', 'e.yaw = e.bodyYaw =', 'e.yaw = Number(nbt.Rotation[0]); e.bodyYaw ='], ['no half turn', '- 180', ''], ['no body yaw', 'e.bodyYaw =', ''], ['pitch in degrees', ' * Math.PI / 180; }', '; }']];
let caught = 0; const fails = verdict(LINE) ? [] : ['Rotation [270, 30] does not face east, 30 down'];
for (const [n, a, b] of BREAKS) { if (LINE.includes(a) && !verdict(LINE.replace(a, b))) caught++; else fails.push('break not caught: ' + n); }
for (const f of fails) console.log('FAIL ' + f);
console.log(`summonrotcheck: 1 assertions, ${fails.length} failures, ${caught} breaks caught`);
process.exit(fails.length ? 1 : 0);
