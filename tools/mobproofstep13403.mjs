// #13403: mobproof step/jump proof for roster slice 70-91 (writes tools/mobproof/out/step.json rows). Runs the shared producer
// (tools/mobproofstep.mjs, whose own break check feeds it wrong stepHeight/climb/fall/jump data) with MOBPROOF_SLICE=70-91.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const r = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'mobproofstep.mjs')], { encoding: 'utf8', env: Object.assign({}, process.env, { MOBPROOF_SLICE: '70-91' }) });
process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
process.exit(r.status || 0);
