#!/usr/bin/env node
// The claude.ai/code proxy answers 400 to a GitHub path ending in '/', so gh() must never send one.
process.env.GH_TOKEN ||= 'x'; process.env.MCLITE_API_BASE = 'https://api.invalid';
const sent = [];
globalThis.fetch = async (url) => { sent.push(String(url)); return new Response('[]', { status: 200 }); };
const { gh } = await import('./infra/gh.mjs');
const bad = (u) => /\/($|\?)/.test(u);
await gh('POST', '/repos/{repo}/git/matching-refs/heads/work/');
await gh('POST', '/repos/{repo}/issues/?state=open');
await gh('POST', '/repos/{repo}/issues?path=a/');
let fail = 0, breaks = 0;
if (sent.length !== 3 || bad(sent[0]) || bad(sent[1])) { console.log('FAIL trailing slash sent: ' + sent.join(' ')); fail++; }
if (!sent[2]?.endsWith('?path=a/')) { console.log('FAIL a query value was changed: ' + sent[2]); fail++; }
if (bad('https://api.invalid/repos/o/r/git/matching-refs/heads/work/')) breaks++; else { console.log('NOT CAUGHT unstripped path'); fail++; }
console.log(`ghpath: ${breaks} breaks caught; ${fail ? fail + ' FAILED' : 'ok'}`);
process.exit(fail ? 1 : 0);
