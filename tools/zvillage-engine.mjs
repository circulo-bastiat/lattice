// zvillage-engine.mjs — #14752: the engine's village starts on flat ground (top block y = TOP, one biome), through the real
// Structures.startsOfRegion path; only Column.height and the biome sample are replaced by the flat world's constants.
import { loadEngine } from './loadsrc.mjs';
export const TOP = 79;
export const VARIANTS = [['plains', 'plains'], ['desert', 'desert'], ['savanna', 'savanna'], ['snowy', 'snowy_plains'], ['taiga', 'taiga']];
export const ROT = ['NONE', 'CLOCKWISE_90', 'CLOCKWISE_180', 'COUNTERCLOCKWISE_90'];
export function flatVillages(seed, biome) {
  const M = loadEngine({ dom: false }); M.Gen.init(seed, Object.assign(M.Gen.defaults(), { climate: 'vanilla' }));
  const ST = M.Structures, set = ST.sets.find((s) => String(s.name) === 'villages'), T = M.Templates;
  const id = M.Biomes.indexOf[biome];
  if (id === undefined) throw new Error("no biome " + biome);
  M.Column.height = () => TOP; ST.G.biomeAt3Sparse = () => id;
  return { id, start(rx, rz) {
    const s = ST.startsOfRegion(set.index, rx, rz)[0]; if (!s) return null;
    const pieces = s.pieces.filter((p) => p.kind === 'template').map((p) => ({ tpl: String((T.get(p.tpl) || {}).id), rot: ROT[p.rot], bb: [p.x0, p.y0, p.z0, p.x1, p.y1, p.z1] }));
    return { cx: s.cx, cz: s.cz, name: s.def.name, zombie: /\/zombie\//.test(pieces[0].tpl), pieces };
  } };
}
