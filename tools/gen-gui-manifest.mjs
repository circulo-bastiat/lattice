// tools/gen-gui-manifest.mjs - #13286: writes tools/golden/gui-1.13.2-manifest.json (path -> md5 of every 1.13.2 jar entry that
// build-gui could read for a GUI/entity-sheet decision) so artera13check runs where the jars are not.
import { createHash } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';
import { Jar } from './jarlib.mjs';
const root = new URL('..', import.meta.url).pathname, J = process.argv[2] || root + 'jars/1.13.2/1.13.2.jar';
if (!existsSync(J)) { console.error('no jar ' + J); process.exit(1); }
const j = new Jar(J), T = 'assets/minecraft/textures/', out = {};
for (const n of j.names().sort()) if (/\.png$/.test(n) && /^assets\/minecraft\/textures\/(gui|entity\/(banner|shield)|entity\/shield_base|misc|mob_effect)/.test(n)) out[n] = createHash('md5').update(j.read(n)).digest('hex');
writeFileSync(root + 'tools/golden/gui-1.13.2-manifest.json', JSON.stringify(out, null, 0).replace(/,"/g, ',\n"') + '\n');
console.log(Object.keys(out).length + ' paths');
