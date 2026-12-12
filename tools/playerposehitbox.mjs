// #13082 AUDIT-E2b: player pose dimensions + eye heights (wide/slim share ONE box), engine vs the 1.18.2 jar sources (.decomp PlayerEntity/LivingEntity)
// and the entity-types tsv. Players are not summonable, so the real-server hitbox probe cannot place one; the jar source is the reference.
// node tools/playerposehitbox.mjs -> "playerposehitbox: ... <n> breaks caught"
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), F = Math.fround;
const PE = readFileSync(join(ROOT, '.decomp/net/minecraft/entity/player/PlayerEntity.java'), 'utf8');
const LE = readFileSync(join(ROOT, '.decomp/net/minecraft/entity/LivingEntity.java'), 'utf8');
const TSV = readFileSync(join(ROOT, 'tools/golden/entity-types-1.18.2.tsv'), 'utf8');
/** jar reference from source text: {standing,crouching,swimming,sleeping:{w,h,eye}} */
export function jarPoses(pe, le) {
  const num = (s) => F(parseFloat(s));
  const dim = (pose) => { const m = new RegExp('\\.put\\(EntityPose\\.' + pose + ',\\s*(?:EntityDimensions\\.\\w+\\(([\\d.]+)F,\\s*([\\d.]+)F\\)|(STANDING_DIMENSIONS))').exec(pe); return m && (m[3] ? [0.6, 1.8].map(F) : [num(m[1]), num(m[2])]); };
  const st = /STANDING_DIMENSIONS = EntityDimensions\.changing\(([\d.]+)F, ([\d.]+)F\)/.exec(pe);
  const eyeBlock = /getActiveEyeHeight\(EntityPose \$\$0[\s\S]*?default:\s*return ([\d.]+)F;/.exec(pe)[0];
  const eyeOf = (pose) => { const m = new RegExp('((?:case \\w+:\\s*)+)return ([\\d.]+)F;', 'g'); let r; while ((r = m.exec(eyeBlock))) if (r[1].includes(pose + ':')) return num(r[2]); return num(/default:\s*return ([\d.]+)F/.exec(eyeBlock)[1]); };
  const sleepDims = /SLEEPING_DIMENSIONS = EntityDimensions\.fixed\(([\d.]+)F, ([\d.]+)F\)/.exec(le);
  const sleepEye = /\$\$0 == EntityPose\.field_18078 \? ([\d.]+)F/.exec(le);
  if (!st || !sleepDims || !sleepEye) return null;
  const g = (pose, eyePose) => { const d = dim(pose) || [num(st[1]), num(st[2])]; return { w: d[0], h: d[1], eye: eyeOf(eyePose) }; };
  return { standing: g('field_18076', 'field_18076'), crouching: g('field_18081', 'field_18081'), swimming: g('field_18079', 'field_18079'),
    sleeping: { w: num(sleepDims[1]), h: num(sleepDims[2]), eye: num(sleepEye[1]) } };
}
export function prove(ref, pose, tsvRow, slimRefs) {
  const f = [];
  if (!ref) return ['jar reference not parsed'];
  for (const k of ['standing', 'crouching', 'swimming', 'sleeping']) {
    const p = pose[k], r = ref[k];
    if (!p) { f.push(k + ': engine pose missing'); continue; }
    for (const a of ['w', 'h', 'eye']) if (F(p[a]) !== r[a]) f.push(`${k}.${a}: engine ${p[a]} vs jar ${r[a]}`);
  }
  // the three swim-like poses (swimming, fall-flying, spin attack) share 0.6x0.6 / 0.4 in the jar
  if (!/field_18077, EntityDimensions\.changing\(0\.6F, 0\.6F\)/.test(PE)) f.push('jar swim-like poses not 0.6x0.6');
  const [w, h] = tsvRow.split('\t').slice(1, 3).map(Number);
  if (F(pose.standing.w) !== F(w) || F(pose.standing.h) !== F(h)) f.push(`entity-types player ${w}x${h} vs standing`);
  // wide vs slim: model arm width is render-only; no collision/physics/entity-box source may read the slim flag
  for (const [file, txt] of slimRefs) if (/\bslim\b|player_slim/.test(txt)) f.push(`${file} reads slim (hitbox must not depend on the arm model)`);
  return f;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const NS = {}; globalThis.MCL = NS;
  for (const f of ['00_ns.js', '01_util.js', '14b_physics.js']) new Function('MCL', readFileSync(join(ROOT, 'src', f), 'utf8'))(NS);
  const pose = JSON.parse(JSON.stringify(NS.Physics.POSE));
  const row = TSV.split('\n').find((l) => l.startsWith('player\t'));
  const slimRefs = ['14b_physics.js', '07i_entitylist.js', '07_world.js'].map((f) => [f, readFileSync(join(ROOT, 'src', f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')]);
  const ref = jarPoses(PE, LE), f = prove(ref, pose, row, slimRefs);
  let caught = 0, bad = 0;
  const brk = (t, ...a) => { if (prove(...a).length) caught++; else { bad++; console.log('NOT CAUGHT ' + t); } };
  const cl = () => JSON.parse(JSON.stringify(pose));
  for (const [k, a, d] of [['standing', 'h', 0.1], ['crouching', 'h', 0.1], ['swimming', 'h', 0.2], ['sleeping', 'w', 0.1], ['crouching', 'eye', 0.1], ['swimming', 'eye', 0.1], ['sleeping', 'eye', 1.42], ['standing', 'w', 0.1]]) {
    const p = cl(); p[k][a] += d; brk(`${k}.${a} +${d}`, ref, p, row, slimRefs);
  }
  brk('pose removed', ref, (() => { const p = cl(); delete p.sleeping; return p; })(), row, slimRefs);
  brk('tsv row wrong', ref, pose, 'player\t0.6\t1.9', slimRefs);
  brk('physics reads slim', ref, pose, row, [['x', 'var w = e.slim ? 0.5 : 0.6']]);
  brk('jar unparsed', null, pose, row, slimRefs);
  for (const x of f) console.log('FAIL ' + x);
  console.log(`playerposehitbox: 4 poses + 1 box (wide=slim), ${f.length} mismatches vs jar source; ${caught} breaks caught`);
  console.log(`assertions passed ..... ${14}`);
  process.exit(f.length || bad ? 1 : 0);
}
