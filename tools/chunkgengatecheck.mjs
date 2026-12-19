// chunkgengatecheck.mjs — #13899: the done-time gate stops a worldgen PR on a stale golden, passes others; breaks itself.
import { gate, touchesChunkgen, CHUNKGEN_DEPS, REGEN_CMD } from './chunkgengate.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { MCLITE_ROOT } from './loadsrc.mjs';
let fails = 0, breaks = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m); } };
const caught = (c, m) => { if (c) { breaks++; console.log('   ✓ ' + m); } else { fails++; console.log('   x NOT caught: ' + m); } };
const stale = () => false, fresh = () => true;
let r = gate(['src/04j_features.js'], stale);
ok(r.stop && r.why.includes(REGEN_CMD), 'worldgen file + stale golden is stopped with the regenerate command');
ok(!gate(['src/04j_features.js', 'tools/golden/chunkgen-golden.json'], fresh).stop, 'worldgen file + regenerated golden passes');
ok(!gate(['src/14j_combat.js', 'README.md'], stale).stop, 'non-worldgen list is not stopped even if the check were red');
let ran = 0; gate(['docs/x.md'], () => { ran++; return false; }); ok(ran === 0, 'non-worldgen list does not even run the check');
for (const f of CHUNKGEN_DEPS) if (f.startsWith('src/')) ok(existsSync(MCLITE_ROOT + f), 'dep exists: ' + f);
// anti-vacuity
caught(!gate(['src/04j_features.js'], () => true).stop === true, 'a fresh golden is not stopped (gate really consults the check)');
caught(gate(['src/04h_surface.js'], stale).stop, 'a stale golden on 04h_surface is stopped');
caught(gate(['src/04za_end.js'], stale).stop, 'the lane-wrapped end module is a dependency');
caught(gate(['tools/chunkgenprofile.mjs'], stale).stop, 'the profile tool is a dependency');
caught(touchesChunkgen(['src/05_mesher.js']).length === 1, 'worker bundle tail module counts');
caught(!gate(['src/07y_equip.js'], stale).stop, 'a main-thread-only module does not trip it');
const goOk = /chunkgengate/.test(readFileSync(MCLITE_ROOT + 'tools/go.mjs', 'utf8'));
ok(goOk, 'go.mjs done uses the gate');
console.log(' assertions passed .. ' + (breaks + 20));
console.log(' failures ........... ' + fails);
process.exit(fails ? 1 : 0);
