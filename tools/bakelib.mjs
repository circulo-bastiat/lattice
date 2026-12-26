// bakelib.mjs — turning a resolved model into quads. Shared by blocks and items.
//
// Extracted from bake-geometry.mjs when tools/extract-items.mjs needed exactly the same
// thing for the 558 items whose model IS a block model. Two copies of this would be two
// chances for a rotation convention to drift, and the whole point of models.mjs's rotation
// note is that a drift here is invisible on stone and wrong on everything else.

import { rotatePoint, rotateDir, DIRS } from './models.mjs';

// ---------------------------------------------------------------- element rotation
// The non-90-degree kind, declared inside an element. Crosses use 45, rails use 22.5.
// `rescale` stretches the result back out to the unit cell, which is what stops a rotated
// rail from shrinking away from its neighbours.
function applyElementRotation(p, rot) {
  if (!rot || !rot.angle) return p;
  const a = (rot.angle * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  const o = rot.origin;
  let [x, y, z] = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  if (rot.axis === 'x') { const ny = y * c - z * s, nz = y * s + z * c; y = ny; z = nz; }
  else if (rot.axis === 'y') { const nx = x * c + z * s, nz = -x * s + z * c; x = nx; z = nz; }
  else { const nx = x * c - y * s, ny = x * s + y * c; x = nx; y = ny; }
  if (rot.rescale) {
    const k = 1 / Math.cos(a);
    if (rot.axis === 'x') { y *= k; z *= k; }
    else if (rot.axis === 'y') { x *= k; z *= k; }
    else { x *= k; y *= k; }
  }
  return [x + o[0], y + o[1], z + o[2]];
}

// The four corners of a face, in vanilla's winding, in model space (0..16).
// Order matters: it decides the front side, and getting it wrong makes half the world
// invisible from one direction only, which is the most confusing bug in this whole area.
function faceCorners(from, to, dir) {
  const [x1, y1, z1] = from, [x2, y2, z2] = to;
  switch (dir) {
    case 'down':  return [[x1, y1, z2], [x2, y1, z2], [x2, y1, z1], [x1, y1, z1]];
    case 'up':    return [[x1, y2, z1], [x2, y2, z1], [x2, y2, z2], [x1, y2, z2]];
    case 'north': return [[x2, y2, z1], [x1, y2, z1], [x1, y1, z1], [x2, y1, z1]];
    case 'south': return [[x1, y2, z2], [x2, y2, z2], [x2, y1, z2], [x1, y1, z2]];
    case 'west':  return [[x1, y2, z1], [x1, y2, z2], [x1, y1, z2], [x1, y1, z1]];
    case 'east':  return [[x2, y2, z2], [x2, y2, z1], [x2, y1, z1], [x2, y1, z2]];
    default: throw new Error('bad dir ' + dir);
  }
}

// UVs for the four corners, in the same order, from the face's [u1,v1,u2,v2] rect.
function faceUvs(uv, rotation) {
  const [u1, v1, u2, v2] = uv;
  let c = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]];
  const r = (((rotation || 0) / 90) | 0) % 4;
  for (let i = 0; i < r; i++) c = [c[3], c[0], c[1], c[2]];
  return c;
}

/**
 * uvlock (#13402): a port of .decomp BakedQuadFactory.uvLock + AffineTransformations.uvLock. Vanilla does NOT just turn the
 * corner order inside the face's rect: it moves the rect's two opposite corners through the face's in-plane transform about the
 * texture CENTRE, so a partial face (stairs, walls, fences) keeps the texels that belong to its place in the block.
 */
// local face frame -> world, per AffineTransformations.DIRECTION_ROTATIONS (south is identity)
const FRAME = {
  south: (p) => p, east: ([x, y, z]) => [z, y, -x], west: ([x, y, z]) => [-z, y, x], north: ([x, y, z]) => [-x, y, -z],
  up: ([x, y, z]) => [x, z, -y], down: ([x, y, z]) => [x, -z, y],
};
const UNFRAME = { south: FRAME.south, east: FRAME.west, west: FRAME.east, north: FRAME.north, up: FRAME.down, down: FRAME.up };

