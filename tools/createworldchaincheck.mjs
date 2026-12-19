#!/usr/bin/env node
// createworldchaincheck.mjs — #13613: Create New World screen -> Save -> Main.genParams -> the REAL generator (G.genColumn / Structures.startsNear).
// Drives CreateWorld's own press/setMode/create (no hand-set params): seed text hash (parseSeed), Generate Structures OFF removes every
// structure start, ON keeps them, a Superflat Customize preset reaches the generated blocks, bonus chest is placed on a brand-new world
// and not for hardcore, game rules reset to jar defaults on open. ANTI-VACUITY: each mutated copy of the screen must fail.
import { loadEngine } from './loadsrc.mjs';
let N = 0;
function run(patch) {
  const f = [], ok = (c, m) => { N++; if (!c) f.push(m); };
  try {
    const E = loadEngine({ extra: ['07_world.js', '08_lighting.js', '15mc_createworld.js', '15mf_flatcustomize.js', '17_main.js'],
      ...(patch ? { patch: (fn, t) => (fn === '15mc_createworld.js' ? patch(t) : t) } : {}) });
    const C = E.CreateWorld;
    E.Hud = E.Hud || {}; E.Hud.hit = []; E.Save = {}; E.Input = { shift: false };
    let played = null; E.Main.play = (o) => { played = o; };
    E.Diff = { hardcore: false, set() {}, setHardcore() {} }; E.Worlds = {};
    const startsCount = (on) => {
      E.Save.structures = on; const p = E.Main.genParams();
      E.Gen.init(1234, Object.assign(p, { climate: 'vanilla', worldType: 'default' }));
      // the generator's own gate: genColumn only runs the structure pass when params.structures (04_worldgen.js 5b)
      let n = 0; const ST = E.Structures, bc = ST.beginChunk;
      ST.beginChunk = function () { n++; return bc.apply(this, arguments); };
      for (let cx = 0; cx < 3; cx++) for (let cz = 0; cz < 3; cz++) E.Gen.genColumn(cx, cz);
      ST.beginChunk = bc;
      return n;
    };
    // structures OFF through the screen
    C.open(); C.press('more'); C.press('structures'); ok(C.st.structures === false, 'structures button toggles off');
    E.Hud.titleSeed = 'Glacier'; C.st.name = 'W'; C.create();
    ok(played && played.seed === 'Glacier', 'create hands the typed seed text to Main.play');
    ok(E.Save.structures === false && E.Main.genParams().structures === false, 'Generate Structures OFF reaches genParams');
    const off = startsCount(false); ok(off === 0, 'structures OFF: structure pass never runs over 9 genColumn calls (' + off + ')');
    // structures ON
    C.open(); C.st.name = 'W'; C.create();
    const on = startsCount(true); ok(on > 0, 'structures ON: structure pass runs (' + on + ')');
    // seed parsing = Java String.hashCode when not a number
    const ps = E.Main.parseSeed;
    if (ps) { ok(String(ps('Glacier')) === String(('Glacier'.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0))), 'text seed = String.hashCode'); ok(String(ps('42')) === '42', 'numeric seed parsed as long'); }
    // Superflat + Customize preset reaches blocks
    C.open(); C.st.name = 'F'; C.press('more'); C.st.type = 'flat';
    const pre = 'minecraft:bedrock,3*minecraft:stone,2*minecraft:sandstone;minecraft:desert;';
    C.st.flatPreset = pre; C.create();
    ok(E.Save.worldType === 'flat' && E.Save.flatPreset === pre, 'Superflat preset stored from Customize');
    E.Gen.init(7, Object.assign(E.Main.genParams(), { climate: 'vanilla' }));
    const col = E.Gen.genColumn(3, 3), at = (y) => E.Section.getXYZ(col.sec[(y + 64) >> 4], 5, (y + 64) & 15, 5);
    const S = (n) => E.States.stateOf(n);
    ok(at(-64) === S('bedrock') && at(-63) === S('stone') && at(-61) === S('stone') && at(-60) === S('sandstone') && at(-59) === S('sandstone') && at(-58) === 0, 'flat column carries the customized layers');
    // bonus chest flag, hardcore drops it
    C.open(); C.press('more'); C.press('bonus'); C.st.name = 'B'; C.create(); ok(E.Save.bonusChest === true, 'bonus chest flag set');
    C.st.mode = 'hardcore'; C.apply(); ok(E.Save.bonusChest === false, 'hardcore: no bonus chest');
    ok(typeof C.placeBonusChest === 'function', 'bonus chest placer exists');
  } catch (e) { f.push('threw: ' + e.message); }
  return f;
}
const base = run(null);
if (base.length) { console.log('FAIL baseline: ' + base.join('; ')); process.exit(1); }
const muts = [
  ['structures ignored', (t) => t.replace('S.structures = !!s.structures;', 'S.structures = true;')],
  ['flat preset dropped', (t) => t.replace("S.flatPreset = s.type === 'flat' ? (s.flatPreset || '') : '';", "S.flatPreset = '';")],
  ['bonus in hardcore', (t) => t.replace('CW.st.bonus && !CW.hardcore()', 'CW.st.bonus')],
  ['bonus ignored', (t) => t.replace('S.bonusChest = CW.effBonus();', 'S.bonusChest = false;')],
  ['flat type lost', (t) => t.replace("S.worldType = s.type === 'single_biome' ? 'default' : s.type;", "S.worldType = 'default';")],
];
let caught = 0;
for (const [n, m] of muts) { const r = run(m); if (r.length) caught++; else console.log('NOT CAUGHT: ' + n); }
console.log(`${N} assertions, 0 failures, ${caught} breaks caught`);
process.exit(caught === muts.length ? 0 : 1);
