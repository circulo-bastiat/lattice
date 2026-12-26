#!/usr/bin/env node
// dragonseed64check -- #13595: the End's first-load EnderDragonFight is built with the FULL 64-bit world seed
// (ServerWorld passes the long to EnderDragonFight(world, seed, nbt): Collections.shuffle(gateways, new Random(seed))
// and EndSpikeFeature's new Random(seed).nextLong() & 65535). Reference = an independent java.util.Random in BigInt.
import { loadEngine } from './loadsrc.mjs';
const M = loadEngine({ extra: ['03b_noise.js', '07zzl_enderdragon.js', '07_world.js'] });
const ED = M.EnderDragon, W = M.World;
const MUL = 0x5DEECE66Dn, MASK = (1n << 48n) - 1n;
function JR(seed) { let s = (BigInt.asIntN(64, seed) ^ MUL) & MASK;
  const next = (b) => { s = (s * MUL + 11n) & MASK; return Number(BigInt.asIntN(32, s >> BigInt(48 - b))); };
  const nextInt = (n) => { if ((n & -n) === n) return Number((BigInt(n) * BigInt(next(31))) >> 31n);
    let bits, v; do { bits = next(31); v = bits % n; } while (bits - v + (n - 1) > 2147483647); return v; };
  return { next, nextInt, nextLong: () => BigInt.asIntN(64, (BigInt(next(32)) << 32n) + BigInt(next(32))) }; }
const shuffle = (a, r) => { for (let i = a.length; i > 1; i--) { const j = r.nextInt(i); [a[i - 1], a[j]] = [a[j], a[i - 1]]; } return a; };
const refGate = (seed) => shuffle([...Array(20).keys()], JR(seed));
const refRing = (seed) => { const key = Number(JR(seed).nextLong() & 65535n); const ids = shuffle([...Array(10).keys()], JR(BigInt(key)));
  return ids.map((i) => [2 + Math.floor(i / 3), 76 + i * 3]); };
let pass = 0, fails = [], breaks = 0;
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const seeds = [123456789012345678n, -987654321098765432n, 0x7fffffffffffffffn, 42n, -1n];
for (const s of seeds) {
  const f = new ED.EnderDragonFight({ seed: s, heightAt: () => 64 });
  ok(JSON.stringify(f.gateways) === JSON.stringify(refGate(s)), `gateways ${s}`);
  ok(JSON.stringify(f.crystals.map((c) => [c.radius, c.height])) === JSON.stringify(refRing(s)), `ring ${s}`);
}
// through the real path: entering the End builds the fight from W.seed64, not the truncated int
const big = 123456789012345678n;
W.init(big);
const prevFight = ED.activeFight; ED.activeFight = null;
W.setDimension('the_end');
const f = ED.activeFight;
ok(f && JSON.stringify(f.gateways) === JSON.stringify(refGate(big)), 'setDimension(the_end) gateways use the 64-bit seed');
ok(f && JSON.stringify(f.crystals.map((c) => [c.radius, c.height])) === JSON.stringify(refRing(big)), 'setDimension(the_end) ring uses the 64-bit seed');
// anti-vacuity: the truncated-int seed gives a different answer for at least one seed, and a broken reference is caught
const trunc = BigInt(Number(BigInt.asIntN(32, big)));
if (JSON.stringify(refGate(trunc)) !== JSON.stringify(refGate(big))) breaks++;
const bad = refGate(big); [bad[0], bad[1]] = [bad[1], bad[0]];
if (JSON.stringify(new ED.EnderDragonFight({ seed: big, heightAt: () => 64 }).gateways) !== JSON.stringify(bad)) breaks++;
ok(breaks === 2, 'anti-vacuity both fired');
console.log(`${pass} assertions, ${fails.length} failures, ${breaks} breaks caught`);
for (const m of fails) console.log('  FAIL ' + m);
process.exit(fails.length ? 1 : 0);
