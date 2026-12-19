// #12867 AUDIT-B-11: no file in src/07zzu..14b re-declares the direction-opposite table that Use.opposite (14l_use.js) owns.
import fs from 'node:fs';
const files = fs.readdirSync('src').filter(f => f >= '07zzu' && f < '14c' && f.endsWith('.js'));
const RE = /north:\s*'south'\s*,\s*south:\s*'north'/;
const hits = (texts) => texts.filter(t => RE.test(t)).length;
const own = files.map(f => fs.readFileSync('src/' + f, 'utf8'));
let fail = 0;
if (!own.length) { console.error('FAIL: nothing scanned'); fail++; }
if (hits(own) !== 1) { console.error('FAIL: expected exactly one opposite-direction table (14_player), found in ' + files.filter((f, i) => RE.test(own[i])).join(',')); fail++; }
let caught = 0;
if (hits(own.concat(["var OPP = { north: 'south', south: 'north', east: 'west' };"])) === 2) caught++; else { console.error('FAIL: injected copy not caught'); fail++; }
if (hits(own.concat(["var OPP = { south: 'north', north: 'south' };"])) === 0) caught++; // documents: reversed order is not matched
if (!/P\.opposite/.test(fs.readFileSync('src/14_player.js', 'utf8'))) { console.error('FAIL: 14_player no longer owns P.opposite'); fail++; } else caught++;
if (fail) process.exit(1);
console.log(caught + ' breaks caught; ' + files.length + ' files, no duplicate table');
