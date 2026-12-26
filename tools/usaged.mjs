#!/usr/bin/env node
// tools/usaged.mjs - Dan's Claude usage, readable by every session without Claude in Chrome (Dan, 28 Sept 2026:
// "give sessions true, non claude in chrome access to my usage totals at all times").
//
// HOW: the same endpoint the fan tools use (claude-usage-tracker, usage-monitor-for-claude, Claude-Code-Usage-Monitor):
// GET https://api.anthropic.com/api/oauth/usage with the OAuth login Claude Code keeps in ~/.claude/.credentials.json.
// It reports the 5-hour and weekly utilization of WHICHEVER account Claude Code is logged into on this PC.
//
// This is a SERVICE, started at logon by SETUP-PC.cmd, not a session waiting on something: it is what lets sessions
// read usage ONCE instead of polling a browser. It publishes to
//   <Projects>/_status/usage.json          (Cowork/loop sessions on any synced PC read this file)
//   repo variable MCLITE_USAGE on GitHub   (cloud sessions read it through the API)
//
//   node tools/usaged.mjs --once     one reading, printed and published, exit
//   node tools/usaged.mjs --print    one live reading as a plain table, renewing logins if needed; publishes nothing (Projects\USAGE.cmd double-clicks this)
//   node tools/usaged.mjs --serve    every 5 minutes (backs off to 15 on a 429)
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, readdirSync, copyFileSync, statSync, mkdtempSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { homedir, hostname, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { gh, projectsDirs } from './infra/gh.mjs';

// MULTIPLE ACCOUNTS (Dan, 28 Sept: "i do this from multiple accounts so it must be easily switchable"):
// every folder <Projects>/_secrets/claude-profiles/<name>/ is a Claude Code CLAUDE_CONFIG_DIR that
// ADD-CLAUDE-ACCOUNT.cmd logged into once; the default ~/.claude login is the profile "default".
// Each is read and published under its name; <Projects>/_status/active-account.txt (SWITCH-ACCOUNT.cmd, or the
// MCLITE_ACCOUNT variable) says which one a session budgets against.
// #10418: the hosted tick has no PC folders; CLAUDE_PROFILES (a lattice secret) is JSON {name: <contents of that profile's .credentials.json>}. Written once per run
// under <first Projects dir>/_secrets/claude-profiles/<name>/ so everything below (renewal included) sees them as ordinary profiles. Names are plain words only.
// #10418: a renewal ROTATES the refresh token, so the secret goes stale after the first hosted renewal. MCLITE_PROFILE_STATE (a dir on the private usage-data branch) keeps the renewed
// login next to a `seed` = hash of the secret's value it came from: same seed -> the renewed login wins, a changed secret (Dan re-logged in) -> the secret wins and re-seeds.
const seedOf = (cred) => createHash('sha256').update(typeof cred === 'string' ? cred : JSON.stringify(cred)).digest('hex').slice(0, 16);
export function unpackProfiles(json = process.env.CLAUDE_PROFILES, base = projectsDirs()[0], state = process.env.MCLITE_PROFILE_STATE, keep = null) {
  if (!json || !base) return 0;
  let o; try { o = JSON.parse(json); } catch { return 0; }
  let n = 0;
  for (const [name, cred] of Object.entries(o || {})) {
    if (!/^[\w-]+$/.test(name) || name === 'default' || !cred || !inScope(name, keep)) continue;   // ACCTSCOPE
    const d = join(base, '_secrets', 'claude-profiles', name);
    mkdirSync(d, { recursive: true });
    let body = typeof cred === 'string' ? cred : JSON.stringify(cred);
    if (state) try { if (readFileSync(join(state, name, 'seed'), 'utf8').trim() === seedOf(cred)) body = readFileSync(join(state, name, '.credentials.json'), 'utf8'); } catch { /* no state yet: the secret */ }
    writeFileSync(join(d, '.credentials.json'), body); n++;
  }
  return n;
}
export function persistProfiles(json = process.env.CLAUDE_PROFILES, base = projectsDirs()[0], state = process.env.MCLITE_PROFILE_STATE) {
  if (!json || !base || !state) return 0;
  let o; try { o = JSON.parse(json); } catch { return 0; }
  let n = 0;
  for (const [name, cred] of Object.entries(o || {})) {
    if (!/^[\w-]+$/.test(name) || name === 'default' || !cred) continue;
    try { const body = readFileSync(join(base, '_secrets', 'claude-profiles', name, '.credentials.json'), 'utf8'); mkdirSync(join(state, name), { recursive: true });
      writeFileSync(join(state, name, '.credentials.json'), body); writeFileSync(join(state, name, 'seed'), seedOf(cred)); n++; } catch { /* nothing to keep */ }
  }
  return n;
}
/** ACCTSCOPE (Dan, 8 Nov: only the accounts he lists exist): roles.json `accounts` is the ONE list of Claude accounts. A login still on disk or in the
 *  CLAUDE_PROFILES secret that is not listed there is not unpacked, read, renewed, carried forward, published or printed.
 *  null = roles.json unreadable or lists nobody: no filter (a broken file must not blind usage). */
export function configuredAccounts(file = new URL('./brain/roles.json', import.meta.url)) {
  try { const a = JSON.parse(readFileSync(file, 'utf8')).accounts; return Array.isArray(a) && a.length ? a.map((x) => x.name) : null; } catch { return null; }
}
export const inScope = (name, keep = configuredAccounts()) => name === 'default' || !keep || keep.includes(name);
export function profiles(keep = configuredAccounts()) {
  unpackProfiles(undefined, undefined, undefined, keep);
  const out = { default: process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude') };
  for (const d of projectsDirs()) {
    const p = join(d, '_secrets', 'claude-profiles');
    if (existsSync(p)) for (const n of readdirSync(p)) if (inScope(n, keep)) out[n] = join(p, n);
  }
  return out;
}

// #2329 (4 Oct): the logins under _secrets/claude-profiles expire after hours and nothing renewed them, so usage went blind for
// ~20 h. Now usaged renews them itself with the refreshToken (the same OAuth refresh Claude Code does). Only those profiles, never
// the default ~/.claude login (Claude Code refreshes that one; two renewers would race and rotate each other out). Brain workers
// use `claude setup-token` tokens in BRAIN_HOME, so rotation here cannot log them out. A token is never printed or logged.
export const OAUTH_CLIENT_ID = '9d1c250a-e61b-44d9-88ed-5944d1962f5e';
export const TOKEN_URLS = ['https://platform.claude.com/v1/oauth/token', 'https://console.anthropic.com/v1/oauth/token'];
export const RENEW_MARGIN_MS = 5 * 60e3;
const credOf = (raw) => raw.claudeAiOauth || raw;
export async function renewLogin(dir, { fetchFn = (u, o) => netFetch(u, o), now = Date.now() } = {}) {
  const CRED = join(dir, '.credentials.json');
  let raw, o;
  try { raw = JSON.parse(readFileSync(CRED, 'utf8')); o = credOf(raw); } catch (e) { return { ok: false, why: 'unreadable credentials: ' + e.message }; }
  if (!o.refreshToken) return { ok: false, why: 'no refresh token: run ADD-CLAUDE-ACCOUNT.cmd for this account' };
  if (o.refreshTokenExpiresAt && o.refreshTokenExpiresAt < now) return { ok: false, why: `refresh token expired ${new Date(o.refreshTokenExpiresAt).toISOString()}: run ADD-CLAUDE-ACCOUNT.cmd for this account` };
  let j = null, why = 'no token endpoint answered';
  for (const url of TOKEN_URLS) {
    let r;
    try { r = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: o.refreshToken, client_id: OAUTH_CLIENT_ID }) }); }
    catch (e) { why = 'renewal network error: ' + e.message; continue; }
    if (r.ok) { j = await r.json().catch(() => null); if (j && j.access_token) break; why = 'renewal answered without a token'; j = null; continue; }
    why = `renewal refused (HTTP ${r.status})`;
    if (r.status === 400 || r.status === 401 || r.status === 403) { why += ': the refresh token is no longer valid, run ADD-CLAUDE-ACCOUNT.cmd for this account'; break; }
  }
  if (!j) return { ok: false, why };
  const o2 = { ...o, accessToken: j.access_token, refreshToken: j.refresh_token || o.refreshToken, expiresAt: now + (Number(j.expires_in) || 3600) * 1000 };
  if (Number(j.refresh_token_expires_in) > 0) o2.refreshTokenExpiresAt = now + Number(j.refresh_token_expires_in) * 1000;   // #14829: never keep the OLD token's end date on a new one
  const out = raw.claudeAiOauth ? { ...raw, claudeAiOauth: o2 } : o2;
  try {                                              // atomic, and BEFORE the new token is used anywhere
    copyFileSync(CRED, CRED + '.prev');
    writeFileSync(CRED + '.tmp', JSON.stringify(out, null, 1)); renameSync(CRED + '.tmp', CRED);
  } catch (e) { return { ok: false, why: 'renewed but could not save the new login (' + e.message + '); run ADD-CLAUDE-ACCOUNT.cmd for this account' }; }
  return { ok: true, renewed: true, expiresAt: o2.expiresAt };
}

