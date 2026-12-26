// tools/infra/phonelive.mjs - #14780: is the phone app Dan has the one on master? The published sw.js carries BUILD, a hash of every phone-web file (build.mjs cacheKey); the same hash is
// computed from the phone-web folder of this checkout. true = the same, false = an older one is published, null = the site could not be read (never taken as "live").
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const SITE = 'https://owner.github.io/mclite-phone/';
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'phone-web');
export const buildOf = (sw) => (/BUILD = '([^']+)'/.exec(String(sw)) || [])[1] || '';
export async function expected(dir = DIR) { const { cacheKey, FILES } = await import('../phone-web/build.mjs'); return cacheKey(FILES.map((f) => readFileSync(join(dir, f)))); }
export async function phoneLive({ fetchFn = fetch, want } = {}) {
  try { const r = await fetchFn(`${SITE}sw.js?t=${Date.now()}`, { signal: AbortSignal.timeout(20e3) }); if (!r.ok) return null; const b = buildOf(await r.text()); return b ? b === (want || await expected()) : null; } catch { return null; }
}
