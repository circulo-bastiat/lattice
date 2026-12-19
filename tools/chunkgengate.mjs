// chunkgengate.mjs — #13899: a PR that changes a file chunkgengoldencheck loads must not land on a stale golden.
// CHOICE: REFUSE (not auto-regenerate): a golden change is a ruling that chunks changed on purpose; the author must see the diff and say so.
// The dependency list is what the check really loads: loadEngine's WORKER_FILES (src/), loadsrc.mjs's own helpers, and the check/profile/golden themselves.
import { WORKER_FILES } from './loadsrc.mjs';
export const GOLDEN_REL = 'tools/golden/chunkgen-golden.json';
export const REGEN_CMD = 'node tools/chunkgenprofile.mjs --golden --write';
export const CHUNKGEN_DEPS = new Set([
  ...WORKER_FILES.map((f) => 'src/' + f),
  'tools/loadsrc.mjs', 'tools/supportrule.mjs', 'tools/shapetable.mjs', 'tools/chunkgenprofile.mjs', 'tools/chunkgengoldencheck.mjs',
]);
export const touchesChunkgen = (changed) => changed.filter((f) => CHUNKGEN_DEPS.has(f));
/** gate(changed, runCheck) -> { stop, why }. runCheck() -> true when chunkgengoldencheck passes in the PR tree. */
export function gate(changed, runCheck) {
  const hit = touchesChunkgen(changed);
  if (!hit.length) return { stop: false, why: 'no file chunkgengoldencheck loads is changed' };
  if (runCheck()) return { stop: false, why: 'golden still matches' };
  return { stop: true, why: `this PR changes ${hit.slice(0, 4).join(', ')}${hit.length > 4 ? ` (+${hit.length - 4})` : ''} and chunkgengoldencheck is now red (stale golden${changed.includes(GOLDEN_REL) ? ' even after your edit' : ''}). If the chunk change is intended, run \`${REGEN_CMD}\`, commit ${GOLDEN_REL}, and say so in --msg; otherwise fix the regression.` };
}
