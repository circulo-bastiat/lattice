// #14796: gpu-run.yml's last step: put the newest <Projects>/_status/gpu-run-<sha>.json on branch gpu-result, where the hosted final gate reads it.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { gh } from './gh.mjs';
import { GPU_BRANCH, GPU_FILE, newestGpuRun, stampGpuRun, failBlocks } from './gateevidence.mjs';

const dir = join(process.env.MCLITE_PROJECTS || join(homedir(), 'Downloads', 'Projects'), '_status');
const name = newestGpuRun(readdirSync(dir).map((f) => ({ name: f, mtimeMs: statSync(join(dir, f)).mtimeMs })));
const newest = name && join(dir, name);
if (!newest) { console.log('gpupublish: no gpu-run-*.json in ' + dir); process.exit(1); }
if (!(await gh('GET', `/repos/{repo}/branches/${GPU_BRANCH}`, null, { ok404: true }))) { const m = await gh('GET', '/repos/{repo}/git/ref/heads/master'); await gh('POST', '/repos/{repo}/git/refs', { ref: `refs/heads/${GPU_BRANCH}`, sha: m.object.sha }); }
const cur = await gh('GET', `/repos/{repo}/contents/${GPU_FILE}?ref=${GPU_BRANCH}`, null, { ok404: true });
await gh('PUT', `/repos/{repo}/contents/${GPU_FILE}`, { message: 'gpu-run result (#14796)', content: Buffer.from(JSON.stringify(stampGpuRun(readFileSync(newest, 'utf8'), name, statSync(newest).mtimeMs))).toString('base64'), branch: GPU_BRANCH, ...(cur && cur.sha ? { sha: cur.sha } : {}) });
console.log('gpupublish: published ' + newest);
// #1924: a red stage's failing lines were only in the .log on the PC; put them in the Actions log (gh run view --log)
try { for (const b of failBlocks(readFileSync(newest.replace(/json$/, 'log'), 'utf8'))) console.log(b); } catch (e) { console.log('gpupublish: no log to quote (' + e.code + ')'); }