// 14 Oct (#7473): Node's fetch ignores HTTPS_PROXY, so on a host that only reaches the internet through a proxy (the sandbox/cloud boxes)
// every live read died with "fetch failed". When a proxy is set, go through curl (it honours the proxy and its CA); else plain fetch.
export const proxied = () => !!(process.env.HTTPS_PROXY || process.env.https_proxy);
export function curlFetch(url, { headers = {}, method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    const a = ['-sS', '-m', '20', '-X', method, '-w', '\n%{http_code}'];
    for (const [k, v] of Object.entries(headers)) a.push('-H', `${k}: ${v}`);
    if (body != null) a.push('--data-binary', '@-');
    a.push(url);
    const c = spawn('curl', a); let out = '', err = '';
    c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (err += d));
    c.on('error', reject);
    c.on('close', (code) => {
      if (code !== 0) return reject(new Error('curl ' + code + ': ' + err.trim().slice(0, 100)));
      const i = out.lastIndexOf('\n'), status = Number(out.slice(i + 1)), text = out.slice(0, i);
      resolve({ status, ok: status >= 200 && status < 300, text: async () => text, json: async () => JSON.parse(text) });
    });
    c.stdin.end(body != null ? body : undefined);
  });
}
export const netFetch = (u, o) => (proxied() ? curlFetch(u, o) : fetch(u, o));
export async function readUsage(dir, { renew = false, fetchFn = netFetch, now = Date.now() } = {}) {
  const CRED = join(dir, '.credentials.json');
  if (!existsSync(CRED)) return { ok: false, why: `no Claude Code login in ${dir}` };
  const tokenOf = () => { const c = credOf(JSON.parse(readFileSync(CRED, 'utf8'))); return { tok: c.accessToken, exp: c.expiresAt }; };
  let tok, exp, renewedNote = null;
  try { ({ tok, exp } = tokenOf()); } catch (e) { return { ok: false, why: 'unreadable credentials: ' + e.message }; }
  const doRenew = async () => { const r = await renewLogin(dir, { fetchFn, now }); if (!r.ok) return r; ({ tok, exp } = tokenOf()); renewedNote = true; return r; };
  if (renew && exp && exp < now + RENEW_MARGIN_MS) { const r = await doRenew(); if (!r.ok) return { ok: false, why: 'login expired and ' + r.why }; }
  const get = (u) => fetchFn(u, { headers: { Authorization: `Bearer ${tok}`, 'anthropic-beta': 'oauth-2025-04-20', 'User-Agent': 'mclite-usaged' } });
  let r = await get('https://api.anthropic.com/api/oauth/usage');
  if (r.status === 401 && renew && !renewedNote) { const rr = await doRenew(); if (!rr.ok) return { ok: false, why: 'login rejected and ' + rr.why, status: 401 }; r = await get('https://api.anthropic.com/api/oauth/usage'); }
  if (r.status === 401) return { ok: false, why: renew ? 'login rejected even after renewing it' : 'login expired; opening Claude Code once refreshes it', status: 401 };
  if (!r.ok) return { ok: false, why: `HTTP ${r.status}`, status: r.status };
  const j = await r.json();
  const pick = (k) => j[k] ? { pct: j[k].utilization, resets_at: j[k].resets_at } : null;
  let email = null;
  try { const p = await get('https://api.anthropic.com/api/oauth/profile'); if (p.ok) { const pj = await p.json(); email = (pj.account || pj).email || null; } } catch {}
  return { ok: true, email, week: pick('seven_day'), window: pick('five_hour'), raw: j, ...(renewedNote ? { renewed: true } : {}) };
}

