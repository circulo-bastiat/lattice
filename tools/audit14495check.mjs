#!/usr/bin/env node
// audit14495check.mjs — #14495: ruined_portal processors / mirror / netherrack base / vines and igloo + portal chest loot, against
// .decomp RuinedPortalStructurePiece, BlockAgeStructureProcessor, IglooGenerator. Rates are measured over position hashes.
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ dom: false, ...(patch ? { patch } : {}) });
  M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const f = [], chk = (c, m) => { if (!c && f.length < 8) f.push(m); };
  const ST = M.Structures, SU = M.StructSurface, JG = M.Jigsaw, S = M.States, R = M.Reg, T = M.Templates;
  const MINY = M.CFG.WORLD_MIN_Y, H = M.CFG.CHUNK_H;
  const of = (n) => S.stateOf(n), nm = (s) => S.name(s).replace('minecraft:', '').split('[')[0];
  const world = (fill) => {
    const m = new Map();
    const SB = (cx, cz) => { const k = cx + ',' + cz; if (!m.has(k)) { const a = new Int32Array(H * 256); if (fill) fill(a); m.set(k, a); } return m.get(k); };
    SB.at = (x, y, z) => SB(x >> 4, z >> 4)[((y - MINY) << 8) | ((z & 15) << 4) | (x & 15)];
    SB.put = (p) => { for (let cx = p.x0 >> 4; cx <= p.x1 >> 4; cx++) for (let cz = p.z0 >> 4; cz <= p.z1 >> 4; cz++) SU.write(SB(cx, cz), cx, cz, p); };
    return SB;
  };
  // processors: rates over 4000 positions
  const rate = (block, pr, want) => {
    let n = 0; const procs = [{ kind: 'rportal', mossiness: 0, ...pr }];
    for (let i = 0; i < 4000; i++) { const st = JG.runProcs(procs, of(block), i, 3, i * 7); if (want === (st ? nm(st) : 'air')) n++; }
    return n / 4000;
  };
  const near = (got, want, what) => chk(Math.abs(got - want) < 0.03, `${what}: ${got.toFixed(3)}, vanilla ${want}`);
  near(rate('gold_block', {}, 'air'), 0.3, 'gold -> air');
  near(rate('lava', {}, 'magma_block'), 0.2, 'lava -> magma');
  near(rate('lava', { oceanFloor: true }, 'magma_block'), 1, 'ocean floor lava -> magma');
  near(rate('lava', { cold: true }, 'netherrack'), 1, 'cold lava -> netherrack');
  near(rate('netherrack', {}, 'magma_block'), 0.07, 'netherrack -> magma');
  near(rate('netherrack', { cold: true }, 'magma_block'), 0, 'cold netherrack');
  near(rate('stone_bricks', { mossiness: 0.8 }, 'stone_bricks'), 0.5, 'stone_bricks kept');
  near(rate('stone_bricks', { mossiness: 0.8 }, 'mossy_stone_bricks'), 0.2, 'mossy bricks 0.5*0.8/2');
  near(rate('stone_bricks', { mossiness: 0.8 }, 'cracked_stone_bricks'), 0.05, 'cracked 0.5*0.2/2');
  near(rate('stone_brick_stairs', { mossiness: 0 }, 'stone_slab'), 0.25, 'stairs -> plain slab');
  near(rate('stone_brick_stairs', { mossiness: 1 }, 'mossy_stone_brick_slab'), 0.25, 'stairs -> mossy slab');
  near(rate('stone_slab', { mossiness: 0.5 }, 'mossy_stone_brick_slab'), 0.5, 'slab');
  near(rate('stone_brick_wall', { mossiness: 0.5 }, 'mossy_stone_brick_wall'), 0.5, 'wall');
  near(rate('obsidian', {}, 'crying_obsidian'), 0.15, 'obsidian');
  near(rate('stone_bricks', { blackstone: true }, 'polished_blackstone_bricks'), 0.5 + 0, 'nether bricks kept -> blackstone');
  // the grammar: one template piece (no block_rot, air pocket -> writeAir) with the netherrack/vine pass as `after`
  for (const type of ['standard', 'desert', 'jungle', 'swamp', 'mountain', 'ocean']) {
    const g = ST.makers.ruined_portal({ portal_type: type });
    for (let i = 0; i < 8; i++) {
      let k = i; const rnd = { nextFloat: () => ((k = (k * 7 + 3) % 10) / 10), nextInt: (n) => (i + 1) % n };
      const ps = g.expand({ cx: i * 5, cz: i * 3, y0: 64 }, rnd);
      chk(ps.length === 1 && ps[0].kind === 'template' && ps[0].after && ps[0].wbox === ps[0].after, type + ': template + netherrack pass');
      chk(ps[0].procs.length === 1 && ps[0].procs[0].kind === 'rportal', type + ': processors are the vanilla chain only');
      if (type === 'desert' || type === 'swamp' || type === 'ocean') chk(!ps[0].writeAir, type + ': no air pocket');
      chk(ps[0].procs[0].mossiness === { standard: 0.2, desert: 0, jungle: 0.8, swamp: 0.5, mountain: 0.2, ocean: 0.8 }[type], type + ' mossiness');
      chk(ps[0].after.vines === (type === 'jungle' || type === 'swamp') && ps[0].after.overgrown === (type === 'jungle'), type + ' vines/overgrown');
    }
  }
  // mirror: the mirrored piece is the x reflection of the plain one, facing swapped
  const tid = 'ruined_portal/portal_1', e = T.get(T.index(tid));
  const plain = world(), mir = world();
  const a = SU.templatePiece(tid, 0, 0, 10, 0, { writeAir: false }), b = SU.templatePiece(tid, 0, 0, 10, 0, { writeAir: false });
  b.mirror = 1; plain.put(a); mir.put(b);
  let diff = 0, solid = 0;
  for (let x = 0; x < e.sx; x++) for (let y = 10; y < 10 + e.sy; y++) for (let z = 0; z < e.sz; z++) {
    const p = plain.at(x, y, z), q = mir.at(e.sx - 1 - x, y, z); if (p) solid++;
    if (q !== JG.mirrorState(p, 0)) diff++;
  }
  chk(solid > 20 && diff === 0, `mirror: ${diff} cells differ of ${solid}`);
  const east = S.withProp(of('stone_brick_stairs'), R.PROP.facing, R.PVAL.east);
  chk(S.propValue(JG.mirrorState(east, 0), R.PROP.facing) === R.PVAL.west, 'mirror east -> west');
  // portal + igloo chests are logged with their tables
  const loot = (id) => {
    const p = SU.templatePiece(id, 1, 32, 20, 48, {}); M.Gen.chestLog = []; world().put(p);
    return M.Gen.chestLog.map((c) => c[3]);
  };
  for (let i = 1; i <= 13; i++) {
    const id = i <= 10 ? 'ruined_portal/portal_' + i : 'ruined_portal/giant_portal_' + (i - 10);
    const l = loot(id); chk(l.length >= 1 && l.every((t) => t === 'minecraft:chests/ruined_portal'), `${id} chest loot ${l}`);
  }
  const ig = loot('igloo/bottom'); chk(ig.length === 1 && ig[0] === 'minecraft:chests/igloo_chest', 'igloo loot ' + ig);
  // netherrack base in a solid-below world, and vines
  const stone = of('stone');
  const ground = world((a2) => a2.fill(stone, 0, (64 - MINY) << 8));
  const bp = SU.portalBasePiece([0, 63, 0, 5, 72, 5], { onSurface: true, nether: true, cold: false });
  ground.put(bp);
  let nr = 0, far = 0;
  for (let x = -20; x < 26; x++) for (let z = -20; z < 26; z++) {
    const s = ground.at(x, 63, z); if (nm(s) === 'netherrack' || nm(s) === 'magma_block') { nr++; if (Math.abs(x - 3) + Math.abs(z - 3) >= 14) far++; }
  }
  chk(nr > 150 && far === 0, `netherrack base ${nr} cells, ${far} past the radius`);
  let deep = 0; for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) if (nm(ground.at(x, 61, z)) !== 'stone') deep++;
  chk(deep > 0, 'netherrack drips downwards');
  const wall = world((a2) => { for (let y = 60; y < 75; y++) for (let z = 0; z < 16; z++) a2[((y - MINY) << 8) | (z << 4) | 5] = stone; });
  wall.put(SU.portalBasePiece([0, 63, 0, 15, 72, 15], { vines: true, nether: true }));
  let vines = 0; for (let y = 63; y < 73; y++) for (let z = 0; z < 16; z++) for (const x of [4, 6]) if (nm(wall.at(x, y, z)) === 'vine') vines++;
  chk(vines > 30, 'vines on the wall: ' + vines);
  // igloo dome plug
  const plug = (under) => {
    const w = world(); w(0, 0)[((19 - MINY) << 8) | (5 << 4) | 3] = under ? of(under) : 0;
    w.put({ kind: 'igloosnow', x0: 3, y0: 20, z0: 5, x1: 3, y1: 20, z1: 5 }); return nm(w.at(3, 20, 5));
  };
  chk(plug('stone') === 'snow_block' && plug('ladder') === 'air' && plug(null) === 'air', 'igloo snow plug');
  return f;
}
const base = trial();
let ok = base.length === 0, caught = 0;
if (!ok) console.log('FAIL: ' + base.join('\n  '));
const BR = [
  ['04t_jigsaw.js', 'if (h < 0.3) st = 0;', 'if (h < 0.7) st = 0;'],
  ['04t_jigsaw.js', "else if (pr.cold) st = S.stateOf('netherrack');", ''],
  ['04t_jigsaw.js', "return f() < mossiness ? S.stateOf('mossy_stone_brick_wall')", "return f() < mossiness ? S.stateOf('mossy_cobblestone_wall')"],
  ['04t_jigsaw.js', 'var mlx = p.mirror ? sx - 1 - lx : lx;', 'var mlx = lx;'],
  ['04t_jigsaw.js', "'igloo/bottom': 'igloo_chest'", "'igloo/bottom': 'igloo'"],
  ['04u_struct_surface.js', 'var NR_CHANCE = [1,', 'var NR_CHANCE = [0, 0, 0, 0, 0, 0, 0,'],
  ['04u_struct_surface.js', 'if (p.vines && st > 0', 'if (false && st > 0'],
  ['04u_struct_surface.js', "indexOf('ladder') === 0", "indexOf('lantern') === 0"],
];
for (const [file, find, put] of BR) {
  const r = trial((n, src) => { if (n !== file) return src; if (!src.includes(find)) throw new Error('break did not match: ' + find); return src.replace(find, put); });
  if (r.length) caught++; else { ok = false; console.log('break not caught: ' + find); }
}
console.log(`audit14495check: ${ok ? 'ok' : 'FAIL'}, ${caught} breaks caught`);
process.exit(ok ? 0 : 1);
