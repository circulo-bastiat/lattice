// #12950: the OWED rows left in 07zj_fish/fox, 07zp_turtle, 07zk_undead and the dolphin locateTreasure gap must cite their issue.
import fs from 'fs';
export const ROWS = [['src/07zj_fox.js', 'A real fox TEXTURE FAMILY', '#13168'],
  ['src/07zp_turtle.js', 'every sound, BABY_TURTLE', '#13169']];
export function missing(read) { return ROWS.filter(([f, key, id]) => { const l = read(f).split('\n').find(x => x.includes(key)); return !l || !l.includes(id); }).map(r => r[0]); }
const bad = missing(f => fs.readFileSync(f, 'utf8')); let breaks = 0;
if (bad.length) console.log('FAIL uncited OWED rows: ' + bad.join(', '));
for (const r of ROWS) if (missing(f => f === r[0] ? 'x ' + r[1] + ' x' : fs.readFileSync(f, 'utf8').replace(r[2], '')).includes(r[0])) breaks++;
console.log(`${ROWS.length - bad.length} rows cited, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