// #14829 (Dan, 25 Dec: "the login should be permanent"): a browser login's refresh token dies and every reading goes UNKNOWN until Dan logs in again (Monster froze on it).
// `claude setup-token` lasts a year but /api/oauth/usage refuses it (no user:profile). Claude Code itself reports the plan's windows as a rate_limit_event, so the fallback
// runs one tiny `claude -p` with that token (CLAUDE_TOKEN_<ACCOUNT>) and reads the event. It costs a little usage, so a reading is reused for PROBE_EVERY_MIN.
export const PROBE_EVERY_MIN = 15;
export function parseProbe(stdout) {
  let week = null, window = null; const seen = new Set();
  const win = (w) => {
    if (!w || typeof w !== 'object') return null;
    const u = Number(w.utilization), at = w.resetsAt ?? w.resets_at, ms = typeof at === 'number' ? (at < 1e12 ? at * 1000 : at) : Date.parse(at);
    return w.utilization != null && Number.isFinite(u) && Number.isFinite(ms) ? { pct: Math.round((u <= 1.5 ? u * 100 : u) * 10) / 10, resets_at: new Date(ms).toISOString() } : null;
  };
  for (const line of String(stdout || '').split('\n')) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e?.type !== 'rate_limit_event') continue;
    const all = e.rate_limit_info?.unifiedWindows || {};
    for (const k of Object.keys(all)) seen.add(k);
    window = win(all.five_hour || all['5h']) || window; week = win(all.seven_day || all['7d']) || week;
  }
  return window && week ? { ok: true, window, week, via: 'setup-token' } : { ok: false, why: `no 5-hour and weekly windows in Claude Code's output (saw: ${[...seen].join(', ') || 'no rate_limit_event'})` };
}
const runClaude = (token) => {
  const dir = mkdtempSync(join(tmpdir(), 'probe-'));                 // an empty config dir: the token is the only login it can see
  const env = { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: token, CLAUDE_CONFIG_DIR: dir };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  return execFileSync('claude', ['-p', 'Reply OK', '--model', 'haiku', '--max-turns', '1', '--output-format', 'stream-json', '--verbose', '--strict-mcp-config', '--tools', '', '--system-prompt', 'Reply OK.'], { env, cwd: dir, encoding: 'utf8', timeout: 90e3, stdio: ['ignore', 'pipe', 'ignore'] });
};
/** Fills every account that has no live reading from its setup token. Mutates and returns `all`. */
export function probeFallback(all, { env = process.env, run = runClaude, now = Date.now(), state = env.MCLITE_PROFILE_STATE, names = configuredAccounts() || [] } = {}) {
  for (const name of new Set([...names, ...Object.keys(all)])) {
    if (name === 'default' || !inScope(name, names.length ? names : null) || all[name]?.ok) continue;
    const token = String(env['CLAUDE_TOKEN_' + name.toUpperCase().replace(/-/g, '_')] || '').trim();
    if (!token) continue;
    const file = state && join(state, name, 'probe.json');
    let old = null; try { old = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none yet */ }
    if (old?.ok && now - Date.parse(old.readAt) < PROBE_EVERY_MIN * 60e3) { all[name] = old; continue; }
    let r; try { r = parseProbe(run(token)); } catch (e) { r = parseProbe(e.stdout); if (!r.ok) r.why = `claude did not run (${e.code || 'exit ' + e.status})`; }
    if (!r.ok) { all[name] = { ...(all[name] || {}), ok: false, why: `${all[name]?.why || 'no login'}; setup-token fallback: ${r.why}` }; continue; }
    all[name] = { ...r, readAt: new Date(now).toISOString() };
    if (file) try { mkdirSync(join(state, name), { recursive: true }); writeFileSync(file, JSON.stringify(all[name])); } catch { /* best effort */ }
  }
  return all;
}

