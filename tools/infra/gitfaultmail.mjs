// tools/infra/gitfaultmail.mjs - #14914: a GIT-FAULT line for missing git credentials (gitenv.mjs) becomes one bus mail to fixer.
// gitExec is synchronous and its caller may exit at once, so gitenv runs this file as a child: node gitfaultmail.mjs "<line>".
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEDUPE_MS = 24 * 3600e3;
export const clean = (s) => String(s || '')
  .replace(/:\/\/[^/@\s'"]+@/g, '://***@')
  .replace(/\b(gh[pousr]_\w+|github_pat_\w+)/g, '***')
  .replace(/\b(authorization:\s*(basic|bearer|token)\s+)\S+/gi, '$1***');
/** The same fault on a later run has the same key: shas and numbers are blanked. */
export const faultKey = (line) => clean(line).replace(/\b[0-9a-f]{7,40}\b/g, 'X').replace(/\d+/g, 'N').replace(/\s+/g, ' ').trim().slice(0, 200);
export const faultMail = (line, role) =>
  `to: fixer\nfrom: ${role}\n\nGit has no usable credentials on a hosted runner (#14914, one mail per fault per day).\n${clean(line)}\nfault-key: ${faultKey(line)}`;

/** 'sent', 'duplicate' (the bus already holds this fault from the last 24 h) or 'not a credential fault'. */
export async function sendFault(line, { gh, ghAll, busIssue, role, now = Date.now() }) {
  if (!/^GIT-FAULT\b.*no usable credentials/.test(line)) return 'not a credential fault';
  const path = `/repos/{repo}/issues/${await busIssue()}/comments`, mark = `fault-key: ${faultKey(line)}`;
  const old = await ghAll(`${path}?since=${new Date(now - DEDUPE_MS).toISOString()}`).catch(() => []);   // unreadable bus: rather two mails than none
  if (old.some((c) => String(c.body).split('\n').includes(mark) && !(Date.parse(c.created_at) < now - DEDUPE_MS))) return 'duplicate';
  await gh('POST', path, { body: faultMail(line, role) });
  return 'sent';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const line = process.argv[2] || '';
  try {
    const { gh, ghAll, busIssue } = await import('./gh.mjs');
    const role = process.env.GITHUB_WORKFLOW === 'land' || process.env.MCLITE_LANDER ? 'lander' : process.env.GITHUB_WORKFLOW || 'hosted';
    console.error(`git fault mail to fixer: ${await sendFault(line, { gh, ghAll, busIssue, role })}`);
  } catch (e) { console.error(`git fault mail to fixer NOT sent: ${clean(e.message).slice(0, 160)}`); }
}
