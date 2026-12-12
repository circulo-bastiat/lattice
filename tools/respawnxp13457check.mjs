// #13457: Sv.respawn keeps XP when keepInventory OR the old player was a spectator (ServerPlayerEntity.copyFrom).
import fs from 'node:fs';
const src = fs.readFileSync('src/14d_survival.js', 'utf8');
function probe(code) {
  const m = /Sv\.respawn = function[\s\S]*?\n  \};/.exec(code);
  if (!m) throw new Error('Sv.respawn not found');
  let bad = 0;
  for (const [keep, mode, want] of [[false, 3, true], [true, 0, true], [false, 0, false]]) {
    const Sv = { keepInventory: () => keep, init(e) { e.xpLevel = 0; e.xpProgress = 0; e.xpTotal = 0; } };
    new Function('Sv', m[0])(Sv);
    const e = { mode, xpLevel: 7, xpProgress: 0.5, xpTotal: 90 };
    Sv.respawn(e);
    if ((e.xpLevel === 7 && e.xpTotal === 90) !== want) bad++;
  }
  return bad;
}
let fail = 0, caught = 0;
if (probe(src) !== 0) { console.error('FAIL: real code'); fail++; }
const K = 'var keepXp = (Sv.keepInventory() || e.mode === 3) ?';
const broken = [src.replace(K, 'var keepXp = (Sv.keepInventory()) ?'), src.replace(K, 'var keepXp = (false || e.mode === 3) ?'), src.replace(K, 'var keepXp = true ?')];
for (const b of broken) { if (b !== src && probe(b) > 0) caught++; else { console.error("FAIL: break not caught", broken.indexOf(b)); fail++; } }
if (fail) process.exit(1);
console.log(caught + ' breaks caught');