// One plain-English line per account for `usaged --print` / USAGE.cmd (Dan, 4 Oct: an easy way that is not Claude in Chrome).
export function table(rec, now = Date.now()) {
  const left = (iso) => { if (!iso) return '?'; const m = Math.round((Date.parse(iso) - now) / 60e3); if (m <= 0) return 'already reset'; return m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor(m % 1440 / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
  const lines = [`Claude usage, read ${rec.at}`, ''];
  for (const [n, u] of Object.entries(rec.accounts)) {
    if (!u.ok) { lines.push(`${n.padEnd(8)} UNKNOWN - ${u.why}`); continue; }
    lines.push(`${n.padEnd(8)} ${(u.email || '').padEnd(28)} 5-hour ${String(u.window?.pct ?? '?').padStart(3)}% (resets in ${left(u.window?.resets_at)})   week ${String(u.week?.pct ?? '?').padStart(3)}% (resets in ${left(u.week?.resets_at)})${u.stale ? '   [older reading]' : ''}`);
  }
  return lines.join('\n');
}

// #10464: the refresh token ROTATES on every renewal, so a lattice secret CLAUDE_PROFILES that is only ever read goes stale the moment anything renews. On the hosted tick
// (MCLITE_HOSTED) usaged is the ONLY renewer and writes the rotated logins straight back to that secret (sealed with the repo's public key, MIRROR_TOKEN needs secrets:write on
// MIRROR_REPO). Before it renews it checks the secret is writable at all; if not it only READS with the unexpired access token and posts a bus line. brain-tick's concurrency
// group keeps two ticks from renewing at once. A token is never printed.
export const SECRET_NAME = 'CLAUDE_PROFILES';
const secretApi = (fetchFn, token, repo, method, path, body) => fetchFn(`https://api.github.com/repos/${repo}/actions/secrets/${path}`, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'content-type': 'application/json', 'User-Agent': 'mclite-usaged' }, body: body ? JSON.stringify(body) : undefined });
export async function sealWithSodium(value, publicKeyB64) {
  let sodium; try { sodium = (await import('libsodium-wrappers')).default; } catch {
    const d = mkdtempSync(join(tmpdir(), 'sodium-')); execFileSync('npm', ['install', '-s', '--prefix', d, 'libsodium-wrappers@0.7.15'], { stdio: 'ignore' });
    sodium = (await import(new URL(`file://${join(d, 'node_modules', 'libsodium-wrappers', 'dist', 'modules', 'libsodium-wrappers.js')}`).href)).default;
  }
  await sodium.ready;
  return sodium.to_base64(sodium.crypto_box_seal(sodium.from_string(value), sodium.from_base64(publicKeyB64, sodium.base64_variants.ORIGINAL)), sodium.base64_variants.ORIGINAL);
}
/** The secret's public key when CLAUDE_PROFILES can be written back, else null (and why in .why). */
export async function secretWritable({ repo, token, fetchFn = (u, o) => netFetch(u, o) } = {}) {
  if (!repo || !token) return { key: null, why: 'MIRROR_REPO / MIRROR_TOKEN not set' };
  try { const r = await secretApi(fetchFn, token, repo, 'GET', 'public-key'); if (!r.ok) return { key: null, why: `secrets public-key HTTP ${r.status}` }; const k = await r.json(); return k && k.key ? { key: k } : { key: null, why: 'no public key' }; }
  catch (e) { return { key: null, why: e.message }; }
}
/** Writes the CURRENT on-disk login of every profile named in `json` back to the secret. {ok, n} or {ok:false, why}. */
export async function writeBackProfiles({ json = process.env.CLAUDE_PROFILES, base = projectsDirs()[0], key, repo, token, fetchFn = (u, o) => netFetch(u, o), seal = sealWithSodium } = {}) {
  let o; try { o = JSON.parse(json); } catch { return { ok: false, why: 'CLAUDE_PROFILES is not JSON' }; }
  const out = {}; let n = 0;
  for (const [name, cred] of Object.entries(o || {})) {
    if (!/^[\w-]+$/.test(name) || name === 'default' || !cred) continue;
    try { out[name] = JSON.parse(readFileSync(join(base, '_secrets', 'claude-profiles', name, '.credentials.json'), 'utf8')); n++; } catch { out[name] = cred; }
  }
  try {
    const r = await secretApi(fetchFn, token, repo, 'PUT', SECRET_NAME, { encrypted_value: await seal(JSON.stringify(out), key.key), key_id: key.key_id });
    return r.status === 201 || r.status === 204 ? { ok: true, n } : { ok: false, why: `secret write HTTP ${r.status}` };
  } catch (e) { return { ok: false, why: 'secret write failed: ' + String(e.message).slice(0, 120) }; }
}
function busSay(text) { try { execFileSync(process.execPath, [fileURLToPath(new URL('./go.mjs', import.meta.url)), 'say', '--to', 'log', text], { env: { ...process.env, MCLITE_WHO: 'usaged' }, stdio: 'ignore', timeout: 60e3 }); } catch { /* best effort */ } }