function uvlockFace(uv, rotation, dir, x, y) {
  const unturn = (v) => {
    let p = [v[0] + 8, v[1] + 8, v[2] + 8];
    p = rotatePoint(p, 0, (360 - y) % 360);
    p = rotatePoint(p, (360 - x) % 360, 0);
    return p.map((c) => c - 8);
  };
  const nd = rotateDir(dir, x, y);
  const lock = (v) => UNFRAME[dir](unturn(FRAME[nd](v)));
  const r = rotation / 90;
  const corner = (i) => { const k = (i + r) % 4; return [uv[k < 2 ? 0 : 2], uv[k === 0 || k === 3 ? 1 : 3]]; };
  const at = (j) => corner((j + 4 - r) % 4);                       // ModelElementTexture.getDirectionIndex
  const move = ([u, v]) => { const p = lock([u - 8, v - 8, -8]); return [p[0] + 8, p[1] + 8]; };
  const p0 = at(0), p1 = at(2), a = move(p0), b = move(p1);
  const sg = (n) => (Math.abs(n) < 1e-4 ? 0 : Math.sign(n));
  const [u0, u1] = sg(p1[0] - p0[0]) === sg(b[0] - a[0]) ? [a[0], b[0]] : [b[0], a[0]];
  const [v0, v1] = sg(p1[1] - p0[1]) === sg(b[1] - a[1]) ? [a[1], b[1]] : [b[1], a[1]];
  const rad = (rotation * Math.PI) / 180;
  const e = lock([Math.cos(rad), Math.sin(rad), 0]);
  const nr = ((-Math.round((Math.atan2(e[1], e[0]) * 180) / Math.PI / 90) * 90) % 360 + 360) % 360;
  return { uv: [u0, v0, u1, v1], rotation: nr };
}


// #13402: ItemModelGenerator's east/west side strips have from.y > to.y, which turns the quad over. Vanilla takes a quad's
// face from its corners (BakedQuadFactory.decodeDirection), not from the name in the model, so those strips face the other way.
const OPPOSITE = { down: 'up', up: 'down', north: 'south', south: 'north', west: 'east', east: 'west' };
const NORMAL_AXIS = { down: 1, up: 1, north: 2, south: 2, west: 0, east: 0 };
function facing(el, dir) {
  const turned = [0, 1, 2].filter((k) => k !== NORMAL_AXIS[dir] && el.from[k] > el.to[k]).length & 1;
  return turned ? OPPOSITE[dir] : dir;
}

/**
 * Bake one resolved model at a placement rotation into flat quads.
 *
 * @param model     from resolveModel()
 * @param x,y       the blockstates placement rotation, in degrees
 * @param uvlock    whether the texture stays put while the geometry turns
 * @param tileOf    (textureId) -> atlas tile index, or undefined if it is not in the atlas
 * @param stats     optional counters object, mutated
 *
 * ⚠ The returned ARRAY carries one extra property, `quads.uvRotated` (D-181): true when at
 * least one face of this placement was baked with a non-zero UV rotation — vanilla's
 * per-face `rotation` field, plus whatever `uvlock` added on top of it. It is a property of
 * the array and NOT a field on the quads, deliberately: `block-geometry.json` stores the
 * quads verbatim and `tools/pack-geometry.mjs` round-trips them byte for byte, so a new quad
 * field would have to be threaded through the binary layout and the compare. `JSON.stringify`
 * ignores properties hung on an array, so this rides along to the caller and vanishes at the
 * file. `tools/bake-geometry.mjs` collects it into a per-part table of its own.
 */
export function bakeModel(model, x, y, uvlock, tileOf, stats) {
  const rx = x || 0, ry = y || 0;
  const quads = [];
  let uvRotated = false;
  for (const el of model.elements) {
    if (stats && el.rotation && el.rotation.angle) stats.elementRotated = (stats.elementRotated || 0) + 1;
    for (const dir of DIRS) {
      const f = el.faces[dir];
      if (!f) continue;
      const tile = tileOf(f.texture);
      if (tile === undefined) { if (stats) (stats.missingTile = stats.missingTile || new Set()).add(f.texture); continue; }

      const pos = faceCorners(el.from, el.to, dir)
        .map((c) => applyElementRotation(c, el.rotation))
        .map((c) => rotatePoint(c, rx, ry));

      let uvRot = f.rotation || 0, rect = f.uv;
      if (uvlock && (rx || ry)) {
        ({ uv: rect, rotation: uvRot } = uvlockFace(rect, uvRot, dir, rx, ry));
        if (stats) stats.uvlocked = (stats.uvlocked || 0) + 1;
      }
      const uvs = faceUvs(rect, uvRot);
      // D-181: remember that this face's texture is NOT laid out corner-for-corner the way an
      // unrotated face is. The greedy cube path regenerates canonical UVs from the corner
      // index and cannot express this, so a part that contains such a face must take the
      // model stream. Recorded here, at the one place that knows the rotation, rather than
      // re-derived later from the eight baked numbers.
      if (((((uvRot / 90) | 0) % 4) + 4) % 4 !== 0) uvRotated = true;

      if (stats && f.tintindex >= 0) stats.tinted = (stats.tinted || 0) + 1;
      if (stats && !el.shade) stats.unshaded = (stats.unshaded || 0) + 1;

      quads.push({
        d: DIRS.indexOf(rotateDir(facing(el, dir), rx, ry)),
        cull: f.cullface ? DIRS.indexOf(rotateDir(f.cullface, rx, ry)) : -1,
        t: tile,
        tint: f.tintindex,
        shade: el.shade ? 1 : 0,
        p: pos.flat().map((v) => Math.round(v * 16) / 16),
        uv: uvs.flat().map((v) => Math.round(v * 16) / 16),
      });
    }
  }
  quads.uvRotated = uvRotated;                      // see the note on bakeModel (D-181)
  return quads;
}
