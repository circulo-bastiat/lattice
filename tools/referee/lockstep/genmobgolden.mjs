// #13558: node genmobgolden.mjs <lane>... -> golden/<lane>.json from the real 1.18.2 server (rep 0, salt 0). Dev tool, not run by the suite.
import './jdk.mjs';
import { runLane, buildAgent } from './run.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
let agent; agent = buildAgent(mkdtempSync(join(tmpdir(), 'mobgold-')));
for (const lane of process.argv.slice(2)) {
  const r = JSON.parse(runLane({ mob: lane, salt: 0, agent, tag: 'a' }))[0];
  writeFileSync(join(HERE, 'golden', lane + '.json'), JSON.stringify({ note: `#13558: real 1.18.2 server rep0 of lane ${lane} (SeedAgent salt 0): per-tick Pos and Health. Regenerate: node tools/referee/lockstep/genmobgolden.mjs ${lane}`, pos: r.pos, hp: r.hp }));
  console.log(lane, 'hp', r.hp.filter((h, i, a) => i === 0 || h !== a[i - 1]).join('>'));
}
