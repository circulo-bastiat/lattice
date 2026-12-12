// blockmapcolor.mjs — #13616: block -> MapColor id, parsed from the decompiled Blocks.java/Material.java/MapColor.java.
// resolve(): { colors:{name:id}, unresolved:[names] }. Rules mirror Settings: of(Material[,MapColor]) then .mapColor(X) overrides;
// Settings.copy(field) inherits the source's colour; createLogBlock/NetherStem helpers give a top-colour (axis y) default.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const D = join(ROOT, '.decomp/net/minecraft/block');
export function resolve(src = readFileSync(join(D, 'Blocks.java'), 'utf8'), mat = readFileSync(join(D, 'Material.java'), 'utf8'), mc = readFileSync(join(D, 'MapColor.java'), 'utf8'), dye = readFileSync(join(D, '../util/DyeColor.java'), 'utf8')) {
  const ids = {}; for (const m of mc.matchAll(/public static final MapColor (\w+) = new MapColor\((\d+),/g)) ids[m[1]] = +m[2];
  const matCol = {}; for (const m of mat.matchAll(/public static final Material (\w+) = new Material\.Builder\(MapColor\.(\w+)\)/g)) matCol[m[1]] = ids[m[2]];
  const dyeCol = {}; for (const m of dye.matchAll(/^\s*(field_\d+)\(\d+, "\w+", \d+, MapColor\.(\w+)/gm)) dyeCol[m[1]] = ids[m[2]];
  const lines = src.split('\n'), blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/public static final Block (\w+) = register\(\s*$|public static final Block (\w+) = register\(("[^"]*"),?(.*)/);
    if (!h) continue;
    let body = lines[i], depth = 0, j = i;
    for (;;) { for (const c of lines[j]) { if (c === '(') depth++; else if (c === ')') depth--; } if (depth <= 0 || j >= lines.length - 1) break; body += '\n' + lines[++j]; }
    const nm = body.match(/register\(\s*"(\w+)"/); if (!nm) continue;
    blocks.push({ field: (h[1] || h[2]), name: nm[1], body });
    i = j;
  }
  const byField = {}, colors = {}, unresolved = [];
  for (const b of blocks) {
    let col, m;
    const ov = [...b.body.matchAll(/\.mapColor\(MapColor\.(\w+)\)/g)].pop();
    if (ov) col = ids[ov[1]];
    else if ((m = b.body.match(/Settings\.of\(\s*Material\.\w+,\s*MapColor\.(\w+)/))) col = ids[m[1]];
    else if ((m = b.body.match(/Settings\.copy\((\w+)\)/)) && byField[m[1]] !== undefined) col = byField[m[1]];
    else if ((m = b.body.match(/Settings\.of\(\s*Material\.(\w+)\s*\)/)) && matCol[m[1]] !== undefined) col = matCol[m[1]];
    else if ((m = b.body.match(/Settings\.of\(\s*Material\.\w+,\s*(field_\d+)\.getDefaultMapColor\(\)/)) && byField[m[1]] !== undefined) col = byField[m[1]];
    else if ((m = b.body.match(/Settings\.of\(\s*Material\.\w+,\s*DyeColor\.(field_\d+)/)) && dyeCol[m[1]] !== undefined) col = dyeCol[m[1]];
    // helper-built blocks: stained glass = dye colour; bed = dye colour on the FOOT part (head is WHITE_GRAY, state-dependent); leaves/piston = Material default
    else if ((m = b.body.match(/create(?:StainedGlass|Bed)Block\(DyeColor\.(field_\d+)/)) && dyeCol[m[1]] !== undefined) col = dyeCol[m[1]];
    else if (/createLeavesBlock\(/.test(b.body)) col = matCol.LEAVES;
    else if (/createPistonBlock\(/.test(b.body)) col = matCol.PISTON;
    else if ((m = b.body.match(/create(?:Log|NetherStem)Block\(MapColor\.(\w+)/))) col = ids[m[1]];
    if (col === undefined) unresolved.push(b.name); else { byField[b.field] = col; colors[b.name] = col; }
  }
  return { colors, unresolved, total: blocks.length };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = resolve(); console.log(Object.keys(r.colors).length, '/', r.total, 'unresolved:', r.unresolved.join(' ')); }
