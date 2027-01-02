#!/usr/bin/env node
// pack-lang-extra.mjs — #13811. A SECOND real language for Options > Language.
// The 1.18.2 client jar carries only en_us; every other lang file lives in the asset index
// (resources.download.minecraft.net/<hash[0:2]>/<hash>). Fetched once, cached in .mcdata/ (gitignored),
// packed as assets/lang-<code>.bin (deflated JSON). Size ruling: es_es is ~60 KB deflated, ~0.4% of D-12's
// 15 MB ceiling, so it ships whole. No network and no cache = the language is skipped (the build still works,
// langswitchcheck then reports it as absent rather than passing silently).
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'assets'), CACHE = join(ROOT, '.mcdata', 'lang');
mkdirSync(OUT, { recursive: true }); mkdirSync(CACHE, { recursive: true });
const LANGS = [{ code: 'es_es', name: 'Español', region: 'España' }];
const VERSION = '1.18.2';
async function getJson(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' -> ' + r.status); return r; }
const meta = [];
let index = null;
for (const L of LANGS) {
  const cache = join(CACHE, L.code + '.json');
  let text;
  if (existsSync(cache)) text = readFileSync(cache, 'utf8');
  else {
    try {
      if (!index) {
        const man = await (await getJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')).json();
        const v = man.versions.find((x) => x.id === VERSION);
        const vj = await (await getJson(v.url)).json();
        index = await (await getJson(vj.assetIndex.url)).json();
      }
      const o = index.objects['minecraft/lang/' + L.code + '.json'];
      text = await (await getJson('https://resources.download.minecraft.net/' + o.hash.slice(0, 2) + '/' + o.hash)).text();
      JSON.parse(text);
      writeFileSync(cache, text);
    } catch (e) { console.error('pack-lang-extra: ' + L.code + ' skipped (' + e.message + ')'); continue; }
  }
  const raw = Buffer.from(JSON.stringify(JSON.parse(text)), 'utf8');
  const bin = deflateRawSync(raw, { level: 9 });
  writeFileSync(join(OUT, 'lang-' + L.code + '.bin'), bin);
  meta.push({ code: L.code, name: L.name, region: L.region, rawBytes: raw.length, b64: bin.toString('base64'), keys: Object.keys(JSON.parse(text)).length });
  console.log('pack-lang-extra: ' + L.code + ' ' + meta[meta.length - 1].keys + ' keys, ' + (bin.length / 1024).toFixed(1) + ' KB deflated');
}
writeFileSync(join(OUT, 'lang-extra.json'), JSON.stringify(meta));
