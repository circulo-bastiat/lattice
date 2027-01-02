#!/usr/bin/env node
// #11756: net/minecraft/structure StructureSets/StructureSetKeys/JigsawJunction/StructurePiecesList/Holder (04w2_structure_classes.js).
// Reached from Structures.init (verifySets over the loaded structure_set JSON); cutting the table or the class logic fails it.
import { loadEngine } from './loadsrc.mjs';
function trial(patch) {
  const M = loadEngine({ extra: ['04w2_structure_classes.js', '04w3_structure_pools.js'], dom: false, ...(patch ? { patch } : {}) });
  M.Gen.init(1337, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const K = M.StructureClasses;
  chk(M.Structures.sets.length === 17 && K.KEYS.length === 17, '17 sets');
  chk(Array.isArray(M.Structures.setMismatch) && M.Structures.setMismatch.length === 0, 'init cross-check clean: ' + (M.Structures.setMismatch || []).join('; '));
  chk(K.verifySets([]).length === 17, 'empty sets all reported missing');
  const j = K.JigsawJunction(1, 2, 3, 4, 'rigid'), j2 = K.JigsawJunction(1, 99, 3, 4, 'rigid');
  chk(j.equals(j2) && !j.equals(K.JigsawJunction(1, 2, 3, 4, 'terrain_matching')), 'junction equals ignores ground y only');
  chk(K.JigsawJunction.deserialize(j.serialize()).equals(j) && K.JigsawJunction.deserialize({}).destProjection === 'rigid', 'junction serialize round trip');
  const b = (a, c) => ({ box: { minX: a[0], minY: a[1], minZ: a[2], maxX: c[0], maxY: c[1], maxZ: c[2] } });
  const h = K.StructurePiecesHolder(); h.addPiece(b([0, 0, 0], [4, 4, 4])); h.addPiece(b([10, 0, 10], [12, 5, 12]));
  const L = h.toList();
  chk(L.contains(4, 4, 4) && !L.contains(5, 0, 0) && L.contains(11, 5, 11) && !L.isEmpty(), 'pieces list contains');
  const bb = L.getBoundingBox(); chk(bb.minX === 0 && bb.maxX === 12 && bb.maxY === 5, 'pieces bounding box');
  chk(h.getIntersecting({ minX: 12, minY: 5, minZ: 12, maxX: 20, maxY: 9, maxZ: 20 }) === L.pieces[1] && h.getIntersecting({ minX: 5, minY: 0, minZ: 5, maxX: 9, maxY: 9, maxZ: 9 }) === null, 'holder intersecting');
  let thr = false; try { K.StructurePiecesList([]).getBoundingBox(); } catch (e) { thr = true; } chk(thr, 'empty box throws');
  const P = K.StructurePieceType;
  chk(P.ids.length === 56 && new Set(P.ids).size === 56 && M.Structures.pieceTypeCount === 56, 'piece type registry size, reached from Structures.init');
  chk(P.rawId('MSCorridor') === 0 && P.has('jigsaw') && P.get(55) === 'jigsaw' && P.rawId('shcc') === 19 && !P.has('nope'), 'piece type ids');
  const S = K.ShiftableStructurePiece, W = { topY: 256, top: (x, z) => 60 + (x & 3) };
  const pa = { box: { minX: 0, minY: 10, minZ: 0, maxX: 3, maxY: 20, maxZ: 0 }, hPos: -1 };
  chk(S.adjustToAverageHeight(pa, W, { minX: 0, minY: 0, minZ: 0, maxX: 15, maxY: 255, maxZ: 15 }, 1) && pa.hPos === 61 && pa.box.minY === 62 && pa.box.maxY === 72, 'average height shift');
  chk(!S.adjustToAverageHeight({ box: { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 }, hPos: -1 }, W, { minX: 50, minY: 0, minZ: 50, maxX: 60, maxY: 255, maxZ: 60 }, 0), 'average height no columns');
  const pm = { box: { minX: 0, minY: 10, minZ: 0, maxX: 3, maxY: 20, maxZ: 0 }, hPos: -1 };
  chk(S.adjustToMinHeight(pm, W, 2) && pm.hPos === 60 && pm.box.minY === 62 && S.adjustToMinHeight(pm, W, 9) && pm.box.minY === 62, 'min height shift, idempotent');
  const SG = K.ShipwreckGenerator, IG = K.IglooGenerator;
  chk(SG.REGULAR_TEMPLATES.length === 20 && SG.BEACHED_TEMPLATES.length === 11 && SG.templates(true)[1] === 'shipwreck/sideways_full' && SG.REGULAR_TEMPLATES[19] === 'shipwreck/rightsideup_backhalf_degraded' && SG.REGULAR_TEMPLATES[10] === 'shipwreck/with_mast_degraded' && SG.DEFAULT_POSITION[2] === 15, 'shipwreck templates');
  chk(IG.OFFSETS['igloo/bottom'][2] === 7 && IG.OFFSETS_FROM_TOP['igloo/middle'].join() === '2,-3,4' && IG.OFFSET_Y === 90, 'igloo offsets');
  const BT = K.BuriedTreasureGenerator, G = new Map(), gk = (x, y, z) => x + ',' + y + ',' + z;
  const bw = { bottomY: 0, top: () => 12, get: (x, y, z) => G.has(gk(x, y, z)) ? G.get(gk(x, y, z)) : (y <= 10 ? 'stone' : 'air'), set: (x, y, z, n) => G.set(gk(x, y, z), n) };
  G.set(gk(5, 11, 5), 'water'); G.set(gk(5, 12, 5), 'air');
  const bp = { box: { minX: 5, minY: 12, minZ: 5, maxX: 5, maxY: 12, maxZ: 5 } }, bc = BT.generate(bp, bw);
  chk(bc && bc.join() === '5,11,5' && bp.box.minY === 11 && G.get(gk(5, 11, 6)) === 'sand' && G.get(gk(5, 12, 5)) === 'sand' && !G.has(gk(5, 9, 5)), 'buried treasure chest + sand shell');
  const OM = K.OceanMonumentGenerator; chk(OM.WIDTH === 58 && OM.HEIGHT === 23 && OM.BASE_LINE === 39 && OM.MATERIALS[2] === 'dark_prismarine' && K.WoodlandMansionGenerator.FLOORS === 3 && JSON.stringify(K.SETS).includes("'" + OM.STRUCTURE + "'") === false && JSON.stringify(K.SETS.ocean_monuments).includes(OM.STRUCTURE), 'monument/mansion facts');
  chk(BT.generate({ box: { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 } }, { bottomY: 0, top: () => 5, get: () => 'dirt', set() {} }) === null, 'buried treasure no base');
  const SH = K.SwampHutGenerator;
  chk(SH.FILLS.length === 11 && SH.BLOCKS.length === 10 && SH.BLOCKS[7][3] === 'cauldron' && SH.DEPTH === 9 && SH.PILLARS.length === 4, 'swamp hut layout');
  const sw = new Map(), swd = [], swn = SH.apply({ set: (x, y, z, n) => sw.set(x + ',' + y + ',' + z, n), down: (n, x, y, z) => swd.push([n, x, y, z].join()) });
  chk(swn > 100 && sw.get('4,2,6') === 'cauldron' && sw.get('0,4,1') === 'spruce_stairs[facing=north,shape=outer_right]' && sw.get('6,4,8') === 'spruce_stairs[facing=south,shape=outer_right]' && sw.get('3,4,8') === 'spruce_stairs[facing=south]' && sw.get('1,3,4') === 'air' && swd.join('|') === 'oak_log,1,-1,2|oak_log,5,-1,2|oak_log,1,-1,7|oak_log,5,-1,7', 'swamp hut apply');
  const OR = K.OceanRuinGenerator;
  chk(OR.WARM.length === 8 && OR.BIG_WARM[0] === 'underwater_ruin/big_warm_4' && OR.BIG_BRICK[3] === 'underwater_ruin/big_brick_8' && OR.MOSSY[7] === 'underwater_ruin/mossy_8' && OR.rotate('clockwise_90', 5, 6).join() === '-6,5' && OR.rotate('counterclockwise_90', 5, 6).join() === '6,-5', 'ocean ruin tables/rotate');
  const mk = (vals) => { let i = 0; return { nextFloat: () => vals[i++ % vals.length], nextInt: (n) => (i++ * 7) % n }; };
  const rh = () => { const a = []; return { addPiece: (p) => a.push(p), a }; };
  let H = rh(); OR.addPieces([100, 63, 200], 'none', H, mk([0.95, 0.95]), { biomeType: 'cold', largeProbability: 0.5, clusterProbability: 0.5 });
  chk(H.a.length === 3 && H.a[0].integrity === 0.8 && H.a[1].integrity === 0.7 && H.a[2].integrity === 0.5 && H.a[1].template.indexOf('cracked') > 0 && H.a[0].large === false, 'cold ruin makes brick+cracked+mossy');
  H = rh(); OR.addPieces([100, 63, 200], 'none', H, mk([0.1, 0.1]), { biomeType: 'warm', largeProbability: 0.5, clusterProbability: 0.5 });
  chk(H.a.length === 7 && H.a[0].large && H.a[0].integrity === 0.9 && H.a[0].template.indexOf('big_warm') > 0 && H.a[1].integrity === 0.8 && !H.a[1].large, 'large warm ruin + cluster rooms ' + H.a.length);
  const fy = (cols) => OR.floorY([0, 60, 0], [4, 60, 0], { bottomY: -64, soft: (x, y) => y > cols });
  chk(fy(50) === 51 && fy(59) === 60 && OR.floorY([0, 60, 0], [4, 60, 0], { bottomY: -64, soft: (x, y) => y > (x === 0 ? 50 : 59) }) === 60 && OR.floorY([0, 60, 0], [4, 60, 0], { bottomY: -64, soft: (x, y) => y > (x < 3 ? 56 : 59) }) === 57, 'ruin floor search');
  const DT = K.DesertTempleGenerator, ops = DT.ops(), cnt = {}; ops.forEach(o => cnt[o[0]] = (cnt[o[0]] || 0) + 1);
  chk(DT.WIDTH === 21 && DT.HEIGHT === 15 && cnt.fill === 56 && cnt.block > 150, 'desert ops built ' + JSON.stringify(cnt));
  chk(cnt.chest === 4 && cnt.down === 441 && ops.filter(o => o[0] === 'chest').map(o => o.slice(1).join()).join('|') === '2,10,-11,8|3,12,-11,10|0,10,-11,12|1,8,-11,10', 'desert chests/down count and chest positions');
  const dw = new Map(), dn = DT.apply({ set: (x, y, z, n) => dw.set(x + ',' + y + ',' + z, n) });
  chk(dn > 1500 && dw.get('10,-11,10') === 'stone_pressure_plate' && dw.get('10,-13,10') === 'tnt' && dw.get('9,-13,9') === 'tnt' && dw.get('10,0,10') === 'blue_terracotta' && dw.get('10,5,0') === 'chiseled_sandstone' && dw.get('0,4,2') === 'chiseled_sandstone' && dw.get('2,10,0') === 'sandstone_stairs[north]' && dw.get('8,6,0') === 'air' && dw.get('20,8,3') === 'cut_sandstone' && dw.get('10,-10,7') === 'chiseled_sandstone' && dw.get('10,-8,10') === 'air' && dw.get('8,-8,8') === 'sandstone', 'desert temple blocks');
  chk(dw.get('2,1,2') === 'sandstone_stairs[west]' && dw.get('18,1,2') === 'sandstone_stairs[east]' && dw.get('7,-11,10') === 'cut_sandstone' && dw.get('7,-11,11') === undefined && dw.get('10,-12,10') === 'cut_sandstone' && dw.get('1,1,2') === 'sandstone' && dw.get('19,2,2') === 'sandstone_slab', 'desert temple inner/outline');
  const JT = K.JungleTempleGenerator, jo = JT.ops(), jc = {}; jo.forEach(o => jc[o[0]] = (jc[o[0]] || 0) + 1);
  let seed = 1; const jw = new Map(), jr = JT.apply({ set: (x, y, z, n) => jw.set(x + ',' + y + ',' + z, n) }, { nextFloat: () => (seed = (seed * 16807) % 2147483647) / 2147483647 });
  chk(JT.WIDTH === 12 && JT.DEPTH === 15 && jc.rfill === 71 && jc.air === 17 && jc.block === 77 && jc.dispenser === 2 && jc.chest === 2 && jr.chests.map(c => c.join()).join('|') === 'main,8,-3,3,chests/jungle_temple|hidden,9,-3,10,chests/jungle_temple' && jr.dispensers[1].join() === 'trap2,west,9,-2,3,chests/jungle_temple_dispenser', 'jungle ops/chests/traps ' + JSON.stringify(jc) + JSON.stringify(jr.chests));
  chk(jw.get('10,-1,9') === 'redstone_wire[north=side,south=side,east=side,west=side]' && jw.get('1,-3,8') === 'tripwire_hook[facing=east,attached=true]' && jw.get('9,-3,5') === 'redstone_wire[north=side,south=none]' && jw.get('10,-2,10') === 'repeater[facing=north]' && jw.get('5,-3,1') === 'redstone_wire[north=side,west=side]' && jw.get('9,-2,12') === 'lever[facing=north,face=wall]' && jw.get('5,-3,5') === 'redstone_wire[north=side,south=side]' && jw.get('6,-3,11') === 'air' && jw.get('4,-3,8') === 'tripwire_hook[facing=west,attached=true]' && jw.get('5,0,7') === 'air' && jw.get('6,-1,8') === 'air' && jw.get('5,-3,9') === 'cobblestone_stairs[south]', 'jungle temple specials');
  const jm = [...jw.values()].filter(v => v === 'mossy_cobblestone').length, jb = [...jw.values()].filter(v => v === 'cobblestone').length;
  chk(jm > 0 && jb > jm && jw.get('5,0,0') === 'cobblestone_stairs[north]', 'jungle cobble randomizer ' + jm + '/' + jb);
  const PD = K.StructurePlacementData().setMirror('left_right').setPosition([1, 2, 3]).addProcessor('a').addProcessor('b'), PC = PD.copy();
  PC.removeProcessor('a');
  chk(PD.processors.length === 2 && PC.processors.join() === 'b' && PC.mirror === 'left_right' && PC.position.join() === '1,2,3' && PC.placeFluids === true && PD.clearProcessors().processors.length === 0, 'placement data copy/fluent');
  chk(K.hashCode3(1, 2, 3) === -33674130277896n, 'hashCode3 value ' + K.hashCode3(1, 2, 3));
  const mr = (sd) => ({ seed: sd, nextInt: (n) => Number(sd % BigInt(n)) });
  chk(K.StructurePlacementData().getRandomBlockInfos(['p0', 'p1', 'p2'], [1, 2, 3], mr) === 'p' + Number(K.hashCode3(1, 2, 3) % 3n) && K.StructurePlacementData().setRandom(mr(7n)).getRandom(null, mr).seed === 7n, 'placement random');
  let thp = false; try { K.StructurePlacementData().getRandomBlockInfos([], null, mr); } catch (e) { thp = true; } chk(thp, 'no palettes throws');
  const GF = K.StructureGeneratorFactory, gx = { chunkPos: { centerX: 8, centerZ: 8, startX: 0, startZ: 0 }, world: 0, validBiome: (b) => b === 'ok', chunkGenerator: { getHeightInGround: (x, z) => 80 - x - 2 * z, getBiomeForNoiseGen: (x, y, z) => (x === 2 && y === (80 - 8 - 16) >> 2 && z === 2) ? 'ok' : 'bad' } };
  chk(GF.simple(GF.checkForBiomeOnTop('x'), 'G')(gx) === 'G' && GF.simple(() => false, 'G')(gx) === null && GF.getMinCornerHeight(gx, 5, 7) === 61 && GF.getCornerHeights(gx, 0, 5, 0, 7).join() === '80,66,75,61', 'generator factory');
  const SM = K.StructureManager(null, (id) => id === 'a' ? { n: 1 } : null); const a1 = SM.getStructure('a');
  chk(a1 === SM.getStructure('a') && SM.getStructure('zz') === null && SM.getStructureOrBlank('zz').blank && SM.getStructure('zz').blank, 'structure manager cache + blank');
  SM.unloadStructure('a'); chk(SM.getStructure('a') !== a1, 'unload reloads'); SM.getStructure('a'); SM.setResourceManager(() => null); chk(SM.getStructure('a') === null && !SM.saveStructure('a'), 'setResourceManager clears');
  const SF = K.StructureManager((id) => ({ f: 1 }), (id) => ({ r: 1 })); chk(SF.getStructure('q').f === 1 && SF.saveStructure('q') && !SF.saveStructure('nope'), 'file beats resource');
  const sc = K.StructureContext.from({ resourceManager: 1, registryManager: 2, structureManager: 3 });
  chk(sc.resourceManager === 1 && sc.registryManager === 2 && sc.structureManager === 3 && K.PostPlacementProcessor.EMPTY.afterPlace() === undefined && K.PostPlacementProcessor.of(() => 7).afterPlace() === 7, 'structure context + post placement');
  const SS = K.StructureSet, e1 = SS.createEntry({ biomes: ['a', 'b'] }), e2 = SS.createEntry('x', 3), s1 = SS.make('q', 'pl');
  chk(e1.weight === 1 && e2.weight === 3 && e1.matches(b => b === 'b') && !e1.matches(b => b === 'c') && s1.structures.length === 1 && s1.structures[0].weight === 1 && s1.structures[0].structure === 'q' && s1.placement === 'pl', 'structure set');
  const PP = K.PoolStructurePiece({}, 'el', [1, 2, 3], 4, 'clockwise_90', { minX: 0, minY: 0, minZ: 0, maxX: 5, maxY: 6, maxZ: 7 });
  PP.addJunction('j'); PP.translate(10, 20, 30);
  chk(PP.pos.join() === '11,22,33' && PP.box.maxZ === 37 && PP.box.minY === 20 && PP.junctions.join() === 'j' && PP.toString() === '<PoolStructurePiece | [11, 22, 33] | clockwise_90 | el>', 'pool piece translate');
  { const B = K.BastionRemnantGenerator, P = B.STRUCTURE_POOL;
  chk(P.name === 'bastion/starts' && P.elements.length === 4 && P.elements.every(e => e[3] === 1) && P.elements[3][1] === 'bastion/bridge/starting_pieces/entrance_base' && P.elements[2][1] === 'bastion/treasure/big_air_full', 'bastion start pool');
  chk(B.init().length === ['BastionUnitsData', 'HoglinStableData', 'BastionTreasureData', 'BastionBridgeData', 'BastionData'].reduce((n, c) => n + K.poolsOf(c).length, 0) && B.init().length > 0, 'bastion init pools'); }
return f;
}
const base = trial(); if (base.length) { console.log('FAIL baseline:\n ' + base.join('\n ')); process.exit(1); }
const cuts = [
  ["st('south', 'outer_right'), 6, 4, 8", "st('south', 'outer_left'), 6, 4, 8"], ["for (j = 2; j <= 7; j += 5)", "for (j = 2; j <= 6; j += 5)"], ["o.push(['fill', 0, 4, 8, 6, 4, 8, st('south')])", "o.push(['fill', 0, 4, 8, 6, 4, 8, st('north')])"],
  ["'underwater_ruin/big_' + p + '_' + i", "'underwater_ruin/big_' + p + '_' + (i + 1)"], ["[-z, x] : rot === 'clockwise_180'", "[z, x] : rot === 'clockwise_180'"],
  ["r.nextFloat() <= cfg.largeProbability", "r.nextFloat() >= cfg.largeProbability"], ["large ? 0.9 : 0.8)", "large ? 0.8 : 0.9)"], ["this.piece(h, c[i], pos, rot, 0.7", "this.piece(h, c[i], pos, rot, 0.6"],
  ["this.nextInt(r, 4, 8);", "this.nextInt(r, 4, 7);"], ["if (!(cx1 >= bx0", "if ((cx1 >= bx0"], ["(ref - low > 2 && cnt > dx - 2) ? low + 1", "(ref - low > 2 && cnt > dx - 2) ? low"], ["if (y < ref - 2) cnt++", "if (y < ref - 3) cnt++"],

  ["['sandstone', 'stone',", "['sandstone', 'dirt',"], ["&& i !== 1) ? below : fill", "&& i !== 0) ? below : fill"], 
  ["? cur : 'sand'", "? cur : 'dirt'"],
  ["'sideways_full', 'sideways_fronthalf', 'sideways_backhalf', 'rightsideup_full', 'rightsideup_fronthalf', 'rightsideup_backhalf',\n      'with_mast_degraded'", "'sideways_fronthalf', 'sideways_full', 'sideways_backhalf', 'rightsideup_full', 'rightsideup_fronthalf', 'rightsideup_backhalf',\n      'with_mast_degraded'"],
  ["[2, -3, 4]", "[2, -3, 5]"],
  ['14357618', '14357619'], ["rs(34, 8, LIN, 10387312)", "rs(34, 9, LIN, 10387312)"], ["['fortress', 2]", "['fortress', 1]"],
  ["rs(80, 20, TRI,", "rs(80, 20, LIN,"], ["distance: 32, spread: 3, count: 128", "distance: 32, spread: 3, count: 127"],
  ["rs(1, 0, LIN, 0, [9, 0, 9])", "rs(1, 0, LIN, 0, [8, 0, 9])"],
  ["this.sourceX === o.sourceX && this.sourceZ", "this.sourceX === o.sourceX && this.sourceGroundY === o.sourceGroundY && this.sourceZ"],
  ["'mscorridor', 'mscrossing'", "'mscrossing', 'mscorridor'"],
  ["x >= b.minX && x <= b.maxX", "x >= b.minX && x < b.maxX"],
  ["piece.hPos = Math.trunc(sum / n)", "piece.hPos = Math.trunc(sum / n) + 1"], ["m = Math.min(m, w.top(x, z))", "m = Math.max(m, w.top(x, z))"],
  ["[4, 2, 6, 'cauldron']", "[4, 2, 6, 'crafting_table']"],
  ["B(OR, 9, 5, 0); B(CH, 10, 5, 0)", "B(OR, 9, 5, 0); B(OR, 10, 5, 0)"],
  ["[[2, 0, -1], [3, 1, 0]", "[[2, 0, -1], [3, -1, 0]"], ["B(Wt, 2, 1, 2); B(E, W - 3, 1, 2)", "B(E, 2, 1, 2); B(E, W - 3, 1, 2)"],
  ["[4, 'o', 'h', 'o']", "[4, 'o', 'o', 'o']"], ["x < W; x++) for (z = 0; z < D; z++)", "x < W; x++) for (z = 0; z < D - 1; z++)"],
  ["B(CUT, 7, -11, 10)", "B(CUT, 7, -11, 11)"],
  ["B(HOOK('west'), 4, -3, 8)", "B(HOOK('east'), 4, -3, 8)"], ["rnd.nextFloat() < 0.4 ?", "rnd.nextFloat() < 0.5 ?"],
  ["'redstone_wire[north=side,south=none]'", "'redstone_wire[north=side,south=side]'"], ["B(C, 9, -3, 4); B(RNS, 9, -2, 4);", "B(C, 9, -3, 4);"],
  ["o.push(['chest', 'hidden', 9, -3, 10,", "o.push(['chest', 'hidden', 9, -3, 11,"], ["B('repeater[facing=north]', 10, -2, 10)", "B('repeater[facing=south]', 10, -2, 10)"],
  ["A(5, 0 - k, 7 + k, 6", "A(5, 0 - k, 8 + k, 6"],
  ["Math.min(Math.min(h[0], h[1]), Math.min(h[2], h[3]))", "Math.min(Math.min(h[0], h[1]), Math.max(h[2], h[3]))"], ["z + dz, t, c.world", "z + dz + 1, t, c.world"], ["x >> 2, y >> 2, z >> 2", "x >> 2, y >> 1, z >> 2"],
  ["pred(ctx) ? gen : null", "pred(ctx) ? null : gen"], ["a * a * 42317861n", "a * a * 42317862n"], ["throw new Error('No palettes')", "return null"], ["d.processors.splice(i, 1)", "d.processors.length = 0"], ["c.processors = d.processors.slice()", "c.processors = d.processors"],
  ["weight === undefined ? 1 : weight", "weight === undefined ? 0 : weight"], ["p.pos = [p.pos[0] + dx,", "p.pos = [p.pos[0] - dx,"], ["maxZ: p.box.maxZ + dz", "maxZ: p.box.maxZ + dy"], ["[K.StructureSet.createEntry(structuresOrOne, 1)]", "[K.StructureSet.createEntry(structuresOrOne, 2)]"],
  ["server.structureManager);", "server.registryManager);"],
  ["if (!s) s = m.loadResource ? m.loadResource(id) : null;", "if (!s) s = null;"], ["cache.clear(); };", "};"], ["cache.set(id, { v: s }); return s;", "return s;"],
  ["WIDTH: 58, HEIGHT: 23", "WIDTH: 58, HEIGHT: 22"], ["BASE_LINE: 39", "BASE_LINE: 40"], ["FLOORS: 3", "FLOORS: 2"],
  ["'bastion/treasure/big_air_full'", "'bastion/treasure/big_air'"], ["'BastionTreasureData', 'BastionBridgeData'", "'BastionTreasureData'"],
  ["if (!list.length) throw new Error('Pieces must not be empty');", ""],
];
let caught = 0;
for (const [a, c] of cuts) {
  let r; try { r = trial((file, s) => /04w2/.test(file) ? s.replace(a, c) : s); } catch (e) { r = ['threw']; }
  if (r.length) caught++; else console.log('uncaught cut', a);
}
if (caught !== cuts.length) { console.log('FAIL: only ' + caught + '/' + cuts.length); process.exit(1); }
console.log('PASS structclasses11756check — ' + caught + ' breaks caught');
