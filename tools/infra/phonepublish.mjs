// tools/infra/phonepublish.mjs - #14769: the lander publishes the phone app (tools/phone-web) to the mclite-phone Pages repo after a landing
// that touched it, with its own token (the hosted lander's MCLITE_PAT). It never skips: a failed publish is an issue and a red lander run.
export const PHONE_DIR = 'tools/phone-web/';
export const TITLE = 'INFRA (severe): the phone app was not published (mclite-phone push failed)';
export const touchesPhone = (files) => (files || []).some((f) => [f.filename, f.previous_filename].some((p) => String(p || '').startsWith(PHONE_DIR)));

/** prs: the PR numbers this run landed. run(): spawnSync result of deploy.mjs. -> 'none' | 'published' | 'failed' */
export async function publishPhone({ prs, gh, ghAll, run, log = console.log }) {
  let hit = false;
  for (const n of prs) {
    // an unreadable file list counts as touched: publishing again is harmless, a missed publish is silent
    try { if (touchesPhone(await ghAll(`/repos/{repo}/pulls/${n}/files`))) hit = true; } catch { hit = true; }
  }
  if (!hit) return 'none';
  const r = run();
  if (r.status === 0) { log('phone app published'); return 'published'; }
  const why = String(`${r.stdout || ''}\n${r.stderr || ''}${r.error ? `\n${r.error.message}` : ''}`).replace(/(x-access-token:|AUTHORIZATION: basic )[^@\s]+/gi, '$1***').trim().slice(-1500);
  log(`PHONE PUBLISH FAILED (landed #${prs.join(' #')}): ${why}`);
  const body = `The lander landed #${prs.join(' #')} but could not publish tools/phone-web to owner/mclite-phone. The lander's token needs push access to that repo. By hand: DEPLOY-PHONE.cmd.\n\n\`\`\`\n${why}\n\`\`\``;
  try {
    const open = (await gh('GET', '/repos/{repo}/issues?labels=phone-publish&state=open&per_page=5')) || [];
    if (open.length) await gh('POST', `/repos/{repo}/issues/${open[0].number}/comments`, { body });
    else await gh('POST', '/repos/{repo}/issues', { title: TITLE, body, labels: ['phone-publish', 'bug', 'severe', 'infra'] });
  } catch (e) { log(`could not file the phone publish issue: ${String(e.message).slice(0, 160)}`); }
  return 'failed';
}
