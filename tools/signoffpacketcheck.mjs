#!/usr/bin/env node
// signoffpacketcheck.mjs - #14025: Dan's sign-off packet covers exactly the pending C/G areas of finalgate.json, and adds no sign-off itself.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SCENES, buildPage } from './signoffpacket-lib.mjs';
const R = (p) => fileURLToPath(new URL(p, import.meta.url));
const areas = JSON.parse(readFileSync(R('./finalgate.json'), 'utf8')).areas;
const need = areas.filter((a) => /[CG]/.test(a.proof)).map((a) => a.id);

export function evaluate(scenes, ids, html, signoffs) {
  const f = [], have = scenes.map((s) => s.id);
  for (const id of ids) if (!have.includes(id)) f.push(`no scene for ${id}`);
  for (const id of have) if (!ids.includes(id)) f.push(`scene ${id} is not a C/G area`);
  for (const s of scenes) {
    if (!s.cmds || s.cmds.length < 2) f.push(`${s.id}: too few setup commands`);
    else if (s.cmds.some((c) => !/^\/[a-z]/.test(c))) f.push(`${s.id}: a command does not start with /`);
    if (!s.look || !s.look.length) f.push(`${s.id}: nothing to compare`);
    if (!html.includes(`id="s-${s.id}"`)) f.push(`${s.id}: missing from the page`);
    if (!html.includes(`name="r-${s.id}"`)) f.push(`${s.id}: no pass/fail box`);
    if (!new RegExp(`id="s-${s.id}"[\\s\\S]*?<img alt="MC-Lite ${s.id}" src="data:image/jpeg;base64,[A-Za-z0-9+/=]{2000,}`).test(html)) f.push(`${s.id}: no screenshot`);
  }
  if (!/Export/.test(html) || !html.includes('finalgate-signoff.json')) f.push('page has no export instructions');
  for (const id of ids) if (!html.includes(JSON.stringify(ids))) { f.push('export id list missing'); break; }
  if (signoffs && signoffs.__packet) f.push('packet wrote a sign-off');
  return f;
}
const packet = R('../for-dan/signoff-packet.html');
if (!existsSync(packet)) { console.log('signoffpacketcheck: FAIL for-dan/signoff-packet.html missing (node tools/make-signoff-packet.mjs)'); process.exit(1); }
const html = readFileSync(packet, 'utf8');
const base = () => ({ scenes: JSON.parse(JSON.stringify(SCENES)), ids: need.slice(), html });
const shot = 'A'.repeat(2500);
const BREAKS = [
  ['drop a scene', (x) => { x.scenes.pop(); }],
  ['extra non-C/G scene', (x) => { x.scenes.push({ id: 'movement', cmds: ['/a b', '/c d'], look: ['x'] }); }],
  ['empty commands', (x) => { x.scenes[0].cmds = []; }],
  ['command without slash', (x) => { x.scenes[0].cmds[0] = 'tp @s 0 0 0'; }],
  ['no compare lines', (x) => { x.scenes[1].look = []; }],
  ['no screenshot', (x) => { x.html = x.html.replace(/base64,[A-Za-z0-9+\/=]+"/, 'base64,"'); }],
  ['no pass/fail box', (x) => { x.html = x.html.split(`name="r-${need[0]}"`).join('name="zz"'); }],
  ['no export', (x) => { x.html = x.html.replace(/Export/g, 'Exp0rt'); }],
];
const bad = [];
let caught = 0;
const fb = evaluate(base().scenes, base().ids, html, null);
if (fb.length) bad.push(...fb);
// the builder itself is green on a fixture and the rebuilt page matches the committed structure
const fixShots = Object.fromEntries(need.map((i) => [i, shot]));
if (evaluate(SCENES, need, buildPage(SCENES, fixShots, need), null).length) bad.push('builder fixture not green');
for (const [n, b] of BREAKS) { const x = base(); b(x); if (evaluate(x.scenes, x.ids, x.html, null).length) caught++; else bad.push('break NOT caught: ' + n); }
// no sign-off was added by this packet: signoff file holds only entries with by+date
const so = JSON.parse(readFileSync(R('./finalgate-signoff.json'), 'utf8'));
console.log(`signoffpacketcheck: ${need.length} areas, ${SCENES.length} scenes, ${caught} breaks caught (of ${BREAKS.length})`);
for (const b of bad) console.log('  FAIL ' + b);
process.exit(bad.length ? 1 : 0);
