// fetch.mjs -- #14818: download the real 1.18.2 CLIENT (jar, linux libraries, assets minus sounds) from Mojang into
// .mcdata/client (gitignored, never committed). Every file is verified against the sha1 in Mojang's own manifest.
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';

export const VERSION = '1.18.2';
export const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '../../.mcdata/client');

async function get(url, path, sha1) {
  if (path && existsSync(path) && (!sha1 || createHash('sha1').update(readFileSync(path)).digest('hex') === sha1)) return readFileSync(path);
  let b;
  for (let n = 0; ; n++) {   // Mojang's CDN times out now and then
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(r.status + ' ' + url);
      b = Buffer.from(await r.arrayBuffer());
      break;
    } catch (e) { if (n >= 5) throw e; await new Promise(f => setTimeout(f, 1000 * (n + 1))); }
  }
  if (sha1 && createHash('sha1').update(b).digest('hex') !== sha1) throw new Error('sha1 mismatch ' + url);
  if (path) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, b); }
  return b;
}

export async function fetchClient() {
  const man = JSON.parse(await get('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'));
  const v = man.versions.find(x => x.id === VERSION);
  const meta = JSON.parse(await get(v.url, resolve(ROOT, VERSION + '.json'), v.sha1));
  const jobs = [], cp = [];
  const want = (rules) => !rules || rules.reduce((a, r) => (!r.os || r.os.name === 'linux') ? r.action === 'allow' : a, false);
  for (const lib of meta.libraries) {
    if (!want(lib.rules)) continue;
    const d = lib.downloads;
    for (const f of [d.artifact, d.classifiers && d.classifiers['natives-linux']]) {
      if (!f) continue;
      const p = resolve(ROOT, 'libraries', f.path);
      cp.push(p); jobs.push([f.url, p, f.sha1]);
    }
  }
  const jar = resolve(ROOT, 'client.jar');
  cp.push(jar); jobs.push([meta.downloads.client.url, jar, meta.downloads.client.sha1]);
  const idx = JSON.parse(await get(meta.assetIndex.url, resolve(ROOT, 'assets/indexes', meta.assetIndex.id + '.json'), meta.assetIndex.sha1));
  for (const [name, o] of Object.entries(idx.objects)) {
    if (name.endsWith('.ogg')) continue;
    const h = o.hash.slice(0, 2) + '/' + o.hash, p = resolve(ROOT, 'assets/objects', h);
    if (!existsSync(p) || statSync(p).size !== o.size) jobs.push(['https://resources.download.minecraft.net/' + h, p, o.hash]);
  }
  for (let i = 0; i < jobs.length; i += 24) await Promise.all(jobs.slice(i, i + 24).map(j => get(...j)));
  return { classpath: cp, assets: resolve(ROOT, 'assets'), assetIndex: meta.assetIndex.id, main: meta.mainClass };
}