// #2246 (3 Oct): a failed reading used to keep the last good one as {ok:true, stale:true} under a NEW rec.at, so the fill, the
// 95% rule and the run lines treated a ~20 h old number as "1 min old" (both logins' tokens had expired). Now every good reading
// carries its own `readAt`; a kept one stays usable only while it is under STALE_OK_MIN old (a transient 429/network blip), after
// that the account is {ok:false, stale:true} = UNKNOWN to every consumer (they already treat a window-less account as blind:
// at most one worker), and `lastGood` keeps the old numbers for a human to read with their true age.
export const STALE_OK_MIN = 30;
export function keepStale(rec, old, nowMs = Date.parse(rec.at)) {
  for (const [n, u] of Object.entries(old.accounts || {})) {
    if (rec.accounts[n]?.ok) continue;
    const good = u.ok ? u : u.lastGood && { ...u.lastGood, ok: true };
    if (!good) continue;
    const readAt = good.readAt || old.at, ageMin = Math.round((nowMs - Date.parse(readAt)) / 60e3);
    const { stale, ...g } = good;
    const why = rec.accounts[n]?.why || 'no live reading';
    rec.accounts[n] = ageMin <= STALE_OK_MIN
      ? { ...g, readAt, stale: true }
      : { ok: false, stale: true, why: `UNKNOWN: no live reading for ${ageMin >= 120 ? Math.round(ageMin / 60) + ' h' : ageMin + ' min'} (${why}); last good ${readAt}`, email: g.email, lastGood: { ...g, readAt } };
  }
}

