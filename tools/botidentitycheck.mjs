// botidentitycheck (#12877): every POST /git/commits in tools/ must spread BOT (no personal e-mail on API-made commits), and the BOT
// identity itself must be a non-personal .invalid address. Breaks its own data to prove it can fail.
import fs from 'node:fs';
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (['node_modules', 'stages.d'].includes(e.name) ? [] : files(d + '/' + e.name)) : /\.mjs$/.test(e.name) ? [d + '/' + e.name] : []);
function problems(srcs) {
  const out = [];
  for (const [f, t] of srcs) { if (/git\/commits',\s*\{/.test(t) && !/const BOT = [^\n]*@mclite\.invalid[^\n]*@mclite\.invalid/.test(t)) out.push(f + ': BOT identity missing or not .invalid'); }
  for (const [f, t] of srcs) for (const m of t.matchAll(/'POST',\s*'\/repos\/\{repo\}\/git\/commits',\s*\{([^\n]{0,40})/g)) if (!/\.\.\.BOT\b/.test(m[1])) out.push(f + ': POST git/commits without ...BOT');
  return out;
}
const srcs = files('tools').filter((f) => !/botidentitycheck|\/\w+check\.mjs$/.test(f)).map((f) => [f, fs.readFileSync(f, 'utf8')]);
const bad = problems(srcs); bad.forEach((b) => console.log('FAIL', b));
const breaks = [
  [[['x.mjs', "const BOT = {a:'l@mclite.invalid',b:'l@mclite.invalid'};\nawait gh('POST', '/repos/{repo}/git/commits', { message: 'a' })"]]],
  [[['z.mjs', "const BOT = {a:'user@invalid.invalid',b:'user@invalid.invalid'};\ngh('POST', '/repos/{repo}/git/commits', { ...BOT, m: 1 })"]]],
  [[['y.mjs', "gh('POST', '/repos/{repo}/git/commits', {\n ...BOT, message"]]],
];
let caught = 0; breaks.forEach(([s], i) => { if (problems(s).length) caught++; else console.log('NOT CAUGHT #' + (i + 1)); });
console.log(`botidentitycheck: ${srcs.length} files scanned, ${bad.length} failed; ${caught} breaks caught (of ${breaks.length})`);
process.exit(bad.length || caught < breaks.length ? 1 : 0);
