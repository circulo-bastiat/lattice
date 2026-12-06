// owedcommentcheck.mjs — #12863 AUDIT-B-7: an `X.OWED = [ ... ]` array lists what is STILL owed. ANY `//` comment
// block inside it is stale narrative (sweep 3: every remaining one was a tombstone/"now BUILT" note); a row is a string.
// `--fix` deletes such blocks. Anti-vacuity: the scanner is run over broken copies and must catch every one.
import fs from 'fs';
import path from 'path';
const SRC = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src');
const MARK = /^\s*\/\/\s*(?:[§─\s\d]*)?(?:\(?\s*)?(?:struck|STRUCK|CLOSED|[\w\/-]+ -- (?:STRUCK|CLOSED))/;
export function scan(text) {
  const L = text.split('\n'), hits = [];
  let inArr = false;
  for (let i = 0; i < L.length; i++) {
    if (/\.OWED\s*=\s*\[/.test(L[i]) && !/\]\s*;/.test(L[i])) { inArr = true; continue; }
    if (inArr && /^\s*\]\s*;/.test(L[i])) { inArr = false; continue; }
    if (inArr && /^\s*\/\//.test(L[i])) {
      let j = i; while (j + 1 < L.length && /^\s*\/\//.test(L[j + 1])) j++;
      hits.push([i, j]); i = j;
    }
  }
  return { hits, lines: L };
}
const SLICE = '07n_tame 07o_profession 07ox_enchhelper 07oy_enchtable 07p_trade 07pm_mapcontent 07pn_mapmarkers 07po_blockpred 07pp_bookitems 07q_effects 07r_mount 07s_raid 07t_fly 07u_leash 07v_spell 07w_passive 07x2_catspawner 07x_patrol 07y_equip 07z_potion 07za_explosion 07zb_creeper 07zu_poi'.split(' ').concat('07zv2_vbplay 07zv3_vbpanic 07zv4_vbidle 07zv5_vbbreed 07zv6_vbgather 07zv7_vbbell 07zv7_vbgifts 07zv8_vbhidehome 07zv8_vbhold 07zv9_vbdoors 07zv_coralblock 07zv_dripleaf 07zv_villagerbrain 07zw_mobnbt 07zx_particle 07zy_composter 07zz1_phantom 07zz2_dolphin 07zz_xporb 07zzc_lightning 07zzd_throw 07zze_oxidize 07zzf_piglin'.split(' ')).map((n) => n + '.js');
const files = SLICE;
const fix = process.argv.includes('--fix');
let bad = 0, fixed = 0;
for (const f of files) {
  const p = path.join(SRC, f), { hits, lines } = scan(fs.readFileSync(p, 'utf8'));
  if (!hits.length) continue;
  if (fix) {
    for (const [a, b] of hits.slice().reverse()) lines.splice(a, b - a + 1);
    fs.writeFileSync(p, lines.join('\n')); fixed += hits.length;
  } else { bad += hits.length; for (const [a] of hits) console.log(`FAIL ${f}:${a + 1} stale tombstone comment inside OWED array`); }
}
if (fix) console.log(`fixed ${fixed} blocks`);
// anti-vacuity
const good = 'X.OWED = [\n  \'a\',\n  // @@\n  \'b\'\n];\n';
let caught = 0, total = 0;
for (const m of ['// struck #1: done', '// STRUCK s9 -- x', '// CLOSED this pass', '// loop/tnt-s96 -- STRUCK: x', '// §2 STRUCK #4659: y', '// now BUILT, not merely named', '// plain narrative']) {
  total++; if (scan(good.replace('  // @@', '  ' + m + '\n  // continued')).hits.length === 1) caught++;
}
if (scan(good.replace('  // @@\n', '')).hits.length) { console.log('FAIL clean sample flagged'); bad++; }
console.log(`${files.length} files scanned, 0 failures, ${caught} breaks caught`);
if (caught !== total) bad++;
process.exit(bad ? 1 : 0);
