// build.mjs <outdir> - the static site for the mclite-phone Pages repo: these files + generated icons (no binaries in git, D-6).
import { mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
const here = dirname(fileURLToPath(import.meta.url));
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4); n.writeUInt32BE(d.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); };
/** A square PNG: a light letter P on the app's background colour (4x4 samples a pixel for smooth edges). */
export function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size), bg = [16, 20, 24], fg = [230, 232, 235];
  const inP = (u, v) => {
    if (u >= 0.31 && u < 0.43 && v >= 0.22 && v < 0.78) return true;              // stem
    const d = Math.hypot(Math.max(u - 0.52, 0), v - 0.39);                        // bowl: a half ring joined to the stem
    return u >= 0.43 && d >= 0.055 && d < 0.17;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (inP((x + (i + 0.5) / 4) / size, (y + (j + 0.5) / 4) / size)) n++;
    const o = y * (size * 3 + 1) + 1 + x * 3;
    for (let k = 0; k < 3; k++) raw[o + k] = Math.round(bg[k] + (fg[k] - bg[k]) * n / 16);
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(size, 0); ih.writeUInt32BE(size, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
import { createHash } from 'node:crypto';
export const cacheKey = (bufs) => 'mclite-' + createHash('sha1').update(Buffer.concat(bufs)).digest('hex').slice(0, 10);
export const FILES = ['index.html', 'app.js', 'ui.js', 'projects.js', 'tabs.js', 'subs.js', 'mobs.js', 'runs.js', 'home.js', 'controls.js', 'requests.js', 'inbox.js', 'bugs.js', 'monster.js', 'sw.js', 'manifest.webmanifest', 'theme.css'];
export function build(out) {
  mkdirSync(out, { recursive: true });
  for (const f of ['app.js', 'ui.js', 'projects.js', 'tabs.js', 'subs.js', 'mobs.js', 'runs.js', 'home.js', 'controls.js', 'requests.js', 'inbox.js', 'bugs.js', 'monster.js', 'sw.js', 'manifest.webmanifest']) copyFileSync(join(here, f), join(out, f));
  const files = FILES;
  const html = readFileSync(join(here, 'index.html'), 'utf8').replace('/*THEME*/', readFileSync(join(here, 'theme.css'), 'utf8'));
  const key = cacheKey(files.map((f) => readFileSync(join(here, f))));
  writeFileSync(join(out, 'index.html'), html.replace('__BUILD__', key));   // the app shows its own version and compares it with the published one (#14780)
  /** the cache key changes whenever any phone-web file does, so a deploy is picked up on the next open */
  writeFileSync(join(out, 'sw.js'), readFileSync(join(here, 'sw.js'), 'utf8').replace('__BUILD__', key));
  for (const [n, s] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) writeFileSync(join(out, n), png(s));
  writeFileSync(join(out, '.nojekyll'), '');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { build(process.argv[2] || join(here, 'out')); console.log('phone-web built'); }