async function publish(all, { write = true } = {}) {   // write:false = `--print`: a read-only view (a foreign host's disk figure must never reach the gate: 4 Oct, a 2.9 GB reading from the VM stopped every session for 10 s)
  let diskFreeGB = null;                                   // the system drive: the gate stops sessions below 8 GB
  try { const { statfsSync } = await import('node:fs'); const st = statfsSync(process.env.SystemDrive ? process.env.SystemDrive + '\\' : '/'); diskFreeGB = (st.bavail * st.bsize) / 1024 ** 3; } catch {}
  const rec = { at: new Date().toISOString(), host: hostname(), diskFreeGB, accounts: {} };
  for (const [n, u] of Object.entries(all)) { const { raw, ...rest } = u; rec.accounts[n] = rest.ok ? { ...rest, readAt: rec.at } : rest;
    if (rest.ok && rest.via) rec.accounts[n].readAt = rest.readAt; }   // #14829: a reused probe keeps the time it was really taken
  const dir = projectsDirs().map((d) => join(d, '_status')).find(() => true);
  if (dir && write) {
    mkdirSync(dir, { recursive: true });
    const f = join(dir, 'usage.json');                       // keep an account's last GOOD reading if it expired since
    try { const old = JSON.parse(readFileSync(f, 'utf8')); for (const n of Object.keys((old && old.accounts) || {})) if (!inScope(n)) delete old.accounts[n];   // ACCTSCOPE: an account no longer listed is not carried forward as 'UNKNOWN ... last good'
    keepStale(rec, old); } catch {}
    // atomic: a full disk once left a 0-byte usage.json and killed the service (28 Sept, #63)
    try { writeFileSync(f + '.tmp', JSON.stringify(rec, null, 1)); renameSync(f + '.tmp', f); } catch (e) { rec.file = 'not written: ' + e.message; }
  }
  if (write) try {
    const value = JSON.stringify(rec);
    const r = await gh('PATCH', '/repos/{repo}/actions/variables/MCLITE_USAGE', { name: 'MCLITE_USAGE', value }, { ok404: true });
    if (r === null) await gh('POST', '/repos/{repo}/actions/variables', { name: 'MCLITE_USAGE', value });
  } catch (e) { rec.github = 'not published: ' + e.message; }
  return rec;
}

