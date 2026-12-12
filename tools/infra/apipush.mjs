// #13738: `git push` fails on some hosts (Cowork device shell: "Too many open files", "remote end hung up").
// Fallback: replay the commits beyond the remote base through the GitHub git-data API (blobs -> tree -> commit -> ref),
// same parent chain, same tree, same message. Deletions are tree entries with sha null; modes are kept (100755).
// deps = { gh(method, path, body), git(args) -> string, blob(sha) -> Buffer }; all injected so a check can fake them.
const BOT = { author: { name: 'MC-Lite lander', email: 'lander@mclite.invalid' }, committer: { name: 'MC-Lite lander', email: 'lander@mclite.invalid' } }; // #12877
export function parseRaw(z) {
  const p = z.split('\0'), out = [];
  for (let i = 0; i + 1 < p.length && p[i]; i += 2) {
    const m = p[i].match(/^:(\d+) (\d+) ([0-9a-f]+) ([0-9a-f]+) (\w)/);
    if (m) out.push({ mode: m[2], sha: m[4], status: m[5], path: p[i + 1] });
  }
  return out;
}
export function entriesFor(raw) {
  return raw.filter((r) => r.mode !== '160000').map((r) => r.status === 'D'
    ? { path: r.path, mode: '100644', type: 'blob', sha: null } : { path: r.path, mode: r.mode, type: 'blob', file: r.sha });
}
export async function apiPush({ gh, git, blob }, ref) {
  let remote = null;
  try { remote = (await gh('GET', `/repos/{repo}/git/ref/heads/${ref}`)).object.sha; } catch { remote = null; }
  let base;
  if (remote) {
    try { git(['cat-file', '-e', `${remote}^{commit}`]); git(['merge-base', '--is-ancestor', remote, 'HEAD']); }
    catch { return { ok: false, moved: true }; }                  // the branch moved to commits we lack: a takeover, never overwritten
    base = remote;
  } else base = git(['merge-base', 'HEAD', 'origin/master']).trim();
  const commits = git(['rev-list', '--reverse', '--first-parent', `${base}..HEAD`]).split('\n').filter(Boolean);
  if (!commits.length) return { ok: true, sha: base, n: 0 };
  let parent = base;
  for (const c of commits) {
    const raw = parseRaw(git(['diff-tree', '-r', '--raw', '-z', '--no-renames', `${c}^`, c]));
    const tree = [];
    for (const e of entriesFor(raw)) {
      if (e.file) { const b = await gh('POST', '/repos/{repo}/git/blobs', { content: blob(e.file).toString('base64'), encoding: 'base64' }); tree.push({ path: e.path, mode: e.mode, type: 'blob', sha: b.sha }); }
      else tree.push(e);
    }
    const t = await gh('POST', '/repos/{repo}/git/trees', { base_tree: git(['rev-parse', `${c}^{tree}`.replace(c, `${c}^`)]).trim(), tree });
    const [, , ad] = git(['log', '-1', '--format=%an%x00%ae%x00%aI', c]).trim().split('\0');
    const cm = await gh('POST', '/repos/{repo}/git/commits', { ...BOT, message: git(['log', '-1', '--format=%B', c]).replace(/\n+$/, '') + '\n',
      tree: t.sha, parents: [parent], author: { ...BOT.author, date: ad }, committer: { ...BOT.committer, date: ad } });
    const local = git(['rev-parse', `${c}^{tree}`]).trim();
    if (t.sha !== local) throw new Error(`api tree ${t.sha} differs from local tree ${local}`);
    parent = cm.sha;
  }
  if (remote) await gh('PATCH', `/repos/{repo}/git/refs/heads/${ref}`, { sha: parent, force: false });
  else await gh('POST', '/repos/{repo}/git/refs', { ref: `refs/heads/${ref}`, sha: parent });
  return { ok: true, sha: parent, n: commits.length };
}
