#!/usr/bin/env node
// statereal12910check.mjs — #12910: 02s_state.js StateManager over the REAL 20,344-state registry vs .decomp StateManager/BlockArgumentParser/Properties:
// properties sorted by name (ImmutableSortedMap), states = cartesian product with the LAST property fastest, get/with round-trip for every state,
// stringify = stringifyBlockState, Direction-typed properties are exactly Properties.FACING/HOPPER_FACING/HORIZONTAL_FACING/VERTICAL_DIRECTION, booleans true,false.
import { loadEngine } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
const J = readFileSync(new URL('../.decomp/net/minecraft/state/property/Properties.java', import.meta.url), 'utf8');
const dirNames = new Set([...J.matchAll(/DirectionProperty \w+ = DirectionProperty\.of\(\s*"(\w+)"/g)].map((m) => m[1]));
function trial(opt) {
  const M = loadEngine({ extra: ['02s_state.js'], patch: opt.patch });
  const R = M.Reg, D = M.StateDef, f = [], chk = (c, m) => { if (!c && f.length < 6) f.push(m); };
  if (opt.mut) opt.mut(R);
  chk(dirNames.has('facing') && dirNames.has('vertical_direction') && dirNames.size === 2, 'decomp direction property names ' + [...dirNames]);
  let nStates = 0;
  for (let b = 0; b < R.names.length; b++) {
    const sm = D.StateManager.of(b), props = sm.getProperties(), nm = R.names[b];
    let prod = 1, prev = '';
    props.forEach((p) => { chk(p.name > prev, nm + ' sorted ' + p.name); prev = p.name; prod *= p.values.length;
      const isDir = p instanceof D.DirectionProperty, isBool = p instanceof D.BooleanProperty;
      chk(isDir === dirNames.has(p.name), nm + '.' + p.name + ' direction class');
      chk(isBool === (p.values.length === 2 && p.values[0] === 'true'), nm + '.' + p.name + ' bool class');
      if (isBool) chk(p.values.join() === 'true,false', nm + '.' + p.name + ' bool order'); });
    chk(sm.count === prod && sm.getStates().length === prod, nm + ' count');
    chk(sm.getDefaultState() >= sm.first && sm.getDefaultState() < sm.first + prod, nm + ' default in range');
    // cartesian order: state i decodes with the last property fastest
    for (let i = 0; i < prod; i++) {
      const s = sm.first + i; let rem = i;
      for (let k = props.length - 1; k >= 0; k--) { const n = props[k].values.length; chk(sm.get(s, props[k].name) === props[k].values[rem % n], nm + ' decode ' + i + ' ' + props[k].name); rem = (rem / n) | 0; }
      nStates++;
      if (props.length) { const p = props[0], v = sm.get(s, p.name); chk(sm.with(s, p.name, v) === s, nm + ' with identity');
        const o = p.values[(p.values.indexOf(v) + 1) % p.values.length], t = sm.with(s, p.name, o);
        chk(sm.get(t, p.name) === o && props.slice(1).every((q) => sm.get(t, q.name) === sm.get(s, q.name)), nm + ' with neighbour'); }
    }
    const s0 = sm.getDefaultState(), str = sm.stringify(s0);
    chk(str === 'minecraft:' + nm + (props.length ? '[' + props.map((p) => p.name + '=' + sm.get(s0, p.name)).join(',') + ']' : ''), nm + ' stringify ' + str);
  }
  chk(nStates === 20344, 'state total ' + nStates);
  return f;
}
const base = trial({});
let breaks = 0, bad = 0;
if (base.length) { console.log('FAIL base', base); bad++; }
[
  { patch: (n, t) => n === '02s_state.js' ? t.replace("name === 'facing' ||", "name === 'face' ||") : t },
  { patch: (n, t) => n === '02s_state.js' ? t.replace("['true', 'false']", "['false', 'true']") : t },
  { patch: (n, t) => n === '02s_state.js' ? t.replace("this.properties[i].values[((local / R.propStride[k]) | 0) % R.propValN[k]]", "this.properties[i].values[(local % R.propValN[k])]") : t },
  { patch: (n, t) => n === '02s_state.js' ? t.replace("parts.sort(", "parts.reverse(); (") : t },
  { mut: (R) => { const k = R.propFirst[R.id.oak_stairs]; const t = R.propStride[k]; R.propStride[k] = R.propStride[k + 1]; R.propStride[k + 1] = t; } },
].forEach((o, i) => { const r = trial(o); if (r.length) breaks++; else { console.log('NOT caught: break ' + (i + 1)); bad++; } });
console.log(bad ? 'FAIL' : 'ok', '- 20344 states, 900 blocks;', breaks + ' breaks caught');
process.exit(bad ? 1 : 0);