if (process.argv[1] && process.argv[1].endsWith('usaged.mjs')) {
  const serve = process.argv.includes('--serve');
  // #4938: a service started once at logon ran pre-#2246 code for days and published failed reads as good. --serve now re-spawns itself
  // (same args, detached) and exits the moment its own code or an import of it changes on disk, so a landed fix reaches the running service.
  const WATCH = ['usaged.mjs', 'infra/vmwatch.mjs', 'infra/ramwatch.mjs', 'infra/gh.mjs'].map((f) => fileURLToPath(new URL(f, import.meta.url)));
  const mt = () => WATCH.map((f) => { try { return statSync(f).mtimeMs; } catch { return 0; } }).join(',');
  const started = mt();
  do {
    const all = {};
    const hosted = !!process.env.MCLITE_HOSTED && !!process.env.CLAUDE_PROFILES && !process.argv.includes('--print');
    const sec = hosted ? await secretWritable({ repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN }) : null;   // #10464: renew only when the rotated login can be kept
    if (hosted && !sec.key) busSay(`usaged: CLAUDE_PROFILES cannot be written back (${sec.why}); NOT renewing logins, reading with the access token only`);
    const snap = () => { const o = {}; try { for (const [n, d] of Object.entries(profiles())) try { o[n] = readFileSync(join(d, '.credentials.json'), 'utf8'); } catch {} } catch {} return o; };
    const before = hosted ? snap() : null;
    try { for (const [n, d] of Object.entries(profiles())) all[n] = await readUsage(d, { renew: n !== 'default' && (!hosted || !!sec.key) }).catch((e) => ({ ok: false, why: e.message })); } catch (e) { all.error = { ok: false, why: e.message }; }
    try { persistProfiles(); } catch { /* best effort */ }
    if (process.env.MCLITE_HOSTED && !process.argv.includes('--print')) try { probeFallback(all); } catch (e) { console.log('probe: ' + e.message); }
    if (hosted && sec.key && JSON.stringify(snap()) !== JSON.stringify(before)) {   // any login rotated on disk, even if the reading after it failed
      const w = await writeBackProfiles({ key: sec.key, repo: process.env.MIRROR_REPO, token: process.env.MIRROR_TOKEN });
      if (!w.ok) busSay(`usaged: renewed a login but could not write it back to CLAUDE_PROFILES (${w.why}); the usage-data branch holds it until the next tick`);
    }
    const rec = await publish(all, { write: !process.argv.includes('--print') }).catch((e) => ({ error: e.message }));   // one bad round never kills --serve
    if (!process.argv.includes('--print')) try { const w = await (await import('./infra/vmwatch.mjs')).tick(); if (w.restart || w.skipped === undefined && w.why) console.log('vmwatch', JSON.stringify(w)); } catch (e) { console.log('vmwatch: ' + e.message); }   // #2702
    console.log(process.argv.includes('--print') ? table(rec) : JSON.stringify(rec));
    if (!process.argv.includes('--print')) try { await (await import('./infra/ramwatch.mjs')).tick(); } catch (e) { console.log('ramwatch: ' + e.message); }   // #10414
    if (!serve) break;
    await new Promise((r) => setTimeout(r, (Object.values(all).some((u) => u.status === 429) ? 15 : 5) * 60e3));
    if (mt() !== started) { console.log('usaged: my code changed on disk - restarting'); spawn(process.execPath, process.argv.slice(1), { detached: true, stdio: 'ignore', windowsHide: true }).unref(); process.exit(0); }
  } while (true);
}
