#!/usr/bin/env node
// make-signoff-packet.mjs - #14025: writes for-dan/signoff-packet.html (commands + MC-Lite screenshots + pass/fail export). Adds NO sign-off.
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open, sleep, startWorld } from './cdp.mjs';
import { SCENES, SEED, buildPage } from './signoffpacket-lib.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const page = await open(ROOT + 'dist/mclite.html', { port: 9447, width: 960, height: 540 });
if (!page) { console.log('SKIP make-signoff-packet: no Chromium'); process.exit(1); }
const shots = {};
try {
  if (!(await startWorld(page, { seed: SEED }))) throw new Error('no world');
  await sleep(4000);
  for (const s of SCENES) {
    for (const c of s.cmds) {
      await page.evaluate(new Function('try{MCL.Commands.run(' + JSON.stringify(c) + ',MCL.Player,{name:"Player",level:4});}catch(e){}'));
      await sleep(300);
    }
    await sleep(3500);
    shots[s.id] = (await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).data;
    console.log('shot ' + s.id + ' ' + shots[s.id].length);
  }
} finally { try { page.close && page.close(); } catch (e) {} }
const pending = JSON.parse(readFileSync(ROOT + 'tools/finalgate.json', 'utf8')).areas.filter((a) => /[CG]/.test(a.proof)).map((a) => a.id);
writeFileSync(ROOT + 'for-dan/signoff-packet.html', buildPage(SCENES, shots, pending));
console.log('wrote for-dan/signoff-packet.html');
process.exit(0);
