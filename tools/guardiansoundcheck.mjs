#!/usr/bin/env node
// guardiansoundcheck.mjs - #11886: GuardianAttackSoundInstance. A guardian locking its beam owns a looping
// entity.guardian.attack voice at its position, vol=p*p, pitch=0.7+0.5p over the warm-up, stopped when the target is lost.
import { loadEngine } from './loadsrc.mjs';
const fails = []; let pass = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const M = loadEngine({ extra: ['07h_entities.js', '07_world.js', '07b_behaviour.js', '14b_physics.js', '07i_entitylist.js', '07zzr_guardian.js'], dom: false });
const voices = [];
M.Sound = { loopVoice: (ev, src) => { const v = { event: ev, source: src, stopped: false, stop() { v.stopped = true; }, set(vol, p, x, y, z) { v.vol = vol; v.pitch = p; v.x = x; v.y = y; v.z = z; } }; voices.push(v); return v; } };
const near = (a, b) => Math.abs(a - b) < 1e-6;
function run(Gd) {
  voices.length = 0; const r = {};
  const t = { id: 7, x: 5, y: 0, z: 0 };
  const e = { type: 'guardian', x: 1, y: 2, z: 3, target: t, beamTicks: 0, beamTargetId: 0 };
  Gd.setBeamTarget(e, t); Gd.startAttackSound(e);
  const v = voices[0];
  r.start = voices.length === 1 && v && v.event === 'entity.guardian.attack' && near(v.vol, 0) && near(v.pitch, 0.7) && v.x === 1 && v.z === 3;
  e.beamTicks = 40; e.x = 4; Gd.attackSoundTick(e);
  r.mid = v && near(v.vol, 0.25) && near(v.pitch, 0.95) && v.x === 4;
  e.beamTicks = 80; Gd.attackSoundTick(e);
  r.end = v && near(v.vol, 1) && near(v.pitch, 1.2) && !v.stopped;
  Gd.setBeamTarget(e, null); Gd.attackSoundTick(e);
  r.stop = !!(v && v.stopped) && !e.attackVoice;
  return r;
}
const Gd = M.Guardian;
const good = run(Gd);
for (const k of Object.keys(good)) ok(good[k], 'law: ' + k);
const breaks = {
  noUpdate: G => ({ ...G, attackSoundTick: () => {} }),
  noStop: G => ({ ...G, attackSoundTick: (e) => { const v = e.attackVoice; if (v) v.set(1, 1, e.x, e.y, e.z); } }),
  linear: G => ({ ...G, attackSoundLaw: (p) => ({ volume: p, pitch: 0.7 + 0.5 * p }) }),
};
let caught = 0;
for (const [n, f] of Object.entries(breaks)) {
  const G = f(Gd); const keep = {}; for (const k of ['attackSoundTick', 'attackSoundLaw']) { keep[k] = Gd[k]; if (G[k] !== Gd[k]) Gd[k] = G[k]; }
  let bad; try { bad = run(Gd); } catch (x) { bad = { crash: false }; } finally { Object.assign(Gd, keep); }
  if (Object.keys(good).some(k => bad[k] !== good[k])) { caught++; console.log('  ✓ break caught'); } else fails.push('break not caught: ' + n);
}
if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(`guardiansoundcheck: ${pass} assertions, 0 failures, ${caught} breaks caught`);
